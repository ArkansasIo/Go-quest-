import { describe, expect, it } from 'vitest';
import {
    MAX_ASCENSION, TOWER_FLOORS, ascensionCheck, ascensionUnlockLevel, paragonScale, towerBoss, towerFlag, towerLevel,
} from '../aelmoor/gates';
import {
    CLASSIC_STATS, LEVEL_TIERS, MAX_LEVEL, checkLevelUp, levelForXp, levelLabel, levelProgress, milestonesAt, paragonGrowth,
    statsForLevel, tierForLevel, xpForLevel,
} from './progression';
import { Extended, HeroLike } from './Extended';
import { createExtSave } from './ExtSave';

const hero = (level: number, exp: number): HeroLike => {
    const s = statsForLevel(level);
    return { name: 'Kael', level, exp, strength: s.strength, agility: s.agility, hp: s.maxHp, maxHp: s.maxHp, mp: s.maxMp, maxMp: s.maxMp };
};

describe('levels 1-720', () => {
    it('XP strictly increases to the cap', () => {
        for (let l = 2; l <= MAX_LEVEL; l++) {
            expect(xpForLevel(l)).toBeGreaterThan(xpForLevel(l - 1));
        }
        expect(levelForXp(xpForLevel(MAX_LEVEL) * 2)).toBe(MAX_LEVEL);
        expect(levelForXp(xpForLevel(400))).toBe(400);
        expect(levelForXp(xpForLevel(400) - 1)).toBe(399);
    });

    it('keeps the classic table to 30 and grows base stats after it', () => {
        expect(statsForLevel(30)).toEqual(CLASSIC_STATS[29]);
        expect(paragonGrowth(30)).toBe(1);
        expect(paragonGrowth(90)).toBe(2);
        expect(paragonGrowth(720)).toBe(12.5);
        expect(statsForLevel(90).maxHp).toBe(CLASSIC_STATS[29].maxHp * 2);
        for (let l = 31; l <= MAX_LEVEL; l++) {
            expect(statsForLevel(l).maxHp).toBeGreaterThanOrEqual(statsForLevel(l - 1).maxHp);
        }
    });

    it('has twelve tiers of sixty levels', () => {
        expect(LEVEL_TIERS).toHaveLength(12);
        expect(tierForLevel(1).name).toBe('Wanderer');
        expect(tierForLevel(60).tier).toBe(1);
        expect(tierForLevel(61).tier).toBe(2);
        expect(tierForLevel(720).name).toBe('Legend of Aelmoor');
        expect(levelLabel(245)).toBe('LV 245 Shieldwarden');
        expect(milestonesAt(61).map((m) => m.type)).toContain('tier');
        expect(milestonesAt(1)).toEqual([]);
    });

    it('reports progress through a level', () => {
        expect(levelProgress(100, xpForLevel(100))).toBe(0);
        expect(levelProgress(MAX_LEVEL, 0)).toBe(1);
    });

    it('awards paragon stat gains and tier titles on level up', () => {
        const ext = new Extended(createExtSave());
        const h = hero(60, xpForLevel(60));
        ext.gainExperience(h, xpForLevel(61) - h.exp);
        expect(h.level).toBe(61);
        expect(h.maxHp).toBe(statsForLevel(61).maxHp);
        expect(ext.save.extraTitles).toContain('Lanternbearer');
        expect(checkLevelUp(100, xpForLevel(101))?.gains.strength).toBeGreaterThanOrEqual(0);
    });

    it('catches up old saves that stopped growing at 30', () => {
        const ext = new Extended(createExtSave());
        const h = hero(30, xpForLevel(80));
        h.level = 80;
        ext.catchUpParagonStats(h);
        expect(h.maxHp).toBe(statsForLevel(80).maxHp);
        ext.catchUpParagonStats(h);
        expect(h.maxHp).toBe(statsForLevel(80).maxHp);
    });
});

describe('tower ascensions', () => {
    it('spans content levels 1-720', () => {
        expect(towerLevel(1)).toBe(2);
        expect(towerLevel(TOWER_FLOORS)).toBe(91);
        expect(towerLevel(1, 1)).toBe(92);
        expect(towerLevel(TOWER_FLOORS, MAX_ASCENSION)).toBe(MAX_LEVEL);
        expect(paragonScale(towerLevel(TOWER_FLOORS, MAX_ASCENSION))).toBe(12.5);
    });

    it('keeps first-climb flags and names ascended sentinels', () => {
        expect(towerFlag(20)).toBe('tower:20');
        expect(towerFlag(20, 3)).toBe('tower:a3:20');
        expect(towerBoss(100, 2).name).toMatch(/ II$/);
    });

    it('needs the hundredth sentinel and the hero level to ascend', () => {
        expect(ascensionCheck([], 0, 720).ok).toBe(false);
        expect(ascensionCheck([ 'tower:100' ], 0, ascensionUnlockLevel(1) - 1).ok).toBe(false);
        expect(ascensionCheck([ 'tower:100' ], 0, ascensionUnlockLevel(1)).ok).toBe(true);
        expect(ascensionCheck([ towerFlag(100, MAX_ASCENSION) ], MAX_ASCENSION, 720).ok).toBe(false);
    });
});
