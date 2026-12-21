-- =====================================================================
-- Platewise: initial database schema
--
-- How to use: in your Supabase project open "SQL Editor", paste this
-- whole file and press "Run". (Or, with the Supabase CLI: supabase db push)
--
-- Design rules
--   * Energy is stored in kilojoules (kJ). The app converts to kcal for display.
--   * Every diary entry stores a SNAPSHOT of its nutrition values, so editing
--     or re-importing the food database never changes anyone's history.
--   * Every diary entry is tagged 'verified' or 'estimated', so an AI guess or
--     community data can never pass as verified data.
--   * Row-level security: each person can only ever see their own rows.
--   * Deleting an account removes all of that person's data (ON DELETE CASCADE).
-- =====================================================================

-- ---------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------
create type public.energy_unit   as enum ('kJ', 'kcal');
create type public.food_source   as enum ('usda', 'fsanz', 'off', 'user');
create type public.data_quality  as enum ('verified', 'estimated');
create type public.meal_type     as enum ('breakfast', 'lunch', 'dinner', 'snack');
create type public.log_method    as enum ('search', 'barcode', 'quick_add', 'ai_photo', 'ai_voice', 'ai_label');
create type public.sex_type      as enum ('female', 'male', 'unspecified');
create type public.activity_level as enum ('sedentary', 'light', 'moderate', 'very');
create type public.goal_type     as enum ('lose', 'maintain', 'gain');

-- ---------------------------------------------------------------------
-- Barcode normalisation (mirrors src/lib/barcode.ts)
-- Any EAN-8 / UPC-E / UPC-A / EAN-13 / GTIN-14 becomes a 14-digit GTIN.
-- Returns NULL for anything that is not a valid retail barcode.
-- ---------------------------------------------------------------------
create or replace function public.gtin_check_digit(body text)
returns int
language sql immutable strict
as $$
  select (10 - (sum(
            substr(body, length(body) - i, 1)::int * case when i % 2 = 0 then 3 else 1 end
          ) % 10)) % 10
  from generate_series(0, length(body) - 1) as i;
$$;

create or replace function public.is_valid_gtin(code text)
returns boolean
language sql immutable strict
as $$
  select code ~ '^\d+$'
     and length(code) in (8, 12, 13, 14)
     and public.gtin_check_digit(left(code, -1)) = right(code, 1)::int;
$$;

create or replace function public.expand_upce(code text)
returns text
language plpgsql immutable strict
as $$
declare
  d text;
  last_digit text;
  body text;
begin
  if code !~ '^[01]\d{7}$' then
    return null;
  end if;
  d := substr(code, 2, 6);
  last_digit := substr(d, 6, 1);
  if last_digit in ('0', '1', '2') then
    body := substr(d, 1, 2) || last_digit || '0000' || substr(d, 3, 3);
  elsif last_digit = '3' then
    body := substr(d, 1, 3) || '00000' || substr(d, 4, 2);
  elsif last_digit = '4' then
    body := substr(d, 1, 4) || '00000' || substr(d, 5, 1);
  else
    body := substr(d, 1, 5) || '0000' || last_digit;
  end if;
  return substr(code, 1, 1) || body || substr(code, 8, 1);
end;
$$;

create or replace function public.normalize_barcode(raw text)
returns text
language plpgsql immutable
as $$
declare
  digits text := regexp_replace(coalesce(raw, ''), '\D', '', 'g');
  upca text;
  padded text;
begin
  if length(digits) = 8 then
    if public.is_valid_gtin(digits) then
      return lpad(digits, 14, '0');
    end if;
    upca := public.expand_upce(digits);
    if upca is not null and public.is_valid_gtin(upca) then
      return lpad(upca, 14, '0');
    end if;
    return null;
  end if;
  if length(digits) < 8 or length(digits) > 14 then
    return null;
  end if;
  padded := case when length(digits) < 12 then lpad(digits, 12, '0') else digits end;
  if not public.is_valid_gtin(padded) then
    return null;
  end if;
  return lpad(padded, 14, '0');
end;
$$;

