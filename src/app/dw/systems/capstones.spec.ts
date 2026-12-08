import { describe, expect, it } from 'vitest';
import {
    CAPSTONES, CAPSTONE_AFFIXES, capstoneForTier, capstoneLock, capstoneScale, grandfatheredCapstones, tierUnlocked,
} from './capstones';
import { MAX_WORLD_TIER, worldTierUnlockLevel } from './instances';
import { Extended } from './Extended';
import { migrateExtSave } from './ExtSave';

const hero = (level: number) => ({ level }) as never;

describe('capstone dungeons', () => {
    it('has eight, one between each pair of world tiers', () => {
        expect(CAPSTONES).toHaveLength(8);
        expect(CAPSTONES.map((c) => c.unlocksTier)).toEqual([ 2, 3, 4, 5, 6, 7, 8, 9 ]);
        expect(CAPSTONES.at(-1)!.unlocksTier).toEqual(MAX_WORLD_TIER);
        for (const c of CAPSTONES) {
            expect(c.minLevel).toEqual(worldTierUnlockLevel(c.unlocksTier));
            expect(c.affixes.every((a) => !!CAPSTONE_AFFIXES[a])).toBe(true);
            expect(new Set(c.affixes).size).toEqual(2);
        }
        expect(new Set(CAPSTONES.map((c) => c.name)).size).toEqual(8);
    });

    it('gets harder along the chain, and the boss more than its halls', () => {
        for (let i = 1; i < CAPSTONES.length; i++) {
            expect(capstoneScale(CAPSTONES[i], false) + capstoneScale(CAPSTONES[i], true))
                .toBeGreaterThan(capstoneScale(CAPSTONES[0], false) + capstoneScale(CAPSTONES[0], true));
        }
        expect(capstoneScale(CAPSTONES[1], true)).toBeGreaterThan(capstoneScale(CAPSTONES[1], false));
    });

    it('opens a world tier only after the capstone below it', () => {
        expect(tierUnlocked([], 1)).toBe(true);
        expect(tierUnlocked([], 2)).toBe(false);
        expect(tierUnlocked([ capstoneForTier(2)!.id ], 2)).toBe(true);
        expect(tierUnlocked([ capstoneForTier(2)!.id ], 3)).toBe(false);
    });

    it('needs the level and the world tier to enter', () => {
        const c = CAPSTONES[2];
        expect(capstoneLock(c, c.minLevel - 1, 9)).toMatch(/level/);
        expect(capstoneLock(c, c.minLevel, c.requiresTier - 1)).toMatch(/world tier/);
        expect(capstoneLock(c, c.minLevel, c.requiresTier)).toBeUndefined();
    });

    it('keeps an older save on its world tier', () => {
        expect(grandfatheredCapstones(1)).toEqual([]);
        expect(grandfatheredCapstones(4)).toEqual([ 'capstone_1', 'capstone_2', 'capstone_3' ]);
        const old = migrateExtSave({ worldTier: 5 });
        expect(old.capstones).toHaveLength(4);
        expect(migrateExtSave({ worldTier: 5, capstones: [] }).capstones).toEqual([]);
    });

    it('runs a capstone and unlocks the next tier on the first clear', () => {
        const ext = new Extended(migrateExtSave(undefined));
        const party = { gold: 0 } as never;
        expect(ext.setWorldTier(2, hero(40)).ok).toBe(false);
        expect(ext.startRun('capstone_1', hero(1)).ok).toBe(false);
        expect(ext.startRun('capstone_1', hero(5)).ok).toBe(true);
        expect(ext.currentRunEncounter()?.scale).toBeGreaterThan(1);
        let r = ext.advanceRun(party);
        while (!r.done) {
            r = ext.advanceRun(party);
        }
        expect(r.rewardRarity).toEqual(6);
        expect(r.lines.join(' ')).toMatch(/World tier 2/);
        expect(ext.save.capstones).toEqual([ 'capstone_1' ]);
        expect(ext.setWorldTier(2, hero(40)).ok).toBe(true);
        // a second clear pays no chest again
        ext.startRun('capstone_1', hero(5));
        r = ext.advanceRun(party);
        while (!r.done) {
            r = ext.advanceRun(party);
        }
        expect(r.rewardRarity).toBeUndefined();
    });
});
