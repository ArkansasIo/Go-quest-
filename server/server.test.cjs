// Tests for the realm server: run with `npm run test:server`.
// Each run starts the real server on a free port with a throwaway data folder and client folder.
'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');

let proc, base, tmp;

const freePort = () => new Promise((resolve, reject) => {
  const srv = net.createServer();
  srv.listen(0, '127.0.0.1', () => { const { port } = srv.address(); srv.close(() => resolve(port)); });
  srv.on('error', reject);
});

const api = async (method, p, { token, body } = {}) => {
  const res = await fetch(base + p, {
    method,
    headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json; try { json = JSON.parse(text); } catch (e) { json = undefined; }
  return { status: res.status, json, text, type: res.headers.get('content-type') };
};

before(async () => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aelmoor-realm-'));
  const client = path.join(tmp, 'client');
  fs.mkdirSync(path.join(client, 'assets'), { recursive: true });
  fs.writeFileSync(path.join(client, 'index.html'), '<!DOCTYPE html><title>test client</title>');
  fs.writeFileSync(path.join(client, 'assets', 'game.js'), 'console.log(1)');
  fs.writeFileSync(path.join(tmp, 'secret.txt'), 'outside the client folder');
  const port = await freePort();
  base = `http://127.0.0.1:${port}`;
  proc = spawn(process.execPath, [ path.join(__dirname, 'server.cjs') ], {
    env: { ...process.env, PORT: String(port), HOST: '127.0.0.1', GBQ_DATA: path.join(tmp, 'data'), GBQ_CLIENT_DIR: client, GBQ_LOG_QUIET: '1' },
    stdio: 'ignore',
  });
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch(base + '/api/health')).ok) return; } catch (e) { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('realm server did not start');
});

after(async () => {
  // The server saves its data and logs when it shuts down, so wait for it to exit before
  // removing the folder; otherwise a late write races the delete (ENOTEMPTY).
  if (proc && proc.exitCode === null && proc.signalCode === null) {
    const exited = new Promise((resolve) => proc.once('exit', resolve));
    proc.kill();
    await Promise.race([ exited, new Promise((r) => setTimeout(r, 5000)) ]);
  }
  fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
});

test('reports health for this game', async () => {
  const r = await api('GET', '/api/health');
  assert.equal(r.status, 200);
  assert.equal(r.json.ok, true);
  assert.equal(r.json.game, 'LANTERNS OF AELMOOR');
});

test('publishes 100 worlds per realm with a 100-player default cap', async () => {
  const r = await api('GET', '/api/worlds?realm=ardenhold');
  assert.equal(r.status, 200);
  assert.equal(r.json.worldCount, 100);
  assert.equal(r.json.maxPlayersPerWorld, 100);
  assert.equal(r.json.worlds.length, 100);
  assert.equal(r.json.worlds[0].id, 'ardenhold-world-01');
  assert.equal(r.json.worlds[99].id, 'ardenhold-world-100');
  assert.equal(r.json.worlds[0].players, 0);
  assert.equal(r.json.worlds[0].status, 'online');
  assert.equal((await api('GET', '/api/worlds?realm=not-a-realm')).status, 400);
});

test('publishes four regions and eleven data centers for each realm', async () => {
  const r = await api('GET', '/api/regions?realm=ardenhold');
  assert.equal(r.status, 200);
  assert.equal(r.json.regions.length, 4);
  assert.equal(r.json.dataCenterCount, 11);
  assert.equal(r.json.totalWorlds, 100);
  assert.equal(r.json.activeRegionId, 'north-america');
  assert.deepEqual(r.json.regions.map(region => region.worldCount), [38, 19, 38, 5]);
  assert.equal(r.json.regions[0].status, 'online');
  assert.equal(r.json.regions[1].status, 'unconfigured');
  assert.equal((await api('GET', '/api/regions?realm=unknown')).status, 400);
});

test('filters the realm world directory by region and includes data center placement', async () => {
  const na = await api('GET', '/api/worlds?realm=ardenhold&region=north-america');
  assert.equal(na.status, 200);
  assert.equal(na.json.worlds.length, 38);
  assert.equal(na.json.worlds[0].dataCenterId, 'na-east');
  assert.equal(na.json.worlds[29].dataCenterId, 'na-canada');
  const eu = await api('GET', '/api/worlds?realm=ardenhold&region=europe');
  assert.equal(eu.json.worlds.length, 19);
  assert.equal(eu.json.worlds[0].id, 'ardenhold-world-39');
  assert.equal((await api('GET', '/api/worlds?realm=ardenhold&region=invalid')).status, 400);
});

test('publishes realm capacity and available realm slots', async () => {
  const r = await api('GET', '/api/realms');
  assert.equal(r.status, 200);
  assert.equal(r.json.realms.length, 9);
  assert.equal(r.json.maxRealms, 100);
  assert.equal(r.json.availableRealmSlots, 91);
  assert.equal(r.json.realms[0].totalCapacity, 10000);
  assert.equal(r.json.realms[0].status, 'online');
});