-- Shared trigger to keep updated_at current.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- Profiles (one row per user, created automatically at sign-up)
-- ---------------------------------------------------------------------
create table public.profiles (
  id                uuid primary key references auth.users (id) on delete cascade,
  energy_unit       public.energy_unit not null default 'kcal',
  weight_unit       text not null default 'kg' check (weight_unit in ('kg', 'lb')),
  height_unit       text not null default 'cm' check (height_unit in ('cm', 'ft')),
  sex               public.sex_type,
  birth_year        int check (birth_year between 1900 and 2100),
  height_cm         numeric(5, 1) check (height_cm between 50 and 272),
  activity          public.activity_level,
  goal              public.goal_type,
  target_energy_kj  int check (target_energy_kj between 2000 and 30000),
  target_protein_g  int check (target_protein_g between 0 and 1000),
  target_carbs_g    int check (target_carbs_g between 0 and 2000),
  target_fat_g      int check (target_fat_g between 0 and 1000),
  region_code       text,            -- ISO country code from the phone, e.g. 'US', 'AU', 'NP'
  timezone          text,            -- IANA zone, e.g. 'Asia/Kathmandu', used for the daily AI cap
  onboarded_at      timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

-- Create the profile row as soon as someone signs up.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id) values (new.id);
  insert into public.subscriptions (user_id) values (new.id);
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- Foods (shared catalogue: USDA, FSANZ, Open Food Facts, user-added)
-- All nutrient values are per 100 g (or per 100 mL for drinks).
-- ---------------------------------------------------------------------
create table public.foods (
  id              uuid primary key default gen_random_uuid(),
  source          public.food_source not null,
  source_id       text not null,                 -- id in the source database (fdcId, OFF code, FSANZ key)
  name            text not null,
  brand           text,
  barcode         text,                           -- canonical GTIN-14, see normalize_barcode()
  country_codes   text[] not null default '{}',   -- where this product is sold, e.g. {US,GB}; empty = generic
  verified        boolean not null default false, -- true only for curated government data
  energy_kj       numeric(8, 2) not null check (energy_kj >= 0),
  protein_g       numeric(7, 2) not null check (protein_g >= 0),
  carbs_g         numeric(7, 2) not null check (carbs_g >= 0),
  fat_g           numeric(7, 2) not null check (fat_g >= 0),
  fiber_g         numeric(7, 2) check (fiber_g >= 0),
  sugars_g        numeric(7, 2) check (sugars_g >= 0),
  sat_fat_g       numeric(7, 2) check (sat_fat_g >= 0),
  sodium_mg       numeric(8, 2) check (sodium_mg >= 0),
  is_liquid       boolean not null default false,
  created_by      uuid references auth.users (id) on delete cascade,  -- for source = 'user'
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (source, source_id),
  constraint barcode_is_canonical check (barcode is null or barcode = public.normalize_barcode(barcode)),
  constraint user_foods_have_creator check (source <> 'user' or created_by is not null)
);

create index foods_barcode_idx on public.foods (barcode) where barcode is not null;
-- Fast "contains these words" search on food names.
create extension if not exists pg_trgm with schema extensions;
create index foods_name_trgm_idx on public.foods using gin (name extensions.gin_trgm_ops);

create trigger foods_updated_at before update on public.foods
  for each row execute function public.set_updated_at();

-- Normalise barcodes on the way in, so the app can't store duplicates.
create or replace function public.foods_normalize_barcode()
returns trigger
language plpgsql
as $$
begin
  if new.barcode is not null then
    new.barcode := public.normalize_barcode(new.barcode);
  end if;
  return new;
end;
$$;

create trigger foods_barcode_normalize before insert or update of barcode on public.foods
  for each row execute function public.foods_normalize_barcode();

-- Common portions, e.g. "1 medium banana" = 118 g.
create table public.food_servings (
  id        uuid primary key default gen_random_uuid(),
  food_id   uuid not null references public.foods (id) on delete cascade,
  label     text not null,
  grams     numeric(7, 2) not null check (grams > 0)
);

create index food_servings_food_idx on public.food_servings (food_id);

