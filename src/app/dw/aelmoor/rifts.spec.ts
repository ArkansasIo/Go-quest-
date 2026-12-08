import { describe, expect, it } from 'vitest';
import { hashString, pick, seededRng } from '../systems/rng';
import { RIFT_BIOMES } from '../systems/world';
import {
    addRiftProgress, createRift, greaterRiftLevel, greaterRiftOvertier,
    keystoneUpgrade, MAX_GREATER_TIER, normalizeGreaterRiftTier,
} from './rifts';

describe('frontier rift selection', () => {
    it('keeps random legacy rift selection and seeds unchanged', () => {
        for (const source of [ 0, 7, 1234, -99 ]) {
            const rng = seededRng(hashString(`rift:${source}`));
            const biome = pick(rng, RIFT_BIOMES).id;
            const seed = Math.floor(rng() * 1e9);
            expect(createRift('normal', 40, 0, source)).toMatchObject({ biome, seed });
            expect(createRift('normal', 40, 0, source, 'lanternwood')).toMatchObject({ biome: 'lanternwood', seed });
        }
    });

    it('allows each frontier biome and rejects invalid selections', () => {
        for (const biome of [ 'lanternwood', 'siltsong', 'mirrorglass' ]) {
            expect(createRift('greater', 50, 3, 10, biome)).toMatchObject({
                biome, kind: 'greater', tier: 3, level: greaterRiftLevel(3), stepsLeft: 700,
            });
        }
        expect(() => createRift('normal', 1, 0, 10, 'unknown')).toThrow('Unknown frontier rift biome');
    });
});

describe('greater rift tier normalization', () => {
    it('uses the same capped tier for the run record and content level', () => {
        const run = createRift('greater', 40, 999, 1234);
        expect(run.tier).toBe(MAX_GREATER_TIER);
        expect(run.level).toBe(greaterRiftLevel(MAX_GREATER_TIER));
        expect(run.level).toBe(720);
    });

    it('floors fractional tiers and clamps values to the supported range', () => {
        expect(normalizeGreaterRiftTier(12.9)).toBe(12);
        expect(normalizeGreaterRiftTier(0)).toBe(1);
        expect(normalizeGreaterRiftTier(999)).toBe(MAX_GREATER_TIER);
        expect(() => normalizeGreaterRiftTier(Number.NaN)).toThrow();
        expect(() => normalizeGreaterRiftTier(Number.POSITIVE_INFINITY)).toThrow();
    });

    it('keeps overtier scaling aligned with the normalized tier', () => {
        expect(greaterRiftOvertier(999)).toBe(greaterRiftOvertier(MAX_GREATER_TIER));
        expect(greaterRiftLevel(999)).toBe(greaterRiftLevel(MAX_GREATER_TIER));
    });
});

describe('rift progress and keystone timing validation', () => {
    const run = {
        kind: 'normal' as const, tier: 0, level: 40, biome: 'forest', seed: 1,
        progress: 95, guardianDefeated: false,
    };

    it('rejects negative and non-finite progress without mutating the run', () => {
        const state = { ...run };
        expect(() => addRiftProgress(state, -5)).toThrow();
        expect(() => addRiftProgress(state, Number.NaN)).toThrow();
        expect(state.progress).toBe(95);
    });

    it('caps progress at 100 and does not advance after guardian spawn', () => {
        const state = { ...run };
        expect(addRiftProgress(state, 20)).toBe(true);
        expect(state.progress).toBe(100);
        expect(addRiftProgress(state, 1)).toBe(false);
        expect(state.progress).toBe(100);
    });

    it('does not award time bonuses for invalid or impossible timer values', () => {
        expect(keystoneUpgrade(0, 700)).toBe(0);
        expect(keystoneUpgrade(800, 700)).toBe(3);
        expect(keystoneUpgrade(100, 0)).toBe(0);
        expect(keystoneUpgrade(Number.NaN, 700)).toBe(0);
    });
});
