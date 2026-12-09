'use strict';

// HTTP routes of the MySQL backend, against an in-memory repository with the same methods.
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { test } = require('node:test');
const { createApiServer, THROTTLE_LIMIT } = require('./api.cjs');
const { verifyTicket } = require('../world/tickets.cjs');

const memoryRepository = () => {
  const accounts = new Map(); const sessions = new Map(); const claims = new Map(); const scores = new Map(); const hidden = new Set();
  const progress = new Map(); const saves = new Map(); const heroes = new Map();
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
    async changePassword(uid, currentPassword, newPassword) {
      const row = [ ...accounts.values() ].find(item => item.account.id === uid);
      if (!row) throw fail('Account not found.', 404);
      if (row.password !== currentPassword) throw fail('Current password is incorrect.', 401);
      if (typeof newPassword !== 'string' || newPassword.length < 8 || newPassword.length > 72) throw fail('Password: 8-72 characters.', 400);
      row.password = newPassword;
      for (const [token, account] of sessions) if (account.id === uid) sessions.delete(token);
      const token = crypto.randomBytes(32).toString('hex');
      sessions.set(token, row.account);
      return { token };
    },
    async logout(token) { sessions.delete(token); },
    async listSaves(uid) { return [ 0, 1, 2 ].map((slot) => saves.get(`${uid}|${slot}`)?.meta ?? null); },
    async getSave(uid, slot) { return saves.get(`${uid}|${slot}`)?.state; },
    async putSave(uid, slot, state, meta, hero) {
      const saved = Date.now();
      saves.set(`${uid}|${slot}`, { state, meta: { slot, saved, ...meta } });
      if (hero) heroes.set(`${uid}|${hero.id}`, { level: hero.level, exp: hero.exp, at: saved });
      return saved;
    },
    async getHeroProgress(uid, heroId) { return heroes.get(`${uid}|${heroId}`); },
    async listSeasonClaims(uid) { return structuredClone(claims.get(uid) ?? {}); },
    async seasonTransaction(uid, key, fn) {
      const view = { seasonClaims: { [uid]: structuredClone(claims.get(uid) ?? {}) }, seasonProgress: { [key]: {} } };
      if (progress.has(`${key}|${uid}`)) view.seasonProgress[key][uid] = structuredClone(progress.get(`${key}|${uid}`));
      const result = await fn(view);
      claims.set(uid, view.seasonClaims[uid]);
      if (view.seasonProgress[key][uid]) progress.set(`${key}|${uid}`, view.seasonProgress[key][uid]);
      return result;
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
  return async (method, path, { token, body, headers = {} } = {}) => {
    const res = await fetch(base + path, { method, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined });
    return { status: res.status, json: await res.json().catch(() => undefined), headers: res.headers };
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

test('changes a password atomically and revokes previous sessions', async t => {
  const api = await start(t);
  const registered = await api('POST', '/api/register', { body: { username: 'passwordhero', password: 'correct horse' } });
  const oldToken = registered.json.token;
  const changed = await api('POST', '/api/password', { token: oldToken, body: { currentPassword: 'correct horse', newPassword: 'new secure password' } });
  assert.equal(changed.status, 200);
  assert.ok(changed.json.token);
  assert.notEqual(changed.json.token, oldToken);
  assert.equal((await api('GET', '/api/me', { token: oldToken })).status, 401);
  assert.equal((await api('GET', '/api/me', { token: changed.json.token })).status, 200);
  assert.equal((await api('POST', '/api/login', { body: { username: 'passwordhero', password: 'correct horse' } })).status, 401);
  assert.equal((await api('POST', '/api/login', { body: { username: 'passwordhero', password: 'new secure password' } })).status, 200);
  assert.equal((await api('POST', '/api/password', { token: changed.json.token, body: { currentPassword: 'bad password', newPassword: 'another secure password' } })).status, 401);
});

test('serves the season calendar, checks claims against progress, ranks server scores and hides on request', async t => {
  const api = await start(t);
  const cal = await api('GET', '/api/season');
  assert.equal(cal.status, 200);
  assert.equal(cal.json.week.objectives.length, 3);
  const { json: { token } } = await api('POST', '/api/register', { body: { username: 'seasoned', password: 'correct horse' } });
  const objective = cal.json.week.objectives[0];
  assert.equal((await api('POST', '/api/season/claim', { body: { kind: 'weekly', id: objective } })).status, 401);
  // no progress yet: refused, with what is missing
  const early = await api('POST', '/api/season/claim', { token, body: { kind: 'weekly', id: objective } });
  assert.equal(early.status, 409);
  assert.equal(early.json.needs.have, 0);
  const progress = { key: cal.json.season.key, progress: { kills: 80, eliteKills: 5, worldBosses: 1, crafts: 5, dungeons: 1, trials: 1, keystones: 1, raids: 1 }, weekKey: cal.json.week.key, weekBaseline: {} };
  const first = await api('POST', '/api/season/claim', { token, body: { kind: 'weekly', id: objective, progress } });
  assert.equal(first.status, 200);
  assert.equal(first.json.duplicate, false);
  assert.equal((await api('POST', '/api/season/claim', { token, body: { kind: 'weekly', id: objective } })).json.duplicate, true);
  assert.equal((await api('POST', '/api/season/claim', { token, body: { kind: 'weekly', id: 'w_nope' } })).status, 400);
  // scores come from the server's records; impossible counters are capped
  const sent = await api('PUT', '/api/season/scores', { token, body: { scores: { renown: 99999 }, progress: { progress: { worldBosses: 1e9 } } } });
  assert.equal(sent.status, 200);
  assert.equal(sent.json.scores.renown, 15);
  assert.ok(sent.json.clamped.includes('worldBosses'));
  assert.equal((await api('PUT', '/api/season/scores', { token, body: {} })).status, 429);
  const board = await api('GET', '/api/season/rankings?category=renown', { token });
  assert.deepEqual(board.json.you, { rank: 1, score: 15 });
  assert.ok((await api('GET', '/api/season/progress', { token })).json.progress.worldBosses < 1e9);
  const hist = await api('GET', '/api/season/history', { token });
  assert.deepEqual(hist.json.claims.map((c) => [ c.kind, c.id ]), [ [ 'weekly', objective ] ]);
  assert.equal((await api('POST', '/api/season/privacy', { token, body: { hidden: true } })).json.hidden, true);
  assert.equal((await api('GET', '/api/season/rankings?category=renown', { token })).json.you, undefined);
});

test('checks cloud saves against the game rules and reads the slot list from the save', async t => {
  const api = await start(t);
  const { json: { token } } = await api('POST', '/api/register', { body: { username: 'saver', password: 'correct horse' } });
  const log = (level, exp) => ({ id: 'hero-1', hero: { name: 'Erdrick', level, exp }, party: { gold: 120, inventory: [] }, ext: { job: 'warrior' } });
  assert.equal((await api('PUT', '/api/saves/0', { token, body: { state: { name: 'X' } } })).status, 400);
  const xp = await api('PUT', '/api/saves/0', { token, body: { state: { name: 'Fake', lvl: 720, log: log(30, 10) } } });
  assert.equal(xp.status, 422);
  assert.equal(xp.json.reason, 'xp');
  assert.equal((await api('PUT', '/api/saves/0', { token, body: { state: { name: 'Fake', lvl: 720, log: log(5, 110) } } })).status, 200);
  const slots = (await api('GET', '/api/saves', { token })).json.slots;
  assert.deepEqual([ slots[0].name, slots[0].lvl, slots[0].cls ], [ 'Erdrick', 5, 'WARRIOR' ]);
  // the same hero cannot jump 25 levels at once
  assert.equal((await api('PUT', '/api/saves/0', { token, body: { state: { log: log(30, 65535) } } })).json.reason, 'rate');
  assert.equal((await api('GET', '/api/saves/0', { token })).json.state.log.hero.level, 5);
});

test('allows the Idempotency-Key header from game origins', async t => {
  const app = createApiServer({ repository: memoryRepository(), clientDir: __dirname });
  const address = await app.listen(0, '127.0.0.1');
  t.after(() => app.close());
  const res = await fetch(`http://127.0.0.1:${address.port}/api/season/claim`, {
    method: 'OPTIONS', headers: { Origin: 'http://localhost:5173', 'Access-Control-Request-Headers': 'idempotency-key' },
  });
  assert.equal(res.status, 204);
  assert.match(res.headers.get('access-control-allow-headers'), /Idempotency-Key/);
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


test('registers live world servers and issues authenticated one-use world tickets', async t => {
  const secret = 'aelmoor-world-secret-for-tests-123456';
  const api = await start(t, { worldSecret: secret, worldSettings: { worldCount: 2, worldPlayerCapacity: 10 } });
  const registered = await api('POST', '/api/register', { body: { username: 'worldhero', password: 'correct horse' } });
  assert.equal(registered.status, 201);
  const token = registered.json.token;

  const denied = await api('POST', '/api/internal/world-servers/heartbeat', {
    headers: { Authorization: 'Bearer invalid-secret' },
    body: { serverId: 'test-world', endpoint: 'wss://world.example.com/ws', worlds: [{ id: 'local-world-01', players: 0, maxPlayers: 10 }] },
  });
  assert.equal(denied.status, 401);

  const heartbeat = await api('POST', '/api/internal/world-servers/heartbeat', {
    headers: { Authorization: `Bearer ${secret}` },
    body: { serverId: 'test-world', endpoint: 'wss://world.example.com/ws', worlds: [{ id: 'local-world-01', players: 3, maxPlayers: 10 }] },
  });
  assert.equal(heartbeat.status, 200);
  assert.deepEqual(heartbeat.json.worlds, [{ id: 'local-world-01', name: 'LOCAL REALM 1' }]);

  const health = await api('GET', '/api/health');
  assert.equal(health.json.worldServers, 1);
  const directory = await api('GET', '/api/worlds?realm=local');
  const first = directory.json.worlds.find(world => world.id === 'local-world-01');
  const second = directory.json.worlds.find(world => world.id === 'local-world-02');
  assert.equal(first.status, 'online');
  assert.equal(first.players, 3);
  assert.equal(first.endpoint, 'wss://world.example.com/ws');
  assert.equal(second.status, 'offline');

  assert.equal((await api('POST', '/api/worlds/join', { body: { realm: 'local' } })).status, 401);
  const joined = await api('POST', '/api/worlds/join', { token, body: { realm: 'local', world: 'local-world-01' } });
  assert.equal(joined.status, 200);
  assert.equal(joined.json.endpoint, 'wss://world.example.com/ws');
  assert.equal(joined.json.world.players, 3);
  const verified = verifyTicket(secret, joined.json.ticket);
  assert.equal(verified.ok, true);
  assert.equal(verified.payload.uid, registered.json.account.id);
  assert.equal(verified.payload.worldId, 'local-world-01');

  const left = await api('POST', '/api/internal/world-servers/heartbeat', {
    headers: { Authorization: `Bearer ${secret}` },
    body: { serverId: 'test-world', leaving: true },
  });
  assert.equal(left.status, 200);
  assert.equal((await api('GET', '/api/health')).json.worldServers, 0);
  assert.equal((await api('POST', '/api/worlds/join', { token, body: { realm: 'local' } })).status, 503);
});
