#!/usr/bin/env node
// ================================================================ LANTERNS OF AELMOOR REALM SERVER
// Ported from the realm server in ArkansasIo/Lost-Kingdoms-of-ShadowBane (backend/server.cjs).
// A small, dependency-free game server (Node 18+). It:
//   - serves the game client (the Vite build in dist/; run `npm run build` first) on the same origin
//   - runs accounts: register / login / logout, scrypt-hashed passwords, session tokens
//   - stores cloud saves (3 slots per account) and the realm leaderboard
//   - relays live play: presence, chat, and the host-server battle topics (srv_*), using
//     Server-Sent Events for server->client and small JSON POSTs for client->server
//
//   node server/server.cjs                 -> http://127.0.0.1:8787
//   PORT=9000 HOST=0.0.0.0 node server/server.cjs   (LAN play; put it behind HTTPS for the internet)
//
// Data lives in server/data/realm.json (written atomically). Delete it to reset the realm.
'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto'), { URL } = require('url');
const { createDebugLog, createAuditLog } = require('./logs.cjs');
const { createLootRoller } = require('./loot.cjs');
const season = require('./season.cjs');
const authority = require('./authority.cjs');
const { createStore } = require('./storage.cjs');
const tickets = require('./world/tickets.cjs');
const { createScheduler } = require('./cron.cjs');
const { DEFAULT_WORLD_CAPACITY, DEFAULT_WORLD_COUNT, MAX_PLAYERS_PER_WORLD, MAX_WORLDS_PER_REALM, listWorlds, resolveWorld } = require('./worlds.cjs');
const { REGIONS, listRegions } = require('./regions.cjs');

const ROOT = path.join(__dirname, '..');
const GAME_NAME = 'LANTERNS OF AELMOOR';
const PORT = +process.env.PORT || 8787, HOST = process.env.HOST || '127.0.0.1';
const DATA_DIR = process.env.GBQ_DATA || path.join(ROOT, 'server', 'data'), DB_FILE = path.join(DATA_DIR, 'realm.json');
const LOG_DIR = process.env.GBQ_LOG_DIR || path.join(DATA_DIR, 'logs');

// ---------------------------------------------------------------- logs (see server/logs.cjs)
//   GBQ_LOG_LEVEL=error|warn|info|debug  (default info; debug also logs every request)
//   GBQ_LOG_DIR                           (default <data>/logs)   GBQ_LOG_QUIET=1 stops console echo
const log = createDebugLog({ dir: LOG_DIR, level: process.env.GBQ_LOG_LEVEL || 'info', echo: process.env.GBQ_LOG_QUIET !== '1' });
const audit = createAuditLog({ dir: LOG_DIR, onError: (e, entry) => log.error('audit write failed', { err: e, action: entry.action }) });
// economy ledger: every movement of gold, items and seasonal rewards, hash-chained like audit.log
const ledger = createAuditLog({ dir: LOG_DIR, file: 'ledger.log', onError: (e, entry) => log.error('ledger write failed', { err: e, action: entry.action }) });
process.on('uncaughtException', e => { log.error('uncaught exception', e); log.flush(); try { flush(); } catch (err) { /* best effort */ } process.exit(1); });
process.on('unhandledRejection', e => log.error('unhandled promise rejection', e instanceof Error ? e : { reason: String(e) }));
const ROOT_ACCOUNT_ID = String(process.env.GBQ_ROOT_ID || '').toLowerCase();
const ADMIN_ACCOUNT_ID = String(process.env.GBQ_ADMIN_ID || '').toLowerCase();
// Privileged realm administration is opt-in; public/default deployments keep it disabled.
const ADMIN_ENABLED = process.env.GBQ_ENABLE_ADMIN === '1';
const REGION_IDS = new Set(REGIONS.map(region => region.id));
const SERVER_REGION_ID = REGION_IDS.has(process.env.GBQ_REGION_ID) ? process.env.GBQ_REGION_ID : 'north-america';
const REGION_ENDPOINTS = Object.fromEntries(REGIONS.map(region => [region.id, process.env['GBQ_REGION_ENDPOINT_' + region.id.replace(/-/g, '_').toUpperCase()] || null]));
const MAX_REALMS = 100;
const TOKEN_DAYS = 30, MAX_BODY = 64 * 1024, MAX_SAVE = 1024 * 1024, SLOTS = 3, MAX_PRESENCE = 2048;
const TOPICS = new Set(['srv_join', 'srv_char', 'srv_battle', 'srv_turn', 'srv_act', 'srv_end', 'chat', 'trade']);

// ---------------------------------------------------------------- storage
fs.mkdirSync(DATA_DIR, { recursive: true });
// realm.json is written atomically and synced to disk; an unreadable file is kept aside and the newest
// backup used instead (server/storage.cjs). Backups run as the `backup` job (GBQ_CRON_BACKUP); GBQ_BACKUP_KEEP (24).
const store = createStore({ file: DB_FILE, keepBackups: Math.max(1, +process.env.GBQ_BACKUP_KEEP || 24), log });
let db = { accounts: {}, sessions: {}, saves: {}, heroes: {}, market: {}, proceeds: {}, friendships: {}, friendRequests: {}, inviteCodes: {}, bans: {}, adminAudit: [] };
{
  const loaded = store.load();
  if (loaded.data) db = Object.assign(db, loaded.data);
  if (loaded.source === 'empty') log.info('no realm data yet; starting a new realm', { file: DB_FILE });
  else log.info('realm data loaded', { file: DB_FILE, from: loaded.source, accounts: Object.keys(db.accounts).length });
  // anything not read from realm.json itself (an unfinished save, a backup) goes straight back to disk
  if (loaded.source !== 'file' && loaded.data) store.write(db);
}
db.friendships ||= {}; db.friendRequests ||= {}; db.inviteCodes ||= {};
db.customRealms ||= [];
db.bans ||= {}; db.adminAudit ||= [];
db.staffRoles ||= {};
db.idempotency ||= {}; // account id -> Idempotency-Key -> remembered answer (see server/authority.cjs)
db.heroProgress ||= {}; // account id -> hero id -> { level, exp, at } of the last accepted cloud save
db.realmSettings = Object.assign({
  realmName: process.env.REALM || 'LOCAL REALM', maintenance: false, registrationOpen: true,
  chatEnabled: true, marketplaceEnabled: true, invitesEnabled: true,
  socialEnabled: true, cloudSavesEnabled: true, leaderboardEnabled: true, livePlayEnabled: true,
  maxListingsPerPlayer: 20, maxInviteCodesPerPlayer: 5, inviteTtlMinutes: 15,
  chatMessagesPer10Seconds: 5, maxSaveBytes: MAX_SAVE,
  worldCount: DEFAULT_WORLD_COUNT, worldPlayerCapacity: DEFAULT_WORLD_CAPACITY,
}, db.realmSettings || {});
// older realms kept admin actions only inside realm.json; carry them into the audit file once
if (!audit.seq && db.adminAudit.length) {
  for (const a of db.adminAudit) audit.record({ at: a.at, action: 'admin.' + a.action, actor: a.actor, target: a.target, details: a.details, outcome: 'success' });
  log.info('imported earlier admin audit entries', { count: db.adminAudit.length });
}
let dirty = false;
const save = () => { dirty = true; };
setInterval(() => {
  if (!dirty) return; dirty = false;
  const t0 = Date.now();
  try { store.write(db); }
  catch (e) { dirty = true; log.error('realm data write failed; will retry', { file: DB_FILE, err: e }); return; }
  log.debug('realm data saved', { ms: Date.now() - t0 });
}, 1000).unref();
const flush = () => { if (dirty) { store.write(db); dirty = false; } };
const backupNow = () => {
  flush(); const f = store.backup();
  if (f) log.info('realm data backed up', { file: f });
  return f ? { file: path.basename(f) } : null;
};
try { backupNow(); } catch (e) { log.error('realm data backup failed', { err: e }); } // one copy as the server starts; then the backup job
const shutdown = sig => { log.info('shutting down', { signal: sig }); try { flush(); } catch (e) { log.error('final save failed', e); } log.flush(); process.exit(0); };
process.on('SIGINT', () => shutdown('SIGINT')); process.on('SIGTERM', () => shutdown('SIGTERM'));

