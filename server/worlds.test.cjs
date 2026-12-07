'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { DEFAULT_WORLD_CAPACITY, DEFAULT_WORLD_COUNT, MAX_PLAYERS_PER_WORLD, MAX_WORLDS_PER_REALM, listWorlds, resolveWorld, worldIdFor } = require('./worlds.cjs');
const { REGIONS, listRegions, regionForWorld } = require('./regions.cjs');
const realms = [{ id: 'ardenhold', name: 'Ardenhold' }, { id: 'ironreach', name: 'Ironreach' }, { id: 'moonfall', name: 'Moonfall' }];
const defaults = { worldCount: DEFAULT_WORLD_COUNT, worldPlayerCapacity: DEFAULT_WORLD_CAPACITY };
test('creates up to 100 independently addressable worlds for each realm', () => {
 const worlds = listWorlds(realms, defaults);
 assert.equal(worlds.length, 300);
 assert.equal(worlds.filter(world => world.realmId === 'ardenhold').length, 100);
 assert.equal(worlds[0].id, 'ardenhold-world-01');
 assert.equal(worlds[99].id, 'ardenhold-world-100');
 assert.equal(worlds[0].maxPlayers, 100);
});
test('supports configured world count and player cap from 1 through 100', () => {
 const worlds = listWorlds(realms, { worldCount: 7, worldPlayerCapacity: 42 });
 assert.equal(worlds.length, 21);
 assert.equal(worlds[0].maxPlayers, 42);
 assert.equal(worlds.filter(world => world.realmId === 'ardenhold').length, 7);
 assert.equal(worlds[6].index, 7);
});
test('falls back to safe defaults for invalid settings', () => {
 const worlds = listWorlds(realms, { worldCount: 101, worldPlayerCapacity: 0 });
 assert.equal(worlds.length, realms.length * 100);
 assert.equal(worlds[0].maxPlayers, 100);
 assert.equal(MAX_WORLDS_PER_REALM, 100);
 assert.equal(MAX_PLAYERS_PER_WORLD, 100);
});
test('reports full worlds from online population', () => {
 const worlds = listWorlds(realms, defaults, { [worldIdFor('ardenhold', 1)]: 100, [worldIdFor('ardenhold', 2)]: 37 });
 assert.equal(worlds[0].status, 'full');
 assert.equal(worlds[0].players, 100);
 assert.equal(worlds[1].status, 'online');
 assert.equal(worlds[1].players, 37);
});
test('resolves valid world ids and rejects invalid realm/world combinations', () => {
 assert.equal(resolveWorld(realms, defaults, 'ardenhold', 'ardenhold-world-100').index, 100);
 assert.equal(resolveWorld(realms, defaults, 'ardenhold', 'ardenhold-world-101'), null);
 assert.equal(resolveWorld(realms, defaults, 'ardenhold', 'ironreach-world-01'), null);
 assert.equal(resolveWorld(realms, defaults, 'missing', 'missing-world-01'), null);
 assert.equal(resolveWorld(realms, { worldCount: 2 }, 'ardenhold', 'ardenhold-world-03'), null);
});
test('defaults an omitted world selection to world 1', () => {
 assert.equal(resolveWorld(realms, defaults, 'ironreach').id, 'ironreach-world-01');
});

test('distributes the 100 worlds across four regions and eleven data centers', () => {
 assert.equal(REGIONS.length, 4);
 assert.equal(REGIONS.reduce((sum, region) => sum + region.dataCenters.length, 0), 11);
 assert.equal(REGIONS.reduce((sum, region) => sum + region.worldEnd - region.worldStart + 1, 0), 100);
 assert.equal(regionForWorld(1).id, 'north-america');
 assert.equal(regionForWorld(38).id, 'north-america');
 assert.equal(regionForWorld(39).id, 'europe');
 assert.equal(regionForWorld(58).id, 'japan');
 assert.equal(regionForWorld(96).id, 'oceania');
 assert.equal(regionForWorld(101), null);
});
test('reports regional world counts and only marks the configured host online', () => {
 const regions = listRegions('ardenhold', defaults, {}, 'north-america');
 assert.deepEqual(regions.map(region => region.worldCount), [38, 19, 38, 5]);
 assert.equal(regions[0].status, 'online');
 assert.equal(regions[1].status, 'unconfigured');
 assert.equal(regions.reduce((sum, region) => sum + region.worldCount, 0), 100);
});
