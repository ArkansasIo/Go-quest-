/**
 * Talent trees (docs/RPG_FEATURES.md): three trees (OFFENSE, DEFENSE, UTILITY) of five tiers,
 * three talents per tier, three ranks per talent. Talent points come from levels: one per
 * level to 30, then one per 12 levels (87 at level 720). A tier opens once 5 points per tier
 * above it are spent in that tree. Respec at any time in a town for gold.
 */
import { StatMods, SubstatKey } from '../systems/stats';

export type TreeId = 'offense' | 'defense' | 'utility';

export interface TalentDef {
    id: string;
    tree: TreeId;
    tier: number;
    name: string;
    /** Bonus per rank. */
    key: SubstatKey;
    perRank: number;
}

export const TREES: { id: TreeId; name: string }[] = [
    { id: 'offense', name: 'OFFENSE' },
    { id: 'defense', name: 'DEFENSE' },
    { id: 'utility', name: 'UTILITY' },
];

const T = (tree: TreeId, tier: number, name: string, key: SubstatKey, perRank: number): TalentDef =>
    ({ id: `${tree}_${tier}_${key}`, tree, tier, name, key, perRank });

export const TALENTS: TalentDef[] = [
    T('offense', 1, 'KEEN EDGE', 'dmg', 2), T('offense', 1, 'PRECISION', 'hit', 1), T('offense', 1, 'FERVOR', 'crit', 1),
    T('offense', 2, 'BRUTALITY', 'critdmg', 6), T('offense', 2, 'FLAME TOUCHED', 'fire', 4), T('offense', 2, 'STORM TOUCHED', 'lightning', 4),
    T('offense', 3, 'SWIFT STRIKES', 'haste', 2), T('offense', 3, 'FROST TOUCHED', 'cold', 4), T('offense', 3, 'BLOODTHIRST', 'leech', 1),
    T('offense', 4, 'EXECUTIONER', 'dmg', 3), T('offense', 4, 'BLOOD PRICE', 'leech', 1), T('offense', 4, 'DARK TOUCHED', 'necrotic', 5),
    T('offense', 5, 'ANNIHILATION', 'critdmg', 10), T('offense', 5, 'HOLY TOUCHED', 'radiant', 6), T('offense', 5, 'DEADLY', 'crit', 2),
    T('defense', 1, 'THICK SKIN', 'hp', 6), T('defense', 1, 'GUARDED', 'acb', 1), T('defense', 1, 'STEADFAST', 'resist', 1),
    T('defense', 2, 'SHIELD WALL', 'block', 2), T('defense', 2, 'NIMBLE', 'dodge', 1), T('defense', 2, 'IRON WILL', 'saves', 3),
    T('defense', 3, 'REGENERATION', 'heal', 4), T('defense', 3, 'SPIKED', 'thorns', 3), T('defense', 3, 'BULWARK', 'acb', 1),
    T('defense', 4, 'COLOSSUS', 'hp', 10), T('defense', 4, 'EVASION', 'dodge', 2), T('defense', 4, 'WARDED', 'resist', 2),
    T('defense', 5, 'UNBREAKABLE', 'hp', 16), T('defense', 5, 'AEGIS', 'block', 3), T('defense', 5, 'LAST STAND', 'heal', 6),
    T('utility', 1, 'SCHOLAR', 'xp', 2), T('utility', 1, 'PROSPECTOR', 'gf', 3), T('utility', 1, 'TREASURE NOSE', 'mf', 3),
    T('utility', 2, 'ARCANE RESERVES', 'mp', 4), T('utility', 2, 'FLEET FOOT', 'haste', 1), T('utility', 2, 'LUCKY', 'crit', 1),
    T('utility', 3, 'QUICK STUDY', 'xp', 3), T('utility', 3, 'HAGGLER', 'gf', 4), T('utility', 3, 'SEEKER', 'mf', 4),
    T('utility', 4, 'ARCHMAGE', 'mp', 6), T('utility', 4, 'FORTUNE', 'gf', 5), T('utility', 4, 'MENDER', 'heal', 3),
    T('utility', 5, 'SAGE', 'xp', 5), T('utility', 5, 'MIDAS', 'gf', 7), T('utility', 5, 'RELIC HUNTER', 'mf', 7),
];

export const MAX_RANK = 3;
export const POINTS_PER_TIER = 5;

export const talentPoints = (level: number): number => Math.min(level, 30) + Math.floor(Math.max(0, level - 30) / 12);

export type TalentRanks = Record<string, number | undefined>;

export const spentIn = (ranks: TalentRanks, tree: TreeId): number =>
    TALENTS.filter((t) => t.tree === tree).reduce((n, t) => n + (ranks[t.id] ?? 0), 0);

export const spentTotal = (ranks: TalentRanks): number => TREES.reduce((n, t) => n + spentIn(ranks, t.id), 0);

export const tierOpen = (ranks: TalentRanks, tree: TreeId, tier: number): boolean => spentIn(ranks, tree) >= (tier - 1) * POINTS_PER_TIER;

export const getTalent = (id: string): TalentDef | undefined => TALENTS.find((t) => t.id === id);

/** Adds a rank if a point is free, the tier is open and the talent is not maxed. */
export const learn = (ranks: TalentRanks, id: string, level: number): { ok: boolean; message: string } => {
    const t = getTalent(id);
    if (!t) {
        return { ok: false, message: 'No such talent.' };
    }
    if ((ranks[id] ?? 0) >= MAX_RANK) {
        return { ok: false, message: `${t.name} is at max rank.` };
    }
    if (spentTotal(ranks) >= talentPoints(level)) {
        return { ok: false, message: 'No talent points left. Gain levels for more.' };
    }
    if (!tierOpen(ranks, t.tree, t.tier)) {
        return { ok: false, message: `Spend ${(t.tier - 1) * POINTS_PER_TIER} points in ${t.tree.toUpperCase()} to open tier ${t.tier}.` };
    }
    ranks[id] = (ranks[id] ?? 0) + 1;
    return { ok: true, message: `${t.name} rank ${ranks[id]}.` };
};

export const respecCost = (level: number): number => Math.min(5000, 50 + level * 10);

export const talentMods = (ranks: TalentRanks | undefined): StatMods => {
    const out: StatMods = {};
    for (const [ id, r ] of Object.entries(ranks ?? {})) {
        const t = getTalent(id);
        if (t && r) {
            out[t.key] = (out[t.key] ?? 0) + t.perRank * r;
        }
    }
    return out;
};
