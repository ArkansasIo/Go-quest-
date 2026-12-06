/**
 * What each equipment slot rolls. See docs/STATS_AND_EFFECTS.md.
 *
 * Every slot has a small *implicit* stat line that grows with the item's tier (1-12) or item
 * level, so a ring always helps crits and resistances, a neck always gives attributes, and so
 * on. Random affixes then come from the slot's own pool, so a weapon rolls offence, a cloak
 * rolls resistances, and a relic rolls cooldown and resource stats.
 */
import { Rng, rollInt } from './rng';
import { StatMods, SubstatKey } from './stats';

export type StatSlot = 'weapon' | 'armor' | 'shield' | 'helm' | 'gauntlets' | 'greaves' | 'cloak' | 'belt' |
    'amulet' | 'ring' | 'relic' | 'artifact';

export const STAT_SLOTS: StatSlot[] = [ 'weapon', 'armor', 'shield', 'helm', 'gauntlets', 'greaves', 'cloak', 'belt',
    'amulet', 'ring', 'relic', 'artifact' ];

export interface AffixRoll {
    key: SubstatKey;
    /** Value per item level. */
    perLevel: number;
    /** Smallest value it rolls. */
    min: number;
}

const roll = (key: SubstatKey, perLevel: number, min: number): AffixRoll => ({ key, perLevel, min });

/** Rolls shared by many slots. */
const ATTR = [ roll('str', 0.3, 2), roll('agi', 0.3, 2), roll('int', 0.3, 2), roll('wil', 0.3, 2), roll('sta', 0.35, 2), roll('fai', 0.3, 2) ];
const RES = [ roll('resFire', 0.25, 3), roll('resCold', 0.25, 3), roll('resShock', 0.25, 3), roll('resShadow', 0.25, 3),
    roll('resHoly', 0.25, 3), roll('resPoison', 0.25, 3) ];

/** The affix pool of each slot. */
export const SLOT_AFFIXES: Record<StatSlot, AffixRoll[]> = {
    weapon: [ ...ATTR.slice(0, 4), roll('dmg', 0.25, 2), roll('crit', 0.08, 1), roll('critdmg', 0.4, 4), roll('haste', 0.07, 1),
        roll('overpower', 0.05, 1), roll('overpowerDmg', 0.5, 5), roll('vulnDmg', 0.4, 4), roll('ccDmg', 0.4, 4),
        roll('injuredDmg', 0.4, 4), roll('eliteDmg', 0.4, 4), roll('bossDmg', 0.3, 3), roll('armorPen', 0.15, 2),
        roll('luckyHit', 0.08, 1), roll('leech', 0.03, 1), roll('physical', 0.3, 3), roll('dotDmg', 0.4, 4) ],
    armor: [ roll('sta', 0.4, 2), roll('str', 0.3, 2), roll('int', 0.3, 2), roll('hp', 0.8, 4), roll('acb', 0.04, 1),
        roll('resist', 0.1, 1), roll('drClose', 0.08, 1), roll('drDistant', 0.08, 1), roll('fortify', 0.3, 3),
        roll('thorns', 0.2, 1), roll('regen', 0.02, 1), ...RES.slice(0, 3) ],
    shield: [ roll('str', 0.3, 2), roll('sta', 0.35, 2), roll('block', 0.08, 1), roll('parry', 0.05, 1), roll('acb', 0.05, 1),
        roll('drClose', 0.08, 1), roll('drElite', 0.08, 1), roll('thorns', 0.25, 1), roll('barrier', 0.08, 1), roll('resist', 0.1, 1) ],
    helm: [ roll('int', 0.3, 2), roll('wil', 0.3, 2), roll('sta', 0.3, 2), roll('hp', 0.5, 3), roll('cdr', 0.06, 1),
        roll('tenacity', 0.12, 1), roll('saves', 0.06, 1), roll('resist', 0.08, 1), ...RES.slice(3) ],
    gauntlets: [ roll('str', 0.3, 2), roll('agi', 0.3, 2), roll('int', 0.3, 2), roll('crit', 0.07, 1), roll('critdmg', 0.35, 3),
        roll('haste', 0.06, 1), roll('overpower', 0.04, 1), roll('luckyHit', 0.07, 1), roll('vulnDmg', 0.3, 3), roll('dmg', 0.15, 1) ],
    greaves: [ roll('agi', 0.3, 2), roll('sta', 0.35, 2), roll('dodge', 0.06, 1), roll('hp', 0.5, 3), roll('tenacity', 0.1, 1),
        roll('drDistant', 0.07, 1), roll('fortify', 0.25, 2), roll('regen', 0.02, 1) ],
    cloak: [ roll('agi', 0.3, 2), roll('wil', 0.3, 2), roll('dodge', 0.05, 1), roll('drDistant', 0.07, 1), roll('saves', 0.06, 1), ...RES ],
    belt: [ roll('sta', 0.4, 2), roll('str', 0.3, 2), roll('hp', 0.7, 4), roll('fortify', 0.3, 3), roll('regen', 0.02, 1),
        roll('hpOnKill', 0.3, 2), roll('resourceGen', 0.2, 2), roll('gf', 0.3, 3) ],
    amulet: [ ...ATTR, roll('versatility', 0.06, 1), roll('mastery', 0.07, 1), roll('crit', 0.06, 1), roll('resist', 0.08, 1),
        roll('cdr', 0.05, 1), roll('spellPower', 0.3, 3), roll('heal', 0.2, 2), roll('xp', 0.15, 2) ],
    ring: [ roll('crit', 0.07, 1), roll('critdmg', 0.35, 3), roll('haste', 0.06, 1), roll('versatility', 0.05, 1),
        roll('fire', 0.3, 3), roll('cold', 0.3, 3), roll('lightning', 0.3, 3), roll('necrotic', 0.3, 3), roll('radiant', 0.3, 3),
        roll('poison', 0.3, 3), roll('mf', 0.3, 3), ...RES ],
    relic: [ roll('cdr', 0.06, 1), roll('resourceGen', 0.25, 2), roll('wil', 0.3, 2), roll('fai', 0.3, 2), roll('mp', 0.5, 3),
        roll('heal', 0.2, 2), roll('dotDmg', 0.35, 3), roll('regen', 0.02, 1), roll('mf', 0.3, 3), roll('gf', 0.3, 3), roll('xp', 0.15, 2) ],
    artifact: [ roll('mastery', 0.08, 1), roll('overpower', 0.05, 1), roll('overpowerDmg', 0.5, 5), roll('bossDmg', 0.35, 3),
        roll('eliteDmg', 0.35, 3), roll('versatility', 0.06, 1), roll('luckyHit', 0.07, 1), roll('spellPower', 0.3, 3),
        roll('barrier', 0.08, 1), ...ATTR ],
};

