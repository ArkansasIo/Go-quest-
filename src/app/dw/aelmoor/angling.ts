/**
 * Angling and cooking: cast a line beside water, strike when the float dives, land the fish,
 * then cook what thou catchest into meals that leave thee Well Fed for a number of fights.
 *
 * Every catch is also a FISH material (fish_0 .. fish_9) in the materials bag, so the
 * existing crafting recipes can use it too.
 */
import type { Rng } from '../systems/rng';
import type { StatMods } from '../systems/stats';
import type { DayPhase } from './features';

/** Tile indices (gid - 1) of water in the shared tileset. */
export const WATER_TILE_MIN = 48;
export const WATER_TILE_MAX = 71;
export const isWaterTile = (tileIndex: number): boolean => tileIndex >= WATER_TILE_MIN && tileIndex <= WATER_TILE_MAX;

export const MAX_ANGLING_SKILL = 300;
export const MAX_COOKING_SKILL = 300;

export type FishTime = 'any' | 'day' | 'night' | 'twilight';

export interface FishDef {
    id: string;
    name: string;
    /** Material slot: the catch is added to the bag as fish_<slot>. */
    slot: number;
    /** Regions it lives in; empty means every water. */
    regions: string[];
    time: FishTime;
    /** How hard it fights, 1-10. */
    fight: number;
    /** Angling skill needed before it bites at all. */
    minSkill: number;
    kg: [ number, number ];
    /** Relative bite weight among the fish that can bite. */
    weight: number;
}

export const FISH: FishDef[] = [
    { id: 'smallfish', name: 'Small Fish', slot: 0, regions: [], time: 'any', fight: 1, minSkill: 0, kg: [ 0.1, 0.6 ], weight: 30 },
    { id: 'trout', name: 'River Trout', slot: 1, regions: [ 'elderwood', 'thornwood', 'verdantdeep', 'greypeak' ], time: 'day', fight: 2, minSkill: 10, kg: [ 0.4, 2.2 ], weight: 22 },
    { id: 'carp', name: 'Silver Carp', slot: 2, regions: [ 'hollowmere', 'elderwood', 'silverhaven', 'saltreach' ], time: 'any', fight: 3, minSkill: 30, kg: [ 1, 6 ], weight: 18 },
    { id: 'eel', name: 'Deep Eel', slot: 3, regions: [ 'hollowmere', 'ashenbarrows', 'duskmoor' ], time: 'night', fight: 4, minSkill: 55, kg: [ 0.8, 4 ], weight: 14 },
    { id: 'sunfin', name: 'Sunfin', slot: 4, regions: [ 'sandspire', 'saltreach', 'emberwaste' ], time: 'day', fight: 4, minSkill: 80, kg: [ 0.5, 3 ], weight: 12 },
    { id: 'pike', name: 'Frost Pike', slot: 5, regions: [ 'frostmarch', 'greypeak' ], time: 'any', fight: 6, minSkill: 110, kg: [ 2, 11 ], weight: 10 },
    { id: 'moonray', name: 'Moon Ray', slot: 6, regions: [ 'saltreach', 'silverhaven', 'verdantdeep' ], time: 'night', fight: 6, minSkill: 140, kg: [ 3, 15 ], weight: 8 },
    { id: 'angler', name: 'Abyss Angler', slot: 7, regions: [ 'duskmoor', 'ashenbarrows' ], time: 'night', fight: 8, minSkill: 180, kg: [ 4, 20 ], weight: 6 },
    { id: 'kraken', name: 'Kraken Ink', slot: 8, regions: [ 'saltreach' ], time: 'twilight', fight: 9, minSkill: 220, kg: [ 6, 30 ], weight: 4 },
    { id: 'whale', name: 'Lantern Whale', slot: 9, regions: [ 'silverhaven', 'saltreach', 'frostmarch' ], time: 'twilight', fight: 10, minSkill: 260, kg: [ 40, 160 ], weight: 2 },
];

export const getFish = (id: string): FishDef | undefined => FISH.find((f) => f.id === id);

/** Things that are not fish. */
export interface JunkDef {
    id: string;
    name: string;
    gold: number;
}

export const JUNK: JunkDef[] = [
    { id: 'boot', name: 'Old Boot', gold: 1 },
    { id: 'driftwood', name: 'Driftwood', gold: 2 },
    { id: 'bottle', name: 'Message in a Bottle', gold: 25 },
    { id: 'coinpurse', name: 'Sodden Coin Purse', gold: 60 },
];

export interface RodDef {
    id: string;
    name: string;
    price: number;
    /** Added to angling skill when landing a fish. */
    power: number;
    /** Extra steps after the dive in which a strike still hooks. */
    window: number;
}

export const RODS: RodDef[] = [
    { id: 'willow', name: 'Willow Rod', price: 0, power: 0, window: 0 },
    { id: 'ash', name: 'Ash Rod', price: 250, power: 15, window: 0 },
    { id: 'silverline', name: 'Silverline Rod', price: 900, power: 35, window: 1 },
    { id: 'moonthread', name: 'Moonthread Rod', price: 2800, power: 60, window: 1 },
];

