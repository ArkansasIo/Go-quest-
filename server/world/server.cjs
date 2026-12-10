#!/usr/bin/env node
// ================================================================ LANTERNS OF AELMOOR WORLD SERVER
// Hosts one or more worlds of a realm (docs/WORLD_SERVER.md). The realm server (server/server.cjs)
// owns accounts; a signed-in player asks it for a join ticket, then connects here over WebSocket:
//
//   client -> { type: 'join', ticket }         (the first frame, within 5 seconds)
//   server -> { type: 'ready', world, worldName, players, maxPlayers }  or  { type: 'error', error }
//   then the room envelope: client { type: 'broadcast' | 'direct', data, to? },
//                           server { type: 'message', from, data }
//
// Every HEARTBEAT_MS it tells the realm which worlds it hosts and how full they are, so the realm's
// world directory and matchmaking only offer worlds that are really up.
//
//   GBQ_WORLD_SECRET=<32+ chars, same as the realm> GBQ_REALM_URL=http://127.0.0.1:8787 \
//   GBQ_WORLDS=ardenhold-world-01,ardenhold-world-02 npm run server:world
'use strict';
const http = require('http'), crypto = require('crypto'), { URL } = require('url');
const { WebSocketServer } = require('ws');
const { World } = require('./world.cjs');
const { createMySqlWorldStore } = require('./mysql-store.cjs');
const { createWorldAuthority } = require('./authority.cjs');
const { createWorldActionHandler } = require('./actions.cjs');
const { verifyTicket, createNonceCache, secretIsValid, MIN_SECRET_LENGTH } = require('./tickets.cjs');

const HEARTBEAT_MS = 10 * 1000, VIEW_TICK_MS = 500, JOIN_TIMEOUT_MS = 5000;

/** World ids from a list: "a-world-01,a-world-02" or a range "ardenhold-world-01..05". */
function parseWorldIds(spec) {
  const out = [];
  for (const part of String(spec || '').split(',').map((s) => s.trim()).filter(Boolean)) {
    const range = part.match(/^([a-z0-9-]+-world-)(\d{2,3})\.\.(\d{2,3})$/);
    if (range) {
      const [, prefix, a, b] = range;
      for (let i = +a; i <= +b; i++) out.push(prefix + String(i).padStart(2, '0'));
    } else if (/^[a-z0-9-]+-world-\d{2,3}$/.test(part)) out.push(part);
    else throw new Error(`Not a world id: ${part}`);
  }
  return [...new Set(out)];
}

/**
 * Creates a world server. Options: { secret, worldIds, realmUrl, publicUrl, serverId, maxPlayers,
 * fetch, log, now }. Returns { server, worlds, listen(port, host), close(), heartbeat() }.
 */
