// Tests for join tickets and the world's rules: run with `npm run test:server`.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { issueTicket, verifyTicket, createNonceCache } = require('./tickets.cjs');
const { World, VIEW_SIZE, MAX_STRIKES } = require('./world.cjs');
const { parseWorldIds } = require('./server.cjs');

const SECRET = 's'.repeat(40);

test('signs tickets that only the same secret accepts, until they expire', () => {
  const t0 = Date.UTC(2026, 11, 7);
  const { ticket, expiresAt } = issueTicket(SECRET, { uid: 'u1', name: 'ALF', realmId: 'ardenhold', worldId: 'ardenhold-world-01' }, t0);
  assert.equal(expiresAt, t0 + 60000);
  const ok = verifyTicket(SECRET, ticket, t0 + 1000);
  assert.equal(ok.ok, true);
  assert.deepEqual([ok.payload.uid, ok.payload.worldId], ['u1', 'ardenhold-world-01']);
  assert.match(verifyTicket('x'.repeat(40), ticket, t0).error, /signature/);
  assert.match(verifyTicket(SECRET, ticket, t0 + 61000).error, /expired/);
  // changing the payload breaks the signature
  const [body, sig] = ticket.split('.');
  const forged = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(body, 'base64url')), worldId: 'ardenhold-world-02' })).toString('base64url');
  assert.match(verifyTicket(SECRET, `${forged}.${sig}`, t0).error, /signature/);
  assert.match(verifyTicket(SECRET, 'nonsense', t0).error, /Malformed/);
  assert.throws(() => issueTicket('short', { uid: 'u', name: 'n', realmId: 'r', worldId: 'w' }), /32 characters/);
});

test('accepts each ticket nonce once', () => {
  const nonces = createNonceCache();
  assert.equal(nonces.use('n1', 2000, 1000), true);
  assert.equal(nonces.use('n1', 2000, 1500), false);
  // forgotten once its ticket has expired anyway
  assert.equal(nonces.use('n2', 5000, 3000), true);
  assert.equal(nonces.size, 1);
});

test('reads world lists and ranges', () => {
  assert.deepEqual(parseWorldIds('ardenhold-world-01..03, moonfall-world-07'), ['ardenhold-world-01', 'ardenhold-world-02', 'ardenhold-world-03', 'moonfall-world-07']);
  assert.throws(() => parseWorldIds('not a world'), /Not a world id/);
});

// a fake WebSocket connection that records what the world sends it
const conn = () => {
  const c = { readyState: 1, sent: [], closed: null };
  c.send = (s) => c.sent.push(JSON.parse(s));
  c.close = (code, reason) => { c.closed = { code, reason }; c.readyState = 3; };
  c.messages = () => c.sent.filter((e) => e.type === 'message' && e.from !== 'world-server').map((e) => ({ from: e.from, ...JSON.parse(e.data) }));
  c.serverMessages = () => c.sent.filter((e) => e.type === 'message' && e.from === 'world-server').map((e) => JSON.parse(e.data));
  c.clear = () => { c.sent.length = 0; };
  return c;
};
const hello = (id) => JSON.stringify({ type: 'broadcast', data: JSON.stringify({ t: 'hello', v: 1, profile: { id, name: id.toUpperCase(), level: 1, role: 'dps' } }) });
const pos = (map, row, col) => JSON.stringify({ type: 'broadcast', data: JSON.stringify({ t: 'pos', map, row, col, dir: 'south' }) });
const chat = (text, ch) => JSON.stringify({ type: 'broadcast', data: JSON.stringify({ t: 'chat', text, ...(ch ? { ch } : {}) }) });

function setup(maxPlayers = 100) {
  let t = 1_000_000;
  const world = new World({ id: 'ardenhold-world-01', maxPlayers, now: () => t });
  const join = (id, map = 'brecconary', row = 5, col = 5) => {
    const c = conn();
    const { player } = world.admit(c, { uid: 'acct-' + id, name: id });
    world.receive(player, hello(id));
    world.receive(player, pos(map, row, col));
    return { c, player };
  };
  return { world, join, advance: (ms) => { t += ms; } };
}

