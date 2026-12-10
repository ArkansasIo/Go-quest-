'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createWorldAuthority } = require('./authority.cjs');
const { createWorldActionHandler } = require('./actions.cjs');
const { WorldEntityRegistry } = require('./entities.cjs');

function memoryStore(initial = {}) {
  const states = new Map(Object.entries(initial).map(([id, state]) => [id, structuredClone(state)]));
  const defaults = () => ({ level: 1, xp: 0, gold: 0, attack: 5, defense: 0, maxHp: 100, agility: 0, inventory: [] });
  return {
    states,
    async read(uid) { return structuredClone(states.get(uid) || defaults()); },
    async transaction(uid, fn) {
      const draft = structuredClone(states.get(uid) || defaults());
      const result = await fn(draft);
      states.set(uid, structuredClone(draft));
      return { result, state: structuredClone(draft) };
    },
    async tradeTransaction(ids, fn) {
      const drafts = new Map(ids.map(uid => [uid, structuredClone(states.get(uid) || defaults())]));
      const result = await fn(drafts);
      for (const [uid, state] of drafts) states.set(uid, structuredClone(state));
      return { result, states: drafts };
    },
  };
}

function connection() {
  return {
    readyState: 1, sent: [],
    send(raw) { this.sent.push(JSON.parse(raw)); },
    messages() { return this.sent.map(frame => JSON.parse(frame.data)); },
  };
}

function player(uid, name) {
  return { account: { uid, name }, peerId: uid, clientPeerId: `client-${uid}`, conn: connection() };
}

function setup() {
  const store = memoryStore({
    'acct-a': { level: 10, xp: 0, gold: 1000, attack: 50, defense: 4, maxHp: 120, agility: 3, inventory: [] },
    'acct-b': { level: 8, xp: 0, gold: 500, attack: 35, defense: 2, maxHp: 100, agility: 2, inventory: [] },
  });
  const authority = createWorldAuthority({ store, getPlayerStats: async uid => {
    const state = await store.read(uid);
    return { attack: state.attack, level: state.level, defense: state.defense, maxHp: state.maxHp };
  } });
  const handler = createWorldActionHandler({ authority, log: { warn() {} } });
  const a = player('acct-a', 'Aster'), b = player('acct-b', 'Bryn');
  const world = { players: new Set([a, b]), entityRegistry: new WorldEntityRegistry(), sendWorldEntities() {} };
  return { store, handler, world, a, b };
}

const latest = p => p.conn.messages().at(-1);

test('returns a server-owned shop catalog and persists purchases', async () => {
  const { handler, world, a, store } = setup();
  await handler(a, { op: 'catalog' }, world);
  assert.equal(latest(a).op, 'catalog');
  assert.ok(latest(a).items.some(item => item.id === 'healing-herb' && item.price === 12));
  await handler(a, { op: 'buy', itemId: 'healing-herb', quantity: 3 }, world);
  assert.equal(latest(a).ok, true);
  assert.equal(store.states.get('acct-a').gold, 964);
  assert.deepEqual(store.states.get('acct-a').inventory, [{ itemId: 'healing-herb', quantity: 3 }]);
  await handler(a, { op: 'buy', itemId: 'injected-item', quantity: 1 }, world);
  assert.equal(latest(a).ok, false);
});

test('serves NPC dialogue only to a player on the same map and within interaction range', async () => {
  const { handler, world, a } = setup();
  const npc = world.entityRegistry.snapshot('brecconary', 10, 10).find(entity => entity.kind === 'npc');
  assert.ok(npc);
  a.pos = { map: npc.map, row: npc.row, col: npc.col };
  await handler(a, { op: 'interact', entityId: npc.id, requestId: 'talk123' }, world);
  assert.equal(latest(a).ok, true);
  assert.equal(latest(a).op, 'npc-interact');
  assert.equal(latest(a).result.name, npc.name);
  assert.ok(Array.isArray(latest(a).result.dialogue));
  a.pos = { map: npc.map, row: npc.row + 10, col: npc.col };
  await handler(a, { op: 'interact', entityId: npc.id }, world);
  assert.equal(latest(a).ok, false);
  assert.match(latest(a).error, /within 2 tiles/);
  a.pos = { map: 'another-map', row: npc.row, col: npc.col };
  await handler(a, { op: 'interact', entityId: npc.id }, world);
  assert.equal(latest(a).ok, false);
  assert.match(latest(a).error, /current map/);
});

