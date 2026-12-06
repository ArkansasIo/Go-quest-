// Tests for the season calendar, claims and rankings: run with `npm run test:server`.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const s = require('./season.cjs');

test('uses ISO weeks that start on Monday in UTC, across year ends', () => {
  assert.equal(s.isoWeek(new Date('2026-12-06T10:00:00Z')).key, '2026-W49'); // a Sunday
  assert.equal(s.isoWeek(new Date('2026-12-07T00:00:00Z')).key, '2026-W50'); // the Monday after
  assert.equal(s.isoWeek(new Date('2027-01-01T12:00:00Z')).key, '2026-W53'); // a Friday still in 2026's last week
  assert.equal(s.isoWeek(new Date('2024-12-30T00:00:00Z')).key, '2025-W01');
  assert.equal(s.isoWeek(new Date('2024-02-29T00:00:00Z')).key, '2024-W09'); // leap day
  const w = s.isoWeek(new Date('2026-12-09T15:00:00Z'));
  assert.equal(new Date(w.start).toISOString(), '2026-12-07T00:00:00.000Z');
  assert.equal(w.end - w.start, 7 * 86400000);
});

test('switches seasons and events at UTC quarter and month boundaries', () => {
  assert.equal(s.seasonOf(new Date('2026-03-31T23:59:59Z')).id, 'emberfall');
  assert.equal(s.seasonOf(new Date('2026-04-01T00:00:00Z')).id, 'frostwake');
  assert.equal(s.seasonOf(new Date('2026-12-06T00:00:00Z')).key, 'Y2026_suncrown');
  const e = s.eventOf(new Date('2026-12-06T00:00:00Z'));
  assert.equal(e.name, 'Eclipse Eve');
  assert.equal(new Date(e.end).toISOString(), '2027-01-01T00:00:00.000Z');
});

test('picks three distinct weekly objectives, the same every time for a week', () => {
  const a = s.weeklyObjectives('2026-W49');
  assert.equal(a.length, 3);
  assert.equal(new Set(a).size, 3);
  assert.deepEqual(s.weeklyObjectives('2026-W49'), a);
  assert.ok(a.every((id) => s.WEEKLY_POOL.includes(id)));
});

test('makes claims idempotent and takes rewards from the server catalogue', () => {
  const db = {};
  const now = new Date('2026-12-06T10:00:00Z');
  const id = s.weeklyObjectives('2026-W49')[0];
  const first = s.claim(db, 'u1', 'weekly', id, now);
  assert.equal(first.duplicate, false);
  assert.deepEqual(first.reward, { currency: 5, renown: 15 });
  assert.equal(s.claim(db, 'u1', 'weekly', id, now).duplicate, true);
  assert.equal(s.claim(db, 'u2', 'weekly', id, now).duplicate, false);
  // next week the same objective id is a new claim
  const later = new Date('2027-01-20T10:00:00Z');
  const laterId = s.weeklyObjectives(s.isoWeek(later).key)[0];
  assert.equal(s.claim(db, 'u1', 'weekly', laterId, later).duplicate, false);
  assert.match(s.claim(db, 'u1', 'weekly', 'w_not_real', now).error, /this week/);
  assert.equal(s.claim(db, 'u1', 'event', '2026-12', now).reward.currency, 15);
  assert.match(s.claim(db, 'u1', 'event', '2026-11', now).error, /not running/);
  assert.equal(s.claim(db, 'u1', 'pass', '10', now).reward.currency, 10);
  assert.match(s.claim(db, 'u1', 'pass', '51', now).error, /1 to 50/);
  assert.match(s.claim(db, 'u1', 'gold', 'x', now).error, /weekly, event or pass/);
});

test('bounds scores, ranks with tie-breaks and hides opted-out players', () => {
  const db = {};
  const t = (iso) => new Date(iso);
  s.submitScores(db, 'b', 'BEA', { renown: 500 }, t('2026-12-01T00:00:00Z'));
  s.submitScores(db, 'a', 'ALF', { renown: 500 }, t('2026-12-02T00:00:00Z'));
  s.submitScores(db, 'c', 'CYD', { renown: 9e9, journey: -4, pass: 'x' }, t('2026-12-03T00:00:00Z'));
  s.submitScores(db, 'b', 'BEA', { renown: 100 }, t('2026-12-04T00:00:00Z')); // lower: kept at 500 and its time
  const key = 'Y2026_suncrown';
  const r = s.rankings(db, 'renown', key, 'a');
  assert.deepEqual(r.top.map((x) => [x.name, x.score]), [['CYD', 100000], ['BEA', 500], ['ALF', 500]]);
  assert.deepEqual(r.you, { rank: 3, score: 500 });
  assert.equal(s.rankings(db, 'journey', key).top[0].score, 0);
  db.seasonHidden = { c: true };
  assert.equal(s.rankings(db, 'renown', key, 'c').top[0].name, 'BEA');
  assert.equal(s.rankings(db, 'renown', key, 'c').you, undefined);
  assert.match(s.rankings(db, 'gold', key).error, /Category/);
});

test('snapshots a season once it has closed', () => {
  const db = {};
  s.submitScores(db, 'a', 'ALF', { renown: 50 }, new Date('2026-11-01T00:00:00Z'));
  assert.equal(s.snapshotClosedSeasons(db, new Date('2026-12-15T00:00:00Z')), 0);
  assert.equal(s.snapshotClosedSeasons(db, new Date('2027-01-02T00:00:00Z')), 1);
  assert.equal(db.seasonSnapshots.Y2026_suncrown.standings.renown[0].name, 'ALF');
  assert.equal(s.snapshotClosedSeasons(db, new Date('2027-01-03T00:00:00Z')), 0);
});