-- ---------------------------------------------------------------------
-- Diary entries (the food log) - each row is a nutrition SNAPSHOT
-- ---------------------------------------------------------------------
create table public.diary_entries (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users (id) on delete cascade,
  entry_date    date not null,                 -- the user's local calendar day
  meal          public.meal_type not null,
  method        public.log_method not null default 'search',
  food_id       uuid references public.foods (id) on delete set null, -- link kept for reference only
  -- Snapshot of what was logged. These never change when the food changes.
  food_name     text not null,
  brand         text,
  source        public.food_source,
  barcode       text,
  grams         numeric(7, 2) not null check (grams > 0 and grams <= 5000),
  energy_kj     numeric(8, 2) not null check (energy_kj >= 0),
  protein_g     numeric(7, 2) not null check (protein_g >= 0),
  carbs_g       numeric(7, 2) not null check (carbs_g >= 0),
  fat_g         numeric(7, 2) not null check (fat_g >= 0),
  fiber_g       numeric(7, 2) check (fiber_g >= 0),
  data_quality  public.data_quality not null,
  -- For AI logging: what the model thought it saw, kept for review and support.
  ai_raw        jsonb,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  -- AI-assisted entries are always 'estimated' unless the user confirmed a match to a verified food.
  constraint ai_needs_food_to_be_verified check (
    data_quality = 'estimated' or method not in ('ai_photo', 'ai_voice', 'ai_label') or food_id is not null
  ),
  constraint quick_add_is_estimated check (method <> 'quick_add' or data_quality = 'estimated')
);

create index diary_entries_user_date_idx on public.diary_entries (user_id, entry_date);

create trigger diary_entries_updated_at before update on public.diary_entries
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- Weight log
-- ---------------------------------------------------------------------
create table public.weight_logs (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  log_date    date not null,
  weight_kg   numeric(5, 2) not null check (weight_kg between 20 and 500),
  note        text,
  created_at  timestamptz not null default now(),
  unique (user_id, log_date)
);

-- ---------------------------------------------------------------------
-- Subscriptions (written by the RevenueCat webhook, read by the app)
-- ---------------------------------------------------------------------
create table public.subscriptions (
  user_id                uuid primary key references auth.users (id) on delete cascade,
  is_pro                 boolean not null default false,
  product_id             text,
  store                  text check (store in ('app_store', 'play_store', 'promotional')),
  expires_at             timestamptz,
  revenuecat_app_user_id text,
  updated_at             timestamptz not null default now()
);

create trigger subscriptions_updated_at before update on public.subscriptions
  for each row execute function public.set_updated_at();

-- Now that subscriptions exists, attach the sign-up trigger.
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------
-- AI scan daily cap
-- Free users get a few AI scans per day; Pro users get a higher fair-use cap.
-- The Edge Function that calls the AI must call consume_ai_scan() first and
-- stop if it returns allowed = false.
-- ---------------------------------------------------------------------
create table public.app_limits (
  key    text primary key,
  value  int not null
);

insert into public.app_limits (key, value) values
  ('ai_scans_per_day_free', 3),
  ('ai_scans_per_day_pro', 50);

create table public.ai_scan_usage (
  user_id     uuid not null references auth.users (id) on delete cascade,
  usage_date  date not null,
  scans_used  int not null default 0 check (scans_used >= 0),
  primary key (user_id, usage_date)
);

create or replace function public.consume_ai_scan()
returns table (allowed boolean, scans_used int, daily_limit int)
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  tz text;
  today date;
  pro boolean;
  cap int;
  used int;