test('attacks only server-spawned nearby monsters and persists defeat rewards', async () => {
  const { handler, world, a, store } = setup();
  const monster = world.entityRegistry.snapshot('wilds', 10, 10).find(entity => entity.kind === 'monster');
  assert.ok(monster);
  a.pos = { map: monster.map, row: monster.row, col: monster.col };
  await handler(a, { op: 'attack', entityId: monster.id }, world);
  assert.equal(latest(a).ok, true);
  assert.equal(latest(a).op, 'attack');
  assert.equal(latest(a).result.defeated, true);
  assert.equal(world.entityRegistry.get(monster.id).hp, 0);
  assert.equal(store.states.get('acct-a').xp, 5);
  assert.ok(store.states.get('acct-a').gold > 1000);
  assert.deepEqual(store.states.get('acct-a').inventory, [{ itemId: 'healing-herb', quantity: 1 }]);

  a.pos = { map: monster.map, row: monster.row + 10, col: monster.col };
  await handler(a, { op: 'attack', entityId: monster.id }, world);
  assert.equal(latest(a).ok, false);
  assert.match(latest(a).error, /range/);
});

test('ranged monster attacks are server-ranged, persisted and limited to eight tiles', async () => {
  const { handler, world, a } = setup();
  const monster = world.entityRegistry.snapshot('wilds', 10, 10).find(entity => entity.kind === 'monster');
  assert.ok(monster);
  a.pos = { map: monster.map, row: monster.row + 5, col: monster.col };
  const before = monster.hp;
  await handler(a, { op: 'ranged-attack', entityId: monster.id }, world);
  assert.equal(latest(a).ok, true);
  assert.equal(latest(a).op, 'ranged-attack');
  assert.equal(world.entityRegistry.get(monster.id).hp, Math.max(0, before - latest(a).result.damage));

  a.pos = { map: monster.map, row: monster.row + 9, col: monster.col };
  await handler(a, { op: 'ranged-attack', entityId: monster.id }, world);
  assert.equal(latest(a).ok, false);
  assert.match(latest(a).error, /range/);
});

test('completes a two-player trade atomically and notifies both players', async () => {
  const { handler, world, a, b, store } = setup();
  await handler(a, { op: 'trade-open', target: 'acct-b' }, world);
  const tradeId = latest(a).tradeId;
  assert.equal(latest(b).op, 'trade-invite');
  await handler(a, { op: 'trade-offer', tradeId, gold: 100, items: [] }, world);
  await handler(b, { op: 'trade-offer', tradeId, gold: 50, items: [] }, world);
  assert.equal(latest(a).op, 'trade-offer');
  await handler(a, { op: 'trade-accept', tradeId }, world);
  assert.equal(latest(a).complete, false);
  await handler(b, { op: 'trade-accept', tradeId }, world);
  assert.equal(latest(a).op, 'trade-complete');
  assert.equal(latest(b).op, 'trade-complete');
  assert.equal(store.states.get('acct-a').gold, 950);
  assert.equal(store.states.get('acct-b').gold, 550);
});

test('transfers stackable items and unique equipment through the atomic trade adapter', async () => {
  const { handler, world, a, b, store } = setup();
  store.states.get('acct-a').inventory = [
    { itemId: 'healing-herb', quantity: 5 },
    { itemId: 'iron-sword', quantity: 1 },
  ];
  await handler(a, { op: 'trade-open', target: 'acct-b' }, world);
  const tradeId = latest(a).tradeId;
  await handler(a, { op: 'trade-offer', tradeId, gold: 0, items: [
    { itemId: 'healing-herb', quantity: 2 },
    { itemId: 'iron-sword', quantity: 1 },
  ] }, world);
  await handler(b, { op: 'trade-offer', tradeId, gold: 0, items: [] }, world);
  await handler(a, { op: 'trade-accept', tradeId }, world);
  await handler(b, { op: 'trade-accept', tradeId }, world);
  assert.deepEqual(store.states.get('acct-a').inventory, [{ itemId: 'healing-herb', quantity: 3 }]);
  assert.deepEqual(store.states.get('acct-b').inventory, [
    { itemId: 'healing-herb', quantity: 2 },
    { itemId: 'iron-sword', quantity: 1 },
  ]);
});

