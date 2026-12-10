'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createMySqlWorldStore, DEFAULT_STATE } = require('./mysql-store.cjs');

function fakePool(initial = {}, cloudSave = { character_level: 18 }) {
  const states = new Map(Object.entries(initial));
  const accounts = new Set(['account-a', 'account-b']);
  const calls = [];
  const execute = async (sql, values = []) => {
    calls.push(sql);
    if (sql.startsWith('SELECT id FROM accounts WHERE id = ?')) return [[...(accounts.has(values[0]) ? [{ id: values[0] }] : [])], []];
    if (sql.startsWith('SELECT id FROM accounts WHERE id IN')) return [[...values.filter(id => accounts.has(id)).map(id => ({ id }))], []];
    if (sql.startsWith('SELECT state_json FROM world_player_state')) {
      const value = states.get(values[0]);
      return [[...(value ? [{ state_json: structuredClone(value) }] : [])], []];
    }
    if (sql.startsWith('SELECT character_level, payload FROM cloud_saves')) return [[structuredClone(cloudSave)], []];
    if (sql.startsWith('INSERT INTO world_player_state')) {
      states.set(values[0], JSON.parse(values[1]));
      return [{ affectedRows: 1 }, []];
    }
    throw new Error('Unexpected SQL: ' + sql);
  };
  const pool = {
    execute,
    query: async () => [[], []],
    getConnection: async () => ({
      execute,
      beginTransaction: async () => calls.push('BEGIN'),
      commit: async () => calls.push('COMMIT'),
      rollback: async () => calls.push('ROLLBACK'),
      release: () => calls.push('RELEASE'),
    }),
    end: async () => {},
  };
  return { pool, states, calls };
}

test('requires a configured MySQL connection unless a pool is injected', () => {
  assert.throws(() => createMySqlWorldStore(), /DB_HOST, DB_NAME, DB_USER and DB_PASSWORD/);
  assert.equal(DEFAULT_STATE.level, 1);
  assert.deepEqual(DEFAULT_STATE.inventory, []);
});

test('preserves existing world state and seeds a new record from the last validated cloud save', async () => {
  const fake = fakePool({ 'account-a': { level: 7, attack: 44, gold: 90, inventory: [] } });
  const store = createMySqlWorldStore({ pool: fake.pool });
  const persisted = await store.read('account-a');
  assert.equal(persisted.level, 7);
  assert.equal(persisted.attack, 44);
  assert.equal(persisted.gold, 90);
  const firstJoin = await store.read('account-b');
  assert.equal(firstJoin.level, 18);
  assert.equal(firstJoin.attack, 5);
});

test('seeds world gold, experience and combat stats from the last validated cloud save', async () => {
  const fake = fakePool({}, {
    character_level: 18,
    payload: {
      log: {
        hero: { exp: 12345, strength: 77, maxHp: 230, agility: 14 },
        party: { gold: 4500, inventory: ['healing-herb', 'healing-herb', 'iron-sword', '../admin'] },
      },
    },
  });
  const store = createMySqlWorldStore({ pool: fake.pool });
  const state = await store.read('account-b');
  assert.equal(state.level, 18);
  assert.equal(state.xp, 12345);
  assert.equal(state.gold, 4500);
  assert.equal(state.attack, 77);
  assert.equal(state.maxHp, 230);
  assert.equal(state.agility, 14);
  assert.deepEqual(state.inventory, [
    { itemId: 'healing-herb', quantity: 2 },
    { itemId: 'iron-sword', quantity: 1 },
  ]);
});

test('sanitizes malformed persisted stats and inventory before exposing player state', async () => {
  const fake = fakePool({ 'account-a': {
    level: 9999, xp: -1, gold: -50, attack: 999999999, defense: -4,
    maxHp: 0, agility: 999999, inventory: [
      { itemId: 'healing-herb', quantity: 3 },
      { itemId: '../admin', quantity: 1 },
      { itemId: 'iron-ore', quantity: 10000 },
      null,
    ],
  } });
  const store = createMySqlWorldStore({ pool: fake.pool });
  const state = await store.read('account-a');
  assert.equal(state.level, 720);
  assert.equal(state.xp, 0);
  assert.equal(state.gold, 0);
  assert.equal(state.attack, 100000);
  assert.equal(state.defense, 0);
  assert.equal(state.maxHp, 1);
  assert.equal(state.agility, 100000);
  assert.deepEqual(state.inventory, [
    { itemId: 'healing-herb', quantity: 3 },
    { itemId: 'iron-ore', quantity: 999 },
  ]);
});

test('commits a player state transaction atomically', async () => {
  const fake = fakePool({ 'account-a': { level: 3, attack: 20, gold: 5, inventory: [] } });
  const store = createMySqlWorldStore({ pool: fake.pool });
  const result = await store.transaction('account-a', draft => {
    draft.gold += 12;
    return { balance: draft.gold };
  });
  assert.deepEqual(result.result, { balance: 17 });
  assert.equal(fake.states.get('account-a').gold, 17);
  assert.ok(fake.calls.includes('COMMIT'));
  assert.ok(!fake.calls.includes('ROLLBACK'));
});

test('trade transactions lock both accounts and roll back on an invalid transfer', async () => {
  const fake = fakePool({
    'account-a': { level: 1, gold: 20, inventory: [] },
    'account-b': { level: 1, gold: 10, inventory: [] },
  });
  const store = createMySqlWorldStore({ pool: fake.pool });
  await assert.rejects(store.tradeTransaction(['account-b', 'account-a'], drafts => {
    drafts.get('account-a').gold -= 5;
    drafts.get('account-b').gold += 5;
    throw new Error('reject transfer');
  }), /reject transfer/);
  assert.equal(fake.states.get('account-a').gold, 20);
  assert.equal(fake.states.get('account-b').gold, 10);
  assert.ok(fake.calls.includes('ROLLBACK'));
  assert.ok(!fake.calls.includes('COMMIT'));
});