test('automatically selects an available world across the realm directory', async () => {
  const r = await api('GET', '/api/matchmaking?realm=ardenhold&region=north-america');
  assert.equal(r.status, 200);
  assert.equal(r.json.status, 'available');
  assert.equal(r.json.selected.realmId, 'ardenhold');
  assert.equal(r.json.selected.regionId, 'north-america');
  assert.equal(r.json.selected.players, 0);
  assert.equal(r.json.selected.maxPlayers, 100);
  assert.equal((await api('GET', '/api/matchmaking?region=invalid')).status, 400);
  assert.equal((await api('GET', '/api/matchmaking?realm=missing')).status, 400);
});

test('serves the built client and its assets', async () => {
  const page = await api('GET', '/');
  assert.equal(page.status, 200);
  assert.match(page.type, /text\/html/);
  assert.match(page.text, /test client/);
  const js = await api('GET', '/assets/game.js');
  assert.equal(js.status, 200);
  assert.match(js.type, /javascript/);
});

test('never serves files outside the client folder', async () => {
  for (const p of [ '/../secret.txt', '/%2e%2e/secret.txt', '/assets/..%2f..%2fsecret.txt' ]) {
    const r = await api('GET', p);
    assert.equal(r.status, 404, p);
    assert.doesNotMatch(r.text, /outside the client folder/, p);
  }
});

test('has no store routes', async () => {
  const { json } = await api('POST', '/api/register', { body: { username: 'shopper', password: 'correct horse' } });
  assert.equal((await api('GET', '/api/store/catalog', { token: json.token })).status, 404);
  assert.equal((await api('POST', '/api/store/checkout', { token: json.token, body: {} })).status, 404);
});

test('registers, logs in, and keeps cloud saves per account', async () => {
  const reg = await api('POST', '/api/register', { body: { username: 'lantern_one', password: 'correct horse' } });
  assert.equal(reg.status, 201);
  const token = reg.json.token;
  assert.match(token, /^[0-9a-f]{64}$/);

  assert.equal((await api('POST', '/api/register', { body: { username: 'LANTERN_ONE', password: 'another pass' } })).status, 409);
  assert.equal((await api('POST', '/api/login', { body: { username: 'lantern_one', password: 'wrong pass' } })).status, 401);
  const login = await api('POST', '/api/login', { body: { username: 'lantern_one', password: 'correct horse' } });
  assert.equal(login.status, 200);

  assert.equal((await api('GET', '/api/saves')).status, 401);
  const empty = await api('GET', '/api/saves', { token });
  assert.deepEqual(empty.json.slots, [ null, null, null ]);

  assert.equal((await api('PUT', '/api/saves/0', { token, body: { state: { nothing: true } } })).status, 400);
  const state = { name: 'Erdrick', lvl: 7, cls: 'WARRIOR', log: { hero: { name: 'Erdrick', level: 7 } } };
  assert.equal((await api('PUT', '/api/saves/0', { token, body: { state } })).status, 200);
  const list = await api('GET', '/api/saves', { token });
  assert.equal(list.json.slots[0].name, 'Erdrick');
  assert.equal(list.json.slots[0].lvl, 7);
  const got = await api('GET', '/api/saves/0', { token: login.json.token });
  assert.deepEqual(got.json.state, state);

  const other = await api('POST', '/api/register', { body: { username: 'lantern_two', password: 'correct horse' } });
  assert.equal((await api('GET', '/api/saves/0', { token: other.json.token })).status, 404);

  assert.equal((await api('POST', '/api/logout', { token })).status, 200);
  assert.equal((await api('GET', '/api/me', { token })).status, 401);
});

test('publishes the loot tables', async () => {
  const r = await api('GET', '/api/loot/tables');
  assert.equal(r.status, 200);
  for (const id of [ 'dungeonMob', 'raidMob', 'elite', 'dungeonBoss', 'raidBoss', 'raidFinal', 'worldBoss', 'archBoss' ]) {
    assert.ok(r.json.sources[id], id);
    const odds = Object.values(r.json.sources[id].odds).reduce((a, b) => a + b, 0);
    assert.ok(Math.abs(odds - 1) < 0.01, `${id} odds add up to 1`);
  }
  assert.deepEqual(r.json.sources.raidFinal.guaranteed, [ 'gear', 'gear', 'gold', 'rune' ]);
});

test('rolls loot on the server for signed-in players only', async () => {
  assert.equal((await api('POST', '/api/loot/roll', { body: { source: 'raidFinal', level: 20 } })).status, 401);
  const { json } = await api('POST', '/api/register', { body: { username: 'looter', password: 'correct horse' } });
  const token = json.token;
  assert.equal((await api('POST', '/api/loot/roll', { token, body: { source: 'nope', level: 20 } })).status, 400);
  assert.equal((await api('POST', '/api/loot/roll', { token, body: { source: 'raidFinal', level: 0 } })).status, 400);
  const r = await api('POST', '/api/loot/roll', { token, body: { source: 'raidFinal', level: 20, partySize: 10 } });
  assert.equal(r.status, 200);
  assert.ok(r.json.drops.filter((d) => d.kind === 'gear').length >= 2);
  assert.equal(r.json.drops.filter((d) => d.kind === 'gold').length, 1);
  for (const d of r.json.drops) {
    if (d.kind === 'gear') assert.ok(d.rarity >= 1 && d.rarity <= 9 && typeof d.key === 'string');
    if (d.kind === 'rune' || d.kind === 'gem') assert.match(d.id, /^[a-z]+_t[1-9]$/);
  }
});

