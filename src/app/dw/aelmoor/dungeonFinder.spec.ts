import { describe, expect, it } from 'vitest';
import { INSTANCE_COUNTS } from '../systems/instances';
import { CAPSTONES } from '../systems/capstones';
import { migrateExtSave } from '../systems/ExtSave';
import { weekKey } from '../systems/seasons';
import { FinderContext, completion, filterEntries, recommended, statusTag, tabEntries } from './dungeonFinder';

const ctx = (heroLevel = 30, difficulty = 2): FinderContext => ({ heroLevel, save: migrateExtSave(undefined), difficulty });

describe('dungeonFinder', () => {
    it('lists every place of a tab, weakest first', () => {
        const dungeons = tabEntries('dungeon', ctx());
        expect(dungeons).toHaveLength(INSTANCE_COUNTS.dungeon);
        expect(dungeons.every((e, i) => i === 0 || e.level >= dungeons[i - 1].level)).toBe(true);
        expect(tabEntries('capstone', ctx())).toHaveLength(CAPSTONES.length);
        expect(dungeons[0].mapped).toBe(true);
        expect(tabEntries('tower', ctx())[0].mapped).toBe(false);
    });

    it('says why a place is closed', () => {
        const c = ctx(1);
        const strong = tabEntries('dungeon', c).at(-1)!;
        expect(strong.block).toContain('Too strong');
        expect(statusTag(strong)).toEqual('LOCKED');
        const heroic = tabEntries('dungeon', ctx(30, 3))[0];
        expect(heroic.block).toContain('NORMAL');
    });

    it('shows raid lockouts on the chosen difficulty', () => {
        const c = ctx(60);
        const raid = tabEntries('raid', c)[0];
        c.save.lockouts[raid.id] = weekKey(new Date());
        expect(tabEntries('raid', c)[0].block).toContain('this week');
    });

    it('counts clears, filters and recommends', () => {
        const c = ctx(30);
        const first = tabEntries('dungeon', c)[0];
        c.save.instances[first.id] = { clears: 2, bestDifficulty: 2, clearedOn: [ 2 ] };
        const entries = tabEntries('dungeon', c);
        expect(completion(entries)).toEqual({ cleared: 1, total: INSTANCE_COUNTS.dungeon });
        expect(filterEntries(entries, 'new').some((e) => e.id === first.id)).toBe(false);
        expect(filterEntries(entries, 'open').every((e) => !e.block)).toBe(true);
        expect(filterEntries(entries, 'region', first.region).every((e) => e.region === first.region)).toBe(true);
        expect(recommended(entries, 2)?.id).not.toEqual(first.id);
        expect(recommended(entries, 1)?.id).toEqual(first.id);
        expect(statusTag(entries[0])).toEqual('CLEARED');
    });

    it('recommends nothing when nothing is open', () => {
        expect(recommended(tabEntries('raid', ctx(1)), 2)).toBeUndefined();
    });
});
