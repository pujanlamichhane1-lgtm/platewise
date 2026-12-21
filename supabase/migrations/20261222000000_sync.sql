-- =====================================================================
-- Platewise: changes for sign-in and cloud sync (Stage 2)
--
-- Run this AFTER 20261221000000_initial_schema.sql. In Supabase open
-- "SQL Editor", paste this whole file and press "Run".
-- =====================================================================

-- Remember which database record a logged food came from (e.g. the USDA id
-- or the Open Food Facts code), alongside the nutrition snapshot.
alter table public.diary_entries add column if not exists source_id text;

-- Lets a phone fetch only what changed since it last synced (used later).
create index if not exists diary_entries_user_updated_idx on public.diary_entries (user_id, updated_at);

-- A diary entry can't be moved to another person, even by its owner.
create or replace function public.diary_entries_keep_owner()
returns trigger
language plpgsql
as $$
begin
  if new.user_id <> old.user_id then
    raise exception 'diary entries cannot change owner';
  end if;
  return new;
end;
$$;

drop trigger if exists diary_entries_keep_owner on public.diary_entries;
create trigger diary_entries_keep_owner before update on public.diary_entries
  for each row execute function public.diary_entries_keep_owner();
