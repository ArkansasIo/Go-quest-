/**
 * Item levels and combat power.
 *
 * - **Item level** (1-800) rates one piece of gear. It counts the piece's base level, set and
 *   legendary status, its masterwork rank, and the tier of its tempers and enchant. A
 *   masterworked, tempered piece is worth far more than its base. The hero's item level is
 *   the average over the 12 equipment slots; empty slots count as 0.
 * - **Combat power** is one number for how strong the hero is. It rolls together attack with
 *   damage, crit and haste, plus survivability from HP, defense, resist, dodge and block, MP
 *   and item level.
 * - **Recommended power** is the combat power of a typical hero of a content level with
 *   typical gear. Comparing the two gives a rating from TRIVIAL to DEADLY. The world map,
 *   instance gates, rifts and bosses all show it.
 */
import { StatMods } from '../systems/stats';
import { MAX_LEVEL, statsForLevel } from '../systems/progression';
import { GearPieceData } from './gearSystem';
import { ItemForge } from './forge';

export const MAX_ITEM_LEVEL = 800;

/** Equipment slots averaged into the hero's item level. */
export const ITEM_LEVEL_SLOTS = 12;

/** Item level from the piece itself: its level x4, +12 for set pieces, +30 for legendaries. */
export const baseItemLevel = (piece: GearPieceData | undefined): number => {
    if (!piece) {
        return 0;
    }
    const level = piece.level ?? Math.round((piece.tier ?? 1) * 2.25);
    return Math.max(1, Math.round(level * 4)) + (piece.legendary ? 30 : piece.set ? 12 : 0);
};

/** Item level the forge adds: 40 per masterwork rank, 6 per temper tier, 4 per enchant tier. */
export const forgeItemLevel = (item: ItemForge | undefined): number => {
    if (!item) {
        return 0;
    }
    const tempers = item.tempers.reduce((sum, t) => sum + (t ? (t.tier ?? 1) * 6 : 0), 0);
    const enchant = item.enchant ? (item.enchant.tier ?? 1) * 4 : 0;
    return item.masterwork * 40 + tempers + enchant;
};

export const itemLevel = (piece: GearPieceData | undefined, item?: ItemForge): number =>
    piece ? Math.min(MAX_ITEM_LEVEL, baseItemLevel(piece) + forgeItemLevel(item)) : 0;

/** Average item level over every slot (empty slots count as 0). */
export const averageItemLevel = (levels: readonly number[], slots = ITEM_LEVEL_SLOTS): number =>
    Math.round(levels.reduce((a, b) => a + b, 0) / Math.max(1, slots));

export interface PowerInput {
    attack: number;
    defense: number;
    maxHp: number;
    maxMp: number;
    mods: StatMods;
    itemLevel: number;
}

export interface PowerBreakdown {
    offense: number;
    survival: number;
    support: number;
    total: number;
}

/** Combat power and its three parts. */
export const combatPower = (p: PowerInput): PowerBreakdown => {
    const m = p.mods;
    const pct = (k: keyof StatMods) => (m[k] ?? 0) / 100;
    const elemental = pct('fire') + pct('cold') + pct('lightning') + pct('necrotic') + pct('radiant');
    const offense = p.attack * (1 + pct('dmg') + elemental / 2) * (1 + pct('crit') * (0.5 + pct('critdmg'))) * (1 + pct('haste') / 2) * (1 + pct('leech'));
    const survival = (p.maxHp * (1 + pct('resist')) * (1 + (pct('dodge') + pct('block')) / 2) + p.defense * 4 + (m.thorns ?? 0)) * (1 + pct('heal') / 4);
    const support = p.maxMp * 0.3 + p.itemLevel * 5;
    const o = Math.round(offense * 3);
    const s = Math.round(survival * 0.6);
    const sup = Math.round(support);
    return { offense: o, survival: s, support: sup, total: o + s + sup };
};

/** Item level a typical hero of a level has reached. */
export const referenceItemLevel = (level: number): number => {
    const l = Math.max(1, Math.min(MAX_LEVEL, level));
    return Math.round(Math.min(MAX_ITEM_LEVEL, l <= 27 ? l * 4 : 108 + (l - 27) * 0.9));
};

/** Combat power a typical hero of a content level has, with typical gear for it. */
export const recommendedPower = (level: number): number => {
    const l = Math.max(1, Math.min(MAX_LEVEL, level));
    const s = statsForLevel(l);
    const capped = Math.min(l, 27);
    return combatPower({
        attack: s.strength + Math.round(Math.min(104, 4 + capped * 3.6)),
        defense: Math.floor(s.agility / 2) + Math.round(Math.min(110, capped * 3.8)),
        maxHp: s.maxHp, maxMp: s.maxMp, mods: {}, itemLevel: referenceItemLevel(l),
    }).total;
};

export type PowerRating = 'TRIVIAL' | 'EASY' | 'FAIR' | 'HARD' | 'DEADLY';

export const powerRating = (power: number, recommended: number): PowerRating => {
    const r = power / Math.max(1, recommended);
    return r >= 1.5 ? 'TRIVIAL' : r >= 1.15 ? 'EASY' : r >= 0.9 ? 'FAIR' : r >= 0.7 ? 'HARD' : 'DEADLY';
};

/** Font colour for a rating. */
export const ratingColor = (rating: PowerRating): string | undefined =>
    rating === 'TRIVIAL' || rating === 'EASY' ? 'statIncrease' : rating === 'FAIR' ? 'blue' : 'statDecrease';

/** "REC POWER 1234 (HARD)" */
export const powerLine = (power: number, level: number): string => {
    const rec = recommendedPower(level);
    return `REC POWER ${rec} (${powerRating(power, rec)})`;
};