begin
  if uid is null then
    raise exception 'not signed in';
  end if;

  select coalesce(p.timezone, 'UTC') into tz from public.profiles p where p.id = uid;
  begin
    today := (now() at time zone coalesce(tz, 'UTC'))::date;
  exception when others then
    today := (now() at time zone 'UTC')::date;   -- unknown timezone name
  end;

  select coalesce(s.is_pro and (s.expires_at is null or s.expires_at > now()), false)
    into pro from public.subscriptions s where s.user_id = uid;

  select l.value into cap from public.app_limits l
   where l.key = case when coalesce(pro, false) then 'ai_scans_per_day_pro' else 'ai_scans_per_day_free' end;

  insert into public.ai_scan_usage as u (user_id, usage_date, scans_used)
  values (uid, today, 1)
  on conflict (user_id, usage_date)
    do update set scans_used = u.scans_used + 1
    where u.scans_used < cap
  returning u.scans_used into used;

  if used is null then
    -- Cap already reached: nothing was incremented.
    select u.scans_used into used from public.ai_scan_usage u where u.user_id = uid and u.usage_date = today;
    return query select false, used, cap;
  else
    return query select true, used, cap;
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- Account deletion (required by Apple and Google)
-- Deleting the auth user cascades to every table above.
-- Foods the user added are deleted too; other people's diary entries keep
-- their snapshots (food_id is set to null).
-- ---------------------------------------------------------------------
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'not signed in';
  end if;
  delete from auth.users where id = uid;
end;
$$;

-- ---------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------
alter table public.profiles       enable row level security;
alter table public.foods          enable row level security;
alter table public.food_servings  enable row level security;
alter table public.diary_entries  enable row level security;
alter table public.weight_logs    enable row level security;
alter table public.subscriptions  enable row level security;
alter table public.ai_scan_usage  enable row level security;
alter table public.app_limits     enable row level security;

-- Profiles: only your own.
create policy "profiles: read own"   on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy "profiles: update own" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Foods: everyone signed in can read the catalogue. Users may add foods only as
-- unverified 'user' foods, and edit only their own unverified foods.
-- Verified data is loaded by admins with the service role, which bypasses RLS.
create policy "foods: read all" on public.foods for select to authenticated using (true);
create policy "foods: add own"  on public.foods for insert to authenticated
  with check (source = 'user' and verified = false and created_by = (select auth.uid()));
create policy "foods: edit own" on public.foods for update to authenticated
  using (source = 'user' and created_by = (select auth.uid()))
  with check (source = 'user' and verified = false and created_by = (select auth.uid()));

create policy "servings: read all" on public.food_servings for select to authenticated using (true);
create policy "servings: add to own foods" on public.food_servings for insert to authenticated
  with check (exists (
    select 1 from public.foods f
     where f.id = food_id and f.source = 'user' and f.created_by = (select auth.uid())
  ));

-- Diary and weight: full control of your own rows only.
create policy "diary: own rows" on public.diary_entries for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "weight: own rows" on public.weight_logs for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Subscriptions and AI usage: read your own; only the server can write.
create policy "subscriptions: read own" on public.subscriptions for select to authenticated
  using (user_id = (select auth.uid()));
create policy "ai usage: read own" on public.ai_scan_usage for select to authenticated
  using (user_id = (select auth.uid()));
create policy "limits: read" on public.app_limits for select to authenticated using (true);

-- Functions the app may call directly.
revoke all on function public.consume_ai_scan()   from public, anon;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.consume_ai_scan()   to authenticated;
grant execute on function public.delete_my_account() to authenticated;

-- ---------------------------------------------------------------------
-- Data export (required by GDPR and similar laws): everything we hold
-- about the signed-in user as one JSON document.
-- ---------------------------------------------------------------------
create or replace function public.export_my_data()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select jsonb_build_object(
    'exported_at',   now(),
    'profile',       (select to_jsonb(p) from public.profiles p where p.id = auth.uid()),
    'diary_entries', coalesce((select jsonb_agg(to_jsonb(d) order by d.entry_date, d.created_at)
                                 from public.diary_entries d where d.user_id = auth.uid()), '[]'::jsonb),
    'weight_logs',   coalesce((select jsonb_agg(to_jsonb(w) order by w.log_date)
                                 from public.weight_logs w where w.user_id = auth.uid()), '[]'::jsonb),
    'custom_foods',  coalesce((select jsonb_agg(to_jsonb(f))
                                 from public.foods f where f.created_by = auth.uid()), '[]'::jsonb)
  );
$$;

revoke all on function public.export_my_data() from public, anon;
grant execute on function public.export_my_data() to authenticated;
