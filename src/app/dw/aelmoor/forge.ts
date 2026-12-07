/**
 * The blacksmith's forge: tempering, masterworking, enchant effects and salvage for the
 * Aelmoor gear pieces (keys into equipment.json).
 *
 * - Tempering adds a temper (a rolled affix) to a piece: weapons have two temper slots,
 *   everything else one. Each piece can be tempered TEMPER_CHARGES times; tempering a filled
 *   slot rerolls it. Temper strength comes from the tier of ore spent (I-X).
 * - Masterworking raises a piece's rank 0-12. Every rank adds 5% of the piece's base power
 *   or defense and makes its tempers and enchant 5% stronger; ranks 4, 8 and 12 add 25% more.
 *   Ranks 1-4 cost rift shards, 5-8 add starsteel ingots, 9-12 add an arch ember.
 * - Salvaging breaks spare gear into materials (enchanters disenchant into relic dust).
 */
import { MaterialFamily } from '../systems/professions';
import { Rng, rollInt } from '../systems/rng';
import { StatMods, SubstatKey, addMods, scaleMods } from '../systems/stats';
import { EnchantCategory, materialId, slotForGearTier } from './crafting';
import { GearPieceData, GearSlot } from './gearSystem';

export interface ForgeRoll {
    id: string;
    value: number;
    /** Tier I-X it was made at (adds item level). */
    tier?: number;
}

/** Forge state of one gear piece (by key). */
export interface ItemForge {
    tempers: (ForgeRoll | null)[];
    /** Tempering attempts left. */
    charges: number;
    /** Masterwork rank 0-12. */
    masterwork: number;
    enchant?: ForgeRoll;
    /** The Occultist's work on it: the one affix that may be rerolled, and how often it was. */
    occult?: { lock: number; rerolls: number };
}

export const TEMPER_CHARGES = 5;
export const MAX_MASTERWORK = 12;

export const forgeCategory = (slot: GearSlot): EnchantCategory =>
    slot === 'weapon' ? 'weapon' : [ 'cloak', 'belt', 'amulet', 'ring' ].includes(slot) ? 'jewelry' : 'armor';

export const temperSlotsFor = (slot: GearSlot): number => slot === 'weapon' ? 2 : 1;

export const createItemForge = (slot: GearSlot): ItemForge => ({
    tempers: Array.from({ length: temperSlotsFor(slot) }, () => null), charges: TEMPER_CHARGES, masterwork: 0,
});

export interface AffixDef {
    id: string;
    name: string;
    category: EnchantCategory;
    stat: SubstatKey;
    /** Value at tier I. */
    base: number;
    /** Flat stats (HP, thorns) grow faster with tier than percentages. */
    flat?: boolean;
}