export const getRod = (id: string | undefined): RodDef => RODS.find((r) => r.id === id) ?? RODS[0];

export interface BaitDef {
    id: string;
    name: string;
    price: number;
    /** Multiplies bite weight of fish this bait favours. */
    favours: (f: FishDef) => boolean;
    boost: number;
    /** Added to the weight roll (0-1 of the size range). */
    size: number;
    blurb: string;
}

export const BAITS: BaitDef[] = [
    { id: 'worm', name: 'Earthworm', price: 2, favours: (f) => f.fight <= 3, boost: 1.5, size: 0, blurb: 'Small fish love it.' },
    { id: 'glowgrub', name: 'Glowgrub', price: 8, favours: (f) => f.time === 'night' || f.time === 'twilight', boost: 2.5, size: 0, blurb: 'Draws night fish.' },
    { id: 'spinner', name: 'Silver Spinner', price: 15, favours: (f) => f.fight >= 5, boost: 2, size: 0.25, blurb: 'Big fish, bigger catches.' },
];

export const getBait = (id: string | undefined): BaitDef | undefined => BAITS.find((b) => b.id === id);

export const fishTimeMatches = (time: FishTime, phase: DayPhase): boolean =>
    time === 'any' || time === phase || time === 'twilight' && (phase === 'dawn' || phase === 'dusk');

export interface CastContext {
    region?: string;
    phase: DayPhase;
    skill: number;
    bait?: string;
}

/** The fish that could bite here and now. */
export const fishHere = (ctx: CastContext): FishDef[] => FISH.filter((f) =>
    ctx.skill >= f.minSkill && fishTimeMatches(f.time, ctx.phase) && (!f.regions.length || !!ctx.region && f.regions.includes(ctx.region)));

/** What a float does each step while waiting. 'dive' is the moment to strike. */
export type FloatSign = 'still' | 'ripple' | 'bob' | 'dive';

export interface Cast {
    /** Species on the line, or a junk id (junk comes up whenever thou strikest). */
    fishId?: string;
    junkId?: string;
    /** The float's sign for each step; the bite is at biteAt. */
    signs: FloatSign[];
    biteAt: number;
}

/** Plans one cast: what is down there and when it bites (between the 2nd and 6th step). */
export const planCast = (rng: Rng, ctx: CastContext): Cast => {
    const biteAt = 1 + Math.floor(rng() * 5);
    const signs: FloatSign[] = [];
    for (let i = 0; i < biteAt; i++) {
        // nibbles and ripples are false alarms
        const r = rng();
        signs.push(r < 0.45 ? 'still' : r < 0.8 ? 'ripple' : 'bob');
    }
    signs.push('dive');
    if (rng() < 0.08) {
        return { junkId: JUNK[Math.floor(rng() * JUNK.length)].id, signs, biteAt };
    }
    const pool = fishHere(ctx);
    const bait = getBait(ctx.bait);
    const weights = pool.map((f) => f.weight * (bait?.favours(f) ? bait.boost : 1));
    const total = weights.reduce((a, b) => a + b, 0);
    let pick = rng() * total;
    let fish = pool[0] ?? FISH[0];
    for (let i = 0; i < pool.length; i++) {
        pick -= weights[i];
        if (pick <= 0) {
            fish = pool[i];
            break;
        }
    }
    return { fishId: fish.id, signs, biteAt };
};

export type StrikeOutcome = 'hooked' | 'early' | 'late';

/** Striking at step `step` (0-based) of a cast. */
export const strikeOutcome = (cast: Cast, step: number, rod: RodDef): StrikeOutcome =>
    step < cast.biteAt ? 'early' : step <= cast.biteAt + rod.window ? 'hooked' : 'late';

/** Chance to land a hooked fish. */
export const landChance = (fish: FishDef, skill: number, rod: RodDef): number => {
    // a fish of fight 1 is landed about 3 times in 4 by a beginner
    const edge = (skill + rod.power) / 30 - (fish.fight - 1);
    return Math.max(0.15, Math.min(0.97, 0.75 + edge * 0.08));
};

/** Size of a landed fish in kg (2 decimals). */
export const rollWeight = (rng: Rng, fish: FishDef, bait?: BaitDef): number => {
    const t = Math.min(1, rng() * rng() + (bait?.size ?? 0) * rng());
    return Math.round((fish.kg[0] + (fish.kg[1] - fish.kg[0]) * t) * 100) / 100;
};

/** Skill gained from a catch: more for fish near thy skill, nothing from trivial ones. */
export const anglingSkillGain = (fish: FishDef, skill: number): number => {
    if (skill >= MAX_ANGLING_SKILL) {
        return 0;
    }
    const gap = fish.minSkill + 60 - skill;
    return gap <= 0 ? 0 : gap > 40 ? 3 : gap > 15 ? 2 : 1;
};

// ------------------------------------------------------------------------------ cooking

export interface MealDef {
    id: string;
    name: string;
    /** Materials: fish_N / herb_N ids and counts. */
    needs: { id: string; count: number }[];
    minSkill: number;
    mods: StatMods;
    /** Won fights it lasts. */
    fights: number;
}

