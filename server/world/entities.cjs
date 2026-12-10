'use strict';

// Deterministic, server-owned NPC and monster placements. Every server hosting the same
// world derives the same locations from map + spawn id; browsers never choose entity stats
// or positions. Map transitions therefore cannot be used to teleport or duplicate mobs.

const NPCS = [
  { id: 'wayfarer', kind: 'npc', name: 'MIRA THE WAYFARER', title: 'TRAVELER', sprite: 'WOMAN_BLUE', level: 1, rank: 'E' },
  { id: 'quartermaster', kind: 'npc', name: 'BORIN IRONMARK', title: 'QUARTERMASTER', sprite: 'MERCHANT_GREEN', level: 8, rank: 'C' },
  { id: 'watch', kind: 'npc', name: 'REALM WATCH', title: 'SENTINEL', sprite: 'SOLDIER_GRAY', level: 12, rank: 'B' },
  { id: 'scribe', kind: 'npc', name: 'ELDER THALEN', title: 'LOREKEEPER', sprite: 'OLD_MAN_GRAY', level: 20, rank: 'A' },
];

const MAX_CACHED_MAPS = 256;

const MOBS = [
  { id: 'moss-slime', kind: 'monster', name: 'MOSS SLIME', title: 'WILD CREATURE', sprite: 'BOSS_BEAST', level: 2, rank: 'F', hp: 24, hostile: true },
  { id: 'ash-wolf', kind: 'monster', name: 'ASHEN WOLF', title: 'PREDATOR', sprite: 'BOSS_BEAST', level: 5, rank: 'E', hp: 48, hostile: true },
  { id: 'gloom-wisp', kind: 'monster', name: 'GLOOM WISP', title: 'RESTLESS SHADE', sprite: 'BOSS_SHADE', level: 9, rank: 'D', hp: 72, hostile: true },
  { id: 'thorn-stalker', kind: 'monster', name: 'THORN STALKER', title: 'ELITE HUNTER', sprite: 'BOSS_BEAST', level: 14, rank: 'C', hp: 110, hostile: true },
  { id: 'ruin-guardian', kind: 'monster', name: 'RUIN GUARDIAN', title: 'ANCIENT SENTINEL', sprite: 'BOSS_ROYAL', level: 22, rank: 'B', hp: 260, hostile: true },
  { id: 'rift-horror', kind: 'monster', name: 'RIFT HORROR', title: 'ABERRANT', sprite: 'BOSS_SHADE', level: 35, rank: 'A', hp: 480, hostile: true },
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

function createPlacements(map, anchor = { row: 16, col: 16 }) {
  const overworld = map === 'overworld';
  const settlement = isSettlementMap(map);
  const width = overworld ? 200 : 32, height = overworld ? 160 : 32;
  const defs = overworld ? [...NPCS.slice(0, 2), ...MOBS] : settlement ? NPCS : MOBS;
  return defs.map((def, index) => {
    const seed = hash(`${map}:${def.id}`);
    // The first world entrant anchors this map's deterministic spawn cluster. Every later
    // player receives the same entity IDs and coordinates, not client-specific fake mobs.
    const offsetRow = ((seed >>> 8) % 19) - 9;
    const offsetCol = (seed % 19) - 9;
    const row = Math.max(1, Math.min(height - 2, anchor.row + offsetRow));
    const col = Math.max(1, Math.min(width - 2, anchor.col + offsetCol));
    return {
      id: `${map}:${def.id}`, map, row, col, dir: 'south',
      kind: def.kind, name: def.name, title: def.title, sprite: def.sprite, level: def.level,
      rank: def.rank, hp: def.hp ?? 1, maxHp: def.hp ?? 1, hostile: def.hostile === true,
      ...(def.kind === 'monster' ? { mobId: def.id, respawnAt: 0 } : {}),
    };
  });
}

class WorldEntityRegistry {
  constructor({ now = () => Date.now() } = {}) {
    this.now = now;
    this.maps = new Map();
  }

  forMap(map, anchor) {
    if (!this.maps.has(map)) {
      if (this.maps.size >= MAX_CACHED_MAPS) this.maps.delete(this.maps.keys().next().value);
      this.maps.set(map, createPlacements(map, anchor));
    }
    return this.maps.get(map);
  }

  get(entityId) {
    for (const entities of this.maps.values()) {
      const entity = entities.find(candidate => candidate.id === entityId);
      if (!entity) continue;
      if (entity.respawnAt && entity.respawnAt <= this.now()) {
        entity.hp = entity.maxHp;
        entity.respawnAt = 0;
      }
      return entity;
    }
    return undefined;
  }

  updateCombat(entityId, { hp, respawnAt = 0 }) {
    const entity = this.get(entityId);
    if (!entity || entity.kind !== 'monster') return false;
    entity.hp = Math.max(0, Math.min(entity.maxHp, Math.floor(hp)));
    entity.respawnAt = Math.max(0, Math.floor(respawnAt));
    return true;
  }

  snapshot(map, row, col, radius = 32) {
    return this.forMap(map, { row, col })
      .filter(entity => Math.abs(entity.row - row) + Math.abs(entity.col - col) <= radius)
      .map(entity => {
        if (entity.respawnAt && entity.respawnAt <= this.now()) {
          entity.hp = entity.maxHp;
          entity.respawnAt = 0;
        }
        return { ...entity };
      });
  }
}

module.exports = { WorldEntityRegistry, createPlacements, isSettlementMap, MAX_CACHED_MAPS };
