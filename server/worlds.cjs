'use strict';

const { dataCenterForWorld, regionForWorld } = require('./regions.cjs');

const MAX_WORLDS_PER_REALM = 100;
const MAX_PLAYERS_PER_WORLD = 100;
const DEFAULT_WORLD_COUNT = 100;
const DEFAULT_WORLD_CAPACITY = 100;

function boundedInteger(value, fallback, min, max) {
  return Number.isInteger(value) && value >= min && value <= max ? value : fallback;
}

function worldIdFor(realmId, index) {
  return `${realmId}-world-${String(index).padStart(2, '0')}`;
}

function resolveWorld(realms, settings, realmId, requestedWorldId) {
  const realm = realms.find(item => item.id === realmId);
  if (!realm) return null;
  const worldCount = boundedInteger(settings.worldCount, DEFAULT_WORLD_COUNT, 1, MAX_WORLDS_PER_REALM);
  const playerCapacity = boundedInteger(settings.worldPlayerCapacity, DEFAULT_WORLD_CAPACITY, 1, MAX_PLAYERS_PER_WORLD);
  const index = requestedWorldId
    ? Number(String(requestedWorldId).match(/-world-(\d{2,3})$/)?.[1])
    : 1;
  if (!Number.isInteger(index) || index < 1 || index > worldCount || requestedWorldId && requestedWorldId !== worldIdFor(realmId, index)) {
    return null;
  }
  const region = regionForWorld(index);
  const dataCenter = dataCenterForWorld(region, index);
  return {
    id: worldIdFor(realmId, index),
    regionId: region?.id,
    regionName: region?.name,
    dataCenterId: dataCenter?.id,
    dataCenterName: dataCenter?.name,
    realmId,
    index,
    name: `${realm.name} ${index}`,
    maxPlayers: playerCapacity,
  };
}

function listWorlds(realms, settings, onlineByWorld = {}) {
  const worldCount = boundedInteger(settings.worldCount, DEFAULT_WORLD_COUNT, 1, MAX_WORLDS_PER_REALM);
  const playerCapacity = boundedInteger(settings.worldPlayerCapacity, DEFAULT_WORLD_CAPACITY, 1, MAX_PLAYERS_PER_WORLD);
  return realms.flatMap(realm => Array.from({ length: worldCount }, (_, offset) => {
    const index = offset + 1;
    const id = worldIdFor(realm.id, index);
    const players = Math.max(0, Number(onlineByWorld[id]) || 0);
    const region = regionForWorld(index);
    const dataCenter = dataCenterForWorld(region, index);
    return {
      id,
      regionId: region?.id,
      regionName: region?.name,
      dataCenterId: dataCenter?.id,
      dataCenterName: dataCenter?.name,
      realmId: realm.id,
      index,
      name: `${realm.name} ${index}`,
      players,
      maxPlayers: playerCapacity,
      status: players >= playerCapacity ? 'full' : 'online',
    };
  }));
}

module.exports = {
  DEFAULT_WORLD_CAPACITY,
  DEFAULT_WORLD_COUNT,
  MAX_PLAYERS_PER_WORLD,
  MAX_WORLDS_PER_REALM,
  listWorlds,
  resolveWorld,
  worldIdFor,
};
