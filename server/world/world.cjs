// One live world: who is in it, where they are, and who sees whom (docs/WORLD_SERVER.md).
//
// The world speaks the same envelope as the realm room relay (server/mysql/rooms.cjs), so the
// game's multiplayer code works unchanged: clients send { type: 'broadcast' | 'direct', data, to? },
// and receive { type: 'message', from, data }, where `data` is one game message (protocol.ts).
//
// What a world adds over a room:
//   - capacity and one connection per account
//   - server-owned positions: impossible jumps on a map are dropped, not relayed
//   - area of interest: the game shows at most VIEW_SIZE other players, so each player sees the
//     players they last traded messages with ("contacts"), then the nearest on their own map. As
//     players move, the server sends the newcomers' hello and position, and a bye for those who
//     left the view
//   - routing: say reaches the speaker's view within SAY_RADIUS tiles on the same map; other
//     broadcasts reach everyone who sees the sender; direct messages reach one player and make
//     the two of them contacts, so parties, trades and duels keep working across maps
'use strict';

const VIEW_SIZE = 7; // must match MAX_PEERS in src/app/dw/Multiplayer.ts
const MAX_CONTACTS = 4;
const CONTACT_MS = 5 * 60 * 1000;
const SAY_RADIUS = 12;
const MAX_MESSAGE_BYTES = 8 * 1024;
const MAX_MESSAGES_PER_SECOND = 45;
/** Tiles a hero can cover on one map: a couple at once, plus TILES_PER_SECOND. */
const STEP_BURST = 2, TILES_PER_SECOND = 10;
const MAP_CHANGE_MS = 200;
const MAX_STRIKES = 20;

const parseJson = (s) => { try { return JSON.parse(s); } catch (e) { return undefined; } };
const isObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);

class World {
  /** @param {{ id: string, name?: string, maxPlayers?: number, now?: () => number, log?: object }} options */
  constructor({ id, name = id, maxPlayers = 100, now = () => Date.now(), log = null }) {
    this.id = id;
    this.name = name;
    this.maxPlayers = maxPlayers;
    this.now = now;
    this.log = log;
    this.players = new Set();
  }

  get playerCount() { return this.players.size; }

  /**
   * Lets a connection in. `conn` needs send(string), close(code, reason) and readyState (1 = open).
   * A second connection for the same account replaces the first. Returns { ok, player } or { ok: false, error }.
   */
  admit(conn, account) {
    const existing = [...this.players].find((p) => p.account.uid === account.uid);
    if (existing) { this.leave(existing); existing.conn.close(4000, 'Joined this world from somewhere else'); }
    if (this.players.size >= this.maxPlayers) return { ok: false, error: 'That world is full. Choose another world.' };
    const player = {
      conn, account, peerId: undefined, hello: undefined, pos: undefined, lastPosRaw: undefined,
      view: new Set(), contacts: new Map(), window: [], strikes: 0, joinedAt: this.now(),
    };
    this.players.add(player);
    return { ok: true, player };
  }

  /** Removes a player and tells everyone who saw them. */
  leave(player) {
    if (!this.players.delete(player)) return;
    for (const other of this.players) {
      if (other.view.delete(player) && player.peerId) this.deliver(other, player, JSON.stringify({ t: 'bye' }));
      other.contacts.delete(player);
    }
    player.view.clear();
  }

  closeAll(code = 1001, reason = 'World server shutting down') {
    for (const p of [...this.players]) { this.players.delete(p); p.conn.close(code, reason); }
  }

  /** Handles one frame from a player. */
  receive(player, raw) {
    const bytes = Buffer.isBuffer(raw) ? raw : Buffer.from(String(raw));
    if (bytes.length > MAX_MESSAGE_BYTES) return player.conn.close(1009, 'Message too large');
    const frame = parseJson(bytes.toString('utf8'));
    if (!isObj(frame) || typeof frame.data !== 'string' || Buffer.byteLength(frame.data) > MAX_MESSAGE_BYTES ||
        !(frame.type === 'broadcast' || (frame.type === 'direct' && typeof frame.to === 'string' && frame.to.length <= 64))) {
      return player.conn.close(1008, 'Invalid message');
    }
    const t = this.now();
    player.window = player.window.filter((x) => t - x < 1000);
    if (player.window.length >= MAX_MESSAGES_PER_SECOND) return player.conn.close(1008, 'Message rate exceeded');
    player.window.push(t);

    const msg = parseJson(frame.data);
    if (!isObj(msg) || typeof msg.t !== 'string') return; // not a game message: dropped

    if (!player.peerId) {
      const profile = msg.t === 'hello' && isObj(msg.profile) ? msg.profile : undefined;
      if (!profile || typeof profile.id !== 'string' || !/^[\x20-\x7e]{1,64}$/.test(profile.id) ||
          typeof profile.name !== 'string' || profile.name.length < 1 || profile.name.length > 20) {
        return player.conn.close(1008, 'Send a valid hello before other messages');
      }
      if ([...this.players].some((p) => p !== player && p.peerId === profile.id)) return player.conn.close(1008, 'That player is already in this world');
      player.peerId = profile.id;
      player.hello = frame.data;
      this.refreshView(player);
      return;
    }

    if (msg.t === 'hello') {
      if (!isObj(msg.profile) || msg.profile.id !== player.peerId) return player.conn.close(1008, 'Player identity cannot change');
      player.hello = frame.data;
    }
    if (msg.t === 'bye') { this.leave(player); return player.conn.close(1000, 'Bye'); }
    if (msg.t === 'pos' && !this.move(player, msg, frame.data)) return;

    if (frame.type === 'direct') {
      const target = [...this.players].find((p) => p.peerId === frame.to);
      if (!target || target === player) return;
      this.touchContact(player, target);
      this.deliver(target, player, frame.data);
      return;
    }
    const say = msg.t === 'chat' && (msg.ch === undefined || msg.ch === 'say');
    for (const other of this.players) {
      if (other === player || !other.view.has(player)) continue;
      if (say && !this.within(player, other, SAY_RADIUS)) continue;
      this.deliver(other, player, frame.data);
    }
  }

