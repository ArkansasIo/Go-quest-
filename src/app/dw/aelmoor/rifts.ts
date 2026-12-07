/**
 * Rifts, opened by the Riftkeeper in the Gatehall.
 *
 * - A normal rift matches the hero's level. Its three floors use a random original biome
 *   or an explicitly selected frontier biome.
 *   Each monster beaten fills the rift's progress. At 100% the rift guardian comes for the
 *   hero: the biome's arch-boss, or an echo of it. Beating the guardian pays rift shards,
 *   gear and a keystone, and sometimes a boonstone or an arch ember.
 * - A greater rift spends a keystone and runs at a chosen tier (1-150). The tier sets the
 *   content level: level 15 at tier 1, rising 5 a tier, up to level 720 at tier 142. Tiers
 *   past that make monsters stronger still.
 *   Greater rifts are timed in steps. The time left when the guardian falls raises the
 *   highest tier the hero can open: +3 with over half the time left, +2 with over a
 *   quarter, +1 otherwise. A rift whose time runs out collapses with no reward.
 */
import { MAX_LEVEL, paragonGrowth } from '../systems/progression';
import { Rng, hashString, pick, rollInt, seededRng } from '../systems/rng';
import { FRONTIER_BIOMES, RIFT_BIOMES } from '../systems/world';

export type RiftKind = 'normal' | 'greater';

/** Only timed greater rift completions advance the seasonal keystone objective. */
export const isSeasonalKeystoneRun = (run: Pick<RiftRun, 'kind' | 'guardianDefeated'>): boolean =>
    run.kind === 'greater' && run.guardianDefeated;

export interface RiftRun {
    kind: RiftKind;
    /** Greater rift tier (0 for normal rifts). */
    tier: number;
    /** Content level on the 1-720 scale. */
    level: number;
    biome: string;
    seed: number;
    /** 0-100. */
    progress: number;
    guardianDefeated: boolean;
    /** Greater rifts: steps left and the starting allowance. */
    stepsLeft?: number;
    stepsTotal?: number;
}

export const RIFT_FLOORS = 3;
export const MAX_GREATER_TIER = 150;
export const GREATER_RIFT_STEPS = 700;

/** Content level of a greater rift tier. */
export const normalizeGreaterRiftTier = (tier: number): number => {
    if (!Number.isFinite(tier)) {
        throw new Error('Greater rift tier must be a finite number.');
    }
    return Math.max(1, Math.min(MAX_GREATER_TIER, Math.floor(tier)));
};

/** Content level of a greater rift tier, using the same capped tier as the run record. */
export const greaterRiftLevel = (tier: number): number =>
    Math.min(MAX_LEVEL, 10 + normalizeGreaterRiftTier(tier) * 5);

/** Extra strength for tiers past the level cap. */
export const greaterRiftOvertier = (tier: number): number => {
    const normalizedTier = normalizeGreaterRiftTier(tier);
    const capTier = Math.ceil((MAX_LEVEL - 10) / 5);
    return normalizedTier > capTier ? 1 + (normalizedTier - capTier) * 0.1 : 1;
};

/** Monster scaling of a rift: the paragon curve at its level, times any overtier. */
export const riftParagon = (run: RiftRun): number => paragonGrowth(run.level) * (run.kind === 'greater' ? greaterRiftOvertier(run.tier) : 1);

/** Which dungeon theme a biome's rift floors use. */
export const RIFT_THEMES: Record<string, string> = {
    grassland: 'ruin', forest: 'briar', hills: 'stone', mountain: 'cave', desert: 'sand', badlands: 'sand', swamp: 'swamp',
    coast: 'ship', volcanic: 'forge', tundra: 'ice', jungle: 'temple', blight: 'crypt', crystal: 'crystal', dusk: 'dusk',
    lanternwood: 'briar', siltsong: 'swamp', mirrorglass: 'crystal',
};

