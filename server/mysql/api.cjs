'use strict';

const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { URL } = require('node:url');
const { WebSocketServer } = require('ws');
const { RoomHub, roomIdIsValid } = require('./rooms.cjs');
const season = require('../season.cjs');
const authority = require('../authority.cjs');
const { createScheduler } = require('../cron.cjs');
const { listWorlds, resolveWorld } = require('../worlds.cjs');
const { issueTicket, secretIsValid, MIN_SECRET_LENGTH } = require('../world/tickets.cjs');
const { REGIONS, listRegions } = require('../regions.cjs');

/** Same rule as the Node realm server: 10 failures in 10 minutes locks an IP or a name out. */
const THROTTLE_LIMIT = 10;
const THROTTLE_MS = 10 * 60 * 1000;
const REGION_IDS = new Set(REGIONS.map(region => region.id));

function createThrottle(now = () => Date.now()) {
  const fails = new Map();
  const live = key => {
    const f = fails.get(key);
    if (f && now() - f.t > THROTTLE_MS) fails.delete(key);
    return fails.get(key);
  };
  return {
    blocked: key => (live(key)?.n ?? 0) >= THROTTLE_LIMIT,
    fail: key => {
      const f = live(key);
      if (f) f.n++; else fails.set(key, { n: 1, t: now() });
    },
    clear: key => fails.delete(key),
    sweep: () => { for (const key of [ ...fails.keys() ]) live(key); },
  };
}

const GAME_NAME = 'LANTERNS OF AELMOOR';
const MAX_BODY_BYTES = 1024 * 1024;
const MIME_TYPES = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.m4a': 'audio/mp4',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ttf': 'font/ttf',
  '.wasm': 'application/wasm',
  '.wav': 'audio/wav',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

const json = (res, status, value) => {
  res.writeHead(status, {
    'Cache-Control': 'no-store',
    'Content-Type': 'application/json; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'X-Frame-Options': 'SAMEORIGIN',
  });
  res.end(JSON.stringify(value));
};

const readJson = req => new Promise((resolve, reject) => {
  const chunks = [];
  let length = 0;
  let tooLarge = false;
  req.on('data', chunk => {
    length += chunk.length;
    if (length > MAX_BODY_BYTES) {
      tooLarge = true;
      chunks.length = 0;
      return;
    }
    if (!tooLarge) chunks.push(chunk);
  });
  req.on('end', () => {
    if (tooLarge) return reject(Object.assign(new Error('Request body is too large.'), { status: 413 }));
    try {
      const value = chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {};
      if (!value || typeof value !== 'object' || Array.isArray(value)) {
        return reject(Object.assign(new Error('Request body must be a JSON object.'), { status: 400 }));
      }
      resolve(value);
    } catch {
      reject(Object.assign(new Error('Request body must contain valid JSON.'), { status: 400 }));
    }
  });
  req.on('error', reject);
});

const tokenFrom = req => {
  const authorization = req.headers.authorization || '';
  return authorization.startsWith('Bearer ') ? authorization.slice(7) : '';
};

const resolveClientFile = (clientDir, pathname) => {
  let relative;
  try {
    relative = decodeURIComponent(pathname);
  } catch {
    return undefined;
  }
  if (relative.includes('\0')) return undefined;
  if (relative.endsWith('/')) relative += 'index.html';
  const file = path.resolve(clientDir, `.${relative}`);
  return file === clientDir || file.startsWith(`${clientDir}${path.sep}`) ? file : undefined;
};

