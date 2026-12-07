import { describe, expect, it } from 'vitest';
import {
    DEFAULT_DIFFICULTY, DIFFICULTIES, MAX_DIFFICULTY, bestDifficulty, clampDifficulty, difficultyLock, difficultyScale, firstClearOn, isLockedOutOn,
    lockoutKey,
} from './difficulty';
import { INSTANCES, InstanceDef } from './instances';
import { Extended } from './Extended';
import { migrateExtSave } from './ExtSave';
import { weekKey } from './seasons';

const hero = (level: number) => ({ level }) as never;
const first = (kind: string): InstanceDef => INSTANCES.find((i) => i.kind === kind)!;

/** Fights through a whole run, returning the last result. */
const clear = (ext: Extended, party: { gold: number }) => {
    let r = ext.advanceRun(party);
    while (!r.done) {
        r = ext.advanceRun(party);
    }
    return r;
};

describe('instance difficulty', () => {
    it('has five, each harder and richer than the last', () => {
        expect(DIFFICULTIES.map((d) => d.level)).toEqual([ 1, 2, 3, 4, 5 ]);
        for (let i = 1; i < DIFFICULTIES.length; i++) {
            expect(DIFFICULTIES[i].scale).toBeGreaterThan(DIFFICULTIES[i - 1].scale);
            expect(DIFFICULTIES[i].reward).toBeGreaterThan(DIFFICULTIES[i - 1].reward);
        }
        expect(difficultyScale(DEFAULT_DIFFICULTY, false)).toEqual(1);
        expect(difficultyScale(5, true)).toBeGreaterThan(difficultyScale(5, false));
        expect(clampDifficulty(9)).toEqual(MAX_DIFFICULTY);
        expect(clampDifficulty(undefined)).toEqual(DEFAULT_DIFFICULTY);
    });

    it('opens each difficulty after a clear on the one below', () => {
        const inst = first('dungeon');
        expect(difficultyLock(inst, undefined, 1)).toBeUndefined();
        expect(difficultyLock(inst, undefined, 2)).toBeUndefined();
        expect(difficultyLock(inst, undefined, 3)).toContain('NORMAL');
        expect(difficultyLock(inst, { clears: 1 }, 3)).toBeUndefined();
        expect(difficultyLock(inst, { clears: 1 }, 4)).toContain('HEROIC');
        expect(difficultyLock(inst, { clears: 3, bestDifficulty: 4 }, 5)).toBeUndefined();
    });

    it('treats older saves with clears as NORMAL clears', () => {
        expect(bestDifficulty({ clears: 2 })).toEqual(DEFAULT_DIFFICULTY);
        expect(bestDifficulty(undefined)).toEqual(0);
        expect(firstClearOn({ clears: 2 }, 2)).toBe(false);
        expect(firstClearOn({ clears: 2 }, 3)).toBe(true);
    });

    it('locks raids per difficulty, keeping the old key for NORMAL', () => {
        const raid = first('raid');
        expect(lockoutKey(raid, 2)).toEqual(raid.id);
        const lockouts = { [lockoutKey(raid, 2)]: weekKey(new Date()) };
        expect(isLockedOutOn(lockouts, raid, 2)).toBe(true);
        expect(isLockedOutOn(lockouts, raid, 3)).toBe(false);
        expect(isLockedOutOn(lockouts, first('dungeon'), 2)).toBe(false);
    });

    it('runs on the chosen difficulty: stronger foes, its own chest, a gear drop from HEROIC', () => {
        const ext = new Extended(migrateExtSave(undefined));
        const party = { gold: 0 };
        const inst = first('dungeon');
        expect(ext.difficulty).toEqual(DEFAULT_DIFFICULTY);
        expect(ext.startRun(inst.id, hero(30), 3).ok).toBe(false);

        expect(ext.startRun(inst.id, hero(30)).ok).toBe(true);
        expect(ext.currentRunEncounter()?.scale).toBeUndefined();
        let r = clear(ext, party);
        const normalGold = party.gold;
        expect(normalGold).toBeGreaterThan(0);
        expect(r.rewardRarity).toBeUndefined();
        expect(r.lines.join(' ')).toContain('HEROIC');

        ext.setDifficulty(3);
        expect(ext.startRun(inst.id, hero(30)).ok).toBe(true);
        expect(ext.currentRunEncounter()?.scale).toEqual(1.4);
        expect(ext.currentRunEncounter()?.label).toContain('HEROIC');
        r = clear(ext, party);
        expect(party.gold - normalGold).toBeGreaterThan(normalGold);
        expect(r.rewardRarity).toEqual(DIFFICULTIES[2].dropRarity);
        expect(ext.save.instances[inst.id].bestDifficulty).toEqual(3);

        // a second HEROIC clear: no chest, but still the gear drop
        const before = party.gold;
        ext.startRun(inst.id, hero(30));
        r = clear(ext, party);
        expect(party.gold).toEqual(before);
        expect(r.rewardRarity).toEqual(DIFFICULTIES[2].dropRarity);
    });

    it('keeps the chosen difficulty in the save', () => {
        expect(migrateExtSave(undefined).difficulty).toEqual(DEFAULT_DIFFICULTY);
        expect(migrateExtSave({ difficulty: 7 }).difficulty).toEqual(MAX_DIFFICULTY);
    });
});