  /** Checks and records a position. Returns false when the move is impossible (it is then dropped). */
  move(player, msg, raw) {
    const map = typeof msg.map === 'string' && /^[\w-]{1,40}$/.test(msg.map) ? msg.map : undefined;
    const ok = (n) => Number.isInteger(n) && n >= 0 && n <= 4095;
    if (!map || !ok(msg.row) || !ok(msg.col)) return this.strike(player);
    const t = this.now(), prev = player.pos;
    if (prev) {
      if (prev.map === map) {
        const allowed = STEP_BURST + Math.floor((t - prev.at) / 1000 * TILES_PER_SECOND);
        if (Math.abs(msg.row - prev.row) + Math.abs(msg.col - prev.col) > allowed) return this.strike(player);
      } else if (t - prev.at < MAP_CHANGE_MS) {
        return this.strike(player);
      }
    }
    player.pos = { map, row: msg.row, col: msg.col, at: t };
    player.lastPosRaw = raw;
    return true;
  }

  strike(player) {
    player.strikes++;
    if (player.strikes >= MAX_STRIKES) player.conn.close(1008, 'Too many impossible moves');
    return false;
  }

  within(a, b, radius) {
    return !!a.pos && !!b.pos && a.pos.map === b.pos.map && Math.abs(a.pos.row - b.pos.row) + Math.abs(a.pos.col - b.pos.col) <= radius;
  }

  touchContact(a, b) {
    const t = this.now();
    a.contacts.set(b, t); b.contacts.set(a, t);
    for (const p of [a, b]) {
      if (p.contacts.size > MAX_CONTACTS) {
        const oldest = [...p.contacts].sort((x, y) => x[1] - y[1])[0][0];
        p.contacts.delete(oldest);
      }
    }
    this.refreshView(a); this.refreshView(b);
  }

  /** Who a player should see right now: recent contacts first, then the nearest on their map. */
  desiredView(player) {
    const t = this.now(), picked = [];
    for (const [other, at] of [...player.contacts].sort((x, y) => y[1] - x[1])) {
      if (t - at > CONTACT_MS) { player.contacts.delete(other); continue; }
      if (this.players.has(other) && other.peerId) picked.push(other);
    }
    if (player.pos) {
      const near = [...this.players]
        .filter((o) => o !== player && o.peerId && o.pos && o.pos.map === player.pos.map && !picked.includes(o))
        .map((o) => ({ o, d: Math.abs(o.pos.row - player.pos.row) + Math.abs(o.pos.col - player.pos.col) }))
        .sort((x, y) => x.d - y.d || (x.o.peerId < y.o.peerId ? -1 : 1));
      for (const { o } of near) picked.push(o);
    }
    return new Set(picked.slice(0, VIEW_SIZE));
  }

  /** Updates one player's view, sending hello + position for newcomers and bye for those who left it. */
  refreshView(player) {
    if (!player.peerId) return;
    const next = this.desiredView(player);
    for (const gone of player.view) if (!next.has(gone)) this.deliver(player, gone, JSON.stringify({ t: 'bye' }));
    for (const fresh of next) {
      if (player.view.has(fresh)) continue;
      this.deliver(player, fresh, fresh.hello);
      if (fresh.lastPosRaw) this.deliver(player, fresh, fresh.lastPosRaw);
    }
    player.view = next;
  }

  /** Re-checks every view; the world server calls this a few times a second. */
  tick() {
    for (const p of this.players) this.refreshView(p);
  }

  deliver(to, from, data) {
    if (to.conn.readyState === 1 && from.peerId && data) to.conn.send(JSON.stringify({ type: 'message', from: from.peerId, data }));
  }

  summary() {
    const maps = {};
    for (const p of this.players) if (p.pos) maps[p.pos.map] = (maps[p.pos.map] || 0) + 1;
    return { id: this.id, name: this.name, players: this.players.size, maxPlayers: this.maxPlayers, maps };
  }
}

module.exports = { World, VIEW_SIZE, SAY_RADIUS, MAX_STRIKES, TILES_PER_SECOND };