function createApiServer({ repository, clientDir = path.resolve(__dirname, '../../dist'), realmName = 'LOCAL REALM',
  allowedOrigins = [], roomHub = new RoomHub(), throttle = createThrottle(), trustProxy = false,
  worldSettings = {}, regionId = 'north-america', worldSecret = '', now = () => new Date() }) {
  const realms = [{ id: 'local', name: realmName, type: 'PvE', status: 'online' }];
  const activeRegion = REGION_IDS.has(regionId) ? regionId : 'north-america';
  const worldServersEnabled = secretIsValid(worldSecret);
  const worldServerTtlMs = 30 * 1000;
  const worldServers = new Map();
  const worldHost = worldId => {
    const time = Date.now();
    for (const [id, server] of worldServers) {
      if (time - server.seen > worldServerTtlMs) { worldServers.delete(id); continue; }
      const hosted = server.worlds.get(worldId);
      if (hosted) return { endpoint: server.endpoint, players: hosted.players, maxPlayers: hosted.maxPlayers };
    }
    return undefined;
  };
  const withWorldHosts = worlds => worlds.map(world => {
    if (!worldServersEnabled) return { ...world, hosted: false, endpoint: null, status: 'offline' };
    const host = worldHost(world.id);
    if (!host) return { ...world, hosted: false, endpoint: null, status: 'offline' };
    const players = world.players + host.players;
    const maxPlayers = Math.min(world.maxPlayers, host.maxPlayers);
    return { ...world, hosted: true, endpoint: host.endpoint, players, maxPlayers, status: players >= maxPlayers ? 'full' : 'online' };
  });
  const worldServerCount = () => { const time = Date.now(); for (const [id, server] of worldServers) if (time - server.seen > worldServerTtlMs) worldServers.delete(id); return worldServers.size; };
  const constantTimeEqual = (a, b) => { const left = Buffer.from(String(a)), right = Buffer.from(String(b)); return left.length === right.length && require('node:crypto').timingSafeEqual(left, right); };
  const scoreSentAt = new Map();
  const sweeper = setInterval(() => { throttle.sweep(); worldServerCount(); }, THROTTLE_MS);
  sweeper.unref?.();
  const clientIp = req => (trustProxy && String(req.headers['x-forwarded-for'] || '').split(',')[0].trim()) || req.socket.remoteAddress || '';
  const hasSeasons = typeof repository.seasonTransaction === 'function';
  // scheduled jobs (server/cron.cjs); expired sessions would otherwise stay in the database forever
  const jobs = createScheduler({ log: { debug() {}, warn: (m) => console.warn(m), error: (m, d) => console.error(m, d?.err ?? '') } });
  if (typeof repository.purgeExpiredSessions === 'function') {
    jobs.add('sessions', '0 * * * *', async () => ({ sessions: await repository.purgeExpiredSessions() }), 'Delete expired sessions');
  }
  jobs.start();
  const origins = new Set([
    'http://localhost:5173',
    'http://127.0.0.1:5173',
    'http://localhost:8787',
    'http://127.0.0.1:8787',
    ...allowedOrigins,
  ].filter(Boolean));
  const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_BODY_BYTES });

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const origin = req.headers.origin;
    if (origin && !origins.has(origin)) return json(res, 403, { error: 'This origin is not allowed.' });
    if (origin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, Idempotency-Key');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
      res.setHeader('Vary', 'Origin');
    }
    if (req.method === 'OPTIONS') {
      res.writeHead(204, { 'Access-Control-Max-Age': '600' });
      return res.end();
    }

    if (!url.pathname.startsWith('/api/')) return serveClient(res, clientDir, url.pathname);
    try {
      if (url.pathname === '/api/health' && req.method === 'GET') {
        return json(res, 200, {
          ok: true, game: GAME_NAME, realm: realmName,
          players: roomHub.playerCount, accounts: await repository.countAccounts(),
          worldServers: worldServersEnabled ? worldServerCount() : null,
        });
      }
      if (url.pathname === '/api/internal/world-servers/heartbeat' && req.method === 'POST') {
        if (!worldServersEnabled) return json(res, 404, { error: 'World servers are not enabled on this realm.' });
        const authorization = String(req.headers.authorization || '');
        if (!authorization.startsWith('Bearer ') || !constantTimeEqual(authorization.slice(7), worldSecret)) {
          return json(res, 401, { error: 'Bad world secret.' });
        }
        const body = await readJson(req);
        const serverId = typeof body.serverId === 'string' && /^[\w.-]{1,64}$/.test(body.serverId) ? body.serverId : null;
        if (!serverId) return json(res, 400, { error: 'serverId: 1-64 letters, digits, . _ or -.' });
        if (body.leaving === true) { worldServers.delete(serverId); return json(res, 200, { ok: true, worlds: [] }); }
        let endpoint;
        try { endpoint = new URL(String(body.endpoint || '')); } catch { endpoint = null; }
        if (!endpoint || !['ws:', 'wss:'].includes(endpoint.protocol)) return json(res, 400, { error: 'endpoint must be a ws:// or wss:// URL.' });
        const hosted = new Map(), accepted = [];
        for (const world of Array.isArray(body.worlds) ? body.worlds.slice(0, 500) : []) {
          const id = world && typeof world.id === 'string' ? world.id : '';
          const realmId = id.replace(/-world-\d{2,3}$/, '');
          const definition = resolveWorld(realms, worldSettings, realmId, id);
          if (!definition) continue;
          const other = [...worldServers].find(([otherId, current]) => otherId !== serverId && Date.now() - current.seen <= worldServerTtlMs && current.worlds.has(id));
          if (other) continue;
          hosted.set(id, {
            players: Math.max(0, Math.floor(Number(world.players) || 0)),
            maxPlayers: Math.max(1, Math.min(definition.maxPlayers, Math.floor(Number(world.maxPlayers) || definition.maxPlayers))),
          });
          accepted.push({ id, name: definition.name });
        }
        worldServers.set(serverId, { endpoint: endpoint.toString(), worlds: hosted, seen: Date.now() });
        return json(res, 200, { ok: true, worlds: accepted });
      }
      if (url.pathname === '/api/realms' && req.method === 'GET') {
        return json(res, 200, { realms });
      }
      if (url.pathname === '/api/season' && req.method === 'GET') return json(res, 200, season.schedule(now()));
      if (url.pathname === '/api/regions' && req.method === 'GET') {
        const realmId = String(url.searchParams.get('realm') || '');
        if (!realms.some(realm => realm.id === realmId)) return json(res, 400, { error: 'Choose a valid realm.' });
        const regions = listRegions(realmId, worldSettings, {}, activeRegion);
        return json(res, 200, { realmId, activeRegionId: activeRegion, regions,
          totalWorlds: regions.reduce((sum, region) => sum + region.worldCount, 0),
          dataCenterCount: REGIONS.reduce((sum, region) => sum + region.dataCenters.length, 0) });
      }
      if (url.pathname === '/api/worlds' && req.method === 'GET') {
        const realmId = String(url.searchParams.get('realm') || '');
        if (!realms.some(realm => realm.id === realmId)) return json(res, 400, { error: 'Choose a valid realm.' });
        const region = url.searchParams.get('region');
        if (region && !REGION_IDS.has(region)) return json(res, 400, { error: 'Choose a valid region.' });
        const worlds = withWorldHosts(listWorlds(realms, worldSettings)).filter(world => world.realmId === realmId && (!region || world.regionId === region));
        return json(res, 200, { realmId, regionId: region || null, worlds, worldCount: worlds.length,
          totalWorldsPerRealm: worlds.length, maxPlayersPerWorld: worlds[0]?.maxPlayers ?? 0 });
      }
      if (url.pathname === '/api/matchmaking' && req.method === 'GET') {
        const preferredRealm = url.searchParams.get('realm');
        const preferredRegion = url.searchParams.get('region');
        if (preferredRegion && !REGION_IDS.has(preferredRegion)) return json(res, 400, { error: 'Choose a valid region.' });
        if (preferredRealm && !realms.some(realm => realm.id === preferredRealm)) return json(res, 400, { error: 'Choose a valid realm.' });
        // this backend hosts one region; pick the emptiest world there, preferring the asked-for region
        const candidates = withWorldHosts(listWorlds(realms, worldSettings))
          .filter(world => world.status === 'online' && world.regionId === activeRegion && (!preferredRealm || world.realmId === preferredRealm) && (!preferredRegion || world.regionId === preferredRegion))
          .sort((a, b) => a.players / a.maxPlayers - b.players / b.maxPlayers || a.index - b.index);
        if (!candidates.length) return json(res, 200, { status: 'full', reason: worldServersEnabled ? 'no-hosted-worlds-or-capacity' : 'world-servers-not-configured' });
        return json(res, 200, { status: 'available', selected: { ...candidates[0], endpoint: null },
          reason: !preferredRegion || preferredRegion === activeRegion ? 'preferred-realm-available' : 'overflow-realm-or-world',
          alternativesChecked: candidates.length });
      }
      if (url.pathname === '/api/register' && req.method === 'POST') {
        const ip = clientIp(req);
        if (throttle.blocked(`reg:${ip}`)) return json(res, 429, { error: 'Too many attempts. Try later.' });
        throttle.fail(`reg:${ip}`); // every registration counts toward the limit
        const { username, password } = await readJson(req);
        const result = await repository.register(username, password);
        return json(res, 201, result);
      }
      if (url.pathname === '/api/login' && req.method === 'POST') {
        const ip = clientIp(req);
        const { username, password } = await readJson(req);
        const nameKey = `u:${String(username || '').toLowerCase()}`;
        if (throttle.blocked(`ip:${ip}`) || throttle.blocked(nameKey)) {
          return json(res, 429, { error: 'Too many attempts. Try again in a few minutes.' });
        }
        try {
          const result = await repository.login(username, password);
          throttle.clear(nameKey);
          return json(res, 200, result);
        } catch (error) {
          if (error.status === 401 || error.status === 400) {
            throttle.fail(`ip:${ip}`);
            throttle.fail(nameKey);
          }
          throw error;
        }
      }

      const token = tokenFrom(req);
      const session = await repository.resolveSession(token);
      if (!session) return json(res, 401, { error: 'Log in first.' });
      if (url.pathname === '/api/worlds/join' && req.method === 'POST') {
        if (!worldServersEnabled) return json(res, 501, { error: `This realm has no world servers. Configure GBQ_WORLD_SECRET (at least ${MIN_SECRET_LENGTH} characters) and start a world server.` });
        const body = await readJson(req);
        const realmId = String(body.realm || realms[0].id);
        if (!realms.some(realm => realm.id === realmId)) return json(res, 400, { error: 'Choose a valid realm.' });
        const worlds = withWorldHosts(listWorlds(realms, worldSettings)).filter(world => world.realmId === realmId);
        let world;
        if (body.world !== undefined) {
          world = worlds.find(item => item.id === String(body.world));
          if (!world) return json(res, 400, { error: 'That world is not part of this realm.' });
          if (world.status === 'offline') return json(res, 503, { error: 'That world is offline. Choose another world.' });
          if (world.status === 'full') return json(res, 409, { error: 'That world is full. Choose another world.' });
        } else {
          world = worlds.filter(item => item.status === 'online').sort((a, b) => a.players / a.maxPlayers - b.players / b.maxPlayers || a.index - b.index)[0];
          if (!world) return json(res, 503, { error: 'No world of this realm is online with room to spare. Try again shortly.', retryAfterSeconds: 15 });
        }
        const issued = issueTicket(worldSecret, { uid: session.account.id, name: session.account.name, realmId, worldId: world.id });
        return json(res, 200, { ticket: issued.ticket, expiresAt: issued.expiresAt, endpoint: world.endpoint,
          world: { id: world.id, name: world.name, players: world.players, maxPlayers: world.maxPlayers, regionId: world.regionId } });
      }
      if (url.pathname === '/api/logout' && req.method === 'POST') {
        await repository.logout(session.token);
        return json(res, 200, { ok: true });
      }
      if (url.pathname === '/api/password' && req.method === 'POST') {
        if (typeof repository.changePassword !== 'function') return json(res, 501, { error: 'Password changes are not available on this realm.' });
        const { currentPassword, newPassword } = await readJson(req);
        const changed = await repository.changePassword(session.account.id, currentPassword, newPassword);
        return json(res, 200, { ...changed, account: session.account });
      }
      if (url.pathname === '/api/me' && req.method === 'GET') {
        const slots = await repository.listSaves(session.account.id);
        return json(res, 200, { account: session.account, slots: slots.filter(Boolean).map(save => save.slot), role: 'player' });
      }
      if (url.pathname === '/api/saves' && req.method === 'GET') {
        return json(res, 200, { slots: await repository.listSaves(session.account.id) });
      }
      if (url.pathname.startsWith('/api/season/')) {
        if (!hasSeasons) return json(res, 501, { error: 'Seasons are not available on this realm.' });
        const uid = session.account.id;
        const when = now();
        const key = season.seasonOf(when).key;
        // the game's progress report goes into the server's own copy (server/season.cjs recordProgress)
        const takeProgress = (view, progress) => {
          if (progress === undefined) return null;
          const r = season.recordProgress(view, uid, progress, when);
          if (r.error) throw Object.assign(new Error(r.error), { status: 400 });
          return r;
        };
        // puts the server's scores for this account on the board (scores the client sends are ignored)
        const refreshBoard = async view => {
          view.seasonScores = { [key]: await repository.listSeasonScores(key) };
          const r = season.refreshScores(view, uid, session.account.name, when);
          await repository.putSeasonScore(key, uid, view.seasonScores[key][uid]);
          return r;
        };
        if (url.pathname === '/api/season/claim' && req.method === 'POST') {
          const { kind, id, progress } = await readJson(req);
          let view;
          const r = await repository.seasonTransaction(uid, key, async v => {
            view = v;
            takeProgress(v, progress);
            return season.claim(v, uid, String(kind || ''), id, when);
          });
          if (r.error) return json(res, 400, { error: r.error });
          if (r.unverified) return json(res, 409, { error: r.unverified, needs: r.needs });
          if (!r.duplicate) await refreshBoard(view);
          return json(res, 200, r);
        }
        if (url.pathname === '/api/season/scores' && req.method === 'PUT') {
          if (when.getTime() - (scoreSentAt.get(uid) || 0) < 5000) {
            return json(res, 429, { error: 'Scores were just sent; try again in a few seconds.' });
          }
          scoreSentAt.set(uid, when.getTime());
          const { progress } = await readJson(req);
          let view, clamped = [];
          await repository.seasonTransaction(uid, key, async v => {
            view = v;
            const r = takeProgress(v, progress);
            if (r) clamped = r.clamped;
          });
          const r = await refreshBoard(view);
          return json(res, 200, { ...r, clamped });
        }
        if (url.pathname === '/api/season/progress' && req.method === 'GET') {
          const view = await repository.seasonTransaction(uid, key, async v => v);
          const mine = season.progressOf(view, uid, when);
          return json(res, 200, { season: key, progress: mine.progress, week: mine.week, weekKey: mine.weekKey,
            eventKey: mine.eventKey, eventBoss: mine.eventBoss, scores: season.scoresFor(view, uid, when) });
        }
        if (url.pathname === '/api/season/history' && req.method === 'GET') {
          const limit = Math.max(1, Math.min(500, parseInt(url.searchParams.get('limit'), 10) || 200));
          const view = { seasonClaims: { [uid]: await repository.listSeasonClaims(uid) } };
          return json(res, 200, { claims: season.history(view, uid, limit) });
        }
        if (url.pathname === '/api/season/rankings' && req.method === 'GET') {
          const key = String(url.searchParams.get('season') || season.seasonOf(when).key);
          const view = { seasonScores: { [key]: await repository.listSeasonScores(key) }, seasonHidden: await repository.listSeasonHidden() };
          const r = season.rankings(view, String(url.searchParams.get('category') || 'renown'), key, uid);
          return r.error ? json(res, 400, { error: r.error }) : json(res, 200, r);
        }
        if (url.pathname === '/api/season/privacy' && req.method === 'POST') {
          const { hidden } = await readJson(req);
          return json(res, 200, { hidden: await repository.setSeasonHidden(uid, hidden === true) });
        }
        return json(res, 404, { error: 'No such season operation.' });
      }
      const match = url.pathname.match(/^\/api\/saves\/(\d+)$/);
      if (match) {
        const slot = Number(match[1]);
        if (!Number.isInteger(slot) || slot < 0 || slot > 2) return json(res, 400, { error: 'Save slot must be 0, 1 or 2.' });
        if (req.method === 'GET') {
          const state = await repository.getSave(session.account.id, slot);
          return state === undefined ? json(res, 404, { error: 'That save slot is empty.' }) : json(res, 200, { state });
        }
        if (req.method === 'PUT') {
          const { state } = await readJson(req);
          // the save must follow the game's rules (server/authority.cjs); the slot list is read from the save itself
          const heroId = state && state.log && typeof state.log.id === 'string' ? state.log.id : '';
          const previous = heroId && /^[\w-]{1,64}$/.test(heroId) ? await repository.getHeroProgress(session.account.id, heroId) : undefined;
          const check = authority.validateSave(state, previous);
          if (!check.ok) return json(res, check.reason === 'shape' ? 400 : 422, { error: check.error, reason: check.reason });
          return json(res, 200, { saved: await repository.putSave(session.account.id, slot, state, check.meta, check.hero) });
        }
        if (req.method === 'DELETE') {
          await repository.deleteSave(session.account.id, slot);
          return json(res, 200, { ok: true });
        }
      }
      return json(res, 404, { error: 'Not found.' });
    } catch (error) {
      const status = Number.isInteger(error.status) ? error.status : 500;
      if (status >= 500) console.error('MySQL API request failed:', error);
      return json(res, status, { error: status === 500 ? 'The backend could not complete the request.' : error.message });
    }
  });

  server.on('upgrade', (req, socket, head) => {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const origin = req.headers.origin;
    if (url.pathname !== '/ws' || (origin && !origins.has(origin))) {
      socket.write('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
      return socket.destroy();
    }
    wss.handleUpgrade(req, socket, head, client => wss.emit('connection', client, req));
  });

  wss.on('connection', socket => {
    let authenticated = false;
    let authenticating = false;
    const timeout = setTimeout(() => socket.close(1008, 'Authentication timed out'), 5000);
    socket.on('message', async raw => {
      if (authenticated) return;
      if (authenticating) {
        socket.close(1008, 'Wait for authentication to finish');
        return;
      }
      authenticating = true;
      try {
        if (raw.length > 4096) throw Object.assign(new Error('Invalid authentication.'), { status: 401 });
        const data = JSON.parse(raw.toString('utf8'));
        if (data?.type !== 'authenticate' || typeof data.token !== 'string' || !roomIdIsValid(data.room)) {
          throw Object.assign(new Error('Authentication and a valid room are required.'), { status: 401 });
        }
        const session = await repository.resolveSession(data.token);
        if (!session) throw Object.assign(new Error('Log in first.'), { status: 401 });
        if (socket.readyState !== 1) return;
        const result = roomHub.join(socket, data.room, session.account);
        if (!result.ok) throw Object.assign(new Error(result.error), { status: 400 });
        authenticated = true;
        clearTimeout(timeout);
        socket.send(JSON.stringify({ type: 'ready', room: data.room }));
      } catch (error) {
        if (socket.readyState === 1) socket.send(JSON.stringify({ type: 'error', error: error.message }));
        socket.close(1008, 'Authentication failed');
      }
    });
    socket.once('close', () => clearTimeout(timeout));
    socket.once('error', () => clearTimeout(timeout));
  });

  return {
    server,
    roomHub,
    jobs,
    listen(port = 8787, host = '127.0.0.1') {
      return new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(port, host, () => {
          server.removeListener('error', reject);
          resolve(server.address());
        });
      });
    },
    async close() {
      clearInterval(sweeper);
      jobs.stop();
      roomHub.closeAll();
      await new Promise(resolve => server.close(() => resolve()));
      await new Promise(resolve => wss.close(() => resolve()));
      if (typeof repository.close === 'function') await repository.close();
    },
  };
}

function serveClient(res, clientDir, pathname) {
  const resolvedDir = path.resolve(clientDir);
  const file = resolveClientFile(resolvedDir, pathname);
  if (!file) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'X-Content-Type-Options': 'nosniff' });
    return res.end('Not found.');
  }
  fs.readFile(file, (error, contents) => {
    if (error) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'X-Content-Type-Options': 'nosniff' });
      return res.end(pathname === '/' ? 'Build the browser client with `npm run build` first.' : 'Not found.');
    }
    const type = MIME_TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream';
    res.writeHead(200, {
      'Cache-Control': path.extname(file) === '.html' ? 'no-cache' : 'public, max-age=3600',
      'Content-Type': type,
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(contents);
  });
}

module.exports = { createApiServer, createThrottle, MAX_BODY_BYTES, THROTTLE_LIMIT, readJson, resolveClientFile };