test('serves the season calendar and keeps season claims and rankings per account', async () => {
  const cal = await api('GET', '/api/season');
  assert.equal(cal.status, 200);
  assert.match(cal.json.week.key, /^\d{4}-W\d{2}$/);
  assert.equal(cal.json.week.objectives.length, 3);
  const reg = await api('POST', '/api/register', { body: { username: 'season_one', password: 'correct horse' } });
  const token = reg.json.token;
  assert.equal((await api('POST', '/api/season/claim', { body: { kind: 'weekly', id: cal.json.week.objectives[0] } })).status, 401);
  const first = await api('POST', '/api/season/claim', { token, body: { kind: 'weekly', id: cal.json.week.objectives[0] } });
  assert.equal(first.status, 200);
  assert.equal(first.json.duplicate, false);
  const again = await api('POST', '/api/season/claim', { token, body: { kind: 'weekly', id: cal.json.week.objectives[0] } });
  assert.equal(again.json.duplicate, true);
  assert.equal((await api('POST', '/api/season/claim', { token, body: { kind: 'weekly', id: 'w_nope' } })).status, 400);
  assert.equal((await api('PUT', '/api/season/scores', { token, body: { scores: { renown: 321 } } })).status, 200);
  assert.equal((await api('PUT', '/api/season/scores', { token, body: { scores: { renown: 999 } } })).status, 429);
  const board = await api('GET', '/api/season/rankings?category=renown', { token });
  assert.equal(board.json.you.score, 321);
  assert.equal((await api('POST', '/api/season/privacy', { token, body: { hidden: true } })).json.hidden, true);
  assert.equal((await api('GET', '/api/season/rankings?category=renown', { token })).json.you, undefined);
});


// Opens a live stream and collects its events until closed.
const openStream = async (token, query) => {
  const ctrl = new AbortController();
  const res = await fetch(`${base}/api/stream?${query}`, { headers: { Authorization: `Bearer ${token}` }, signal: ctrl.signal });
  assert.equal(res.status, 200);
  const events = [];
  let buffer = '';
  let peer;
  const reader = res.body.getReader();
  const ready = new Promise((resolve) => {
    (async () => {
      try {
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += Buffer.from(value).toString();
          let i;
          while ((i = buffer.indexOf('\n\n')) >= 0) {
            const block = buffer.slice(0, i); buffer = buffer.slice(i + 2);
            const ev = /^event: (.*)$/m.exec(block); const data = /^data: (.*)$/m.exec(block);
            if (!ev || !data) continue;
            const parsed = JSON.parse(data[1]);
            if (ev[1] === 'hello') { peer = parsed.peer; resolve(); }
            events.push({ event: ev[1], data: parsed });
          }
        }
      } catch (e) { /* aborted */ }
    })();
  });
  await ready;
  return { peer, events, close: () => ctrl.abort(), chats: () => events.filter((e) => e.event === 'msg' && e.data.topic === 'chat').map((e) => e.data.data) };
};

const account = async (name) => (await api('POST', '/api/register', { body: { username: name, password: 'correct horse' } })).json.token;

test('keeps live chat inside its realm and world', async () => {
  const [ a, same, otherWorld, otherRealm ] = await Promise.all([ account('chat_a'), account('chat_same'), account('chat_world'), account('chat_realm') ]);
  const sa = await openStream(a, 'realm=ardenhold&world=ardenhold-world-01');
  const ss = await openStream(same, 'realm=ardenhold&world=ardenhold-world-01');
  const sw = await openStream(otherWorld, 'realm=ardenhold&world=ardenhold-world-02');
  const sr = await openStream(otherRealm, 'realm=ironreach&world=ironreach-world-01');
  try {
    const emit = (channel, extra = {}) => api('POST', '/api/emit', { token: a, body: { peer: sa.peer, topic: 'chat', data: { channel, text: `hello ${channel}`, ...extra } } });
    assert.equal((await emit('trade')).status, 200);
    // whispers never cross realms
    assert.equal((await emit('whisper', { to: sr.peer })).status, 404);
    assert.equal((await emit('whisper', { to: sw.peer })).status, 200);
    await new Promise((r) => setTimeout(r, 300));
    assert.deepEqual(ss.chats().map((c) => c.channel), [ 'trade' ]);
    assert.deepEqual(sw.chats().map((c) => c.channel), [ 'whisper' ]);
    assert.deepEqual(sr.chats(), []);
  } finally {
    [ sa, ss, sw, sr ].forEach((s) => s.close());
  }
});
