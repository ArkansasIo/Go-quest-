'use strict';

const REGIONS = Object.freeze([
  {
    id: 'north-america', code: 'NA', name: 'North America', worldStart: 1, worldEnd: 38,
    dataCenters: [
      { id: 'na-east', name: 'North America East', worldStart: 1, worldEnd: 10 },
      { id: 'na-central', name: 'North America Central', worldStart: 11, worldEnd: 19 },
      { id: 'na-west', name: 'North America West', worldStart: 20, worldEnd: 29 },
      { id: 'na-canada', name: 'Canada', worldStart: 30, worldEnd: 38 },
    ],
  },
  {
    id: 'europe', code: 'EU', name: 'Europe', worldStart: 39, worldEnd: 57,
    dataCenters: [
      { id: 'eu-west', name: 'Europe West', worldStart: 39, worldEnd: 48 },
      { id: 'eu-central', name: 'Europe Central', worldStart: 49, worldEnd: 57 },
    ],
  },
  {
    id: 'japan', code: 'JP', name: 'Japan & Asia-Pacific', worldStart: 58, worldEnd: 95,
    dataCenters: [
      { id: 'jp-east', name: 'Japan East', worldStart: 58, worldEnd: 67 },
      { id: 'jp-central', name: 'Japan Central', worldStart: 68, worldEnd: 76 },
      { id: 'jp-west', name: 'Japan West', worldStart: 77, worldEnd: 86 },
      { id: 'jp-south', name: 'Asia-Pacific South', worldStart: 87, worldEnd: 95 },
    ],
  },
  {
    id: 'oceania', code: 'OC', name: 'Oceania', worldStart: 96, worldEnd: 100,
    dataCenters: [
      { id: 'oc-australia', name: 'Australia', worldStart: 96, worldEnd: 100 },
    ],
  },
]);

const MAX_WORLD_INDEX = 100;

function regionForWorld(index) {
  if (!Number.isInteger(index) || index < 1 || index > MAX_WORLD_INDEX) return null;
  return REGIONS.find(region => index >= region.worldStart && index <= region.worldEnd) || null;
}

function dataCenterForWorld(region, index) {
  return region?.dataCenters.find(center => index >= center.worldStart && index <= center.worldEnd) || null;
}

function listRegions(realmId, settings, onlineByWorld = {}, activeRegionId = 'north-america', endpoints = {}) {
  const worldCount = Number.isInteger(settings.worldCount) && settings.worldCount >= 1 && settings.worldCount <= 100
    ? settings.worldCount : 100;
  const maxPlayers = Number.isInteger(settings.worldPlayerCapacity) && settings.worldPlayerCapacity >= 1 && settings.worldPlayerCapacity <= 100
    ? settings.worldPlayerCapacity : 100;
  return REGIONS.map(region => {
    const start = Math.max(1, region.worldStart);
    const end = Math.min(worldCount, region.worldEnd);
    const worldIds = end >= start
      ? Array.from({ length: end - start + 1 }, (_, offset) => `${realmId}-world-${String(start + offset).padStart(2, '0')}`)
      : [];
    const players = worldIds.reduce((sum, id) => sum + Math.max(0, Number(onlineByWorld[id]) || 0), 0);
    return {
      id: region.id,
      code: region.code,
      name: region.name,
      dataCenters: region.dataCenters.map(center => ({
        id: center.id,
        name: center.name,
        worldCount: Math.max(0, Math.min(worldCount, center.worldEnd) - center.worldStart + 1),
      })).filter(center => center.worldCount > 0),
      worldCount: worldIds.length,
      onlinePlayers: players,
      maxPlayers: worldIds.length * maxPlayers,
      status: region.id === activeRegionId ? 'online' : endpoints[region.id] ? 'configured' : 'unconfigured',
      endpoint: endpoints[region.id] || null,
    };
  });
}

module.exports = { REGIONS, dataCenterForWorld, listRegions, regionForWorld };