test('sends nearby authoritative NPC and monster snapshots on map entry', () => {
  const { world, join, advance } = setup();
  const a = join('entities', 'overworld', 80, 100);
  const snapshot = a.c.serverMessages().find(message => message.t === 'worldEntities');
  assert.ok(snapshot);
  assert.equal(snapshot.map, 'overworld');
  assert.ok(snapshot.entities.some(entity => entity.kind === 'npc'));
  assert.ok(snapshot.entities.some(entity => entity.kind === 'monster'));
  assert.ok(snapshot.entities.every(entity => entity.map === 'overworld'));
  a.c.clear();
  advance(200);
  world.receive(a.player, pos('erdricksCave1', 15, 15));
  const dungeonSnapshot = a.c.serverMessages().find(message => message.t === 'worldEntities');
  assert.equal(dungeonSnapshot.map, 'erdricksCave1');
  assert.ok(dungeonSnapshot.entities.every(entity => entity.kind === 'monster' && entity.hostile));
});

test('shows players on the same map to each other, with their position', () => {
  const { world, join } = setup();
  const a = join('a'), b = join('b');
  world.tick();
  assert.deepEqual(a.c.messages().map((m) => [m.from, m.t]), [['acct-b', 'hello'], ['acct-b', 'pos']]);
  assert.ok(b.c.messages().some((m) => m.from === 'acct-a' && m.t === 'hello'));
  // someone on another map is not shown
  const far = join('c', 'garinham');
  world.tick();
  assert.equal(a.c.messages().filter((m) => m.from === 'acct-c').length, 0);
  assert.equal(far.c.messages().length, 0);
});

test('accepts valid map identifiers with letters, digits, underscores and hyphens', () => {
  const { world, join } = setup();
  const a = join('mapcheck', 'overworld_zone-01', 17, 23);
  assert.deepEqual(
    { map: a.player.pos?.map, row: a.player.pos?.row, col: a.player.pos?.col },
    { map: 'overworld_zone-01', row: 17, col: 23 },
  );
  const before = a.player.pos;
  world.receive(a.player, pos('invalid/map', 17, 24));
  assert.equal(a.player.pos, before);
});

test('limits each view to the nearest players and swaps them as people move', () => {
  const { world, join, advance } = setup();
  const me = join('me', 'overworld', 50, 50);
  for (let i = 0; i < VIEW_SIZE + 2; i++) join('p' + i, 'overworld', 50, 51 + i); // p0 nearest ... p8 farthest
  world.tick();
  const seen = new Set(me.c.messages().filter((m) => m.t === 'hello').map((m) => m.from));
  assert.equal(seen.size, VIEW_SIZE);
  assert.ok(!seen.has('acct-p8') && !seen.has('acct-p7'));
  // walk over towards p8: it comes into view and the farthest one leaves
  me.c.clear();
  for (let col = 51; col <= 58; col++) { advance(200); world.receive(me.player, pos('overworld', 50, col)); }
  world.tick();
  const msgs = me.c.messages();
  assert.ok(msgs.some((m) => m.from === 'acct-p8' && m.t === 'hello'));
  assert.ok(msgs.some((m) => m.t === 'bye'));
});

test('keeps say local and relays other channels to everyone who sees the speaker', () => {
  const { world, join } = setup();
  const a = join('a', 'overworld', 10, 10), near = join('near', 'overworld', 10, 15), far = join('far', 'overworld', 10, 40);
  world.tick();
  near.c.clear(); far.c.clear();
  world.receive(a.player, chat('hello there'));
  world.receive(a.player, chat('wtb herbs', 'trade'));
  assert.deepEqual(near.c.messages().map((m) => m.text), ['hello there', 'wtb herbs']);
  assert.deepEqual(far.c.messages().map((m) => m.text), ['wtb herbs']);
});