/** Tempering recipes, by gear category. */
export const TEMPERS: AffixDef[] = [
    { id: 'brutality', name: 'BRUTALITY', category: 'weapon', stat: 'dmg', base: 3 },
    { id: 'precision', name: 'PRECISION', category: 'weapon', stat: 'crit', base: 1 },
    { id: 'ruin', name: 'RUIN', category: 'weapon', stat: 'critdmg', base: 5 },
    { id: 'bloodthirst', name: 'BLOODTHIRST', category: 'weapon', stat: 'leech', base: 1 },
    { id: 'alacrity', name: 'ALACRITY', category: 'weapon', stat: 'haste', base: 2 },
    { id: 'searing', name: 'SEARING', category: 'weapon', stat: 'fire', base: 4 },
    { id: 'rime', name: 'RIME', category: 'weapon', stat: 'cold', base: 4 },
    { id: 'tempest', name: 'TEMPEST', category: 'weapon', stat: 'lightning', base: 4 },
    { id: 'umbral', name: 'UMBRAL', category: 'weapon', stat: 'necrotic', base: 4 },
    { id: 'radiance', name: 'RADIANCE', category: 'weapon', stat: 'radiant', base: 4 },
    { id: 'bulwark', name: 'BULWARK', category: 'armor', stat: 'resist', base: 1 },
    { id: 'vigor', name: 'VIGOR', category: 'armor', stat: 'hp', base: 12, flat: true },
    { id: 'evasion', name: 'EVASION', category: 'armor', stat: 'dodge', base: 1 },
    { id: 'bastion', name: 'BASTION', category: 'armor', stat: 'block', base: 1 },
    { id: 'spikes', name: 'SPIKES', category: 'armor', stat: 'thorns', base: 6, flat: true },
    { id: 'warding', name: 'WARDING', category: 'armor', stat: 'saves', base: 2 },
    { id: 'fortune', name: 'FORTUNE', category: 'jewelry', stat: 'mf', base: 6 },
    { id: 'prosperity', name: 'PROSPERITY', category: 'jewelry', stat: 'gf', base: 6 },
    { id: 'insight', name: 'INSIGHT', category: 'jewelry', stat: 'xp', base: 3 },
    { id: 'mending', name: 'MENDING', category: 'jewelry', stat: 'heal', base: 4 },
    { id: 'keenness', name: 'KEENNESS', category: 'jewelry', stat: 'crit', base: 1 },
    { id: 'vitality', name: 'VITALITY', category: 'jewelry', stat: 'hp', base: 10, flat: true },
    // the stat overhaul (docs/STATS_AND_EFFECTS.md)
    { id: 'overwhelm', name: 'OVERWHELM', category: 'weapon', stat: 'overpowerDmg', base: 6 },
    { id: 'exploit', name: 'EXPLOIT', category: 'weapon', stat: 'vulnDmg', base: 5 },
    { id: 'culling', name: 'CULLING', category: 'weapon', stat: 'injuredDmg', base: 5 },
    { id: 'piercing', name: 'PIERCING', category: 'weapon', stat: 'armorPen', base: 3 },
    { id: 'fortunes', name: "FORTUNE'S EDGE", category: 'weapon', stat: 'luckyHit', base: 1 },
    { id: 'tyrantbane', name: 'TYRANTBANE', category: 'weapon', stat: 'bossDmg', base: 4 },
    { id: 'stalwart', name: 'STALWART', category: 'armor', stat: 'drClose', base: 1 },
    { id: 'spellward', name: 'SPELLWARD', category: 'armor', stat: 'drDistant', base: 1 },
    { id: 'fortress', name: 'FORTRESS', category: 'armor', stat: 'fortify', base: 4 },
    { id: 'tenacious', name: 'TENACIOUS', category: 'armor', stat: 'tenacity', base: 2 },
    { id: 'parrying', name: 'PARRYING', category: 'armor', stat: 'parry', base: 1 },
    { id: 'mastery', name: 'MASTERY', category: 'jewelry', stat: 'mastery', base: 1 },
    { id: 'versatile', name: 'VERSATILE', category: 'jewelry', stat: 'versatility', base: 1 },
    { id: 'quickening', name: 'QUICKENING', category: 'jewelry', stat: 'cdr', base: 1 },
    { id: 'wellspring', name: 'WELLSPRING', category: 'jewelry', stat: 'resourceGen', base: 4 },
];

