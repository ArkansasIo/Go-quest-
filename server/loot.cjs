// ================================================================ LOOT TABLES (server side)
// Rolls the same loot tables as the game (src/app/dw/data/lootTables.json; the game's roller is
// src/app/dw/systems/lootTables.ts), so a realm can hand out drops itself instead of trusting
// the client. Gear comes from public/res/equipment.json with the game's tier rules: a piece's
// tier is within one below the content tier, set pieces are favoured by the source's set bias,
// and legendaries never drop from tables. See docs/LOOT_TABLES.md.
'use strict';
const crypto = require('crypto');

const MAX_SOCKET_TIER = 9;

/** A float in [0, 1) from the OS's random source. */
const secureRandom = () => crypto.randomInt(0, 2 ** 32) / 2 ** 32;

/** Classic hero level (1-30, paragon beyond) to the 1-720 boss scale; same as the game's toBossScale. */
const toBossScale = (level) => Math.min(720, level <= 30 ? level * 4 : 120 + (level - 30) * 0.87);
const socketTierFor = (level) => Math.max(1, Math.min(MAX_SOCKET_TIER, Math.ceil(toBossScale(level) / 80)));

function createLootRoller({ tables, equipment }) {
  const sources = tables.sources;
  const pieces = tables.gearTables.flatMap((table) => Object.entries(equipment[table] || {}).map(([ key, piece ]) => ({ key, piece })));

  const baseGold = (level) => {
    const l = Math.min(30, Math.max(1, level));
    return tables.goldBase.flat + l * l * tables.goldBase.perLevelSquared;
  };
  const itemPool = (level) => Object.values(tables.itemPools).sort((a, b) => a.maxLevel - b.maxLevel).find((p) => level <= p.maxLevel).items;
  const pick = (rng, list) => list[Math.floor(rng() * list.length)];

  const rollRarity = (rng, bonus) => {
    const weights = tables.rarityWeights.map((w, i) => w * Math.pow(1 + Math.max(0, bonus) * 0.6, i - 1));
    let roll = rng() * weights.reduce((a, b) => a + b, 0);
    for (let i = 0; i < weights.length; i++) {
      roll -= weights[i];
      if (roll <= 0) return i + 1;
    }
    return 1;
  };

  const rollGear = (rng, level, setBias, preferredSet) => {
    if (preferredSet && rng() < 0.6) {
      const set = pieces.filter(({ piece }) => piece.set === preferredSet);
      if (set.length) return pick(rng, set).key;
    }
    const tier = Math.max(1, Math.min(12, Math.round(level / 2.5)));
    const wantSet = rng() < setBias;
    const candidates = pieces.filter(({ piece }) => !piece.legendary && (piece.tier || 0) >= tier - 1 && (piece.tier || 0) <= tier && (!wantSet || piece.set));
    return candidates.length ? pick(rng, candidates).key : undefined;
  };

  const pickWeighted = (rng, table) => {
    let roll = rng() * table.reduce((sum, e) => sum + e.weight, 0);
    for (const e of table) {
      roll -= e.weight;
      if (roll <= 0) return e.kind;
    }
    return table[table.length - 1].kind;
  };

  /**
   * Rolls one source. opts: { level, set?, setBias?, minGear?, partySize?, magicFind?, rng? }.
   * Returns drops shaped like the game's: { kind: 'gear', key, rarity } | { kind: 'gold', amount }
   * | { kind: 'item', name } | { kind: 'gem' | 'rune', id }.
   */
  function roll(sourceId, opts = {}) {
    const source = sources[sourceId];
    if (!source) throw Object.assign(new Error(`Unknown loot source: ${sourceId}`), { code: 400 });
    const rng = opts.rng || secureRandom;
    const level = Math.max(1, Math.min(720, Math.floor(+opts.level || 1)));
    const rarityBonus = source.rarityBonus + Math.max(0, Math.min(4, +opts.magicFind || 0));
    const setBias = Math.min(1, Math.max(source.setBias, +opts.setBias || 0));
    const gearLevel = Math.min(30, level) + source.tierBonus * 2.5;
    const drops = [];
    const rollKind = (kind) => {
      if (kind === 'gear') {
        const key = rollGear(rng, gearLevel, setBias, typeof opts.set === 'string' ? opts.set : undefined);
        if (key) drops.push({ kind: 'gear', key, rarity: rollRarity(rng, rarityBonus) });
      } else if (kind === 'gold') {
        const [ lo, hi ] = source.gold;
        drops.push({ kind: 'gold', amount: Math.max(1, Math.round(baseGold(level) * (lo + rng() * (hi - lo)))) });
      } else if (kind === 'item') {
        drops.push({ kind: 'item', name: pick(rng, itemPool(level)) });
      } else if (kind === 'gem' || kind === 'rune') {
        drops.push({ kind, id: `${pick(rng, kind === 'gem' ? tables.gemFamilies : tables.runeFamilies)}_t${socketTierFor(level)}` });
      }
    };
    const guaranteed = [ ...source.guaranteed ];
    const minGear = Math.max(0, Math.min(5, Math.floor(+opts.minGear || 0)));
    for (let i = guaranteed.filter((k) => k === 'gear').length; i < minGear; i++) guaranteed.push('gear');
    guaranteed.forEach(rollKind);
    const partySize = Math.max(1, Math.min(40, Math.floor(+opts.partySize || 1)));
    const extra = source.partyRollsPer ? Math.floor((partySize - 1) / source.partyRollsPer) : 0;
    for (let i = 0; i < source.rolls + extra; i++) rollKind(pickWeighted(rng, source.table));
    const gold = drops.filter((d) => d.kind === 'gold').reduce((sum, d) => sum + d.amount, 0);
    const rest = drops.filter((d) => d.kind !== 'gold');
    return gold ? [ { kind: 'gold', amount: gold }, ...rest ] : rest;
  }

  /** The tables as players may see them: labels, odds and guaranteed drops. */
  function publicTables() {
    return Object.fromEntries(Object.entries(sources).map(([ id, s ]) => {
      const total = s.table.reduce((sum, e) => sum + e.weight, 0);
      return [ id, {
        label: s.label, guaranteed: s.guaranteed, rolls: s.rolls, partyRollsPer: s.partyRollsPer || null,
        rarityBonus: s.rarityBonus, setBias: s.setBias,
        odds: Object.fromEntries(s.table.map((e) => [ e.kind, +(e.weight / total).toFixed(4) ])),
      } ];
    }));
  }

  return { roll, publicTables, sources: Object.keys(sources) };
}

module.exports = { createLootRoller, toBossScale };