// ---------------------------------------------------------------- accounts
// db tables are plain objects keyed by user input; a name like "constructor" or "__proto__" would
// otherwise resolve to an inherited Object.prototype member instead of "no such entry"
/** When each account last sent season scores (a light rate limit). */
const seasonScoreAt = new Map();
const own = (table, key) => Object.hasOwn(table, key) ? table[key] : undefined;
const scrypt = (pw, salt) => new Promise((res, rej) => crypto.scrypt(pw, salt, 64, { N: 16384, r: 8, p: 1 }, (e, k) => e ? rej(e) : res(k)));
const validName = n => typeof n === 'string' && /^[A-Za-z0-9_]{3,16}$/.test(n);
const validPw = p => typeof p === 'string' && p.length >= 8 && p.length <= 72;
const newToken = () => crypto.randomBytes(32).toString('hex');
function sessionFor(req, url) {
  const h = req.headers.authorization || '', tok = h.startsWith('Bearer ') ? h.slice(7) : url.searchParams.get('token');
  if (!tok || !/^[0-9a-f]{64}$/.test(tok)) return null;
  const s = db.sessions[tok]; if (!s) return null;
  if (s.exp < Date.now()) { delete db.sessions[tok]; save(); return null; }
  const acct = Object.values(db.accounts).find(a => a.id === s.uid); return acct && !db.bans[acct.id] ? { token: tok, acct } : null;
}
// login throttling: 10 failures per 10 minutes per ip and per username
const fails = new Map();
const throttled = key => { const f = fails.get(key); return f && f.n >= 10 && Date.now() - f.t < 600e3; };
const fail = key => { const f = fails.get(key); if (!f || Date.now() - f.t > 600e3) fails.set(key, { n: 1, t: Date.now() }); else f.n++; };
// housekeeping (the `sessions` job): stale throttle windows (one per name tried) and expired sessions otherwise pile up forever
function purgeSessions() {
  const now = Date.now();
  let windows = 0; for (const [k, f] of fails) if (now - f.t > 600e3) { fails.delete(k); windows++; }
  let n = 0; for (const t in db.sessions) if (db.sessions[t].exp < now) { delete db.sessions[t]; n++; }
  if (n) { save(); log.debug('expired sessions removed', { count: n }); }
  return { sessions: n, throttleWindows: windows };
}
const publicAcct = a => ({ id: a.id, uid: a.uid, name: a.name, created: a.created });
const isAdmin = acct => !!ADMIN_ACCOUNT_ID && acct.id.toLowerCase() === ADMIN_ACCOUNT_ID;
const isRoot = acct => !!ROOT_ACCOUNT_ID && acct.id.toLowerCase() === ROOT_ACCOUNT_ID;
// staffRoles may hold 'root' only when set by a localhost claim or the admin CLI (server/admin-cli.cjs)
const adminRoleFor = acct => !ADMIN_ENABLED ? 'player' : isRoot(acct) ? 'root' : isAdmin(acct) ? 'admin' : (['root', 'admin', 'moderator'].includes(db.staffRoles[acct.id]) ? db.staffRoles[acct.id] : 'player');
// does the realm already have someone who can run it?
const hasRealmAdmin = () => (!!ROOT_ACCOUNT_ID && !!accountById(ROOT_ACCOUNT_ID)) || (!!ADMIN_ACCOUNT_ID && !!accountById(ADMIN_ACCOUNT_ID)) || Object.values(db.staffRoles).some(r => r === 'root' || r === 'admin');
// a request made on the server's own computer, not through a proxy (a proxy on the same machine would look local)
const isLocalRequest = req => ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress) && !req.headers['x-forwarded-for'] && !req.headers['forwarded'];
const rolePermissions = {
  root: ['overview.view', 'players.view', 'players.moderate', 'settings.manage', 'staff.manage', 'accounts.create', 'audit.view', 'logs.view'],
  admin: ['overview.view', 'players.view', 'players.moderate', 'settings.manage', 'staff.manage', 'accounts.create', 'audit.view', 'logs.view'],
  moderator: ['overview.view', 'players.view', 'players.moderate', 'audit.view'],
  player: [],
};
const hasPermission = (acct, permission) => (rolePermissions[adminRoleFor(acct)] || []).includes(permission);
// ctx: { actor, actorId, ip, reqId }. Kept in realm.json for the in-game GM console and written to audit.log.
function addAdminAudit(ctx, action, target, details) {
  const entry = { at: Date.now(), actor: ctx.actor, action, target };
  if (details) entry.details = details;
  db.adminAudit.push(entry);
  if (db.adminAudit.length > 1000) db.adminAudit.splice(0, db.adminAudit.length - 1000);
  audit.record({ ...ctx, action: 'admin.' + action, target, details });
}
const REALMS = [
  { id: 'ardenhold', name: 'Ardenhold', type: 'Roleplay', status: 'online' },
  { id: 'ironreach', name: 'Ironreach', type: 'PvE', status: 'online' },
  { id: 'moonfall', name: 'Moonfall', type: 'PvE', status: 'online' },
  { id: 'stormwake', name: 'Stormwake', type: 'PvP', status: 'online' },
  { id: 'dawnspire', name: 'Dawnspire', type: 'Roleplay', status: 'online' },
  { id: 'emberwild', name: 'Emberwild', type: 'PvE', status: 'online' },
  { id: 'frostmarch', name: 'Frostmarch', type: 'PvP', status: 'online' },
  { id: 'starhaven', name: 'Starhaven', type: 'Seasonal', status: 'online' },
  { id: 'shadowfen', name: 'Shadowfen', type: 'Roleplay', status: 'online' },
];
function realmDirectory() {
  const base = REALMS.map((realm, index) => index === 0 ? { ...realm, name: db.realmSettings.realmName } : realm);
  return [...base, ...db.customRealms.filter(realm => realm && /^[a-z0-9-]{3,40}$/.test(realm.id) && typeof realm.name === 'string')];
}
function friendIds(uid) { return db.friendships[uid] || (db.friendships[uid] = []); }
function accountById(id) { return Object.values(db.accounts).find(a => a.id === id); }
function publicFriend(uid) {
  const acct = accountById(uid); if (!acct) return null;
  const online = [...clients.values()].some(c => c.uid === uid);
  return { id: acct.id, name: acct.name, online };
}

// ---------------------------------------------------------------- loot tables (see server/loot.cjs, docs/LOOT_TABLES.md)
// The same tables the game rolls; the realm can roll drops itself so they don't depend on the client.
const LOOT_TABLES_FILE = process.env.GBQ_LOOT_TABLES || path.join(ROOT, 'src', 'app', 'dw', 'data', 'lootTables.json');
const EQUIPMENT_FILE = process.env.GBQ_EQUIPMENT || path.join(ROOT, 'public', 'res', 'equipment.json');
const LOOT_ROLLS_PER_MINUTE = +process.env.GBQ_LOOT_ROLLS_PER_MINUTE || 60;
let loot = null;
try {
  loot = createLootRoller({ tables: JSON.parse(fs.readFileSync(LOOT_TABLES_FILE, 'utf8')), equipment: JSON.parse(fs.readFileSync(EQUIPMENT_FILE, 'utf8')) });
} catch (e) { log.warn('loot tables unavailable; /api/loot is off', { file: LOOT_TABLES_FILE, err: e }); }
const lootWindows = new Map(); // account id -> recent roll times
const listingWindows = new Map(); // account id -> recent auction listing times
const LISTINGS_PER_MINUTE = +process.env.GBQ_LISTINGS_PER_MINUTE || 10;
const idempotency = authority.createIdempotency(db.idempotency);
// routes where a retried request must not repeat its effect; the client sends an Idempotency-Key
const pendingRegistrations = new Set(); // lower-cased names being registered right now
const IDEMPOTENT_ROUTES = new Set(['POST /api/market', 'POST /api/market/buy', 'POST /api/market/cancel', 'POST /api/market/claim', 'POST /api/season/claim']);

// ---------------------------------------------------------------- world servers (server/world/, docs/WORLD_SERVER.md)
// World servers host the live worlds. They report here every few seconds; a signed-in player gets a
// short-lived join ticket for a world and connects to the server hosting it. Off unless
// GBQ_WORLD_SECRET (32+ characters, the same on every world server) is set.
const WORLD_SECRET = process.env.GBQ_WORLD_SECRET || '';
const WORLD_SERVERS_ENABLED = tickets.secretIsValid(WORLD_SECRET);
if (WORLD_SECRET && !WORLD_SERVERS_ENABLED) log.warn(`GBQ_WORLD_SECRET is shorter than ${tickets.MIN_SECRET_LENGTH} characters; world servers are off`);
const WORLD_SERVER_TTL_MS = 30 * 1000;
const worldServers = new Map(); // serverId -> { endpoint, worlds: Map<worldId, { players, maxPlayers }>, seen }
/** The live world server hosting a world, or undefined. */
function worldHost(worldId) {
  const t = Date.now();
  for (const [id, ws] of worldServers) {
    if (t - ws.seen > WORLD_SERVER_TTL_MS) { worldServers.delete(id); log.warn('world server stopped reporting; its worlds are offline', { serverId: id }); continue; }
    const w = ws.worlds.get(worldId);
    if (w) return { serverId: id, endpoint: ws.endpoint, players: w.players, maxPlayers: w.maxPlayers };
  }
  return undefined;
}
/** With world servers on, a world is online only while a world server hosts it. */
function withWorldHosts(worlds) {
  if (!WORLD_SERVERS_ENABLED) return worlds;
  return worlds.map((w) => {
    const host = worldHost(w.id);
    if (!host) return { ...w, hosted: false, endpoint: null, status: 'offline' };
    const players = w.players + host.players, maxPlayers = Math.min(w.maxPlayers, host.maxPlayers);
    return { ...w, hosted: true, endpoint: host.endpoint, players, maxPlayers, status: players >= maxPlayers ? 'full' : 'online' };
  });
}
const constantTimeEqual = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };

/** Moves expired auction listings back to their sellers (the `market-expiry` job, and before market requests). */
function expireListings(now = Date.now()) {
  db.market = db.market || {}; db.proceeds = db.proceeds || {};
  let n = 0;
  for (const [id, l] of Object.entries(db.market)) {
    if (l.expires >= now) continue;
    (db.proceeds[l.seller] ||= { gold: 0, returned: [] }).returned.push(l); delete db.market[id]; n++;
    ledger.record({ action: 'market.expire', actor: l.sellerName, actorId: l.seller, target: id, details: { price: l.price } });
  }
  if (n) save();
  return { expired: n };
}

// ---------------------------------------------------------------- live realm (SSE)
const clients = new Map(); // peer -> { res, uid, name, presence }
const chatWindows = new Map();
const peerList = (realmId, worldId) => [...clients.entries()]
  .filter(([, c]) => c.realmId === realmId && c.worldId === worldId)
  .map(([peer, c]) => ({ peer, presence: c.presence || {}, kind: 'viewer', name: c.name, realmId: c.realmId, worldId: c.worldId }));
