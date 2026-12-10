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

const api = async (method, p, { token, body, headers = {} } = {}) => {
  const res = await fetch(base + p, {
    method,
    headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json; try { json = JSON.parse(text); } catch (e) { json = undefined; }
  return { status: res.status, json, text, type: res.headers.get('content-type'), replayed: res.headers.get('idempotent-replayed') === 'true' };
};

// a cloud save that follows the game's rules (server/authority.cjs)
const heroLog = ({ id = 'hero-erdrick', level = 1, exp = 0, gold = 120, job = 'WARRIOR' } = {}) => ({
  id, version: 1, hero: { name: 'Erdrick', level, exp, hp: 15, maxHp: 15, mp: 0, maxMp: 0, strength: 4, agility: 4 },
  party: { gold, inventory: [ 'Herb' ] }, ext: { job },
});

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
    env: { ...process.env, PORT: String(port), HOST: '127.0.0.1', GBQ_DATA: path.join(tmp, 'data'), GBQ_CLIENT_DIR: client, GBQ_LOG_QUIET: '1', GBQ_TRUST_PROXY: '1' },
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

test('concurrent registrations of one name create exactly one account', async () => {
  const attempt = (password) => api('POST', '/api/register', { headers: { 'X-Forwarded-For': '203.0.113.9' }, body: { username: 'racer_one', password } });
  const results = await Promise.all([ attempt('correct horse'), attempt('another pass1'), attempt('third password') ]);
  assert.deepEqual(results.map((r) => r.status).sort(), [ 201, 409, 409 ]);
  const winner = results.find((r) => r.status === 201);
  const pw = winner === results[0] ? 'correct horse' : winner === results[1] ? 'another pass1' : 'third password';
  assert.equal((await api('POST', '/api/login', { body: { username: 'racer_one', password: pw } })).status, 200);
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
  const state = { name: 'Erdrick', lvl: 7, cls: 'WARRIOR', log: heroLog({ level: 7, exp: 450 }) };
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

test('changes an online account password and revokes all previous sessions', async () => {
  const registered = await api('POST', '/api/register', { body: { username: 'password_one', password: 'correct horse' } });
  const oldToken = registered.json.token;
  const changed = await api('POST', '/api/password', { token: oldToken, body: { currentPassword: 'correct horse', newPassword: 'new secure password' } });
  assert.equal(changed.status, 200);
  assert.match(changed.json.token, /^[0-9a-f]{64}$/);
  assert.notEqual(changed.json.token, oldToken);
  assert.equal((await api('GET', '/api/me', { token: oldToken })).status, 401);
  assert.equal((await api('GET', '/api/me', { token: changed.json.token })).status, 200);
  assert.equal((await api('POST', '/api/login', { body: { username: 'password_one', password: 'correct horse' } })).status, 401);
  assert.equal((await api('POST', '/api/login', { body: { username: 'password_one', password: 'new secure password' } })).status, 200);
  assert.equal((await api('POST', '/api/password', { token: changed.json.token, body: { currentPassword: 'incorrect password', newPassword: 'another secure password' } })).status, 401);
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

test('serves the season calendar and keeps verified season claims and rankings per account', async () => {
  const cal = await api('GET', '/api/season');
  assert.equal(cal.status, 200);
  assert.match(cal.json.week.key, /^\d{4}-W\d{2}$/);
  assert.equal(cal.json.week.objectives.length, 3);
  const reg = await api('POST', '/api/register', { body: { username: 'season_one', password: 'correct horse' } });
  const token = reg.json.token;
  const objective = cal.json.week.objectives[0];
  assert.equal((await api('POST', '/api/season/claim', { body: { kind: 'weekly', id: objective } })).status, 401);

  // nothing done yet: the server has no progress for this account, so the claim is refused
  const early = await api('POST', '/api/season/claim', { token, body: { kind: 'weekly', id: objective } });
  assert.equal(early.status, 409);
  assert.equal(early.json.needs.have, 0);

  // a modest progress report covers every weekly objective's target
  const progress = { key: cal.json.season.key, progress: { kills: 80, eliteKills: 5, worldBosses: 1, crafts: 5, dungeons: 1, trials: 1, keystones: 1, raids: 1 }, weekKey: cal.json.week.key, weekBaseline: {} };
  const first = await api('POST', '/api/season/claim', { token, body: { kind: 'weekly', id: objective, progress } });
  assert.equal(first.status, 200);
  assert.equal(first.json.duplicate, false);
  assert.deepEqual(first.json.reward, { currency: 5, renown: 15 });
  const again = await api('POST', '/api/season/claim', { token, body: { kind: 'weekly', id: objective } });
  assert.equal(again.json.duplicate, true);
  assert.equal((await api('POST', '/api/season/claim', { token, body: { kind: 'weekly', id: 'w_nope' } })).status, 400);

  // impossible counters are capped, not believed
  const huge = await api('PUT', '/api/season/scores', { token, body: { scores: { renown: 99999 }, progress: { progress: { worldBosses: 1e9 } } } });
  assert.equal(huge.status, 200);
  assert.ok(huge.json.clamped.includes('worldBosses'));
  assert.equal(huge.json.scores.renown, 15, 'renown comes from the claims the server recorded');
  assert.equal((await api('PUT', '/api/season/scores', { token, body: {} })).status, 429);
  const board = await api('GET', '/api/season/rankings?category=renown', { token });
  assert.equal(board.json.you.score, 15);
  const mine = await api('GET', '/api/season/progress', { token });
  assert.ok(mine.json.progress.worldBosses < 1e9);
  const hist = await api('GET', '/api/season/history', { token });
  assert.equal(hist.json.claims.length, 1);
  assert.equal(hist.json.claims[0].kind, 'weekly');
  assert.equal(hist.json.claims[0].id, objective);
  assert.equal((await api('POST', '/api/season/privacy', { token, body: { hidden: true } })).json.hidden, true);
  assert.equal((await api('GET', '/api/season/rankings?category=renown', { token })).json.you, undefined);
});

test('refuses cloud saves that break the game rules and reads the slot list from the save', async () => {
  // the realm throttles registrations per address, so these tests reuse accounts made earlier
  const token = (await api('POST', '/api/login', { body: { username: 'looter', password: 'correct horse' } })).json.token;
  const put = (log, extra = {}) => api('PUT', '/api/saves/1', { token, body: { state: { name: 'Fake', lvl: 720, cls: 'GOD', ...extra, log } } });

  const xp = await put(heroLog({ level: 30, exp: 10 }));
  assert.equal(xp.status, 422);
  assert.equal(xp.json.reason, 'xp');
  assert.equal((await put(heroLog({ gold: 5e9 }))).json.reason, 'gold');
  assert.equal((await put({ ...heroLog(), party: { gold: 1, inventory: Array(500).fill('Herb') } })).json.reason, 'inventory');
  assert.equal((await put({ ...heroLog(), id: undefined })).status, 400);

  // the summary fields are ignored: the slot shows what the save holds
  assert.equal((await put(heroLog({ id: 'hero-rk', level: 5, exp: 110 }))).status, 200);
  const slots = (await api('GET', '/api/saves', { token })).json.slots;
  assert.deepEqual([ slots[1].name, slots[1].lvl, slots[1].cls ], [ 'Erdrick', 5, 'WARRIOR' ]);

  // the same hero cannot jump 25 levels a moment after its last upload
  const jump = await put(heroLog({ id: 'hero-rk', level: 30, exp: 65535 }));
  assert.equal(jump.status, 422);
  assert.equal(jump.json.reason, 'rate');
  assert.equal((await put(heroLog({ id: 'hero-rk', level: 9, exp: 1300 }))).status, 200);
  // going back to an older save of the hero is fine
  assert.equal((await put(heroLog({ id: 'hero-rk', level: 6, exp: 220 }))).status, 200);

  // the leaderboard cannot show a level above the best checked cloud save
  assert.equal((await api('PUT', '/api/hero', { token, body: { name: 'Erdrick', lvl: 700 } })).status, 200);
  const heroes = (await api('GET', '/api/heroes', { token })).json.heroes;
  assert.equal(heroes.find((h) => h.account === 'looter').lvl, 6);
});

test('makes market and season writes replay-safe with Idempotency-Key and records them in the ledger', async () => {
  const seller = (await api('POST', '/api/login', { body: { username: 'lantern_two', password: 'correct horse' } })).json.token;
  const buyer = (await api('POST', '/api/login', { body: { username: 'season_one', password: 'correct horse' } })).json.token;
  const key = (k) => ({ 'Idempotency-Key': k });

  // listing: the seller name comes from the account, and bad items are refused
  assert.equal((await api('POST', '/api/market', { token: seller, body: { item: { name: 'x'.repeat(41) }, price: 10 } })).status, 400);
  assert.equal((await api('POST', '/api/market', { token: seller, body: { item: { name: 'Blade', deep: { a: { b: { c: 1 } } } }, price: 10 } })).status, 400);
  assert.equal((await api('POST', '/api/market', { token: seller, body: { stack: { id: '<script>' }, price: 10 } })).status, 400);
  const listed = await api('POST', '/api/market', { token: seller, headers: key('list-0001'), body: { item: { name: 'Copper Sword' }, price: 100, sellerName: 'season_one' } });
  assert.equal(listed.status, 200);
  const relisted = await api('POST', '/api/market', { token: seller, headers: key('list-0001'), body: { item: { name: 'Copper Sword' }, price: 100 } });
  assert.equal(relisted.replayed, true);
  assert.equal(relisted.json.id, listed.json.id, 'a retried listing does not list twice');
  const listings = (await api('GET', '/api/market', { token: buyer })).json.listings.filter((l) => l.seller !== undefined && l.item && l.item.name === 'Copper Sword');
  assert.equal(listings.length, 1);
  assert.equal(listings[0].sellerName, 'lantern_two');

  // buying: a retry with the same key answers the same, instead of "that listing is gone"
  const bought = await api('POST', '/api/market/buy', { token: buyer, headers: key('buy-00001'), body: { id: listed.json.id } });
  assert.equal(bought.status, 200);
  const retry = await api('POST', '/api/market/buy', { token: buyer, headers: key('buy-00001'), body: { id: listed.json.id } });
  assert.equal(retry.status, 200);
  assert.equal(retry.replayed, true);
  assert.equal((await api('POST', '/api/market/buy', { token: buyer, headers: key('buy-00002'), body: { id: listed.json.id } })).status, 404);
  // a key belongs to one route, and must look like a key
  assert.equal((await api('POST', '/api/market/cancel', { token: buyer, headers: key('buy-00001'), body: { id: 'x' } })).status, 409);
  assert.equal((await api('POST', '/api/market/claim', { token: buyer, headers: key('bad key!') })).status, 400);

  // proceeds are paid once
  const claimed = await api('POST', '/api/market/claim', { token: seller, headers: key('claim-0001') });
  assert.equal(claimed.json.gold, 95);
  assert.equal((await api('POST', '/api/market/claim', { token: seller, headers: key('claim-0001') })).json.gold, 95);
  assert.equal((await api('POST', '/api/market/claim', { token: seller, headers: key('claim-0002') })).json.gold, 0);

  // each side sees its own ledger entries
  const sellerLedger = (await api('GET', '/api/ledger', { token: seller })).json.entries.map((e) => e.action);
  assert.deepEqual(sellerLedger.slice(0, 3), [ 'market.claim', 'market.sale', 'market.list' ]);
  const buyerLedger = (await api('GET', '/api/ledger', { token: buyer })).json.entries;
  assert.equal(buyerLedger[0].action, 'market.buy');
  assert.equal(buyerLedger[0].details.buyerGold, -100);
  assert.equal(buyerLedger[0].details.idemKey, 'buy-00001');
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
