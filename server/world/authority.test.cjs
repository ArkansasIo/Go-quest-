'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createWorldAuthority, createMemoryStore } = require('./authority.cjs');

function setup() {
  let time = 10000;
  const store = createMemoryStore();
  const authority = createWorldAuthority({ store, getPlayerStats: async () => ({ attack: 100, level: 10 }), now: () => time, random: () => 0 });
  return { authority, store, advance: ms => { time += ms; } };
}

test('shop purchases debit server gold and add only catalog items', async () => {
  const { authority } = setup();
  await authority.grantGold('player-a', 1000);
  const result = await authority.purchase('player-a', 'healing-herb', 3);
  assert.equal(result.result.gold, 964);
  assert.deepEqual((await authority.snapshot('player-a')).inventory, [{ itemId: 'healing-herb', quantity: 3 }]);
  await assert.rejects(authority.purchase('player-a', 'client-injected-sword', 1), /Invalid shop order/);
});

test('selling requires owned items and pays the server-defined price', async () => {
  const { authority } = setup();
  await authority.addItem('player-a', 'iron-ore', 4);
  const result = await authority.sell('player-a', 'iron-ore', 2);
  assert.equal(result.result.payout, 8);
  assert.equal(result.state.gold, 8);
  assert.equal(result.state.inventory[0].quantity, 2);
  await assert.rejects(authority.sell('player-a', 'iron-ore', 3), /do not have enough/);
});

test('inventory and gold caps are enforced', async () => {
  const { authority } = setup();
  await authority.grantGold('player-a', 100);
  await assert.rejects(authority.grantGold('player-a', 1000000001), /Invalid server reward/);
  await assert.rejects(authority.addItem('player-a', 'healing-herb', 1000), /Invalid item or quantity/);
});

test('combat computes damage and loot from server definitions, with cooldown', async () => {
  const { authority, advance } = setup();
  const hit = await authority.attack('player-a', 'ashen-wolf', 1);
  assert.equal(hit.damage, 108);
  assert.equal(hit.defeated, true);
  assert.equal(hit.reward.xp, 18);
  assert.equal(hit.reward.gold, 4);
  assert.deepEqual((await authority.snapshot('player-a')).inventory, [{ itemId: 'wolf-pelt', quantity: 1 }]);
  await assert.rejects(authority.attack('player-a', 'ashen-wolf', 1), /cooldown/);
  advance(700);
  const next = await authority.attack('player-a', 'ruin-sentinel', 1);
  assert.equal(next.enemyId, 'ruin-sentinel');
});

test('out-of-range and unknown targets cannot be attacked', async () => {
  const { authority } = setup();
  await assert.rejects(authority.attack('player-a', 'ashen-wolf', 9), /range/);
  await assert.rejects(authority.attack('player-a', 'admin-boss', 1), /Unknown enemy/);
});

test('ranged world and PvP resolvers accept only their configured server range', async () => {
  const store = createMemoryStore();
  const authority = createWorldAuthority({
    store,
    getPlayerStats: async () => ({ attack: 100, level: 10, defense: 5, maxHp: 100 }),
  });
  const monster = await authority.attack('player-a', 'ashen-wolf', 7, 'ranged:wolf', 8);
  assert.equal(monster.enemyId, 'ashen-wolf');
  await assert.rejects(authority.attack('player-b', 'ashen-wolf', 9, 'ranged:wolf-2', 8), /range/);
  const pvp = await authority.pvpAttack('player-a', 'player-b', 7, 8);
  assert.equal(pvp.targetUid, 'player-b');
  await assert.rejects(authority.pvpAttack('player-a', 'player-c', 9, 8), /range/);
});

test('trade cannot complete without an atomic persistent store adapter', async () => {
  const { authority } = setup();
  const trade = await authority.createTrade('player-a', 'player-b');
  await authority.offerTrade(trade.tradeId, 'player-a', { gold: 10, items: [] });
  await authority.offerTrade(trade.tradeId, 'player-b', { gold: 0, items: [] });
  assert.equal((await authority.acceptTrade(trade.tradeId, 'player-a')).complete, false);
  await assert.rejects(authority.acceptTrade(trade.tradeId, 'player-b'), /atomic trading is not configured/);
});

test('restores a monster and releases cooldown when reward persistence fails', async () => {
  let failWrites = true;
  const state = { level: 10, xp: 0, gold: 0, attack: 100, defense: 0, maxHp: 100, agility: 0, inventory: [] };
  const store = {
    async read() { return structuredClone(state); },
    async transaction(uid, fn) {
      if (failWrites) throw new Error('database unavailable');
      const draft = structuredClone(state);
      const result = await fn(draft);
      Object.assign(state, draft);
      return { result, state: structuredClone(draft) };
    },
  };
  const authority = createWorldAuthority({ store, getPlayerStats: async () => ({ attack: 100, level: 10 }), random: () => 0 });
  await assert.rejects(authority.attack('player-a', 'moss-slime', 0, 'wilds:moss-slime'), /database unavailable/);
  failWrites = false;
  const retry = await authority.attack('player-a', 'moss-slime', 0, 'wilds:moss-slime');
  assert.equal(retry.defeated, true);
  assert.equal(state.xp, 5);
});

test('combat never accepts attack or level values from the client', async () => {
  const { authority } = setup();
  const hit = await authority.attack('player-a', 'ashen-wolf', 1);
  assert.equal(hit.damage, 108); // setup injects server-owned attack 100 / level 10
});

test('defeated enemies cannot be farmed before their respawn window', async () => {
  const { authority, advance } = setup();
  const first = await authority.attack('player-a', 'ashen-wolf', 1);
  assert.equal(first.defeated, true);
  advance(700);
  await assert.rejects(authority.attack('player-a', 'ashen-wolf', 1), /respawning/);
  advance(30_000);
  const respawned = await authority.attack('player-a', 'ashen-wolf', 1);
  assert.equal(respawned.defeated, true);
});

test('monster strikes use server enemy damage, persist HP and enforce per-monster cooldowns', async () => {
  let time = 10_000;
  const store = createMemoryStore();
  const authority = createWorldAuthority({
    store,
    getPlayerStats: async () => ({ attack: 50, level: 10, defense: 3, maxHp: 100 }),
    now: () => time,
  });
  const hit = await authority.monsterStrike('player-a', 'ashen-wolf', 1, 'wilds:wolf-1', 1);
  assert.equal(hit.damage, 5);
  assert.equal(hit.hp, 95);
  await assert.rejects(authority.monsterStrike('player-a', 'ashen-wolf', 1, 'wilds:wolf-1', 1), /cooldown/);
  await assert.rejects(authority.monsterStrike('player-a', 'ashen-wolf', 2, 'wilds:wolf-2', 1), /range/);
  time += 1_200;
  const next = await authority.monsterStrike('player-a', 'ashen-wolf', 1, 'wilds:wolf-1', 1);
  assert.equal(next.hp, 90);
});

test('refuses to start without an explicit player-state store', () => {
  assert.throws(() => createWorldAuthority(), /store adapter is required/);
});
