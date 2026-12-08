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

// a progress report a few days into the 2026 Suncrown season (it began 2026-10-01)
const NOW = new Date('2026-12-06T10:00:00Z');
const everything = (extra = {}) => ({
  key: 'Y2026_suncrown', weekKey: '2026-W49', weekBaseline: {}, eventKey: '2026-12', eventBossKills: 1,
  progress: { kills: 300, eliteKills: 10, dungeons: 6, quests: 5, worldBosses: 3, raids: 1, trials: 2, crafts: 12, keystones: 2 },
  ...extra,
});

test('checks claims against the server copy of progress, and makes them idempotent', () => {
  const db = {};
  const id = s.weeklyObjectives('2026-W49')[0];
  // no progress on the server yet
  const early = s.claim(db, 'u1', 'weekly', id, NOW);
  assert.ok(early.unverified);
  assert.equal(early.needs.have, 0);
  assert.equal(s.recordProgress(db, 'u1', everything(), NOW).ok, true);
  const first = s.claim(db, 'u1', 'weekly', id, NOW);
  assert.equal(first.duplicate, false);
  assert.deepEqual(first.reward, { currency: 5, renown: 15 });
  assert.equal(s.claim(db, 'u1', 'weekly', id, NOW).duplicate, true);
  // another account has its own progress and claims
  assert.ok(s.claim(db, 'u2', 'weekly', id, NOW).unverified);
  assert.match(s.claim(db, 'u1', 'weekly', 'w_not_real', NOW).error, /this week/);
  assert.equal(s.claim(db, 'u1', 'event', '2026-12', NOW).reward.currency, 15);
  assert.match(s.claim(db, 'u1', 'event', '2026-11', NOW).error, /not running/);
  // pass XP: 300 kills x2 + 41 other counters x15 = 1215 -> tier 12
  assert.equal(s.claim(db, 'u1', 'pass', '10', NOW).reward.currency, 10);
  assert.ok(s.claim(db, 'u1', 'pass', '13', NOW).unverified);
  assert.match(s.claim(db, 'u1', 'pass', '51', NOW).error, /1 to 50/);
  assert.match(s.claim(db, 'u1', 'gold', 'x', NOW).error, /weekly, event, pass or chapter/);
});

test('makes journey chapters go in order, and only once their objective is met', () => {
  const db = {};
  s.recordProgress(db, 'u1', everything({ progress: { kills: 100 } }), NOW);
  assert.match(s.claim(db, 'u1', 'chapter', '2', NOW).unverified, /chapter 1 first/);
  assert.equal(s.claim(db, 'u1', 'chapter', '1', NOW).reward.renown, 20);
  assert.equal(s.claim(db, 'u1', 'chapter', '2', NOW).needs.objective, 'eliteKills');
  assert.match(s.claim(db, 'u1', 'chapter', '13', NOW).error, /1 to 12/);
});

test('keeps progress monotonic and caps it by elapsed time', () => {
  const db = {};
  // a week after the season began, 1e9 kills is impossible: capped at 40 + one per 4 seconds
  const t = new Date('2026-10-08T00:00:00Z');
  const r = s.recordProgress(db, 'u1', { progress: { kills: 1e9, crafts: 3 } }, t);
  assert.deepEqual(r.clamped, ['kills']);
  const mine = s.progressOf(db, 'u1', t);
  assert.equal(mine.progress.kills, s.ceilingFor('kills', t - Date.UTC(2026, 9, 1)));
  assert.equal(mine.progress.crafts, 3);
  // a lower report (another device) never lowers the server copy
  s.recordProgress(db, 'u1', { progress: { kills: 2, crafts: 1 } }, t);
  assert.equal(s.progressOf(db, 'u1', t).progress.crafts, 3);
  // a report for another season is refused
  assert.match(s.recordProgress(db, 'u1', { key: 'Y2026_greentide', progress: {} }, t).error, /not Y2026_suncrown/);
  assert.match(s.recordProgress(db, 'u1', [], t).error, /object/);
});

test('caps weekly progress by the time since Monday and event bosses by the month', () => {
  const db = {};
  const monday = new Date('2026-12-07T00:01:00Z'); // one minute into week 2026-W50
  s.recordProgress(db, 'u1', everything({ weekKey: '2026-W50', weekBaseline: { worldBosses: 0 }, progress: { worldBosses: 3 } }), monday);
  // two world bosses at once is the burst; three in one minute is not possible
  assert.equal(s.progressOf(db, 'u1', monday).week.worldBosses, 2);
  // the event count can be no more than the world bosses the server has seen
  assert.equal(s.progressOf(db, 'u1', monday).eventBoss, 1);
  // a new week starts from nothing
  const next = new Date('2026-12-14T00:00:30Z');
  s.recordProgress(db, 'u1', { progress: {} }, next);
  assert.deepEqual(s.progressOf(db, 'u1', next).week, {});
});

test('works out scores from server records, ignoring what the client says', () => {
  const db = {};
  s.recordProgress(db, 'u1', everything(), NOW);
  s.claim(db, 'u1', 'chapter', '1', NOW);
  s.claim(db, 'u1', 'weekly', s.weeklyObjectives('2026-W49')[0], NOW);
  const r = s.refreshScores(db, 'u1', 'ALF', NOW);
  assert.deepEqual(r.scores, { renown: 35, journey: 1, pass: 12, bosses: 6 });
  assert.equal(s.rankings(db, 'renown', 'Y2026_suncrown', 'u1').you.score, 35);
  // claims from an earlier season do not count
  db.seasonClaims.u1['weekly:2026-W30:w_kills'] = Date.UTC(2026, 6, 25); // older realms stored only the time
  assert.equal(s.scoresFor(db, 'u1', NOW).renown, 35);
  const h = s.history(db, 'u1');
  assert.equal(h.length, 3);
  assert.deepEqual(h.map((c) => c.kind).sort(), ['chapter', 'weekly', 'weekly']);
  assert.equal(h.find((c) => c.cycle === '2026-W30').reward, null);
});

test('keeps the calendar-only catalogue for the MySQL service', () => {
  const id = s.weeklyObjectives('2026-W49')[0];
  assert.deepEqual(s.rewardFor('weekly', id, NOW).reward, { currency: 5, renown: 15 });
  assert.match(s.rewardFor('weekly', 'w_not_real', NOW).error, /this week/);
  assert.equal(s.rewardFor('pass', '10', NOW).reward.currency, 10);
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
