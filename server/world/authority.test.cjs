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
  await assert.rejects(authority.attack('player-a', 'ashen-wolf', { attack: 100, level: 10 }, 1), /cooldown/);
  advance(700);
  const next = await authority.attack('player-a', 'ruin-sentinel', 1);
  assert.equal(next.enemyId, 'ruin-sentinel');
});

test('out-of-range and unknown targets cannot be attacked', async () => {
  const { authority } = setup();
  await assert.rejects(authority.attack('player-a', 'ashen-wolf', 9), /range/);
  await assert.rejects(authority.attack('player-a', 'admin-boss', 1), /Unknown enemy/);
});

test('trade cannot complete without an atomic persistent store adapter', async () => {
  const { authority } = setup();
  const trade = await authority.createTrade('player-a', 'player-b');
  await authority.offerTrade(trade.tradeId, 'player-a', { gold: 10, items: [] });
  await authority.offerTrade(trade.tradeId, 'player-b', { gold: 0, items: [] });
  assert.equal((await authority.acceptTrade(trade.tradeId, 'player-a')).complete, false);
  await assert.rejects(authority.acceptTrade(trade.tradeId, 'player-b'), /atomic trading is not configured/);
});

test('combat never accepts attack or level values from the client', async () => {
  const { authority } = setup();
  const hit = await authority.attack('player-a', 'ashen-wolf', 1);
  assert.equal(hit.damage, 3); // default server stats are attack 5 / level 1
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

test('refuses to start without an explicit player-state store', () => {
  assert.throws(() => createWorldAuthority(), /store adapter is required/);
});
