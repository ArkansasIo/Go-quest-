'use strict';

// HTTP routes of the MySQL backend, against an in-memory repository with the same methods.
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { test } = require('node:test');
const { createApiServer, THROTTLE_LIMIT } = require('./api.cjs');

const memoryRepository = () => {
  const accounts = new Map(); const sessions = new Map(); const claims = new Map(); const scores = new Map(); const hidden = new Set();
  const fail = (message, status) => Object.assign(new Error(message), { status });
  return {
    async countAccounts() { return accounts.size; },
    async register(username, password) {
      if (!/^[A-Za-z0-9_]{3,16}$/.test(username || '')) throw fail('Username: 3-16 letters, digits or _.', 400);
      if (typeof password !== 'string' || password.length < 8) throw fail('Password: 8-72 characters.', 400);
      if (accounts.has(username.toLowerCase())) throw fail('That name is already taken.', 409);
      const account = { id: crypto.randomUUID(), name: username, created: Date.now() };
      accounts.set(username.toLowerCase(), { account, password });
      const token = crypto.randomBytes(32).toString('hex');
      sessions.set(token, account);
      return { account, token };
    },
    async login(username, password) {
      const row = accounts.get(String(username || '').toLowerCase());
      if (!row || row.password !== password) throw fail('Username or password is incorrect.', 401);
      const token = crypto.randomBytes(32).toString('hex');
      sessions.set(token, row.account);
      return { account: row.account, token };
    },
    async resolveSession(token) { return sessions.has(token) ? { token, account: sessions.get(token) } : undefined; },
    async logout(token) { sessions.delete(token); },
    async listSaves() { return [ null, null, null ]; },
    async claimSeason(uid, key, at) {
      const k = `${uid}|${key}`;
      if (claims.has(k)) return { duplicate: true, claimedAt: claims.get(k) };
      claims.set(k, at);
      return { duplicate: false, claimedAt: at };
    },
    async listSeasonScores(key) { return Object.fromEntries([ ...scores ].filter(([ k ]) => k.startsWith(`${key}|`)).map(([ k, v ]) => [ k.split('|')[1], structuredClone(v) ])); },
    async putSeasonScore(key, uid, entry) { scores.set(`${key}|${uid}`, structuredClone(entry)); },
    async listSeasonHidden() { return Object.fromEntries([ ...hidden ].map((id) => [ id, true ])); },
    async setSeasonHidden(uid, h) { if (h) hidden.add(uid); else hidden.delete(uid); return h; },
  };
};

const start = async (t, options = {}) => {
  const app = createApiServer({ repository: memoryRepository(), clientDir: __dirname, ...options });
  const address = await app.listen(0, '127.0.0.1');
  t.after(() => app.close());
  const base = `http://127.0.0.1:${address.port}`;
  return async (method, path, { token, body } = {}) => {
    const res = await fetch(base + path, { method, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
    return { status: res.status, json: await res.json().catch(() => undefined) };
  };
};

test('locks out a name after too many wrong passwords, like the Node realm server', async t => {
  const api = await start(t);
  assert.equal((await api('POST', '/api/register', { body: { username: 'lantern', password: 'correct horse' } })).status, 201);
  for (let i = 0; i < THROTTLE_LIMIT; i++) {
    assert.equal((await api('POST', '/api/login', { body: { username: 'lantern', password: 'wrong password' } })).status, 401);
  }
  const locked = await api('POST', '/api/login', { body: { username: 'lantern', password: 'correct horse' } });
  assert.equal(locked.status, 429);
});

test('a good login clears the name\'s failures', async t => {
  const api = await start(t);
  await api('POST', '/api/register', { body: { username: 'lantern', password: 'correct horse' } });
  for (let i = 0; i < THROTTLE_LIMIT - 1; i++) await api('POST', '/api/login', { body: { username: 'lantern', password: 'nope nope' } });
  assert.equal((await api('POST', '/api/login', { body: { username: 'lantern', password: 'correct horse' } })).status, 200);
});

test('limits registrations from one address', async t => {
  const api = await start(t);
  for (let i = 0; i < THROTTLE_LIMIT; i++) await api('POST', '/api/register', { body: { username: `hero_${i}`, password: 'correct horse' } });
  assert.equal((await api('POST', '/api/register', { body: { username: 'one_more', password: 'correct horse' } })).status, 429);
});

test('serves the season calendar, claims once, ranks scores and hides on request', async t => {
  const api = await start(t);
  const cal = await api('GET', '/api/season');
  assert.equal(cal.status, 200);
  assert.equal(cal.json.week.objectives.length, 3);
  const { json: { token } } = await api('POST', '/api/register', { body: { username: 'seasoned', password: 'correct horse' } });
  assert.equal((await api('POST', '/api/season/claim', { body: { kind: 'weekly', id: cal.json.week.objectives[0] } })).status, 401);
  const first = await api('POST', '/api/season/claim', { token, body: { kind: 'weekly', id: cal.json.week.objectives[0] } });
  assert.equal(first.json.duplicate, false);
  assert.equal((await api('POST', '/api/season/claim', { token, body: { kind: 'weekly', id: cal.json.week.objectives[0] } })).json.duplicate, true);
  assert.equal((await api('POST', '/api/season/claim', { token, body: { kind: 'weekly', id: 'w_nope' } })).status, 400);
  assert.equal((await api('PUT', '/api/season/scores', { token, body: { scores: { renown: 321 } } })).status, 200);
  assert.equal((await api('PUT', '/api/season/scores', { token, body: { scores: { renown: 999 } } })).status, 429);
  const board = await api('GET', '/api/season/rankings?category=renown', { token });
  assert.deepEqual(board.json.you, { rank: 1, score: 321 });
  assert.equal((await api('POST', '/api/season/privacy', { token, body: { hidden: true } })).json.hidden, true);
  assert.equal((await api('GET', '/api/season/rankings?category=renown', { token })).json.you, undefined);
});

test('lists regions and worlds and picks a world for matchmaking', async t => {
  const api = await start(t);
  const regions = await api('GET', '/api/regions?realm=local');
  assert.equal(regions.status, 200);
  assert.equal(regions.json.activeRegionId, 'north-america');
  assert.equal((await api('GET', '/api/regions?realm=nope')).status, 400);
  const worlds = await api('GET', '/api/worlds?realm=local&region=north-america');
  assert.ok(worlds.json.worlds.length > 0);
  assert.ok(worlds.json.worlds.every((w) => w.regionId === 'north-america'));
  const match = await api('GET', '/api/matchmaking?realm=local');
  assert.equal(match.json.status, 'available');
  assert.equal(match.json.selected.regionId, 'north-america');
});