/** The implicit line every item in a slot carries, by tier (1-12). */
export const slotImplicitMods = (slot: StatSlot, tier: number): StatMods => {
    const t = Math.max(1, Math.min(12, Math.round(tier)));
    const third = Math.ceil(t / 3);
    switch (slot) {
        case 'weapon': return { armorPen: 2 * third, overpowerDmg: 5 * third };
        case 'armor': return { sta: 2 * t, drClose: third };
        case 'shield': return { block: third, drElite: third };
        case 'helm': return { tenacity: 2 * third, int: t };
        case 'gauntlets': return { critdmg: 3 * third, str: t };
        case 'greaves': return { agi: t, fortify: 3 * third };
        case 'cloak': return { drDistant: third, resShadow: 2 * third, resHoly: 2 * third };
        case 'belt': return { sta: t, hpOnKill: 2 * t };
        case 'amulet': return { str: t, agi: t, int: t, wil: t, sta: t, fai: t };
        case 'ring': return { crit: third, resFire: 2 * third, resCold: 2 * third, resShock: 2 * third, resPoison: 2 * third };
        case 'relic': return { cdr: third, resourceGen: 4 * third };
        case 'artifact': return { mastery: 2 * third, overpower: third };
    }
};

/** Item level to the 1-12 tier scale used by implicits. */
export const tierForItemLevel = (itemLevel: number): number => Math.max(1, Math.min(12, Math.ceil(itemLevel / 10)));

/** Rolls `count` distinct affixes from a slot's pool. */
export const rollSlotAffixes = (rng: Rng, slot: StatSlot, count: number, itemLevel: number): StatMods => {
    const pool = SLOT_AFFIXES[slot].slice();
    const mods: StatMods = {};
    for (let i = 0; i < count && pool.length; i++) {
        const index = Math.floor(rng() * pool.length);
        const affix = pool.splice(index, 1)[0];
        const base = Math.max(affix.min, Math.round(affix.perLevel * itemLevel));
        mods[affix.key] = (mods[affix.key] ?? 0) + rollInt(rng, Math.max(1, Math.ceil(base * 0.7)), Math.max(1, base));
    }
    return mods;
};