export const createRift = (kind: RiftKind, heroLevel: number, tier: number, seedSource: number, biome?: string): RiftRun => {
    if (biome !== undefined && !FRONTIER_BIOMES.some((candidate) => candidate.id === biome)) {
        throw new Error(`Unknown frontier rift biome: ${biome}`);
    }
    const rng = seededRng(hashString(`rift:${seedSource}`));
    const normalizedTier = kind === 'greater' ? normalizeGreaterRiftTier(tier) : 0;
    const level = kind === 'greater'
        ? greaterRiftLevel(normalizedTier)
        : Math.max(1, Math.min(MAX_LEVEL, Number.isFinite(heroLevel) ? Math.floor(heroLevel) : 1));
    const randomBiome = pick(rng, RIFT_BIOMES).id;
    return {
        kind,
        tier: normalizedTier,
        level,
        biome: biome ?? randomBiome,
        seed: Math.floor(rng() * 1e9),
        progress: 0,
        guardianDefeated: false,
        ...kind === 'greater' ? { stepsLeft: GREATER_RIFT_STEPS, stepsTotal: GREATER_RIFT_STEPS } : {},
    };
};

/** Progress for one monster beaten: 8-14%. */
export const rollRiftProgress = (rng: Rng): number => rollInt(rng, 8, 14);

/** Adds progress; returns true when the guardian should appear now. */
export const addRiftProgress = (run: RiftRun, amount: number): boolean => {
    if (!Number.isFinite(amount) || amount < 0) {
        throw new Error('Rift progress must be a finite, non-negative amount.');
    }
    if (!Number.isFinite(run.progress) || run.progress < 0 || run.progress > 100) {
        throw new Error('Rift run progress must be between 0 and 100.');
    }
    if (run.guardianDefeated || run.progress >= 100) {
        return false;
    }
    run.progress = Math.min(100, run.progress + amount);
    return run.progress >= 100;
};

/** Tiers gained for beating a greater rift guardian with this much time left. */
export const keystoneUpgrade = (stepsLeft: number, stepsTotal: number): number => {
    if (!Number.isFinite(stepsLeft) || !Number.isFinite(stepsTotal) || stepsTotal <= 0) {
        return 0;
    }
    if (stepsLeft <= 0) {
        return 0;
    }
    const left = Math.min(stepsLeft, stepsTotal) / stepsTotal;
    return left > 0.5 ? 3 : left > 0.25 ? 2 : 1;
};

export interface RiftReward {
    shards: number;
    gearCount: number;
    keystones: number;
    boonstoneChance: number;
    emberChance: number;
    tierGain: number;
}

export const riftReward = (run: RiftRun): RiftReward => {
    if (run.kind === 'normal') {
        return { shards: 3 + Math.floor(run.level / 25), gearCount: 1, keystones: 1, boonstoneChance: 0.15, emberChance: 0.2, tierGain: 0 };
    }
    return {
        shards: 6 + Math.floor(run.tier / 3),
        gearCount: 2,
        keystones: 0,
        boonstoneChance: Math.min(0.9, 0.35 + run.tier * 0.004),
        emberChance: Math.min(0.9, 0.4 + run.tier * 0.003),
        tierGain: keystoneUpgrade(run.stepsLeft ?? 0, run.stepsTotal ?? GREATER_RIFT_STEPS),
    };
};

export const riftMapName = (floor: number): string => `rift${floor}`;

export const parseRiftMap = (name: string): number | undefined => {
    const m = /^rift(\d)$/.exec(name);
    const f = m ? parseInt(m[1], 10) : 0;
    return f >= 1 && f <= RIFT_FLOORS ? f : undefined;
};

export const riftLabel = (run: RiftRun): string =>
    run.kind === 'greater' ? `GREATER RIFT ${run.tier}` : `RIFT L${run.level}`;

export const riftStatus = (run: RiftRun): string =>
    `${riftLabel(run)}  ${run.guardianDefeated ? 'CLEARED' : `${run.progress}%`}${run.stepsLeft !== undefined ? `  ${run.stepsLeft} STEPS` : ''}`;