test('rejects duplicate item entries that exceed a stack limit', async () => {
  const { handler, world, a, b } = setup();
  await handler(a, { op: 'trade-open', target: 'acct-b' }, world);
  const tradeId = latest(a).tradeId;
  await handler(a, { op: 'trade-offer', tradeId, gold: 0, items: [
    { itemId: 'iron-ore', quantity: 600 },
    { itemId: 'iron-ore', quantity: 600 },
  ] }, world);
  assert.equal(latest(a).ok, false);
});

test('trade cancellation is delivered to both participants', async () => {
  const { handler, world, a, b } = setup();
  await handler(a, { op: 'trade-open', target: 'acct-b' }, world);
  const tradeId = latest(a).tradeId;
  await handler(b, { op: 'trade-cancel', tradeId }, world);
  assert.equal(latest(a).op, 'trade-cancel');
  assert.equal(latest(b).op, 'trade-cancel');
});

test('hostile world monsters telegraph into server-authoritative strikes within one tile', async () => {
  const { handler, world, a, store } = setup();
  const monster = world.entityRegistry.snapshot('wilds', 10, 10).find(entity => entity.kind === 'monster');
  assert.ok(monster);
  a.pos = { map: monster.map, row: monster.row + 1, col: monster.col };
  await handler(a, { op: 'monster-strike', entityId: monster.id }, world);
  assert.equal(latest(a).ok, true);
  assert.equal(latest(a).op, 'monster-strike');
  assert.equal(latest(a).result.hp, 120 - latest(a).result.damage);
  assert.equal(store.states.get('acct-a').hp, latest(a).result.hp);

  a.pos = { map: monster.map, row: monster.row + 4, col: monster.col };
  await handler(a, { op: 'monster-strike', entityId: monster.id }, world);
  assert.equal(latest(a).ok, false);
  assert.match(latest(a).error, /strike range/);
});

test('server-authoritative ranged PvP checks both opt-ins, eight-tile range and health roles', async () => {
  const { handler, world, a, b } = setup();
  a.pos = { map: 'overworld', row: 10, col: 10 };
  b.pos = { map: 'overworld', row: 17, col: 10 };
  await handler(a, { op: 'pvp-toggle', enabled: true }, world);
  await handler(b, { op: 'pvp-toggle', enabled: true }, world);
  await handler(a, { op: 'pvp-ranged-attack', target: b.clientPeerId }, world);
  assert.equal(latest(a).ok, true);
  assert.equal(latest(a).role, 'attacker');
  assert.equal(latest(b).role, 'target');
  assert.equal(latest(b).result.hp, 100 - latest(b).result.damage);

  b.pos = { map: 'overworld', row: 19, col: 10 };
  await handler(a, { op: 'pvp-ranged-attack', target: b.clientPeerId }, world);
  assert.equal(latest(a).ok, false);
  assert.match(latest(a).error, /out of range/);
});

test('server-authoritative PvP requires both players to opt in and validates map and range', async () => {
  const { handler, world, a, b, store } = setup();
  a.pos = { map: 'overworld', row: 10, col: 10 };
  b.pos = { map: 'overworld', row: 11, col: 10 };
  await handler(a, { op: 'pvp-toggle', enabled: true }, world);
  await handler(a, { op: 'pvp-attack', target: b.clientPeerId }, world);
  assert.equal(latest(a).ok, false);
  assert.match(latest(a).error, /not online with PvP enabled/);

  await handler(b, { op: 'pvp-toggle', enabled: true }, world);
  await handler(a, { op: 'pvp-attack', target: b.clientPeerId }, world);
  assert.equal(latest(a).ok, true);
  assert.equal(latest(a).op, 'pvp-hit');
  assert.equal(latest(b).op, 'pvp-hit');
  assert.ok(latest(b).result.damage > 0);
  assert.equal(store.states.get('acct-b').hp, latest(b).result.hp);
  assert.equal(latest(b).result.maxHp, 100);

  b.pos = { map: 'another-map', row: 10, col: 10 };
  await handler(a, { op: 'pvp-attack', target: b.clientPeerId }, world);
  assert.equal(latest(a).ok, false);
  assert.match(latest(a).error, /same map/);
});
