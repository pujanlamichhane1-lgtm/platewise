import { test } from 'node:test';
import assert from 'node:assert/strict';
import { entryToRow, mergeDiary, profileToRow, rowToEntry, rowToProfile, type DiaryEntry, type Profile } from './cloud-mapping.ts';

const now = new Date('2026-12-21T10:00:00Z');

const profile: Profile = {
  energyUnit: 'kJ',
  weightUnit: 'kg',
  heightUnit: 'cm',
  sex: 'female',
  ageYears: 30,
  heightCm: 165.04,
  weightKg: 60,
  activity: 'moderate',
  goal: 'maintain',
  targets: { energyKj: 8800, proteinG: 72, carbsG: 260, fatG: 70 },
};

const entry = (id: string, loggedAt: string, synced?: boolean): DiaryEntry => ({
  id,
  date: '2026-12-21',
  meal: 'lunch',
  foodName: 'Banana, raw',
  source: 'usda',
  sourceId: 'banana',
  grams: 118,
  energyKj: 439.4567,
  proteinG: 1.298,
  carbsG: 26.904,
  fatG: 0.354,
  fiberG: 3.068,
  dataQuality: 'verified',
  loggedAt,
  synced,
});

test('profile round-trips through a row', () => {
  const row = profileToRow(profile, now);
  assert.equal(row.birth_year, 1996);
  assert.equal(row.height_cm, 165);
  assert.ok(row.onboarded_at);
  const back = rowToProfile(row, 60, now);
  assert.deepEqual(back, { ...profile, heightCm: 165 });
});

test('a profile that has not finished onboarding gives null', () => {
  const row = { ...profileToRow(profile, now), onboarded_at: null };
  assert.equal(rowToProfile(row, 60, now), null);
  assert.equal(rowToProfile(profileToRow(profile, now), null, now), null);
});

test('diary entry round-trips, numbers rounded, numeric strings parsed', () => {
  const id = '6f1c2b8e-1d2a-4c3b-9e4f-5a6b7c8d9e0f';
  const row = entryToRow(entry(id, '2026-12-21T01:00:00Z'), 'user-1');
  assert.equal(row.energy_kj, 439.46);
  assert.equal(row.method, 'search');
  const back = rowToEntry({ ...row, energy_kj: '439.46', grams: '118.00' });
  assert.equal(back.energyKj, 439.46);
  assert.equal(back.grams, 118);
  assert.equal(back.synced, true);
  assert.equal(back.sourceId, 'banana');
});

test('upload refuses non-UUID ids', () => {
  assert.throws(() => entryToRow(entry('abc-123', '2026-12-21T01:00:00Z'), 'u'));
});

test('merge keeps unsynced local entries and drops pending deletes', () => {
  const cloud = [entry('a', '2026-12-21T01:00:00Z', true), entry('b', '2026-12-21T02:00:00Z', true)];
  const local = [
    entry('a', '2026-12-21T01:00:00Z', true), // already synced: cloud copy used
    entry('c', '2026-12-21T03:00:00Z', false), // not uploaded yet: kept
    entry('z', '2026-12-20T03:00:00Z', true), // synced but gone from cloud (deleted on another phone): dropped
  ];
  const merged = mergeDiary(cloud, local, ['b']);
  assert.deepEqual(merged.map((e) => e.id), ['a', 'c']);
});
