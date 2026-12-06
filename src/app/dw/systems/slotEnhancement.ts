/**
 * Slot enhancement +0 to +100 for each of the 12 equipment slots. See docs/STATS_AND_EFFECTS.md.
 *
 * The level belongs to the slot, not the item, so a +40 weapon slot stays +40 when a better
 * sword goes in. Every level adds the slot's stats; every 10th level is a milestone that adds
 * a bigger bonus. Up to +20 an attempt always succeeds. Past that the chance falls to 25% at
 * +100, but a failure never loses a level: it adds a failstack that raises the next chance by
 * 2% until the next success.
 */
import { Rng } from './rng';
import { StatMods, addMods, scaleMods } from './stats';
import { STAT_SLOTS, StatSlot } from './slotStats';

export const MAX_ENHANCE = 100;
export const SAFE_ENHANCE = 20;
export const MILESTONE_EVERY = 10;
export const FAILSTACK_BONUS = 2;

export interface SlotEnhancementState {
    levels: Partial<Record<StatSlot, number>>;
    failstacks: Partial<Record<StatSlot, number>>;
}

export const createSlotEnhancementState = (): SlotEnhancementState => ({ levels: {}, failstacks: {} });

/** Stats every enhancement level adds, by slot. */
export const ENHANCE_PER_LEVEL: Record<StatSlot, StatMods> = {
    weapon: { dmg: 0.6, hit: 0.1 },
    armor: { hp: 4, drClose: 0.1 },
    shield: { block: 0.08, acb: 0.05 },
    helm: { int: 0.5, tenacity: 0.15 },
    gauntlets: { str: 0.5, critdmg: 0.5 },
    greaves: { agi: 0.5, dodge: 0.06 },
    cloak: { drDistant: 0.1, resist: 0.05 },
    belt: { sta: 0.6, hp: 2 },
    amulet: { str: 0.2, agi: 0.2, int: 0.2, wil: 0.2, sta: 0.2, fai: 0.2 },
    ring: { crit: 0.06, critdmg: 0.4 },
    relic: { cdr: 0.06, resourceGen: 0.4 },
    artifact: { mastery: 0.08, overpowerDmg: 0.6 },
};

/** The extra bonus at every 10th level, by slot. */
export const ENHANCE_MILESTONE: Record<StatSlot, StatMods> = {
    weapon: { overpower: 1, armorPen: 2 },
    armor: { fortify: 3, resist: 1 },
    shield: { parry: 1, drElite: 1 },
    helm: { saves: 2, cdr: 1 },
    gauntlets: { luckyHit: 1, vulnDmg: 3 },
    greaves: { regen: 0.2, tenacity: 2 },
    cloak: { resFire: 2, resCold: 2, resShock: 2, resShadow: 2, resHoly: 2, resPoison: 2 },
    belt: { hpOnKill: 5, barrier: 1 },
    amulet: { versatility: 1 },
    ring: { haste: 1, mf: 3 },
    relic: { heal: 3, xp: 1 },
    artifact: { bossDmg: 3, eliteDmg: 3 },
};

export const enhanceLevel = (s: SlotEnhancementState | undefined, slot: StatSlot): number => s?.levels[slot] ?? 0;

/** Stats from one slot at an enhancement level. */
export const slotEnhanceMods = (slot: StatSlot, level: number): StatMods => {
    const lvl = Math.max(0, Math.min(MAX_ENHANCE, Math.floor(level)));
    if (!lvl) {
        return {};
    }
    return addMods(scaleMods(ENHANCE_PER_LEVEL[slot], lvl), scaleMods(ENHANCE_MILESTONE[slot], Math.floor(lvl / MILESTONE_EVERY)));
};

/** Stats from every enhanced slot that holds gear. */
export const enhancementMods = (s: SlotEnhancementState | undefined, wornSlots: readonly string[]): StatMods =>
    addMods(...STAT_SLOTS.filter((slot) => wornSlots.includes(slot)).map((slot) => slotEnhanceMods(slot, enhanceLevel(s, slot))));

/** Chance (0-100) that raising a slot from `level` to `level + 1` succeeds. */
export const enhanceChance = (level: number, failstacks = 0): number => {
    if (level < SAFE_ENHANCE) {
        return 100;
    }
    const base = 90 - (level - SAFE_ENHANCE) * (65 / (MAX_ENHANCE - 1 - SAFE_ENHANCE));
    return Math.min(100, Math.round(Math.max(25, base) + failstacks * FAILSTACK_BONUS));
};

/** Gold and enhancement stones to try for the next level. */
export const enhanceCost = (level: number): { gold: number; stones: number } => ({
    gold: Math.round(50 + level * level * 4),
    stones: 1 + Math.floor(level / 10),
});

export interface EnhanceResult {
    ok: boolean;
    level: number;
    message: string;
}

/** Tries to raise a slot one level. Mutates `s`. Costs are paid by the caller. */
export const tryEnhance = (s: SlotEnhancementState, slot: StatSlot, rng: Rng): EnhanceResult => {
    const level = enhanceLevel(s, slot);
    if (level >= MAX_ENHANCE) {
        return { ok: false, level, message: `The ${slot} slot is already +${MAX_ENHANCE}.` };
    }
    const failstacks = s.failstacks[slot] ?? 0;
    if (rng() * 100 < enhanceChance(level, failstacks)) {
        s.levels[slot] = level + 1;
        s.failstacks[slot] = 0;
        const milestone = (level + 1) % MILESTONE_EVERY === 0;
        return { ok: true, level: level + 1, message: `${slot.toUpperCase()} +${level + 1}!${milestone ? ' A milestone: the slot flares with power.' : ''}` };
    }
    s.failstacks[slot] = failstacks + 1;
    return { ok: false, level, message: `The enhancement failed. Failstack ${failstacks + 1}: next try +${FAILSTACK_BONUS * (failstacks + 1)}%.` };
};