function createWorldServer({ secret, worldIds, realmUrl = '', publicUrl = '', serverId = `world-${crypto.randomBytes(4).toString('hex')}`,
  maxPlayers = 100, fetchFn = globalThis.fetch, log = console, now = () => Date.now(), store = null }) {
  if (!secretIsValid(secret)) throw new Error(`GBQ_WORLD_SECRET must be at least ${MIN_SECRET_LENGTH} characters and match the realm's.`);
  if (!worldIds.length) throw new Error('Name at least one world to host (GBQ_WORLDS).');
  const worlds = new Map(worldIds.map(id => {
    // Keep each world's enemy health, cooldowns and trade sessions isolated while sharing
    // the same durable account store across the server process.
    const authority = store ? createWorldAuthority({
      store,
      getPlayerStats: async uid => {
        const state = await store.read(uid);
        return { attack: state.attack, level: state.level, defense: Number.isFinite(state.defense) ? state.defense : 0, maxHp: Number.isFinite(state.maxHp) ? state.maxHp : 100 };
      },
      now,
    }) : null;
    const actionHandler = authority ? createWorldActionHandler({ authority, log, now }) : null;
    return [id, new World({ id, maxPlayers, now, log, actionHandler })];
  }));
  const nonces = createNonceCache();
  const wss = new WebSocketServer({ noServer: true, maxPayload: 16 * 1024 });
  let lastHeartbeat = { ok: null, at: 0, error: null };

  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname === '/health' && req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end(JSON.stringify({ ok: true, serverId, worlds: [...worlds.values()].map((w) => w.summary()), realm: lastHeartbeat }));
    }
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
  });

  server.on('upgrade', (req, socket, head) => {
    if (new URL(req.url, 'http://localhost').pathname !== '/ws') { socket.write('HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n'); return socket.destroy(); }
    wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws));
  });

  wss.on('connection', (ws) => {
    let player = null, world = null;
    const timer = setTimeout(() => ws.close(1008, 'Join timed out'), JOIN_TIMEOUT_MS);
    const fail = (error) => { if (ws.readyState === 1) ws.send(JSON.stringify({ type: 'error', error })); ws.close(1008, 'Join refused'); };
    let joining = false;
    ws.on('message', async (raw) => {
      if (player) return world.receive(player, raw);
      if (joining) return fail('Join is already being verified.');
      joining = true;
      clearTimeout(timer);
      let frame; try { frame = JSON.parse(String(raw)); } catch (e) { return fail('Send a join frame first.'); }
      if (!frame || frame.type !== 'join') return fail('Send a join frame first.');
      const check = verifyTicket(secret, frame.ticket, now());
      if (!check.ok) return fail(check.error);
      const t = check.payload;
      world = worlds.get(t.worldId);
      if (!world) return fail('That world is not hosted here.');
      if (!nonces.use(t.nonce, t.exp, now())) return fail('That ticket was already used; ask the realm for a new one.');
      let state;
      try {
        if (store) state = await store.read(t.uid);
      } catch (error) {
        log.error?.('could not load persistent player state', { uid: t.uid, error: error.message });
        return fail('Player data is temporarily unavailable. Try again shortly.');
      }
      if (ws.readyState !== 1) return;
      const admitted = world.admit(ws, { uid: t.uid, name: t.name, realmId: t.realmId, state });
      if (!admitted.ok) return fail(admitted.error);
      player = admitted.player;
      ws.send(JSON.stringify({ type: 'ready', world: world.id, worldName: world.name, players: world.playerCount, maxPlayers: world.maxPlayers }));
    });
    const gone = () => { clearTimeout(timer); if (player && world) world.leave(player); };
    ws.once('close', gone);
    ws.once('error', gone);
  });

  const viewTicker = setInterval(() => { for (const w of worlds.values()) w.tick(); }, VIEW_TICK_MS);
  viewTicker.unref?.();

  async function heartbeat(leaving = false) {
    if (!realmUrl || typeof fetchFn !== 'function') return lastHeartbeat;
    try {
      const res = await fetchFn(new URL('/api/internal/world-servers/heartbeat', realmUrl).toString(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${secret}` },
        body: JSON.stringify({ serverId, endpoint: publicUrl, leaving, worlds: [...worlds.values()].map((w) => ({ id: w.id, players: w.playerCount, maxPlayers: w.maxPlayers })) }),
      });
      const body = await res.json().catch(() => ({}));
      lastHeartbeat = { ok: res.ok, at: now(), error: res.ok ? null : body.error || `HTTP ${res.status}` };
      // the realm says which of our worlds it knows; it may give friendlier names
      if (res.ok && Array.isArray(body.worlds)) for (const w of body.worlds) if (w && worlds.has(w.id) && typeof w.name === 'string') worlds.get(w.id).name = w.name;
      if (!res.ok) log.warn?.(`realm heartbeat refused: ${lastHeartbeat.error}`);
    } catch (e) {
      lastHeartbeat = { ok: false, at: now(), error: e.message };
      log.warn?.(`realm heartbeat failed: ${e.message}`);
    }
    return lastHeartbeat;
  }
  const beat = setInterval(() => void heartbeat(), HEARTBEAT_MS);
  beat.unref?.();

  return {
    server, worlds, serverId,
    heartbeat,
    listen(port = 8790, host = '127.0.0.1') {
      return new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(port, host, () => { server.removeListener('error', reject); void heartbeat(); resolve(server.address()); });
      });
    },
    async close() {
      clearInterval(viewTicker); clearInterval(beat);
      await heartbeat(true); // the realm takes these worlds offline at once instead of waiting for them to time out
      for (const w of worlds.values()) w.closeAll();
      await new Promise((r) => wss.close(() => r()));
      if (store && typeof store.close === 'function') await store.close();
      await new Promise((r) => server.close(() => r()));
    },
  };
}

if (require.main === module) {
  const port = +process.env.PORT || 8790, host = process.env.HOST || '127.0.0.1';
  const store = createMySqlWorldStore({
    host: process.env.DB_HOST, port: +process.env.DB_PORT || 3306,
    database: process.env.DB_NAME, user: process.env.DB_USER, password: process.env.DB_PASSWORD,
    ssl: process.env.DB_SSL === '1',
    allowPublicKeyRetrieval: process.env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL === '1',
  });
  store.initialize().then(() => {
  const app = createWorldServer({
    store,
    secret: process.env.GBQ_WORLD_SECRET,
    worldIds: parseWorldIds(process.env.GBQ_WORLDS || 'ardenhold-world-01'),
    realmUrl: process.env.GBQ_REALM_URL || 'http://127.0.0.1:8787',
    publicUrl: process.env.GBQ_WORLD_PUBLIC_URL || `ws://${host === '0.0.0.0' ? '127.0.0.1' : host}:${port}/ws`,
    serverId: process.env.GBQ_WORLD_SERVER_ID || undefined,
    maxPlayers: Math.max(1, Math.min(100, +process.env.GBQ_WORLD_CAPACITY || 100)),
  });
  app.listen(port, host).then((addr) => console.info(`world server ${app.serverId} hosting ${[...app.worlds.keys()].join(', ')} on ${addr.address}:${addr.port}`))
    .catch(async (e) => { console.error('Could not start the world server:', e); await app.close().catch(() => {}); process.exitCode = 1; });
  let stopping = false;
  const stop = async (sig) => { if (stopping) return; stopping = true; console.info(`stopping world server (${sig})`); await app.close().catch(() => {}); process.exit(0); };
  process.once('SIGINT', () => void stop('SIGINT'));
  process.once('SIGTERM', () => void stop('SIGTERM'));
  }).catch(async error => {
    console.error('Could not initialize persistent world storage:', error);
    await store.close().catch(() => {});
    process.exitCode = 1;
  });

}

module.exports = { createWorldServer, parseWorldIds };
