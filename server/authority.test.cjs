// Tests for the realm server's save checks and idempotency: run with `npm run test:server`.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const a = require('./authority.cjs');

const log = ({ id = 'h1', level = 1, exp = 0, gold = 120, inventory = ['Herb'], job } = {}) => ({
  log: { id, hero: { name: 'Erdrick', level, exp, hp: 15, maxHp: 15 }, party: { gold, inventory }, ...(job ? { ext: { job } } : {}) },
});

test('follows the game XP curve (src/app/dw/systems/progression.ts)', () => {
  assert.equal(a.xpForLevel(1), 0);
  assert.equal(a.xpForLevel(2), 7);
  assert.equal(a.xpForLevel(30), 65535);
  assert.equal(a.xpForLevel(31), 65535 + 1500 + 12);
  assert.equal(a.xpForLevel(720), 65535 + 690 * 1500 + 690 * 690 * 12);
});

test('accepts a valid save and reads the slot list from it', () => {
  const r = a.validateSave({ name: 'X', lvl: 700, cls: 'GOD', ...log({ level: 7, exp: 450, job: 'paladin' }) }, undefined);
  assert.equal(r.ok, true);
  assert.deepEqual(r.meta, { name: 'Erdrick', lvl: 7, cls: 'PALADIN' });
  assert.deepEqual(r.hero, { id: 'h1', level: 7, exp: 450, gold: 120 });
});

test('refuses saves that break the rules', () => {
  const reason = (state, prev, now) => a.validateSave(state, prev, now).reason;
  assert.equal(reason(null), 'shape');
  assert.equal(reason({ log: { hero: {} } }), 'shape');
  assert.equal(reason(log({ id: 'has spaces' })), 'shape');
  assert.equal(reason(log({ level: 0 })), 'level');
  assert.equal(reason(log({ level: 721, exp: 1e9 })), 'level');
  assert.equal(reason(log({ level: 2.5 })), 'level');
  assert.equal(reason(log({ level: 10, exp: 1999 })), 'xp');
  assert.equal(reason(log({ exp: -1 })), 'xp');
  assert.equal(reason(log({ gold: 2e9 })), 'gold');
  assert.equal(reason(log({ gold: NaN })), 'gold');
  // fractional XP from bonuses and gold past the addGold cap are fine
  assert.equal(a.validateSave(log({ level: 2, exp: 7.5, gold: 1500000 })).ok, true);
  assert.equal(reason(log({ gold: -5 })), 'gold');
  assert.equal(reason(log({ inventory: Array(201).fill('Herb') })), 'inventory');
  assert.equal(reason(log({ inventory: [{ evil: true }] })), 'inventory');
  const bad = log(); bad.log.hero.maxHp = Infinity;
  assert.equal(reason(bad), 'stats');
});

test('limits how fast the same hero can level between uploads', () => {
  const at = Date.UTC(2026, 11, 1);
  const prev = { level: 10, exp: 2000, at };
  // five levels at once are fine
  assert.equal(a.validateSave(log({ level: 15, exp: 10000 }), prev, at + 1000).ok, true);
  assert.equal(a.validateSave(log({ level: 16, exp: 13000 }), prev, at + 1000).reason, 'rate');
  // after ten minutes, fifteen are
  assert.equal(a.validateSave(log({ level: 25, exp: 46000 }), prev, at + 10 * 60000).ok, true);
  // going down (an older save) is always allowed
  assert.equal(a.validateSave(log({ level: 3, exp: 23 }), prev, at + 1).ok, true);
});

test('replays a finished request and refuses a key in use', () => {
  const store = {};
  let t = 1000;
  const idem = a.createIdempotency(store, () => t);
  assert.match(idem.begin('u1', 'short', 'POST /x').error, /8-64/);
  const step = idem.begin('u1', 'key-00001', 'POST /x');
  assert.match(idem.begin('u1', 'key-00001', 'POST /x').conflict, /still being processed/);
  step.finish(200, { ok: true });
  assert.deepEqual(idem.begin('u1', 'key-00001', 'POST /x').replay, { status: 200, body: { ok: true } });
  assert.match(idem.begin('u1', 'key-00001', 'POST /y').conflict, /another request/);
  // keys are per account
  assert.ok(idem.begin('u2', 'key-00001', 'POST /x').finish);
  // server errors and unanswered requests are forgotten, so they can be retried
  idem.begin('u1', 'key-00002', 'POST /x').finish(500, null);
  assert.ok(idem.begin('u1', 'key-00002', 'POST /x').finish);
  idem.begin('u1', 'key-00003', 'POST /x').abandon();
  assert.ok(idem.begin('u1', 'key-00003', 'POST /x').finish);
  // keys expire after a day
  t += 25 * 3600e3;
  assert.ok(idem.begin('u1', 'key-00001', 'POST /x').finish);
});

test('accepts only small plain-data auction items', () => {
  assert.equal(a.sanitizeListingItem({ name: 'Copper Sword', power: 10, mods: [{ stat: 'str', v: 2 }] }).item.name, 'Copper Sword');
  assert.ok(a.sanitizeListingItem('sword').error);
  assert.ok(a.sanitizeListingItem({ power: 3 }).error);
  assert.ok(a.sanitizeListingItem({ name: 'x', blob: 'y'.repeat(3000) }).error);
  assert.ok(a.sanitizeListingItem({ name: 'x', a: { b: { c: { d: 1 } } } }).error);
  assert.ok(a.sanitizeListingItem({ name: 'x', n: NaN }).error);
  assert.ok(a.sanitizeListingItem(JSON.parse('{"name":"x","__proto__":{"admin":true}}')).error);
});
