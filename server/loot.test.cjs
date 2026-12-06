// Unit tests for the server's loot roller: run with `npm run test:server`.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { createLootRoller } = require('./loot.cjs');

const ROOT = path.join(__dirname, '..');
const tables = require(path.join(ROOT, 'src', 'app', 'dw', 'data', 'lootTables.json'));
const equipment = require(path.join(ROOT, 'public', 'res', 'equipment.json'));
const loot = createLootRoller({ tables, equipment });

/** A small seeded generator so runs are repeatable. */
const seeded = (seed) => () => { seed = (seed * 1664525 + 1013904223) % 2 ** 32; return seed / 2 ** 32; };

test('every source rolls only real gear, items and socketables', () => {
  const items = new Set(Object.values(tables.itemPools).flatMap((p) => p.items));
  const gear = new Set(tables.gearTables.flatMap((t) => Object.keys(equipment[t] || {})));
  const rng = seeded(1);
  for (const source of loot.sources) {
    for (let i = 0; i < 100; i++) {
      for (const d of loot.roll(source, { level: 1 + (i % 40), rng })) {
        if (d.kind === 'gear') assert.ok(gear.has(d.key), d.key);
        else if (d.kind === 'item') assert.ok(items.has(d.name), d.name);
        else if (d.kind === 'gold') assert.ok(d.amount > 0);
        else assert.match(d.id, /^[a-z]+_t[1-9]$/);
      }
    }
  }
});

test('legendaries never drop from tables', () => {
  const rng = seeded(2);
  for (let i = 0; i < 300; i++) {
    for (const d of loot.roll('archBoss', { level: 30, rng })) {
      if (d.kind === 'gear') assert.ok(!tables.gearTables.some((t) => equipment[t]?.[d.key]?.legendary), d.key);
    }
  }
});

test('repeats from the same seed and rejects unknown sources', () => {
  assert.deepEqual(loot.roll('raidBoss', { level: 18, rng: seeded(5) }), loot.roll('raidBoss', { level: 18, rng: seeded(5) }));
  assert.throws(() => loot.roll('nope', { level: 1 }), /Unknown loot source/);
});

test('bigger raid groups get extra rolls', () => {
  const total = (partySize) => { const rng = seeded(9); let n = 0; for (let i = 0; i < 200; i++) n += loot.roll('raidBoss', { level: 20, partySize, rng }).length; return n; };
  assert.ok(total(20) > total(1));
});