function send(res, event, data) { res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`); }
function broadcastPeers(left = []) {
  for (const [peer, c] of clients) {
    const list = peerList(c.realmId, c.worldId);
    send(c.res, 'peers', { peers: list.map(p => ({ ...p, sameTab: p.peer === peer })), left: left.map(p => ({ peer: p })) });
  }
}
function worldCounts() {
  const counts = {};
  for (const c of clients.values()) counts[c.worldId] = (counts[c.worldId] || 0) + 1;
  return counts;
}
setInterval(() => { for (const c of clients.values()) c.res.write(': ping\n\n'); }, 25000).unref();

// ---------------------------------------------------------------- http helpers
const SEC = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'X-Frame-Options': 'SAMEORIGIN' };
function json(res, code, obj) { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...SEC }); res.end(JSON.stringify(obj)); }
function body(req, limit = MAX_BODY) {
  return new Promise((resolve, reject) => {
    let n = 0; const chunks = [];
    req.on('data', c => { n += c.length; if (n > limit) { reject(Object.assign(new Error('too large'), { code: 413 })); req.destroy(); } else chunks.push(c); });
    req.on('end', () => {
      let v; try { v = chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}; } catch (e) { return reject(Object.assign(new Error('bad json'), { code: 400 })); }
      // every route destructures an object; null, arrays and bare values used to crash with a 500
      if (!v || typeof v !== 'object' || Array.isArray(v)) return reject(Object.assign(new Error('body must be a JSON object'), { code: 400 }));
      resolve(v);
    });
    req.on('error', reject);
  });
}
// ---------------------------------------------------------------- game client (the Vite build in dist/)
const DIST = path.resolve(process.env.GBQ_CLIENT_DIR || path.join(ROOT, 'dist'));
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.map': 'application/json; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.ico': 'image/x-icon',
  '.ogg': 'audio/ogg', '.m4a': 'audio/mp4', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.woff': 'font/woff', '.woff2': 'font/woff2',
  '.ttf': 'font/ttf', '.wasm': 'application/wasm',
};
/** Resolves a URL path to a file inside dist/, or null when it would leave dist/. */
function clientFile(p) {
  let rel; try { rel = decodeURIComponent(p); } catch (e) { return null; }
  if (rel.includes('\0')) return null;
  if (rel.endsWith('/')) rel += 'index.html';
  const file = path.resolve(DIST, '.' + rel);
  return file === DIST || file.startsWith(DIST + path.sep) ? file : null;
}
function serveClient(res, p) {
  const file = clientFile(p);
  if (!file) { res.writeHead(404, SEC); return res.end('Not found'); }
  fs.readFile(file, (e, buf) => {
    if (e) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', ...SEC });
      return res.end(p === '/' ? 'The game is not built yet: run `npm run build`, then restart the server.' : 'Not found');
    }
    const ext = path.extname(file).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=3600', ...SEC });
    res.end(buf);
  });
}

// ---------------------------------------------------------------- routes
// client IP: the socket address, or X-Forwarded-For when GBQ_TRUST_PROXY=1 (only behind your own reverse proxy)
const TRUST_PROXY = process.env.GBQ_TRUST_PROXY === '1';
const clientIp = req => (TRUST_PROXY && String(req.headers['x-forwarded-for'] || '').split(',')[0].trim()) || req.socket.remoteAddress || '?';
const SLOW_MS = +process.env.GBQ_SLOW_MS || 1000;

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`), p = url.pathname, ip = clientIp(req);
  // every response carries X-Request-Id so a player's error report can be matched to the debug log
  const reqId = crypto.randomBytes(6).toString('hex'), t0 = process.hrtime.bigint();
  res.setHeader('X-Request-Id', reqId);
  let who = null; // account name once the session is known
  res.on('finish', () => {
    if (p === '/api/stream') return; // long-lived; logged on open/close instead
    const ms = Number(process.hrtime.bigint() - t0) / 1e6, line = { reqId, method: req.method, path: p, status: res.statusCode, ms: +ms.toFixed(1), ip };
    if (who) line.account = who;
    if (res.statusCode >= 500) log.error('request failed', line);
    else if (ms > SLOW_MS) log.warn('slow request', line);
    else log.debug('request', line);
  });
  const A = event => audit.record({ ip, reqId, ...event }); // audit with request context
  try {
    // Hide the control plane and deny every admin API route unless explicitly enabled.
    if (!ADMIN_ENABLED && (p === '/admin' || p.startsWith('/admin/') || p.startsWith('/api/admin/'))) return json(res, 404, { error: 'Not found.' });
    if (!p.startsWith('/api/')) {
      if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, SEC); return res.end('Method not allowed'); }
      return serveClient(res, p);
    }

    if (p === '/api/health') return json(res, 200, { ok: true, worldServers: WORLD_SERVERS_ENABLED ? [...worldServers.keys()].filter(id => Date.now() - worldServers.get(id).seen <= WORLD_SERVER_TTL_MS).length : null, game: GAME_NAME, realm: db.realmSettings.realmName, regionId: SERVER_REGION_ID, maintenance: db.realmSettings.maintenance, players: clients.size, accounts: Object.keys(db.accounts).length, realms: realmDirectory(), realmCount: realmDirectory().length, maxRealms: MAX_REALMS, regions: REGIONS.map(({ id, code, name }) => ({ id, code, name })) });
    // world servers report the worlds they host (authorised by the shared world secret, not a player session)
    if (p === '/api/internal/world-servers/heartbeat' && req.method === 'POST') {
      if (!WORLD_SERVERS_ENABLED) return json(res, 404, { error: 'World servers are not enabled on this realm.' });
      const auth = String(req.headers.authorization || '');
      if (!auth.startsWith('Bearer ') || !constantTimeEqual(auth.slice(7), WORLD_SECRET)) {
        A({ action: 'world.heartbeat', actor: 'world-server', outcome: 'denied', details: { reason: 'bad_secret' } });
        return json(res, 401, { error: 'Bad world secret.' });
      }
      const b = await body(req);
      const serverId = typeof b.serverId === 'string' && /^[\w.-]{1,64}$/.test(b.serverId) ? b.serverId : null;
      if (!serverId) return json(res, 400, { error: 'serverId: 1-64 letters, digits, . _ or -.' });
      if (b.leaving === true) { worldServers.delete(serverId); log.info('world server left', { serverId }); return json(res, 200, { ok: true, worlds: [] }); }
      let endpoint;
      try { endpoint = new URL(String(b.endpoint || '')); } catch (e) { endpoint = null; }
      if (!endpoint || !['ws:', 'wss:'].includes(endpoint.protocol)) return json(res, 400, { error: 'endpoint must be a ws:// or wss:// URL.' });
      const realms = realmDirectory(), hosted = new Map(), accepted = [];
      for (const w of Array.isArray(b.worlds) ? b.worlds.slice(0, 500) : []) {
        const id = w && typeof w.id === 'string' ? w.id : '';
        const realmId = id.replace(/-world-\d{2,3}$/, '');
        const world = resolveWorld(realms, db.realmSettings, realmId, id);
        if (!world) continue; // not a world of this realm
        const other = [...worldServers].find(([sid, ws]) => sid !== serverId && Date.now() - ws.seen <= WORLD_SERVER_TTL_MS && ws.worlds.has(id));
        if (other) { log.warn('two world servers claim one world; keeping the first', { world: id, kept: other[0], refused: serverId }); continue; }
        hosted.set(id, { players: Math.max(0, Math.floor(+w.players) || 0), maxPlayers: Math.max(1, Math.min(world.maxPlayers, Math.floor(+w.maxPlayers) || world.maxPlayers)) });
        accepted.push({ id, name: world.name });
      }
      const fresh = !worldServers.has(serverId);
      worldServers.set(serverId, { endpoint: endpoint.toString(), worlds: hosted, seen: Date.now() });
      if (fresh) { log.info('world server joined', { serverId, endpoint: endpoint.toString(), worlds: accepted.length }); A({ action: 'world.server.join', actor: serverId, target: endpoint.toString(), details: { worlds: accepted.map(w => w.id) } }); }
      return json(res, 200, { ok: true, worlds: accepted });
    }
    if (p === '/api/loot/tables' && req.method === 'GET') {
      if (!loot) return json(res, 503, { error: 'Loot tables are not available on this realm.' });
      return json(res, 200, { sources: loot.publicTables() });
    }
    // season calendar from the server's clock: season, ISO week and its objectives, monthly event
    if (p === '/api/season' && req.method === 'GET') return json(res, 200, season.schedule());
    if (p === '/api/realms' && req.method === 'GET') {
      const counts = worldCounts();
      const realms = realmDirectory().map(realm => {
        const worlds = withWorldHosts(listWorlds([realm], db.realmSettings, counts));
        const onlinePlayers = worlds.reduce((sum, world) => sum + world.players, 0);
        const capacity = worlds.reduce((sum, world) => sum + world.maxPlayers, 0);
        return { ...realm, worldCount: worlds.length, worldPlayerCapacity: db.realmSettings.worldPlayerCapacity, onlinePlayers, totalCapacity: capacity, status: onlinePlayers >= capacity ? 'full' : 'online' };
      });
      return json(res, 200, { realms, maxRealms: MAX_REALMS, availableRealmSlots: Math.max(0, MAX_REALMS - realms.length) });
    }
    if (p === '/api/regions' && req.method === 'GET') {
      const realmId = String(url.searchParams.get('realm') || '');
      if (!realmDirectory().some(realm => realm.id === realmId)) return json(res, 400, { error: 'Choose a valid realm.' });
      const regions = listRegions(realmId, db.realmSettings, worldCounts(), SERVER_REGION_ID, REGION_ENDPOINTS);
      return json(res, 200, { realmId, activeRegionId: SERVER_REGION_ID, regions, totalWorlds: regions.reduce((sum, region) => sum + region.worldCount, 0), dataCenterCount: REGIONS.reduce((sum, region) => sum + region.dataCenters.length, 0) });
    }
    if (p === '/api/worlds' && req.method === 'GET') {
      const realmId = String(url.searchParams.get('realm') || '');
      if (!realmDirectory().some(realm => realm.id === realmId)) return json(res, 400, { error: 'Choose a valid realm.' });
      const realmList = realmDirectory();
      const regionId = url.searchParams.get('region');
      if (regionId && !REGION_IDS.has(regionId)) return json(res, 400, { error: 'Choose a valid region.' });
      const worlds = withWorldHosts(listWorlds(realmList, db.realmSettings, worldCounts())).filter(world => world.realmId === realmId && (!regionId || world.regionId === regionId));
      return json(res, 200, { realmId, regionId: regionId || null, worlds, worldCount: worlds.length, totalWorldsPerRealm: db.realmSettings.worldCount, maxPlayersPerWorld: db.realmSettings.worldPlayerCapacity });
    }

    if (p === '/api/matchmaking' && req.method === 'GET') {
      const preferredRealmId = url.searchParams.get('realm');
      const preferredRegionId = url.searchParams.get('region');
      if (preferredRegionId && !REGION_IDS.has(preferredRegionId)) return json(res, 400, { error: 'Choose a valid region.' });
      const realms = realmDirectory();
      if (preferredRealmId && !realms.some(realm => realm.id === preferredRealmId)) return json(res, 400, { error: 'Choose a valid realm.' });
      const counts = worldCounts();
      const candidates = withWorldHosts(listWorlds(realms, db.realmSettings, counts))
        .filter(world => world.players < world.maxPlayers && world.status !== 'offline')
        .filter(world => world.regionId === SERVER_REGION_ID || REGION_ENDPOINTS[world.regionId])
        .sort((a, b) => {
          const aPreferred = Number(a.realmId === preferredRealmId) * 2 + Number(a.regionId === preferredRegionId);
          const bPreferred = Number(b.realmId === preferredRealmId) * 2 + Number(b.regionId === preferredRegionId);
          return bPreferred - aPreferred || a.players / a.maxPlayers - b.players / b.maxPlayers || a.index - b.index;
        });
      if (candidates.length) {
        const world = candidates[0];
        return json(res, 200, { status: 'available', selected: { ...world, endpoint: REGION_ENDPOINTS[world.regionId] || null }, reason: world.realmId === preferredRealmId ? 'preferred-realm-available' : 'overflow-realm-or-world', alternativesChecked: realms.length * db.realmSettings.worldCount });
      }
      // an overflow realm has no world server behind it, so with world servers on, players wait instead
      if (realms.length < MAX_REALMS && !WORLD_SERVERS_ENABLED) {
        const nextNumber = db.customRealms.length + 1;
        let id = 'overflow-' + String(nextNumber).padStart(3, '0');
        while (realms.some(realm => realm.id === id)) id = 'overflow-' + String(Number(id.slice(-3)) + 1).padStart(3, '0');
        const realm = { id, name: 'Frontier Realm ' + String(nextNumber).padStart(3, '0'), type: 'PvE', status: 'online', createdAt: Date.now(), generated: true, overflow: true };
        db.customRealms.push(realm);
        save();
        const world = listWorlds([realm], db.realmSettings, counts).find(item => item.regionId === SERVER_REGION_ID);
        if (world) return json(res, 201, { status: 'overflow-created', selected: world, createdRealm: realm, reason: 'all-existing-worlds-full' });
      }
      return json(res, 503, { status: 'full', error: 'All hosted worlds and realms are full. Please wait for a place or try again shortly.', queueRecommended: true, retryAfterSeconds: 15, maxRealms: MAX_REALMS });
    }

    if (p === '/api/register' && req.method === 'POST') {
      if (!db.realmSettings.registrationOpen || db.realmSettings.maintenance) return json(res, 503, { error: 'New account registration is currently unavailable.' });
      const { username, password } = await body(req);
      if (!validName(username)) return json(res, 400, { error: 'Username: 3-16 letters, digits or _.' });
      if (!validPw(password)) return json(res, 400, { error: 'Password: 8-72 characters.' });
      const key = username.toLowerCase(); if (own(db.accounts, key) || pendingRegistrations.has(key)) return json(res, 409, { error: 'That name is taken.' });
      if (throttled('reg:' + ip)) { A({ action: 'auth.register', actor: username, outcome: 'throttled' }); log.warn('registration throttled', { ip, reqId }); return json(res, 429, { error: 'Too many attempts. Try later.' }); }
      fail('reg:' + ip); // count registrations per ip too
      // Reserve the name before the async hash so concurrent requests for it cannot both succeed.
      pendingRegistrations.add(key);
      let salt, hash;
      try { salt = crypto.randomBytes(16).toString('hex'); hash = (await scrypt(password, salt)).toString('hex'); } finally { pendingRegistrations.delete(key); }
      const acct = { id: crypto.randomUUID(), name: username, salt, hash, created: Date.now(), lastLogin: Date.now() };
      db.accounts[key] = acct; const token = newToken(); db.sessions[token] = { uid: acct.id, exp: Date.now() + TOKEN_DAYS * 864e5 }; save();
      A({ action: 'auth.register', actor: acct.name, actorId: acct.id }); who = acct.name;
      return json(res, 201, { token, account: publicAcct(acct) });
    }
    if (p === '/api/login' && req.method === 'POST') {
      const { username, password } = await body(req);
      const key = String(username || '').toLowerCase();
      const tried = key.slice(0, 32).replace(/[^\w.-]/g, '?'); // attempted name, sanitised; never the password
      if (throttled('ip:' + ip) || throttled('u:' + key)) { A({ action: 'auth.login', actor: tried, outcome: 'throttled' }); log.warn('login throttled', { ip, name: tried, reqId }); return json(res, 429, { error: 'Too many attempts. Try again in a few minutes.' }); }
      const acct = own(db.accounts, key);
      const salt = acct ? acct.salt : '00', want = acct ? Buffer.from(acct.hash, 'hex') : Buffer.alloc(64);
      const got = await scrypt(String(password || ''), salt); // always hash, so timing does not reveal which names exist
      if (!acct || !crypto.timingSafeEqual(got, want)) {
        fail('ip:' + ip); fail('u:' + key);
        A({ action: 'auth.login', actor: acct ? acct.name : tried, actorId: acct ? acct.id : null, outcome: 'failure', details: { reason: acct ? 'wrong_password' : 'unknown_account' } });
        return json(res, 401, { error: 'Wrong name or password.' });
      }
      if (db.bans[acct.id]) { A({ action: 'auth.login', actor: acct.name, actorId: acct.id, outcome: 'denied', details: { reason: 'suspended' } }); return json(res, 403, { error: 'This account is suspended.' }); }
      if (db.realmSettings.maintenance && !['root', 'admin'].includes(adminRoleFor(acct))) { A({ action: 'auth.login', actor: acct.name, actorId: acct.id, outcome: 'denied', details: { reason: 'maintenance' } }); return json(res, 503, { error: 'The realm is under maintenance. Please try again later.' }); }
      fails.delete('u:' + key);
      acct.lastLogin = Date.now(); const token = newToken(); db.sessions[token] = { uid: acct.id, exp: Date.now() + TOKEN_DAYS * 864e5 }; save();
      const role = adminRoleFor(acct);
      A({ action: 'auth.login', actor: acct.name, actorId: acct.id, details: role !== 'player' ? { role } : undefined }); who = acct.name;
      return json(res, 200, { token, account: publicAcct(acct) });
    }

    const sess = sessionFor(req, url);
    if (!sess) {
      // unauthenticated calls to staff routes are worth recording; ordinary expired sessions are not
      if (p.startsWith('/api/admin/')) A({ action: 'admin.access', actor: null, target: p, outcome: 'denied', details: { reason: 'no_session' } });
      return json(res, 401, { error: 'Log in first.' });
    }
    const uid = sess.acct.id; who = sess.acct.name;
    const actx = { actor: sess.acct.name, actorId: uid, ip, reqId }; // audit context for this caller
    const deny = (why = 'permission', message = 'Permission denied.') => { A({ ...actx, action: 'admin.access', target: `${req.method} ${p}`, outcome: 'denied', details: { reason: why, role: adminRoleFor(sess.acct) } }); return json(res, 403, { error: message }); };

    if (db.realmSettings.maintenance && !['root', 'admin'].includes(adminRoleFor(sess.acct)) && !p.startsWith('/api/admin/') && !['/api/logout', '/api/me'].includes(p)) return json(res, 503, { error: 'The realm is under maintenance. Please try again later.' });

    // Idempotency-Key: a retried economic request (say after a dropped connection) gets the first
    // answer again instead of buying, listing or claiming twice. `reply` remembers the answer.
    let reply = (code, obj) => json(res, code, obj);
    const route = `${req.method} ${p}`, idemKey = req.headers['idempotency-key'];
    if (idemKey !== undefined && IDEMPOTENT_ROUTES.has(route)) {
      const step = idempotency.begin(uid, String(idemKey), route);
      if (step.error) return json(res, 400, { error: step.error });
      if (step.conflict) return json(res, 409, { error: step.conflict });
      if (step.replay) { res.setHeader('Idempotent-Replayed', 'true'); return json(res, step.replay.status, step.replay.body); }
      reply = (code, obj) => { step.finish(code, obj); save(); return json(res, code, obj); };
      // an answer that did not go through reply() (a thrown error, a disabled feature) is not
      // remembered, so the same key can be retried
      res.on('finish', () => step.abandon());
    }
    const L = (event) => ledger.record({ actor: sess.acct.name, actorId: uid, ip, reqId, ...event, details: { ...event.details, ...(idemKey ? { idemKey: String(idemKey).slice(0, 64) } : {}) } });


    if (p.startsWith('/api/admin/')) {
      // first-run bootstrap: on a realm with no root/admin, an account signed in on the server's own computer
      // can claim root. Never possible remotely, through a proxy, or once any admin exists.
      if (p === '/api/admin/claim' && req.method === 'POST') {
        if (!isLocalRequest(req)) { A({ ...actx, action: 'admin.claim', target: 'realm', outcome: 'denied', details: { reason: 'not_local' } }); return json(res, 403, { error: 'Claim admin from the computer running the realm server.' }); }
        if (hasRealmAdmin()) { A({ ...actx, action: 'admin.claim', target: 'realm', outcome: 'denied', details: { reason: 'admin_exists' } }); return json(res, 409, { error: 'This realm already has an admin.' }); }
        db.staffRoles[uid] = 'root'; addAdminAudit(actx, 'claim', sess.acct.name, { role: 'root', via: 'localhost' }); save();
        log.info('realm admin claimed', { account: sess.acct.name, reqId });
        return json(res, 200, { ok: true, role: 'root', permissions: rolePermissions.root });
      }
      if (p === '/api/admin/me' && req.method === 'GET') {
        const role = adminRoleFor(sess.acct);
        // the game client probes this for every player to decide whether to show staff tools: not an audit event
        if (role === 'player') { log.debug('staff role probe: not staff', { reqId, account: sess.acct.name }); return json(res, 403, { error: 'This account has no staff permissions.' }); }
        return json(res, 200, { account: publicAcct(sess.acct), role, permissions: rolePermissions[role] });
      }
      if (p === '/api/admin/overview' && req.method === 'GET') {
        if (!hasPermission(sess.acct, 'overview.view')) return deny();
        return json(res, 200, { realm: db.realmSettings.realmName, maintenance: db.realmSettings.maintenance, online: clients.size, accounts: Object.keys(db.accounts).length, bans: Object.keys(db.bans).length, activeListings: Object.keys(db.market || {}).length, activeInvites: Object.values(db.inviteCodes).filter(i => i.expiresAt > Date.now()).length });
      }
      if (p === '/api/admin/players' && req.method === 'GET') {
        if (!hasPermission(sess.acct, 'players.view')) return deny();
        return json(res, 200, { players: Object.values(db.accounts).map(a => ({ id: a.id, name: a.name, created: a.created, lastLogin: a.lastLogin || null, online: [...clients.values()].some(c => c.uid === a.id), banned: !!db.bans[a.id], role: adminRoleFor(a) })).sort((a, b) => b.created - a.created).slice(0, 200) });
      }
      if (p === '/api/admin/realms' && req.method === 'POST') {
        if (!hasPermission(sess.acct, 'settings.manage')) return deny();
        const input = await body(req);
        const name = String(input.name || '').trim().replace(/[\u0000-\u001F\u007F]/g, '').slice(0, 40);
        const id = String(input.id || name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')).slice(0, 40);
        if (!name || !/^[a-z0-9-]{3,40}$/.test(id)) return json(res, 400, { error: 'Provide a realm name and a 3–40 character lowercase realm id.' });
        const realms = realmDirectory();
        if (realms.length >= MAX_REALMS) return json(res, 409, { error: 'Realm capacity reached. Increase the deployment shard limit before adding another realm.', maxRealms: MAX_REALMS });
        if (realms.some(realm => realm.id === id || realm.name.toLowerCase() === name.toLowerCase())) return json(res, 409, { error: 'A realm with that id or name already exists.' });
        const realm = { id, name, type: ['PvE', 'PvP', 'Roleplay', 'Seasonal'].includes(input.type) ? input.type : 'PvE', status: 'online', createdAt: Date.now(), generated: true };
        db.customRealms.push(realm);
        addAdminAudit(actx, 'realm.create', id, { name, type: realm.type }); save();
        return json(res, 201, { realm, worldCount: db.realmSettings.worldCount, worldPlayerCapacity: db.realmSettings.worldPlayerCapacity });
      }
      if (p === '/api/admin/settings' && req.method === 'GET') {
        if (!hasPermission(sess.acct, 'settings.manage')) return deny();
        return json(res, 200, { settings: db.realmSettings });
      }
      if (p === '/api/admin/settings' && req.method === 'PUT') {
        if (!hasPermission(sess.acct, 'settings.manage')) return deny();
        const input = await body(req);
        const current = db.realmSettings;
        const booleanKeys = ['maintenance', 'registrationOpen', 'chatEnabled', 'marketplaceEnabled', 'invitesEnabled', 'socialEnabled', 'cloudSavesEnabled', 'leaderboardEnabled', 'livePlayEnabled'];
        const numberRanges = { maxListingsPerPlayer: [1, 20], maxInviteCodesPerPlayer: [1, 20], inviteTtlMinutes: [1, 60], chatMessagesPer10Seconds: [1, 20], maxSaveBytes: [65536, MAX_SAVE], worldCount: [1, MAX_WORLDS_PER_REALM], worldPlayerCapacity: [1, MAX_PLAYERS_PER_WORLD] };
        const allowed = new Set(['realmName', ...booleanKeys, ...Object.keys(numberRanges)]);
        if (!input || typeof input !== 'object' || Array.isArray(input) || Object.keys(input).some(key => !allowed.has(key))) return json(res, 400, { error: 'Unknown or invalid settings.' });
        const next = { ...current };
        if (Object.hasOwn(input, 'realmName')) {
          const name = String(input.realmName).trim().replace(/[\u0000-\u001F\u007F]/g, '').slice(0, 40);
          if (!name) return json(res, 400, { error: 'Realm name is required.' });
          next.realmName = name;
        }
        for (const key of booleanKeys) if (Object.hasOwn(input, key)) {
          if (typeof input[key] !== 'boolean') return json(res, 400, { error: `${key} must be true or false.` });
          next[key] = input[key];
        }
        for (const [key, [min, max]] of Object.entries(numberRanges)) if (Object.hasOwn(input, key)) {
          if (!Number.isInteger(input[key]) || input[key] < min || input[key] > max) return json(res, 400, { error: `${key} must be an integer from ${min} to ${max}.` });
          next[key] = input[key];
        }
        const changed = Object.keys(next).filter(key => next[key] !== current[key]);
        db.realmSettings = next;
        if ((next.maintenance && !current.maintenance) || (!next.livePlayEnabled && current.livePlayEnabled)) {
          for (const [peer, live] of clients) {
            const owner = accountById(live.uid);
            if (!next.livePlayEnabled || (next.maintenance && owner && !['root', 'admin'].includes(adminRoleFor(owner)))) { live.res.end(); clients.delete(peer); }
          }
          broadcastPeers();
        }
        if (changed.length) { addAdminAudit(actx, 'settings.update', 'realm', { changed }); save(); }
        return json(res, 200, { settings: db.realmSettings });
      }
      if (p === '/api/admin/accounts' && req.method === 'POST') {
        if (!hasPermission(sess.acct, 'accounts.create')) return deny();
        const input = await body(req), username = input.username, password = input.password, role = input.role || 'player';
        if (!validName(username)) return json(res, 400, { error: 'Username: 3-16 letters, digits or _.' });
        if (!validPw(password)) return json(res, 400, { error: 'Password: 8-72 characters.' });
        if (!['player', 'moderator', 'admin'].includes(role)) return json(res, 400, { error: 'Role must be player, moderator or admin.' });
        if (role === 'admin' && adminRoleFor(sess.acct) !== 'root') return json(res, 403, { error: 'Only root can create admin accounts.' });
        const key = username.toLowerCase();
        if (own(db.accounts, key)) return json(res, 409, { error: 'That name is already taken.' });
        const salt = crypto.randomBytes(16).toString('hex');
        const acct = { id: crypto.randomUUID(), name: username, salt, hash: (await scrypt(password, salt)).toString('hex'), created: Date.now(), lastLogin: null };
        db.accounts[key] = acct;
        if (role !== 'player') db.staffRoles[acct.id] = role;
        addAdminAudit(actx, 'account.create', acct.name, { role }); save();
        return json(res, 201, { account: publicAcct(acct), role });
      }
      if (p === '/api/admin/permissions' && req.method === 'GET') {
        if (!hasPermission(sess.acct, 'staff.manage')) return deny();
        const staff = Object.values(db.accounts).filter(a => adminRoleFor(a) !== 'player').map(a => ({ id: a.id, name: a.name, role: adminRoleFor(a) }));
        return json(res, 200, { roles: rolePermissions, staff });
      }
      const roleMatch = p.match(/^\/api\/admin\/players\/([0-9a-f-]{36})\/role$/i);
      if (roleMatch && req.method === 'PUT') {
        if (!hasPermission(sess.acct, 'staff.manage')) return deny();
        const target = accountById(roleMatch[1]);
        if (!target) return json(res, 404, { error: 'Account not found.' });
        if (isRoot(target) || isAdmin(target)) return json(res, 400, { error: 'Environment-configured root/admin accounts cannot be changed here.' });
        if (adminRoleFor(target) === 'root') return json(res, 400, { error: 'Root accounts are changed with the admin CLI (npm run admin).' });
        if (adminRoleFor(target) === 'admin' && adminRoleFor(sess.acct) !== 'root') return json(res, 403, { error: 'Only root can change admin accounts.' });
        const input = await body(req), role = input.role;
        if (!['player', 'moderator', 'admin'].includes(role)) return json(res, 400, { error: 'Role must be player, moderator or admin.' });
        if (role === 'admin' && adminRoleFor(sess.acct) !== 'root') return json(res, 403, { error: 'Only root can assign admin access.' });
        if (role !== 'player') db.staffRoles[target.id] = role;
        else delete db.staffRoles[target.id];
        addAdminAudit(actx, 'staff.role', target.name, { role }); save();
        return json(res, 200, { ok: true, role });
      }
      // GET /api/admin/audit?action=auth.&actor=&target=&outcome=failure&ip=&since=<ms>&limit=100
      //   action matches exactly or by prefix: "auth" / "auth." / "auth.*" all match auth.login, auth.register...
      if (p === '/api/admin/audit' && req.method === 'GET') {
        if (!hasPermission(sess.acct, 'audit.view')) return deny();
        const q = Object.fromEntries(url.searchParams), limit = Math.max(1, Math.min(1000, parseInt(q.limit, 10) || 100));
        const entries = audit.query({ limit, action: q.action || '', actor: q.actor || '', target: q.target || '', outcome: q.outcome || '', ip: q.ip || '', since: +q.since || 0 });
        return json(res, 200, { entries, seq: audit.seq });
      }
      // GET /api/admin/audit/verify -> { ok, checked, head } or { ok:false, seq, error }: detects edited or removed entries
      if (p === '/api/admin/audit/verify' && req.method === 'GET') {
        if (!hasPermission(sess.acct, 'audit.view')) return deny();
        const result = audit.verify();
        A({ ...actx, action: 'admin.audit.verify', target: 'audit.log', outcome: result.ok ? 'success' : 'failure', details: result.ok ? { checked: result.checked } : { seq: result.seq, error: result.error } });
        if (!result.ok) log.error('audit chain verification failed', result);
        return json(res, 200, result);
      }
      // GET /api/admin/logs?level=warn&q=text&limit=200 -> debug log, newest first (root/admin only)
      if (p === '/api/admin/logs' && req.method === 'GET') {
        if (!hasPermission(sess.acct, 'logs.view')) return deny();
        const q = Object.fromEntries(url.searchParams), limit = Math.max(1, Math.min(1000, parseInt(q.limit, 10) || 200));
        return json(res, 200, { level: log.level, entries: log.tail({ limit, level: q.level || 'debug', q: String(q.q || '').slice(0, 80) }) });
      }
      // PUT /api/admin/logs/level { level } -> change verbosity without a restart (root/admin only)
      if (p === '/api/admin/logs/level' && req.method === 'PUT') {
        if (!hasPermission(sess.acct, 'logs.view')) return deny();
        const { level } = await body(req);
        if (!['error', 'warn', 'info', 'debug'].includes(level)) return json(res, 400, { error: 'Level must be error, warn, info or debug.' });
        const from = log.level; log.setLevel(level);
        A({ ...actx, action: 'admin.logs.level', target: 'debug.log', details: { from, to: level } }); log.info('log level changed', { from, to: level, by: sess.acct.name });
        return json(res, 200, { level });
      }
      const banMatch = p.match(/^\/api\/admin\/players\/([0-9a-f-]{36})\/(ban|unban)$/i);
      if (banMatch && req.method === 'POST') {
        if (!hasPermission(sess.acct, 'players.moderate')) return deny();
        const targetId = banMatch[1], action = banMatch[2].toLowerCase(), target = accountById(targetId);
        if (!target) return json(res, 404, { error: 'Account not found.' });
        if (targetId === uid) return json(res, 400, { error: 'You cannot suspend your own admin account.' });
        const rank = { player: 0, moderator: 1, admin: 2, root: 3 };
        if (rank[adminRoleFor(target)] >= rank[adminRoleFor(sess.acct)]) return json(res, 403, { error: 'You cannot suspend an account with equal or higher staff access.' });
        if (action === 'ban') {
          const input = await body(req), reason = String(input.reason || 'Admin action').replace(/[\u0000-\u001F\u007F]/g, '').slice(0, 160);
          db.bans[targetId] = { reason, at: Date.now(), by: sess.acct.name };
          let revoked = 0; for (const token of Object.keys(db.sessions)) if (db.sessions[token].uid === targetId) { delete db.sessions[token]; revoked++; }
          log.info('account suspended; sessions revoked', { target: target.name, revoked, by: sess.acct.name });
          for (const [peer, live] of clients) if (live.uid === targetId) { live.res.end(); clients.delete(peer); }
          broadcastPeers();
        } else delete db.bans[targetId];
        addAdminAudit(actx, action, target.name, action === 'ban' ? { reason: db.bans[targetId].reason } : undefined);
        save(); return json(res, 200, { ok: true });
      }
      // GET /api/admin/jobs -> scheduled jobs; POST /api/admin/jobs/<name>/run -> run one now
      if (p === '/api/admin/jobs' && req.method === 'GET') {
        if (!hasPermission(sess.acct, 'logs.view')) return deny();
        return json(res, 200, { jobs: jobs.list() });
      }
      const jobMatch = p.match(/^\/api\/admin\/jobs\/([a-z0-9-]{2,41})\/run$/);
      if (jobMatch && req.method === 'POST') {
        if (!hasPermission(sess.acct, 'settings.manage')) return deny();
        if (!jobs.has(jobMatch[1])) return json(res, 404, { error: 'No such job.' });
        const result = await jobs.runNow(jobMatch[1]);
        addAdminAudit(actx, 'job.run', jobMatch[1], { ok: !!result.ok, skipped: !!result.skipped });
        return json(res, result.ok || result.skipped ? 200 : 500, result);
      }
      // GET /api/admin/ledger?action=market.&actor=&limit=100 -> economy ledger, newest first
      if (p === '/api/admin/ledger' && req.method === 'GET') {
        if (!hasPermission(sess.acct, 'audit.view')) return deny();
        const q = Object.fromEntries(url.searchParams), limit = Math.max(1, Math.min(1000, parseInt(q.limit, 10) || 100));
        return json(res, 200, { entries: ledger.query({ limit, action: q.action || '', actor: q.actor || '', target: q.target || '', since: +q.since || 0 }), seq: ledger.seq });
      }
      if (p === '/api/admin/ledger/verify' && req.method === 'GET') {
        if (!hasPermission(sess.acct, 'audit.view')) return deny();
        const result = ledger.verify();
        if (!result.ok) log.error('ledger chain verification failed', result);
        return json(res, 200, result);
      }
      return json(res, 404, { error: 'No such admin operation.' });
    }

    if (p === '/api/loot/roll' && req.method === 'POST') {
      if (!loot) return json(res, 503, { error: 'Loot tables are not available on this realm.' });
      const now = Date.now(), recent = (lootWindows.get(uid) || []).filter(t => now - t < 60000);
      if (recent.length >= LOOT_ROLLS_PER_MINUTE) return json(res, 429, { error: 'Too many loot rolls. Slow down.' });
      const { source, level, set, partySize, minGear } = await body(req);
      if (typeof source !== 'string' || !loot.sources.includes(source)) return json(res, 400, { error: `source must be one of: ${loot.sources.join(', ')}` });
      if (!Number.isFinite(+level) || +level < 1 || +level > 720) return json(res, 400, { error: 'level must be 1-720.' });
      recent.push(now); lootWindows.set(uid, recent);
      const drops = loot.roll(source, { level: +level, set, partySize, minGear });
      A({ ...actx, action: 'loot.roll', details: { source, level: +level, drops: drops.length } });
      return json(res, 200, { source, level: Math.floor(+level), drops });
    }
    if (p === '/api/password' && req.method === 'POST') {
      const { currentPassword, newPassword } = await body(req);
      if (!validPw(newPassword)) return json(res, 400, { error: 'Password: 8-72 characters.' });
      const currentHash = await scrypt(String(currentPassword || ''), sess.acct.salt);
      const expectedHash = Buffer.from(sess.acct.hash, 'hex');
      if (currentHash.length !== expectedHash.length || !crypto.timingSafeEqual(currentHash, expectedHash)) {
        A({ ...actx, action: 'auth.password', outcome: 'denied', details: { reason: 'wrong_current_password' } });
        return json(res, 401, { error: 'Current password is incorrect.' });
      }
      const salt = crypto.randomBytes(16).toString('hex');
      sess.acct.salt = salt;
      sess.acct.hash = (await scrypt(newPassword, salt)).toString('hex');
      for (const [oldToken, session] of Object.entries(db.sessions)) {
        if (session.uid === uid) delete db.sessions[oldToken];
      }
      const token = newToken();
      db.sessions[token] = { uid, exp: Date.now() + TOKEN_DAYS * 864e5 };
      save();
      A({ ...actx, action: 'auth.password', details: { sessionsRevoked: true } });
      return json(res, 200, { token, account: publicAcct(sess.acct) });
    }
    if (p === '/api/logout' && req.method === 'POST') { delete db.sessions[sess.token]; save(); A({ ...actx, action: 'auth.logout' }); return json(res, 200, { ok: true }); }
    // the caller's own economy ledger entries, newest first
    if (p === '/api/ledger' && req.method === 'GET') {
      const limit = Math.max(1, Math.min(200, parseInt(url.searchParams.get('limit'), 10) || 50));
      return json(res, 200, { entries: ledger.query({ limit, actor: uid }).map(({ seq, at, action, target, details }) => ({ seq, at, action, target, details })) });
    }
    // POST /api/worlds/join { realm, world? } -> { ticket, endpoint, world, expiresAt }: a one-use ticket for a world server
    if (p === '/api/worlds/join' && req.method === 'POST') {
      if (!WORLD_SERVERS_ENABLED) return json(res, 501, { error: 'This realm has no world servers.' });
      if (!db.realmSettings.livePlayEnabled) return json(res, 503, { error: 'Live realm features are disabled.' });
      const b = await body(req), realmId = String(b.realm || REALMS[0].id), realms = realmDirectory();
      if (!realms.some(r => r.id === realmId)) return json(res, 400, { error: 'Choose a valid realm.' });
      const worlds = withWorldHosts(listWorlds(realms, db.realmSettings, worldCounts())).filter(w => w.realmId === realmId);
      let world;
      if (b.world !== undefined) {
        world = worlds.find(w => w.id === String(b.world));
        if (!world) return json(res, 400, { error: 'That world is not part of this realm.' });
        if (world.status === 'offline') return json(res, 503, { error: 'That world is offline. Choose another world.' });
        if (world.status === 'full') return json(res, 409, { error: 'That world is full. Choose another world.' });
      } else {
        world = worlds.filter(w => w.status === 'online').sort((a, c) => a.players / a.maxPlayers - c.players / c.maxPlayers || a.index - c.index)[0];
        if (!world) return json(res, 503, { error: 'No world of this realm is online with room to spare. Try again shortly.', retryAfterSeconds: 15 });
      }
      const t = tickets.issueTicket(WORLD_SECRET, { uid, name: sess.acct.name, realmId, worldId: world.id });
      A({ ...actx, action: 'world.join', target: world.id, details: { endpoint: world.endpoint } });
      return json(res, 200, { ticket: t.ticket, expiresAt: t.expiresAt, endpoint: world.endpoint, world: { id: world.id, name: world.name, players: world.players, maxPlayers: world.maxPlayers, regionId: world.regionId } });
    }
    if (p === '/api/me') return json(res, 200, { account: publicAcct(sess.acct), slots: Object.keys(db.saves[uid] || {}), role: adminRoleFor(sess.acct), canClaimAdmin: ADMIN_ENABLED && !hasRealmAdmin() && isLocalRequest(req) });
    if (p.startsWith('/api/friends') && !db.realmSettings.socialEnabled) return json(res, 503, { error: 'Realm social features are disabled.' });
    if (p === '/api/friends' && req.method === 'GET') {
      const friends = friendIds(uid).map(publicFriend).filter(Boolean);
      const requests = (db.friendRequests[uid] || []).map(id => publicFriend(id)).filter(Boolean);
      return json(res, 200, { friends, requests });
    }
    if (p === '/api/friends/request' && req.method === 'POST') {
      const { username } = await body(req), key = String(username || '').toLowerCase(), target = own(db.accounts, key);
      if (!target) return json(res, 404, { error: 'Account not found.' });
      if (target.id === uid) return json(res, 400, { error: 'You cannot add yourself.' });
      const friends = friendIds(uid), targetFriends = friendIds(target.id);
      if (friends.includes(target.id)) return json(res, 409, { error: 'Already friends.' });
      const incoming = db.friendRequests[uid] || [];
      if (incoming.includes(target.id)) { db.friendRequests[uid] = incoming.filter(id => id !== target.id); if (!friends.includes(target.id)) friends.push(target.id); if (!targetFriends.includes(uid)) targetFriends.push(uid); save(); return json(res, 200, { ok: true, accepted: true }); }
      const outgoing = db.friendRequests[target.id] || (db.friendRequests[target.id] = []);
      if (!outgoing.includes(uid)) outgoing.push(uid);
      save(); return json(res, 200, { ok: true, pending: true });
    }
    if (p === '/api/friends/accept' && req.method === 'POST') {
      const { accountId } = await body(req), fromId = String(accountId || ''), incoming = db.friendRequests[uid] || [];
      if (!incoming.includes(fromId) || !accountById(fromId)) return json(res, 404, { error: 'Friend request not found.' });
      db.friendRequests[uid] = incoming.filter(id => id !== fromId);
      const mine = friendIds(uid), theirs = friendIds(fromId); if (!mine.includes(fromId)) mine.push(fromId); if (!theirs.includes(uid)) theirs.push(uid);
      save(); return json(res, 200, { ok: true });
    }
    if (p === '/api/friends/remove' && req.method === 'POST') {
      const { accountId } = await body(req), other = String(accountId || '');
      // only real accounts: any other string used to leave an empty friendRequests entry behind
      if (!accountById(other)) return json(res, 404, { error: 'Account not found.' });
      db.friendships[uid] = friendIds(uid).filter(id => id !== other);
      if (db.friendships[other]) db.friendships[other] = db.friendships[other].filter(id => id !== uid);
      db.friendRequests[uid] = (db.friendRequests[uid] || []).filter(id => id !== other);
      db.friendRequests[other] = (db.friendRequests[other] || []).filter(id => id !== uid);
      save(); return json(res, 200, { ok: true });
    }
    if (p === '/api/invites' && req.method === 'POST') {
      if (!db.realmSettings.invitesEnabled) return json(res, 503, { error: 'Realm invites are disabled.' });
      const { peer } = await body(req), client = clients.get(String(peer || ''));
      if (!client || client.uid !== uid) return json(res, 403, { error: 'Connect to the realm first.' });
      for (const [code, invite] of Object.entries(db.inviteCodes)) if (invite.expiresAt <= Date.now()) delete db.inviteCodes[code];
      if (Object.values(db.inviteCodes).filter(invite => invite.uid === uid).length >= db.realmSettings.maxInviteCodesPerPlayer) return json(res, 429, { error: 'You have reached the active invite code limit.' });
      let code; do { code = crypto.randomBytes(6).toString('hex').toUpperCase(); } while (db.inviteCodes[code]);
      db.inviteCodes[code] = { uid, peer, expiresAt: Date.now() + db.realmSettings.inviteTtlMinutes * 60e3 };
      save(); return json(res, 201, { code, expiresAt: db.inviteCodes[code].expiresAt });
    }
    const inviteMatch = p.match(/^\/api\/invites\/([A-F0-9]{12})$/);
    if (inviteMatch && req.method === 'GET') {
      if (!db.realmSettings.invitesEnabled) return json(res, 503, { error: 'Realm invites are disabled.' });
      const invite = db.inviteCodes[inviteMatch[1]];
      if (!invite || invite.expiresAt <= Date.now()) { if (invite) delete db.inviteCodes[inviteMatch[1]]; return json(res, 404, { error: 'Invite code expired or invalid.' }); }
      if (!clients.has(invite.peer)) return json(res, 410, { error: 'That player is no longer online.' });
      const owner = publicFriend(invite.uid);
      return json(res, 200, { peer: invite.peer, host: owner && owner.name, expiresAt: invite.expiresAt });
    }
    if (p === '/api/password' && req.method === 'POST') {
      const { oldPassword, newPassword } = await body(req);
      // a stolen session must not be a way to guess the password without the login throttle
      if (throttled('pw:' + uid)) { A({ ...actx, action: 'auth.password.change', outcome: 'throttled' }); return json(res, 429, { error: 'Too many attempts. Try again in a few minutes.' }); }
      const got = await scrypt(String(oldPassword || ''), sess.acct.salt);
      if (!crypto.timingSafeEqual(got, Buffer.from(sess.acct.hash, 'hex'))) { fail('pw:' + uid); A({ ...actx, action: 'auth.password.change', outcome: 'failure', details: { reason: 'wrong_current_password' } }); return json(res, 401, { error: 'Current password is wrong.' }); }
      if (!validPw(newPassword)) return json(res, 400, { error: 'Password: 8-72 characters.' });
      sess.acct.salt = crypto.randomBytes(16).toString('hex'); sess.acct.hash = (await scrypt(newPassword, sess.acct.salt)).toString('hex');
      let revoked = 0; for (const t in db.sessions) if (db.sessions[t].uid === uid && t !== sess.token) { delete db.sessions[t]; revoked++; } // log out other devices
      A({ ...actx, action: 'auth.password.change', details: { sessionsRevoked: revoked } });
      save(); return json(res, 200, { ok: true });
    }

    // cloud saves: /api/saves (list) and /api/saves/0..2 (get / put / delete)
    if (p.startsWith('/api/saves') && !db.realmSettings.cloudSavesEnabled) return json(res, 503, { error: 'Cloud saves are disabled.' });
    if (p === '/api/saves' && req.method === 'GET') {
      const s = db.saves[uid] || {};
      return json(res, 200, { slots: Array.from({ length: SLOTS }, (_, i) => s[i] ? { slot: i, name: s[i].meta.name, lvl: s[i].meta.lvl, cls: s[i].meta.cls, saved: s[i].saved } : null) });
    }
    const m = p.match(/^\/api\/saves\/([0-2])$/);
    if (m) {
      const slot = +m[1], mine = db.saves[uid] || (db.saves[uid] = {});
      if (req.method === 'GET') return mine[slot] ? json(res, 200, { slot, state: mine[slot].state, saved: mine[slot].saved }) : json(res, 404, { error: 'Empty slot.' });
      if (req.method === 'PUT') {
        const { state } = await body(req, db.realmSettings.maxSaveBytes);
        // the save must follow the game's rules (server/authority.cjs); the slot list is read from the save itself
        const heroId = state && state.log && typeof state.log.id === 'string' ? state.log.id : '';
        const tracked = db.heroProgress[uid] ||= {}, previous = heroId && Object.hasOwn(tracked, heroId) ? tracked[heroId] : undefined;
        const check = authority.validateSave(state, previous);
        if (!check.ok) {
          if (check.reason !== 'shape') { A({ ...actx, action: 'save.write', target: `slot ${slot}`, outcome: 'denied', details: { reason: check.reason, hero: heroId.slice(0, 64) } }); log.info('cloud save refused', { reqId, account: sess.acct.name, reason: check.reason }); }
          return json(res, check.reason === 'shape' ? 400 : 422, { error: check.error, reason: check.reason });
        }
        tracked[heroId] = { level: check.hero.level, exp: check.hero.exp, at: Date.now() };
        const prevLvl = mine[slot] ? mine[slot].meta.lvl : null;
        mine[slot] = { state, saved: Date.now(), meta: check.meta }; save();
        // saves are frequent: audit only new slots and level changes; every write goes to the debug log
        if (prevLvl !== mine[slot].meta.lvl) A({ ...actx, action: 'save.write', target: `slot ${slot}`, details: { hero: mine[slot].meta.name, cls: mine[slot].meta.cls, lvl: mine[slot].meta.lvl, prevLvl } });
        log.debug('cloud save written', { reqId, account: sess.acct.name, slot, bytes: +req.headers['content-length'] || undefined });
        return json(res, 200, { ok: true, saved: mine[slot].saved });
      }
      if (req.method === 'DELETE') { const had = mine[slot]; delete mine[slot]; save(); if (had) A({ ...actx, action: 'save.delete', target: `slot ${slot}`, details: { hero: had.meta.name, lvl: had.meta.lvl } }); return json(res, 200, { ok: true }); }
    }

    // trading hub (auction house): the server holds listings, takes the 5% cut and pays sellers
    //   GET /api/market            active listings
    //   POST /api/market           { item | stack:{id,n}, price, hours } -> list (deposit is charged client-side)
    //   POST /api/market/buy       { id } -> { listing } (buyer pays client-side; seller is credited here)
    //   POST /api/market/cancel    { id } -> { listing } back to the seller
    //   GET /api/market/claim      -> { gold, returned:[listings] } proceeds and expired listings
    if (p.startsWith('/api/market')) {
      if (!db.realmSettings.marketplaceEnabled) return json(res, 503, { error: 'The marketplace is disabled.' });
      const now = Date.now(); db.market = db.market || {}; db.proceeds = db.proceeds || {};
      expireListings(now);
      if (p === '/api/market' && req.method === 'GET') return json(res, 200, { listings: Object.values(db.market).sort((a, b) => b.ts - a.ts).slice(0, 300) });
      if (p === '/api/market' && req.method === 'POST') {
        const b = await body(req, 16384), price = Math.floor(+b.price);
        if (!Number.isFinite(price) || price < 1 || price > 1e9) return reply(400, { error: 'Bad price.' });
        let item = null, stack = null;
        if (b.item !== undefined && b.item !== null) {
          const clean = authority.sanitizeListingItem(b.item);
          if (clean.error) return reply(400, { error: clean.error });
          item = clean.item;
        }
        if (b.stack && typeof b.stack === 'object') {
          if (typeof b.stack.id !== 'string' || !authority.STACK_ID_RE.test(b.stack.id)) return reply(400, { error: 'A stack needs an id of 1-40 letters, digits, spaces or \' _ -.' });
          stack = { id: b.stack.id, n: Math.max(1, Math.min(999, Math.floor(+b.stack.n) || 1)) };
        }
        if (!item === !stack) return reply(400, { error: 'List one item or one stack.' });
        if (Object.values(db.market).filter(l => l.seller === uid).length >= db.realmSettings.maxListingsPerPlayer) return reply(400, { error: 'You have reached the active listing limit.' });
        const recent = (listingWindows.get(uid) || []).filter(t => now - t < 60000);
        if (recent.length >= LISTINGS_PER_MINUTE) return reply(429, { error: 'Too many listings at once. Wait a minute.' });
        recent.push(now); listingWindows.set(uid, recent);
        const id = crypto.randomBytes(8).toString('hex'), hours = Math.max(1, Math.min(48, +b.hours || 12));
        // the seller is the signed-in account: a name in the request could impersonate another player
        db.market[id] = { id, seller: uid, sellerName: sess.acct.name.slice(0, 16), item, stack, price, ts: now, expires: now + hours * 3600e3 };
        const what = item ? String(item.name || item.id).slice(0, 40) : `${stack.id} x${stack.n}`;
        A({ ...actx, action: 'market.list', target: id, details: { what, price, hours } });
        L({ action: 'market.list', target: id, details: { what, price, hours } });
        save(); return reply(200, { ok: true, id });
      }
      if (p === '/api/market/buy' && req.method === 'POST') {
        const { id } = await body(req), l = own(db.market, String(id));
        if (!l) return reply(404, { error: 'That listing is gone.' });
        if (l.seller === uid) return reply(400, { error: 'That is your own listing.' });
        const credit = Math.floor(l.price * 0.95);
        delete db.market[id]; (db.proceeds[l.seller] ||= { gold: 0, returned: [] }).gold += credit;
        A({ ...actx, action: 'market.buy', target: id, details: { seller: l.sellerName, sellerId: l.seller, price: l.price, sellerCredit: credit } });
        L({ action: 'market.buy', target: id, details: { buyerGold: -l.price, sellerId: l.seller, sellerCredit: credit, fee: l.price - credit } });
        ledger.record({ action: 'market.sale', actor: l.sellerName, actorId: l.seller, target: id, ip, reqId, details: { price: l.price, credit, fee: l.price - credit, buyerId: uid } });
        save(); return reply(200, { ok: true, listing: l });
      }
      if (p === '/api/market/cancel' && req.method === 'POST') {
        const { id } = await body(req), l = own(db.market, String(id));
        if (!l || l.seller !== uid) return reply(404, { error: 'Not your listing.' });
        delete db.market[id]; A({ ...actx, action: 'market.cancel', target: id, details: { price: l.price } });
        L({ action: 'market.cancel', target: id, details: { price: l.price } });
        save(); return reply(200, { ok: true, listing: l });
      }
      // POST is the replay-safe way to collect proceeds; GET is kept for older clients
      if (p === '/api/market/claim' && (req.method === 'POST' || req.method === 'GET')) {
        const pr = db.proceeds[uid] || { gold: 0, returned: [] }; delete db.proceeds[uid]; save();
        if (pr.gold || pr.returned.length) {
          A({ ...actx, action: 'market.claim', details: { gold: pr.gold, returned: pr.returned.length } });
          L({ action: 'market.claim', details: { gold: pr.gold, returned: pr.returned.map(r => r.id) } });
        }
        return reply(200, pr);
      }
    }

    // seasons: verified, idempotent claims; server-worked scores; rankings with tie-breaks; hide-me; closing snapshots
    if (p.startsWith('/api/season/')) {
      if (season.snapshotClosedSeasons(db)) save();
      // claims and score updates can carry the game's progress report (server/season.cjs recordProgress)
      const takeProgress = (progress) => {
        if (progress === undefined) return null;
        const r = season.recordProgress(db, uid, progress);
        if (r.clamped && r.clamped.length) { A({ ...actx, action: 'season.progress', outcome: 'denied', details: { clamped: r.clamped } }); log.info('season progress capped', { reqId, account: sess.acct.name, clamped: r.clamped }); }
        return r;
      };
      if (p === '/api/season/claim' && req.method === 'POST') {
        const { kind, id, progress } = await body(req);
        const pr = takeProgress(progress);
        if (pr && pr.error) return reply(400, { error: pr.error });
        const r = season.claim(db, uid, String(kind || ''), id);
        if (pr) save();
        if (r.error) return reply(400, { error: r.error });
        if (r.unverified) return reply(409, { error: r.unverified, needs: r.needs });
        if (!r.duplicate) {
          save(); A({ ...actx, action: 'season.claim', target: `${kind}:${id}` });
          L({ action: 'season.claim', target: `${kind}:${id}`, details: { reward: r.reward } });
          season.refreshScores(db, uid, sess.acct.name);
        }
        return reply(200, r);
      }
      if (p === '/api/season/scores' && req.method === 'PUT') {
        const last = seasonScoreAt.get(uid) || 0;
        if (Date.now() - last < 5000) return json(res, 429, { error: 'Scores were just sent; try again in a few seconds.' });
        seasonScoreAt.set(uid, Date.now());
        // scores the client sends are ignored: the server works them out from its own records
        const { progress } = await body(req);
        const pr = takeProgress(progress);
        if (pr && pr.error) return json(res, 400, { error: pr.error });
        const r = season.refreshScores(db, uid, sess.acct.name);
        save(); return json(res, 200, { ...r, clamped: pr ? pr.clamped : [] });
      }
      if (p === '/api/season/progress' && req.method === 'GET') {
        const mine = season.progressOf(db, uid);
        return json(res, 200, { season: season.seasonOf(new Date()).key, progress: mine.progress, week: mine.week, weekKey: mine.weekKey, eventKey: mine.eventKey, eventBoss: mine.eventBoss, scores: season.scoresFor(db, uid) });
      }
      if (p === '/api/season/history' && req.method === 'GET') {
        const limit = Math.max(1, Math.min(500, parseInt(url.searchParams.get('limit'), 10) || 200));
        return json(res, 200, { claims: season.history(db, uid, limit) });
      }
      if (p === '/api/season/rankings' && req.method === 'GET') {
        const r = season.rankings(db, String(url.searchParams.get('category') || 'renown'), String(url.searchParams.get('season') || season.seasonOf(new Date()).key), uid);
        return r.error ? json(res, 400, { error: r.error }) : json(res, 200, r);
      }
      if (p === '/api/season/privacy' && req.method === 'POST') {
        const { hidden } = await body(req);
        db.seasonHidden ||= {};
        if (hidden === true) db.seasonHidden[uid] = true; else delete db.seasonHidden[uid];
        save(); return json(res, 200, { hidden: !!db.seasonHidden[uid] });
      }
      if (p === '/api/season/snapshot' && req.method === 'GET') {
        const key = String(url.searchParams.get('season') || '');
        const snap = (db.seasonSnapshots || {})[key];
        return snap ? json(res, 200, snap) : json(res, 404, { error: 'No snapshot for that season.' });
      }
      return json(res, 404, { error: 'No such season operation.' });
    }

    // leaderboard
    if ((p === '/api/heroes' || p === '/api/hero') && !db.realmSettings.leaderboardEnabled) return json(res, 503, { error: 'The realm leaderboard is disabled.' });
    if (p === '/api/heroes' && req.method === 'GET') return json(res, 200, { heroes: Object.values(db.heroes).sort((a, b) => b.lvl - a.lvl || b.ach - a.ach).slice(0, 50) });
    if (p === '/api/hero' && req.method === 'PUT') {
      const h = await body(req);
      // whole numbers in range: Infinity used to serialise as null and negatives sorted oddly
      const int = (v, min, max, dflt) => { const n = Math.floor(+v); return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : dflt; };
      // the level shown can be no higher than the account's best checked cloud save
      const bestSaved = Object.values(db.saves[uid] || {}).reduce((m, sv) => Math.max(m, (sv && sv.meta && sv.meta.lvl) || 1), 1);
      db.heroes[uid] = { name: String(h.name || sess.acct.name).slice(0, 12), cls: String(h.cls || '').slice(0, 16), lvl: Math.min(bestSaved, int(h.lvl, 1, 720, 1)), ach: int(h.ach, 0, 1e6, 0), tower: int(h.tower, 0, 100, 0), rating: int(h.rating, 0, 1e5, 1000), ch: int(h.ch, 0, 1e4, 0), account: sess.acct.name, ts: Date.now() };
      save(); return json(res, 200, { ok: true });
    }

    // live realm: one event stream per tab, plus presence and topic posts
    if (p === '/api/stream' && req.method === 'GET') {
      if (!db.realmSettings.livePlayEnabled) return json(res, 503, { error: 'Live realm features are disabled.' });
      const realmId = String(url.searchParams.get('realm') || REALMS[0].id);
      const requestedWorldId = url.searchParams.get('world') || undefined;
      const realmList = realmDirectory();
      const world = resolveWorld(realmList, db.realmSettings, realmId, requestedWorldId);
      if (!world) return json(res, 400, { error: 'Invalid realm or world selection.' });
      const requestedRegionId = url.searchParams.get('region') || world.regionId;
      if (!REGION_IDS.has(requestedRegionId) || requestedRegionId !== world.regionId) return json(res, 400, { error: 'The selected world does not belong to that region.', worldRegionId: world.regionId });
      if (requestedRegionId !== SERVER_REGION_ID) return json(res, 503, { error: 'This region is not hosted by the connected server.', regionId: requestedRegionId, endpoint: REGION_ENDPOINTS[requestedRegionId] || null, activeRegionId: SERVER_REGION_ID });
      const players = [...clients.values()].filter(client => client.realmId === realmId && client.worldId === world.id).length;
      if (players >= world.maxPlayers) return json(res, 409, { error: 'That world is full. Choose another world.', worldId: world.id, players, maxPlayers: world.maxPlayers });
      const peer = crypto.randomBytes(6).toString('hex');
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive', 'X-Accel-Buffering': 'no', ...SEC });
      res.write('retry: 3000\n\n');
      clients.set(peer, { res, uid, name: sess.acct.name, presence: {}, realmId, worldId: world.id, regionId: world.regionId, dataCenterId: world.dataCenterId });
      send(res, 'hello', { peer, account: publicAcct(sess.acct), realmId, worldId: world.id, worldName: world.name, regionId: world.regionId, regionName: world.regionName, dataCenterId: world.dataCenterId, dataCenterName: world.dataCenterName, players: players + 1, maxPlayers: world.maxPlayers });
      broadcastPeers();
      log.debug('live stream opened', { reqId, peer, account: sess.acct.name, ip, online: clients.size });
      req.on('close', () => { clients.delete(peer); broadcastPeers([peer]); log.debug('live stream closed', { peer, account: sess.acct.name, online: clients.size }); });
      return;
    }
    if (p === '/api/presence' && req.method === 'POST') {
      if (!db.realmSettings.livePlayEnabled) return json(res, 503, { error: 'Live realm features are disabled.' });
      const { peer, presence } = await body(req); const c = clients.get(peer);
      if (!c || c.uid !== uid) return json(res, 403, { error: 'Not your connection.' });
      // presence is re-sent to every peer on every update; the client's is ~200 bytes, so cap it
      if (presence && JSON.stringify(presence).length > MAX_PRESENCE) return json(res, 413, { error: 'Presence too large.' });
      c.presence = presence && typeof presence === 'object' && !Array.isArray(presence) ? presence : {}; broadcastPeers();
      return json(res, 200, { ok: true });
    }
    if (p === '/api/emit' && req.method === 'POST') {
      if (!db.realmSettings.livePlayEnabled) return json(res, 503, { error: 'Live realm features are disabled.' });
      const { peer, topic, data } = await body(req); const c = clients.get(peer);
      if (!c || c.uid !== uid) return json(res, 403, { error: 'Not your connection.' });
      if (!TOPICS.has(topic)) return json(res, 400, { error: 'Unknown topic.' });
      if (topic === 'chat') {
        const channel = String(data && data.channel || '').toLowerCase();
        const channels = new Set(['say', 'yell', 'party', 'guild', 'whisper', 'world', 'trade', 'lfg', 'emote']);
        const message = typeof (data && data.text) === 'string' ? data.text.trim() : '';
        if (!channels.has(channel) || !message || message.length > 180 || /[\u0000-\u001F\u007F]/.test(message)) return json(res, 400, { error: 'Invalid chat message.' });
        if (!db.realmSettings.chatEnabled) return json(res, 503, { error: 'Realm chat is disabled.' });
        const now = Date.now(), times = (chatWindows.get(uid) || []).filter(t => t > now - 10000);
        if (times.length >= db.realmSettings.chatMessagesPer10Seconds) { log.info('chat rate limit hit', { reqId, account: sess.acct.name, channel }); return json(res, 429, { error: 'Chat rate limit reached.' }); }
        times.push(now); chatWindows.set(uid, times);
        // forget accounts that have been quiet for a while, so the map does not grow forever
        if (chatWindows.size > 1000) for (const [k, v] of chatWindows) if (!v.some(t => t > now - 10000)) chatWindows.delete(k);
        const group = (pid, player) => player.presence && player.presence.j || player.presence && player.presence.h && pid || null;
        const myGroup = group(peer, c);
        if (channel === 'party' && !myGroup) return json(res, 400, { error: 'Join or host a party first.' });
        if (channel === 'guild' && !c.presence.g) return json(res, 400, { error: 'Join a guild first.' });
        let target = null;
        if (channel === 'whisper') {
          target = clients.get(String(data.to || ''));
          // whispers never cross realms
          if (!target || target === c || target.realmId !== c.realmId) return json(res, 404, { error: 'Whisper target is not online.' });
        }
        const safeData = { channel, text: message, name: String(c.presence.n || c.name).slice(0, 24), to: channel === 'whisper' ? String(data.to) : '', from: peer };
        for (const [pid, dest] of clients) {
          if (pid === peer) continue;
          // chat stays inside the realm; open channels (say, yell, trade, lfg, world, emote) inside the world too
          if (dest.realmId !== c.realmId) continue;
          if (!['party', 'guild', 'whisper'].includes(channel) && dest.worldId !== c.worldId) continue;
          const presence = dest.presence || {}, source = c.presence || {};
          if (channel === 'whisper' && pid !== data.to) continue;
          if ((channel === 'say' || channel === 'yell') && (String(presence.z || '') !== String(source.z || ''))) continue;
          if (channel === 'say' && Math.abs((+presence.x || 0) - (+source.x || 0)) + Math.abs((+presence.y || 0) - (+source.y || 0)) > 12) continue;
          if (channel === 'party' && (!myGroup || group(pid, dest) !== myGroup)) continue;
          if (channel === 'guild' && presence.g !== source.g) continue;
          send(dest.res, 'msg', { topic, peer, data: safeData });
        }
        return json(res, 200, { ok: true });
      }
      for (const [pid, o] of clients) if (pid !== peer && o.realmId === c.realmId && o.worldId === c.worldId) send(o.res, 'msg', { topic, peer, data });
      return json(res, 200, { ok: true });
    }
    return json(res, 404, { error: 'No such endpoint.' });
  } catch (e) {
    if (e.code === 413 || e.code === 400) log.info(e.code === 413 ? 'request body too large' : 'malformed request body', { reqId, method: req.method, path: p, ip, account: who || undefined });
    else log.error('unhandled error in request', { reqId, method: req.method, path: p, ip, account: who || undefined, err: e });
    if (res.headersSent) { res.end(); return; }
    return json(res, e.code === 413 ? 413 : e.code === 400 ? 400 : 500, { error: e.code === 413 ? 'Too large.' : e.code === 400 ? 'Bad request.' : 'Server error.', reqId });
  }
});
server.on('clientError', (e, socket) => { log.debug('client connection error', { err: e.message, code: e.code }); if (socket.writable) socket.end('HTTP/1.1 400 Bad Request\r\n\r\n'); });
server.on('error', e => { log.error('server error', e); if (e.code === 'EADDRINUSE') { log.flush(); process.exit(1); } });
// ---------------------------------------------------------------- scheduled jobs (server/cron.cjs, docs/SERVER_JOBS.md)
const jobs = createScheduler({ log });
jobs.add('backup', '0 * * * *', backupNow, 'Copy realm.json into backups/ and keep the newest GBQ_BACKUP_KEEP');
jobs.add('sessions', '*/10 * * * *', purgeSessions, 'Delete expired sessions and old login-throttle windows');
jobs.add('market-expiry', '* * * * *', () => db.realmSettings.marketplaceEnabled ? expireListings() : { expired: 0 }, 'Return expired auction listings to their sellers');
jobs.add('season-close', '5 0 * * *', () => { const made = season.snapshotClosedSeasons(db); if (made) save(); return { snapshots: made }; }, 'Freeze the final rankings of seasons that have ended');
jobs.add('idempotency-prune', '30 3 * * *', () => { const removed = idempotency.pruneAll(); if (removed) save(); return { removed }; }, 'Forget Idempotency-Keys older than a day');
jobs.add('invites-prune', '*/15 * * * *', () => {
  let n = 0; for (const [code, invite] of Object.entries(db.inviteCodes)) if (invite.expiresAt <= Date.now()) { delete db.inviteCodes[code]; n++; }
  if (n) save(); return { removed: n };
}, 'Delete expired invite codes');
jobs.add('chain-verify', '15 4 * * *', () => {
  const a = audit.verify(), l = ledger.verify();
  if (!a.ok) log.error('audit chain verification failed', a);
  if (!l.ok) log.error('ledger chain verification failed', l);
  audit.record({ action: 'system.chain.verify', actor: 'system', outcome: a.ok && l.ok ? 'success' : 'failure', details: { audit: a.ok ? { checked: a.checked } : a, ledger: l.ok ? { checked: l.checked } : l } });
  if (!a.ok || !l.ok) throw new Error('A log chain is broken; see the debug log.');
  return { audit: a.checked, ledger: l.checked };
}, 'Check that audit.log and ledger.log have not been edited');
jobs.add('world-registry', '* * * * *', () => {
  const t = Date.now(); let n = 0;
  for (const [id, ws] of worldServers) if (t - ws.seen > WORLD_SERVER_TTL_MS) { worldServers.delete(id); n++; log.warn('world server stopped reporting; its worlds are offline', { serverId: id }); }
  return { dropped: n, live: worldServers.size };
}, 'Take worlds offline when their world server stops reporting');

server.listen(PORT, HOST, () => {
  jobs.start();
  log.info(`${GAME_NAME} realm server on http://${HOST}:${PORT}`, { accounts: Object.keys(db.accounts).length, logLevel: log.level, logDir: LOG_DIR, auditSeq: audit.seq });
  audit.record({ action: 'server.start', actor: 'system', details: { host: HOST, port: PORT, pid: process.pid } });
});
module.exports = server;
