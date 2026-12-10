'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { WorldEntityRegistry, createPlacements, isSettlementMap, MAX_CACHED_MAPS } = require('./entities.cjs');

test('overworld spawn clusters include both service NPCs and hostile monsters', () => {
  const entities = createPlacements('overworld', { row: 80, col: 100 });
  assert.ok(entities.some(entity => entity.kind === 'npc'));
  assert.ok(entities.some(entity => entity.kind === 'monster' && entity.hostile));
  assert.ok(entities.every(entity => entity.row >= 1 && entity.row < 159 && entity.col >= 1 && entity.col < 199));
});

test('settlement maps receive NPCs while dungeon maps receive hostile monsters', () => {
  assert.equal(isSettlementMap('brecconary'), true);
  assert.equal(isSettlementMap('erdricksCave1'), false);
  assert.ok(createPlacements('brecconary').every(entity => entity.kind === 'npc'));
  assert.ok(createPlacements('erdricksCave1').every(entity => entity.kind === 'monster' && entity.hostile));
});

test('a map keeps stable shared entity IDs and coordinates after its first anchor', () => {
  const registry = new WorldEntityRegistry();
  const first = registry.snapshot('overworld', 80, 100);
  const later = registry.snapshot('overworld', 4, 4);
  assert.ok(first.length > 0);
  assert.deepEqual(
    first.map(({ id, row, col }) => ({ id, row, col })),
    registry.forMap('overworld', { row: 4, col: 4 }).map(({ id, row, col }) => ({ id, row, col })),
  );
  assert.ok(later.length < first.length);
});

test('snapshots contain only entities within the requested location radius', () => {
  const registry = new WorldEntityRegistry();
  const all = registry.forMap('erdricksCave1', { row: 15, col: 15 });
  const nearest = registry.snapshot('erdricksCave1', 15, 15, 5);
  assert.ok(nearest.every(entity => Math.abs(entity.row - 15) + Math.abs(entity.col - 15) <= 5));
  assert.ok(nearest.length <= all.length);
});

test('tracks monster health and restores a spawn after its respawn deadline', () => {
  let time = 1000;
  const registry = new WorldEntityRegistry({ now: () => time });
  const entity = registry.snapshot('erdricksCave1', 15, 15).find(candidate => candidate.kind === 'monster');
  assert.ok(entity);
  assert.equal(registry.updateCombat(entity.id, { hp: 0, respawnAt: 2000 }), true);
  assert.equal(registry.get(entity.id).hp, 0);
  time = 2001;
  assert.equal(registry.get(entity.id).hp, entity.maxHp);
});

test('bounds cached maps when clients submit many distinct map identifiers', () => {
  const registry = new WorldEntityRegistry();
  for (let i = 0; i < MAX_CACHED_MAPS + 20; i++) registry.forMap(`untrusted-map-${i}`);
  assert.equal(registry.maps.size, MAX_CACHED_MAPS);
});