/** Enchantments (enchanting profession), by gear category. */
export const ENCHANTS: AffixDef[] = [
    { id: 'e_might', name: 'MIGHT', category: 'weapon', stat: 'dmg', base: 2 },
    { id: 'e_keen', name: 'KEEN', category: 'weapon', stat: 'crit', base: 1 },
    { id: 'e_flame', name: 'FLAME', category: 'weapon', stat: 'fire', base: 3 },
    { id: 'e_frost', name: 'FROST', category: 'weapon', stat: 'cold', base: 3 },
    { id: 'e_life', name: 'LIFE', category: 'armor', stat: 'hp', base: 10, flat: true },
    { id: 'e_ward', name: 'WARD', category: 'armor', stat: 'resist', base: 1 },
    { id: 'e_grace', name: 'GRACE', category: 'armor', stat: 'dodge', base: 1 },
    { id: 'e_luck', name: 'LUCK', category: 'jewelry', stat: 'mf', base: 5 },
    { id: 'e_wisdom', name: 'WISDOM', category: 'jewelry', stat: 'xp', base: 2 },
    { id: 'e_wealth', name: 'WEALTH', category: 'jewelry', stat: 'gf', base: 5 },
    // attributes, resistances and the new offence stats
    { id: 'e_strength', name: 'STRENGTH', category: 'weapon', stat: 'str', base: 4, flat: true },
    { id: 'e_agility', name: 'AGILITY', category: 'weapon', stat: 'agi', base: 4, flat: true },
    { id: 'e_intellect', name: 'INTELLECT', category: 'weapon', stat: 'int', base: 4, flat: true },
    { id: 'e_overpower', name: 'OVERPOWER', category: 'weapon', stat: 'overpower', base: 1 },
    { id: 'e_venom', name: 'VENOM', category: 'weapon', stat: 'poison', base: 3 },
    { id: 'e_stamina', name: 'STAMINA', category: 'armor', stat: 'sta', base: 4, flat: true },
    { id: 'e_willpower', name: 'WILLPOWER', category: 'armor', stat: 'wil', base: 4, flat: true },
    { id: 'e_fireward', name: 'FIREWARD', category: 'armor', stat: 'resFire', base: 3 },
    { id: 'e_frostward', name: 'FROSTWARD', category: 'armor', stat: 'resCold', base: 3 },
    { id: 'e_stormward', name: 'STORMWARD', category: 'armor', stat: 'resShock', base: 3 },
    { id: 'e_shadowward', name: 'SHADOWWARD', category: 'armor', stat: 'resShadow', base: 3 },
    { id: 'e_lightward', name: 'LIGHTWARD', category: 'armor', stat: 'resHoly', base: 3 },
    { id: 'e_antidote', name: 'ANTIDOTE', category: 'armor', stat: 'resPoison', base: 3 },
    { id: 'e_faith', name: 'FAITH', category: 'jewelry', stat: 'fai', base: 4, flat: true },
    { id: 'e_spellpower', name: 'SPELL POWER', category: 'jewelry', stat: 'spellPower', base: 3 },
    { id: 'e_regen', name: 'REGENERATION', category: 'jewelry', stat: 'regen', base: 1 },
];

export const getAffix = (id: string): AffixDef | undefined => TEMPERS.find((t) => t.id === id) ?? ENCHANTS.find((e) => e.id === id);

/** Highest value an affix can roll at a tier (1-10). */
export const affixMax = (affix: AffixDef, tier: number): number => {
    const t = Math.max(1, Math.min(10, tier));
    return Math.max(1, Math.round(affix.base * (affix.flat ? 1 + (t - 1) * 1.2 : 1 + (t - 1) * 0.35)));
};

/** Rolls 70-100% of the tier's maximum. */
export const rollAffix = (rng: Rng, affix: AffixDef, tier: number): number =>
    Math.max(1, Math.round(affixMax(affix, tier) * (0.7 + rng() * 0.3)));

/** Ore tier I-X a temper uses, and its gold cost. */
export const temperCost = (tier: number): { materials: { id: string; count: number }[]; gold: number } => ({
    materials: [ { id: materialId('ORE', tier - 1), count: 3 } ],
    gold: 40 * tier * tier,
});

/** Tempers a slot of a piece. Mutates `item`. */
export const temper = (rng: Rng, item: ItemForge, slotIndex: number, temperId: string, tier: number, gearSlot: GearSlot): { ok: boolean; message: string } => {
    const affix = TEMPERS.find((t) => t.id === temperId);
    if (affix?.category !== forgeCategory(gearSlot)) {
        return { ok: false, message: 'That temper does not suit this piece.' };
    }
    if (slotIndex < 0 || slotIndex >= item.tempers.length) {
        return { ok: false, message: 'No such temper slot.' };
    }
    if (item.charges <= 0) {
        return { ok: false, message: 'This piece can be tempered no further.' };
    }
    const value = rollAffix(rng, affix, tier);
    const old = item.tempers[slotIndex];
    item.tempers[slotIndex] = { id: temperId, value, tier };
    item.charges--;
    return { ok: true, message: `${old ? 'Retempered' : 'Tempered'}: ${affix.name} +${value}${affix.flat ? '' : '%'} (${item.charges} left).` };
};