export const MEALS: MealDef[] = [
    { id: 'grilled', name: 'Grilled Small Fish', needs: [ { id: 'fish_0', count: 2 } ], minSkill: 0, mods: { hp: 20 }, fights: 8 },
    { id: 'troutherb', name: 'Herb-Baked Trout', needs: [ { id: 'fish_1', count: 1 }, { id: 'herb_0', count: 1 } ], minSkill: 15, mods: { hp: 30, heal: 5 }, fights: 10 },
    { id: 'carpstew', name: 'Carp Stew', needs: [ { id: 'fish_2', count: 2 }, { id: 'herb_1', count: 1 } ], minSkill: 40, mods: { acb: 3, resist: 3 }, fights: 10 },
    { id: 'eelpie', name: 'Smoked Eel Pie', needs: [ { id: 'fish_3', count: 1 }, { id: 'herb_2', count: 2 } ], minSkill: 65, mods: { leech: 3, mp: 20 }, fights: 12 },
    { id: 'sunfin', name: 'Spiced Sunfin', needs: [ { id: 'fish_4', count: 2 }, { id: 'herb_3', count: 1 } ], minSkill: 90, mods: { haste: 4, crit: 2 }, fights: 12 },
    { id: 'pikesteak', name: 'Frost Pike Steak', needs: [ { id: 'fish_5', count: 1 }, { id: 'herb_4', count: 1 } ], minSkill: 120, mods: { hit: 4, dmg: 6 }, fights: 14 },
    { id: 'raysoup', name: 'Moon Ray Broth', needs: [ { id: 'fish_6', count: 1 }, { id: 'herb_5', count: 2 } ], minSkill: 150, mods: { saves: 8, mp: 40 }, fights: 14 },
    { id: 'anglerfeast', name: 'Abyss Angler Feast', needs: [ { id: 'fish_7', count: 1 }, { id: 'herb_6', count: 2 } ], minSkill: 190, mods: { dmg: 10, critdmg: 10 }, fights: 16 },
    { id: 'krakenrisotto', name: 'Kraken Ink Risotto', needs: [ { id: 'fish_8', count: 1 }, { id: 'herb_7', count: 2 } ], minSkill: 230, mods: { crit: 4, dodge: 4, mf: 10 }, fights: 18 },
    { id: 'lanternfeast', name: 'Lantern Whale Banquet', needs: [ { id: 'fish_9', count: 1 }, { id: 'herb_8', count: 2 }, { id: 'herb_9', count: 1 } ], minSkill: 270, mods: { hp: 120, dmg: 12, resist: 6, xp: 10 }, fights: 20 },
];

export const getMeal = (id: string): MealDef | undefined => MEALS.find((m) => m.id === id);

export const canCook = (bag: Record<string, number>, meal: MealDef): boolean => meal.needs.every((n) => (bag[n.id] ?? 0) >= n.count);

export const cookingSkillGain = (meal: MealDef, skill: number): number => {
    if (skill >= MAX_COOKING_SKILL) {
        return 0;
    }
    const gap = meal.minSkill + 50 - skill;
    return gap <= 0 ? 0 : gap > 30 ? 4 : gap > 10 ? 2 : 1;
};

// ------------------------------------------------------------------------------ state

export interface FishRecord {
    caught: number;
    bestKg: number;
}

export interface AnglingState {
    anglingSkill: number;
    cookingSkill: number;
    rod: string;
    rodsOwned: string[];
    bait?: string;
    baits: Record<string, number>;
    journal: Record<string, FishRecord>;
    /** Cooked meals carried, by meal id. */
    meals: Record<string, number>;
    wellFed?: { meal: string; fights: number };
    totalCasts: number;
    junk: number;
}

export const createAnglingState = (): AnglingState => ({
    anglingSkill: 1, cookingSkill: 1, rod: 'willow', rodsOwned: [ 'willow' ], bait: 'worm', baits: { worm: 5 }, journal: {}, meals: {}, totalCasts: 0, junk: 0,
});

/** Records a landed fish; returns true for a new species or a new personal best. */
export const recordCatch = (state: AnglingState, fish: FishDef, kg: number): { firstCatch: boolean; record: boolean } => {
    const prev = state.journal[fish.id];
    const firstCatch = !prev;
    const record = !prev || kg > prev.bestKg;
    state.journal[fish.id] = { caught: (prev?.caught ?? 0) + 1, bestKg: Math.max(prev?.bestKg ?? 0, kg) };
    return { firstCatch, record };
};

/** A won fight uses up one fight of Well Fed. */
export const tickWellFed = (state: AnglingState): string | undefined => {
    if (!state.wellFed) {
        return undefined;
    }
    state.wellFed.fights--;
    if (state.wellFed.fights <= 0) {
        const name = getMeal(state.wellFed.meal)?.name ?? 'thy meal';
        delete state.wellFed;
        return `The ${name} wears off: thou art no longer Well Fed.`;
    }
    return undefined;
};