test('drops impossible jumps and disconnects a player who keeps trying', () => {
  const { world, join, advance } = setup();
  const a = join('a', 'overworld', 10, 10), b = join('b', 'overworld', 10, 12);
  world.tick();
  b.c.clear();
  advance(100);
  world.receive(a.player, pos('overworld', 10, 90)); // 80 tiles in a tenth of a second
  assert.equal(b.c.messages().length, 0);
  assert.equal(a.player.pos.col, 10);
  advance(1000);
  world.receive(a.player, pos('overworld', 10, 15)); // a normal walk
  assert.equal(b.c.messages()[0].col, 15);
  // a warp to another map is fine
  advance(1000);
  world.receive(a.player, pos('tantegelCastle', 3, 3));
  assert.equal(a.player.pos.map, 'tantegelCastle');
  for (let i = 0; i < MAX_STRIKES; i++) world.receive(a.player, pos('tantegelCastle', 3, 900));
  assert.equal(a.c.closed.code, 1008);
});

test('delivers direct messages across maps and keeps the pair in view as contacts', () => {
  const { world, join } = setup();
  const a = join('a', 'overworld', 1, 1), b = join('b', 'garinham', 1, 1);
  world.tick();
  a.c.clear(); b.c.clear();
  world.receive(a.player, JSON.stringify({ type: 'direct', to: 'acct-b', data: JSON.stringify({ t: 'party', op: 'invite' }) }));
  // b now knows a (hello first) and gets the invite
  assert.deepEqual(b.c.messages().map((m) => [m.from, m.t]).filter((x) => x[1] !== 'pos'), [['acct-a', 'hello'], ['acct-a', 'party']]);
  world.tick();
  assert.ok(a.player.view.has(b.player) && b.player.view.has(a.player));
});

test('enforces capacity, one connection per account, a hello first, and fixed identity', () => {
  const { world, join } = setup(2);
  const a = join('a');
  join('b');
  assert.match(world.admit(conn(), { uid: 'acct-c', name: 'c' }).error, /full/);
  // the same account again replaces its older connection
  const again = world.admit(conn(), { uid: 'acct-a', name: 'a' });
  assert.equal(again.ok, true);
  assert.equal(a.c.closed.code, 4000);
  const c2 = conn();
  world.receive(again.player, chat('no hello yet'));
  assert.equal(again.player.conn.closed.code, 1008);
  void c2;
  const { world: w2, join: join2 } = setup();
  const x = join2('x');
  w2.receive(x.player, hello('someone-else'));
  assert.equal(x.c.closed.reason, 'Player identity cannot change');
});

test('says bye to everyone who saw a player leave', () => {
  const { world, join } = setup();
  const a = join('a'), b = join('b');
  world.tick();
  b.c.clear();
  world.leave(a.player);
  assert.deepEqual(b.c.messages(), [{ from: 'acct-a', t: 'bye' }]);
  assert.equal(world.playerCount, 1);
});

test('rejects unknown and malformed game messages without relaying them', () => {
  const { world, join } = setup();
  const a = join('a'), b = join('b');
  world.tick();
  b.c.clear();
  const send = (message) => world.receive(a.player, JSON.stringify({ type: 'broadcast', data: JSON.stringify(message) }));
  send({ t: 'admin', command: 'grant-items' });
  send({ t: 'chat', text: 'x'.repeat(81), ch: 'say' });
  send({ t: 'gift', gold: 999999999 });
  send({ t: 'gift', gold: 500 });
  send({ t: 'trade', op: 'offer' });
  send({ t: 'coop', op: 'dmg', amount: 999999 });
  send({ t: 'duel', op: 'attack', damage: 999999 });
  send({ t: 'auction', op: 'buy', id: 'rare-sword' });
  assert.equal(b.c.messages().length, 0);
});