/** Cost of raising a piece from `rank` to `rank + 1`. */
export const masterworkCost = (rank: number): { materials: { id: string; count: number }[]; gold: number } => {
    const materials = [ { id: 'riftshard', count: 4 + rank * 3 } ];
    if (rank >= 4) {
        materials.push({ id: 'starsteel', count: 1 + Math.floor((rank - 4) / 2) });
    }
    if (rank >= 8) {
        materials.push({ id: 'archember', count: 1 });
    }
    return { materials, gold: 100 * (rank + 1) * (rank + 1) };
};

/** How much stronger tempers and enchants are at a masterwork rank. */
export const masterworkMultiplier = (rank: number): number => 1 + rank * 0.05 + Math.floor(rank / 4) * 0.25;

export const masterwork = (item: ItemForge): { ok: boolean; message: string } => {
    if (item.masterwork >= MAX_MASTERWORK) {
        return { ok: false, message: 'This piece is fully masterworked.' };
    }
    item.masterwork++;
    const milestone = item.masterwork % 4 === 0;
    return { ok: true, message: `Masterwork rank ${item.masterwork}/${MAX_MASTERWORK}!${milestone ? ' The forge flares: every affix grows stronger.' : ''}` };
};

const rollMods = (roll: ForgeRoll | null | undefined): StatMods => {
    const affix = roll ? getAffix(roll.id) : undefined;
    return affix && roll ? { [affix.stat]: roll.value } : {};
};

/** Every stat a forged piece adds. */
export const itemForgeMods = (item: ItemForge | undefined, piece: GearPieceData | undefined, slot: GearSlot): StatMods => {
    if (!item) {
        return {};
    }
    const scaled = scaleMods(addMods(...item.tempers.map(rollMods), rollMods(item.enchant)), masterworkMultiplier(item.masterwork));
    const affixes: StatMods = {};
    for (const key of Object.keys(scaled) as SubstatKey[]) {
        affixes[key] = Math.round(scaled[key] ?? 0);
    }
    const base: StatMods = slot === 'weapon' ? { hit: Math.round((piece?.power ?? 0) * 0.05 * item.masterwork) } :
        { acb: Math.round((piece?.defense ?? 0) * 0.05 * item.masterwork) };
    return addMods(affixes, base);
};

export const describeRoll = (roll: ForgeRoll | null | undefined): string => {
    const affix = roll ? getAffix(roll.id) : undefined;
    return affix && roll ? `${affix.name} +${roll.value}${affix.flat ? '' : '%'}` : '- empty -';
};

/** Materials a spare piece salvages into. */
export const salvageYield = (piece: GearPieceData, slot: GearSlot, rng: Rng): { id: string; count: number }[] => {
    const mslot = slotForGearTier(piece.tier ?? 1);
    let families: MaterialFamily[];
    if (slot === 'weapon') {
        families = [ 'ORE', 'WOOD' ];
    } else if (forgeCategory(slot) === 'jewelry') {
        families = [ 'RELIC', 'ORE' ];
    } else if (piece.armorClass === 'cloth') {
        families = [ 'FIBER', 'HERB' ];
    } else if (piece.armorClass === 'leather') {
        families = [ 'HIDE', 'FIBER' ];
    } else {
        families = [ 'ORE', 'HIDE' ];
    }
    const out = [ { id: materialId(families[0], mslot), count: rollInt(rng, 1, 3) }, { id: materialId(families[1], mslot), count: 1 } ];
    if (piece.set || piece.legendary) {
        out.push({ id: 'riftshard', count: piece.legendary ? 5 : 2 });
    }
    return out;
};

/** Enchanters disenchant into relic dust (and the odd shard). */
export const disenchantYield = (piece: GearPieceData, rng: Rng): { id: string; count: number }[] => {
    const mslot = slotForGearTier(piece.tier ?? 1);
    const out = [ { id: materialId('RELIC', mslot), count: rollInt(rng, 2, 3) } ];
    if (rng() < 0.25 || piece.set || piece.legendary) {
        out.push({ id: 'riftshard', count: 1 });
    }
    return out;
};
