// Tests for the job scheduler: run with `npm run test:server`.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { parseCron, createScheduler, envName } = require('./cron.cjs');

const at = (iso) => new Date(iso);

test('matches cron fields in UTC', () => {
  const every10 = parseCron('*/10 * * * *');
  assert.equal(every10.matches(at('2026-12-07T05:20:00Z')), true);
  assert.equal(every10.matches(at('2026-12-07T05:21:00Z')), false);
  const weekdays = parseCron('30 9 * * 1-5');
  assert.equal(weekdays.matches(at('2026-12-07T09:30:00Z')), true); // a Monday
  assert.equal(weekdays.matches(at('2026-12-06T09:30:00Z')), false); // a Sunday
  assert.equal(parseCron('0 0 * * 7').matches(at('2026-12-06T00:00:00Z')), true, '7 is Sunday too');
  // both day fields set: either may match
  const either = parseCron('0 0 1 * 1');
  assert.equal(either.matches(at('2026-12-01T00:00:00Z')), true); // the 1st (a Tuesday)
  assert.equal(either.matches(at('2026-12-07T00:00:00Z')), true); // a Monday
  assert.equal(either.matches(at('2026-12-08T00:00:00Z')), false);
  assert.equal(parseCron('0,15,30-35/5 * * * *').matches(at('2026-12-07T05:35:00Z')), true);
});

test('finds the next run time, across months and leap years', () => {
  assert.equal(parseCron('5 0 * * *').next(at('2026-12-07T00:05:00Z')).toISOString(), '2026-12-08T00:05:00.000Z');
  assert.equal(parseCron('0 0 1 1 *').next(at('2026-12-07T10:00:00Z')).toISOString(), '2027-01-01T00:00:00.000Z');
  assert.equal(parseCron('0 12 29 2 *').next(at('2026-03-01T00:00:00Z')).toISOString(), '2028-02-29T12:00:00.000Z');
  assert.equal(parseCron('* * * * *').next(at('2026-12-07T10:00:30Z')).toISOString(), '2026-12-07T10:01:00.000Z');
});

test('refuses malformed schedules', () => {
  for (const bad of ['* * * *', '60 * * * *', '* 24 * * *', '*/0 * * * *', '5-1 * * * *', 'a * * * *', '* * 0 * *']) {
    assert.throws(() => parseCron(bad), Error, bad);
  }
});

test('runs due jobs once a minute, never overlapping, and lets env move or stop them', async () => {
  const errors = [];
  let now = at('2026-12-07T10:00:05Z');
  const jobs = createScheduler({ env: { [envName('quiet')]: 'off', [envName('moved')]: '30 * * * *', [envName('broken')]: 'nope' }, now: () => now, log: { debug() {}, warn() {}, error: (m) => errors.push(m) } });
  let fast = 0, slowRelease;
  jobs.add('fast', '* * * * *', () => { fast++; return { n: fast }; });
  jobs.add('slow', '* * * * *', () => new Promise((r) => { slowRelease = r; }));
  jobs.add('quiet', '* * * * *', () => { throw new Error('never'); });
  jobs.add('moved', '* * * * *', () => 'moved ran');
  jobs.add('broken', '* * * * *', () => 'never');
  assert.deepEqual(jobs.tick(), ['fast', 'slow']);
  assert.deepEqual(jobs.tick(), [], 'the same minute does not run twice');
  await new Promise((r) => setImmediate(r));
  now = at('2026-12-07T10:01:00Z');
  jobs.tick(); // slow is still running: skipped
  await new Promise((r) => setImmediate(r));
  const list = Object.fromEntries(jobs.list().map((j) => [j.name, j]));
  assert.equal(list.fast.runs, 2);
  assert.deepEqual(list.fast.lastResult, { n: 2 });
  assert.equal(list.slow.skipped, 1);
  assert.equal(list.quiet.enabled, false);
  assert.equal(list.moved.schedule, '30 * * * *');
  assert.equal(list.moved.next, at('2026-12-07T10:30:00Z').getTime());
  assert.equal(list.broken.enabled, false);
  assert.match(list.broken.error, /5 fields/);
  assert.equal(errors.length, 1);
  slowRelease();
  await new Promise((r) => setImmediate(r));
  assert.equal(jobs.list().find((j) => j.name === 'slow').runs, 1);
});

test('records failures and runs a job on demand', async () => {
  const jobs = createScheduler({ env: {}, log: null });
  jobs.add('flaky', '0 0 * * *', () => { throw new Error('disk full'); });
  const r = await jobs.runNow('flaky');
  assert.deepEqual(r, { ok: false, error: 'disk full' });
  const j = jobs.list()[0];
  assert.deepEqual([j.failures, j.lastError], [1, 'disk full']);
  assert.equal(await jobs.runNow('missing'), undefined);
});