test('routes only request-ID-tagged world actions to the authenticated server handler', async () => {
  const calls = [];
  const world = new World({
    id: 'ardenhold-world-01',
    actionHandler: async (player, message) => calls.push({ uid: player.account.uid, op: message.op }),
  });
  const c = conn();
  const { player } = world.admit(c, { uid: 'account-action', name: 'Action Hero' });
  world.receive(player, hello('action-client'));
  const send = requestId => world.receive(player, JSON.stringify({
    type: 'broadcast',
    data: JSON.stringify({ t: 'worldAction', op: 'catalog', requestId }),
  }));
  send('bad');
  await player.actionQueue;
  assert.equal(calls.length, 0);
  send('request123');
  await player.actionQueue;
  assert.deepEqual(calls, [{ uid: 'account-action', op: 'catalog' }]);
});

test('routes only bounded PvP opt-in and target intents to the authenticated action handler', async () => {
  const calls = [];
  const world = new World({
    id: 'ardenhold-world-01',
    actionHandler: async (player, message) => calls.push({ uid: player.account.uid, op: message.op, enabled: message.enabled, target: message.target }),
  });
  const c = conn();
  const { player } = world.admit(c, { uid: 'account-pvp', name: 'PvP Hero' });
  world.receive(player, hello('pvp-client'));
  const send = message => world.receive(player, JSON.stringify({ type: 'broadcast', data: JSON.stringify(message) }));
  send({ t: 'worldAction', op: 'pvp-toggle', enabled: true, requestId: 'toggle123' });
  send({ t: 'worldAction', op: 'pvp-attack', target: 'peer_123', requestId: 'attack123' });
  send({ t: 'worldAction', op: 'pvp-toggle', enabled: 'yes', requestId: 'toggle124' });
  send({ t: 'worldAction', op: 'pvp-attack', target: '../admin', requestId: 'attack124' });
  await player.actionQueue;
  assert.deepEqual(calls, [
    { uid: 'account-pvp', op: 'pvp-toggle', enabled: true, target: undefined },
    { uid: 'account-pvp', op: 'pvp-attack', enabled: undefined, target: 'peer_123' },
  ]);
});

test('uses ticket identity and persisted server combat values, never client combat values', () => {
  const { world, join } = setup();
  const a = join('a');
  const frame = JSON.stringify({ type: 'broadcast', data: JSON.stringify({
    t: 'hello', v: 1, profile: { id: 'client-a', name: 'IMPOSTOR', level: 999999, attack: 999999999, defense: -5, maxHp: 999999999, agility: 999999999 }
  }) });
  const c = conn();
  const { player } = world.admit(c, { uid: 'ticket-user', name: 'Verified Name' });
  world.receive(player, frame);
  assert.equal(player.hello && JSON.parse(player.hello).profile.name, 'VERIFIED NAME');
  assert.equal(JSON.parse(player.hello).profile.id, 'ticket-user');
  world.receive(player, frame); // periodic client hello keeps its original local id without changing server identity
  assert.equal(c.closed, null);
  const profile = JSON.parse(player.hello).profile;
  assert.equal(profile.level, 1);
  assert.equal(profile.attack, 5);
  assert.equal(profile.defense, 0);
  assert.equal(profile.maxHp, 100);
  assert.equal(profile.agility, 0);
  assert.ok(a.player);
});

test('hydrates multiplayer profile combat attributes from the authenticated server state', () => {
  const { world, join } = setup();
  const c = conn();
  const { player } = world.admit(c, {
    uid: 'persistent-account', name: 'Persisted Hero',
    state: { level: 42, attack: 317, defense: 205, maxHp: 1840, agility: 73 },
  });
  world.receive(player, hello('client-profile'));
  const profile = JSON.parse(player.hello).profile;
  assert.deepEqual(
    { level: profile.level, attack: profile.attack, defense: profile.defense, maxHp: profile.maxHp, agility: profile.agility },
    { level: 42, attack: 317, defense: 205, maxHp: 1840, agility: 73 },
  );
});
