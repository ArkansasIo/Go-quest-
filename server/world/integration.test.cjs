// The realm server and a world server together: run with `npm run test:server`.
'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const { once } = require('node:events');
const WebSocket = require('ws');
const { createWorldServer } = require('./server.cjs');

const SECRET = 'w'.repeat(48);
let realm, realmUrl, tmp, world, worldUrl;

const freePort = () => new Promise((resolve) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => resolve(port)); }); });
const api = async (method, p, { token, body, headers = {} } = {}) => {
  const res = await fetch(realmUrl + p, { method, headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, json: await res.json().catch(() => undefined) };
};

before(async () => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aelmoor-world-'));
  const port = await freePort();
  realmUrl = `http://127.0.0.1:${port}`;
  realm = spawn(process.execPath, [path.join(__dirname, '..', 'server.cjs')], {
    env: { ...process.env, PORT: String(port), GBQ_DATA: path.join(tmp, 'data'), GBQ_CLIENT_DIR: tmp, GBQ_LOG_QUIET: '1', GBQ_WORLD_SECRET: SECRET },
    stdio: 'ignore',
  });
  for (let i = 0; i < 100; i++) { try { if ((await fetch(realmUrl + '/api/health')).ok) break; } catch (e) { /* starting */ } await new Promise((r) => setTimeout(r, 100)); }
  const wport = await freePort();
  worldUrl = `ws://127.0.0.1:${wport}/ws`;
  world = createWorldServer({ secret: SECRET, worldIds: ['ardenhold-world-01', 'ardenhold-world-02'], realmUrl, publicUrl: worldUrl, serverId: 'test-world', log: { warn() {} } });
  await world.listen(wport, '127.0.0.1');
  await world.heartbeat();
});

after(async () => {
  if (world) await world.close().catch(() => {});
  if (realm && realm.exitCode === null) { const done = once(realm, 'exit'); realm.kill(); await done; }
  fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
});

// connects with a ticket and collects what the world sends
const enter = async (ticket) => {
  const ws = new WebSocket(worldUrl);
  await once(ws, 'open');
  const frames = [];
  ws.on('message', (d) => frames.push(JSON.parse(String(d))));
  ws.send(JSON.stringify({ type: 'join', ticket }));
  for (let i = 0; i < 50 && !frames.length; i++) await new Promise((r) => setTimeout(r, 20));
  return { ws, frames, first: frames[0], messages: () => frames.filter((f) => f.type === 'message').map((f) => ({ from: f.from, ...JSON.parse(f.data) })) };
};
const say = (ws, msg) => ws.send(JSON.stringify({ type: 'broadcast', data: JSON.stringify(msg) }));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

test('lists only the worlds a world server hosts as online', async () => {
  const r = await api('GET', '/api/worlds?realm=ardenhold');
  const byId = Object.fromEntries(r.json.worlds.map((w) => [w.id, w]));
  assert.equal(byId['ardenhold-world-01'].status, 'online');
  assert.equal(byId['ardenhold-world-01'].endpoint, worldUrl);
  assert.equal(byId['ardenhold-world-03'].status, 'offline');
  assert.equal((await api('GET', '/api/health')).json.worldServers, 1);
});

test('refuses heartbeats without the world secret', async () => {
  const r = await api('POST', '/api/internal/world-servers/heartbeat', { headers: { Authorization: 'Bearer nope' }, body: { serverId: 'evil', endpoint: 'ws://x/ws', worlds: [{ id: 'ardenhold-world-03' }] } });
  assert.equal(r.status, 401);
});

test('hands a signed-in player to a world server, once per ticket', async () => {
  const a = (await api('POST', '/api/register', { body: { username: 'walker_a', password: 'correct horse' } })).json.token;
  const b = (await api('POST', '/api/register', { body: { username: 'walker_b', password: 'correct horse' } })).json.token;
  assert.equal((await api('POST', '/api/worlds/join', { body: { realm: 'ardenhold' } })).status, 401);
  assert.equal((await api('POST', '/api/worlds/join', { token: a, body: { realm: 'ardenhold', world: 'ardenhold-world-03' } })).status, 503);

  const ja = (await api('POST', '/api/worlds/join', { token: a, body: { realm: 'ardenhold', world: 'ardenhold-world-01' } })).json;
  assert.equal(ja.endpoint, worldUrl);
  assert.equal(ja.world.id, 'ardenhold-world-01');
  const pa = await enter(ja.ticket);
  assert.equal(pa.first.type, 'ready');
  assert.equal(pa.first.world, 'ardenhold-world-01');
  // the same ticket again is refused
  const replay = await enter(ja.ticket);
  assert.equal(replay.first.type, 'error');
  assert.match(replay.first.error, /already used/);

  const jb = (await api('POST', '/api/worlds/join', { token: b, body: { realm: 'ardenhold', world: 'ardenhold-world-01' } })).json;
  const pb = await enter(jb.ticket);
  say(pa.ws, { t: 'hello', v: 1, profile: { id: 'hero-a', name: 'ALF', level: 3, role: 'tank' } });
  say(pa.ws, { t: 'pos', map: 'brecconary', row: 4, col: 4, dir: 'south' });
  say(pb.ws, { t: 'hello', v: 1, profile: { id: 'hero-b', name: 'BEA', level: 5, role: 'healer' } });
  say(pb.ws, { t: 'pos', map: 'brecconary', row: 4, col: 6, dir: 'west' });
  await wait(700); // a view tick
  assert.ok(pa.messages().some((m) => m.from === 'hero-b' && m.t === 'hello'));
  say(pb.ws, { t: 'chat', text: 'well met' });
  await wait(100);
  assert.ok(pa.messages().some((m) => m.from === 'hero-b' && m.text === 'well met'));

  // the realm counts them through the heartbeat
  await world.heartbeat();
  const w1 = (await api('GET', '/api/worlds?realm=ardenhold')).json.worlds.find((w) => w.id === 'ardenhold-world-01');
  assert.equal(w1.players, 2);

  // leaving: the other side hears bye
  pb.ws.close();
  await wait(150);
  assert.ok(pa.messages().some((m) => m.from === 'hero-b' && m.t === 'bye'));
  pa.ws.close();
});

test('picks the emptiest online world when none is named', async () => {
  const token = (await api('POST', '/api/login', { body: { username: 'walker_a', password: 'correct horse' } })).json.token;
  const r = await api('POST', '/api/worlds/join', { token, body: { realm: 'ardenhold' } });
  assert.equal(r.status, 200);
  assert.ok(['ardenhold-world-01', 'ardenhold-world-02'].includes(r.json.world.id));
});

test('takes a world server\'s worlds offline as soon as it leaves', async () => {
  await world.close();
  world = null;
  const w1 = (await api('GET', '/api/worlds?realm=ardenhold')).json.worlds.find((w) => w.id === 'ardenhold-world-01');
  assert.equal(w1.status, 'offline');
  const token = (await api('POST', '/api/login', { body: { username: 'walker_a', password: 'correct horse' } })).json.token;
  assert.equal((await api('POST', '/api/worlds/join', { token, body: { realm: 'ardenhold' } })).status, 503);
});
