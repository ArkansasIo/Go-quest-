'use strict';

// Deterministic, server-owned NPC and monster placements. Every server hosting the same
// world derives the same locations from map + spawn id; browsers never choose entity stats
// or positions. Map transitions therefore cannot be used to teleport or duplicate mobs.

const NPCS = [
  { id: 'wayfarer', name: 'MIRA THE WAYFARER', title: 'TRAVELER', sprite: 'WOMAN_BLUE', level: 1, rank: 'E' },
  { id: 'quartermaster', name: 'BORIN IRONMARK', title: 'QUARTERMASTER', sprite: 'MERCHANT_GREEN', level: 8, rank: 'C' },
  { id: 'watch', name: 'REALM WATCH', title: 'SENTINEL', sprite: 'SOLDIER_GRAY', level: 12, rank: 'B' },
  { id: 'scribe', name: 'ELDER THALEN', title: 'LOREKEEPER', sprite: 'OLD_MAN_GRAY', level: 20, rank: 'A' },
];

const MOBS = [
  { id: 'moss-slime', name: 'MOSS SLIME', title: 'WILD CREATURE', sprite: 'BOSS_BEAST', level: 2, rank: 'F', hp: 24, hostile: true },
  { id: 'ash-wolf', name: 'ASHEN WOLF', title: 'PREDATOR', sprite: 'BOSS_BEAST', level: 5, rank: 'E', hp: 48, hostile: true },
  { id: 'gloom-wisp', name: 'GLOOM WISP', title: 'RESTLESS SHADE', sprite: 'BOSS_SHADE', level: 9, rank: 'D', hp: 72, hostile: true },
  { id: 'thorn-stalker', name: 'THORN STALKER', title: 'ELITE HUNTER', sprite: 'BOSS_BEAST', level: 14, rank: 'C', hp: 110, hostile: true },
  { id: 'ruin-guardian', name: 'RUIN GUARDIAN', title: 'ANCIENT SENTINEL', sprite: 'BOSS_ROYAL', level: 22, rank: 'B', hp: 260, hostile: true },
  { id: 'rift-horror', name: 'RIFT HORROR', title: 'ABERRANT', sprite: 'BOSS_SHADE', level: 35, rank: 'A', hp: 480, hostile: true },
];

function hash(input) {
  let h = 2166136261;
  for (const ch of String(input)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

function isSettlementMap(map) {
  return map === 'overworld' || /(?:town|castle|village|keep|port|city|inn|shop)$/i.test(map) ||
    /^(?:brecconary|garinham|kol|tantegelCastle|cantlin|rimuldar)/i.test(map);
}

function createPlacements(map) {
  const overworld = map === 'overworld';
  const width = overworld ? 200 : 32, height = overworld ? 160 : 32;
  const defs = isSettlementMap(map) ? NPCS : MOBS;
  const count = overworld ? 3 : Math.min(defs.length, 4);
  return defs.slice(0, count).map((def, index) => {
    const seed = hash(`${map}:${def.id}`);
    const col = overworld ? 12 + seed % (width - 24) : 4 + seed % (width - 8);
    const row = overworld ? 10 + (seed >>> 8) % (height - 20) : 4 + (seed >>> 8) % (height - 8);
    return {
      id: `${map}:${def.id}`, map, row, col, dir: 'south',
      kind: isSettlementMap(map) ? 'npc' : 'monster',
      name: def.name, title: def.title, sprite: def.sprite, level: def.level,
      rank: def.rank, hp: def.hp ?? 1, maxHp: def.hp ?? 1, hostile: def.hostile === true,
    };
  });
}

class WorldEntityRegistry {
  constructor({ now = () => Date.now() } = {}) {
    this.now = now;
    this.maps = new Map();
  }

  forMap(map) {
    if (!this.maps.has(map)) this.maps.set(map, createPlacements(map));
    return this.maps.get(map);
  }

  snapshot(map, row, col, radius = 32) {
    return this.forMap(map)
      .filter(entity => Math.abs(entity.row - row) + Math.abs(entity.col - col) <= radius)
      .map(entity => ({ ...entity }));
  }
}

module.exports = { WorldEntityRegistry, createPlacements, isSettlementMap };
