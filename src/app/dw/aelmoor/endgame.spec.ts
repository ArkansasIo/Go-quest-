import { describe, expect, it } from 'vitest';
import {
    AFFIXES, FORMS, HOLIDAYS, KEY_DUNGEONS, RAID_BOSSES, STRONGHOLDS, activeHolidays, bgRewards, bgScore, BATTLEGROUNDS, bloodtideActive,
    createVault, dailyWorldQuests, gauntletWave, keyTimeLimit, keyUpgrade, lockoutKey, pvpRank, raidBossOpen, rollVault, vaultAdd, vaultSlots,
    weekOf, weeklyAffixes,
} from './endgame';

describe('endgame', () => {
    it('rotates affixes weekly and adds a second from key 4', () => {
        expect(weeklyAffixes(0, 2)).toEqual([ AFFIXES[0] ]);
        expect(weeklyAffixes(1, 2)).toEqual([ AFFIXES[1] ]);
        expect(weeklyAffixes(3, 10).length).toBe(2);
    });

    it('upgrades keys by time', () => {
        const limit = keyTimeLimit(5, []);
        expect(limit).toBe(290);
        expect(keyUpgrade(100, limit)).toBe(2);
        expect(keyUpgrade(limit, limit)).toBe(1);
        expect(keyUpgrade(limit + 1, limit)).toBe(-1);
        expect(KEY_DUNGEONS.length).toBe(6);
    });

    it('opens raid bosses in order and locks them per week', () => {
        expect(raidBossOpen([], 5, 'normal', 0)).toBe(true);
        expect(raidBossOpen([], 5, 'normal', 1)).toBe(false);
        const locks = [ lockoutKey(5, 'normal', RAID_BOSSES[0].id) ];
        expect(raidBossOpen(locks, 5, 'normal', 0)).toBe(false);
        expect(raidBossOpen(locks, 5, 'normal', 1)).toBe(true);
        expect(raidBossOpen(locks, 6, 'normal', 0)).toBe(true);
    });

    it('fills the vault and makes slots claimable next week', () => {
        const v = createVault();
        vaultAdd(v, 10, 'dungeons', 4);
        vaultAdd(v, 10, 'world', 3);
        expect(vaultSlots(v)).toBe(3);
        rollVault(v, 11);
        expect(v.pending).toBe(3);
        expect(vaultSlots(v)).toBe(0);
        rollVault(v, 13);
        expect(v.pending).toBe(0);
    });

    it('raises the Bloodtide on even hours for 45 minutes', () => {
        expect(bloodtideActive(0)).toBe(true);
        expect(bloodtideActive(46 * 60_000)).toBe(false);
        expect(bloodtideActive(3_600_000)).toBe(false);
    });

    it('grows gauntlet waves with champions every fifth', () => {
        expect(gauntletWave(5).champion).toBe(true);
        expect(gauntletWave(6).scale).toBeGreaterThan(gauntletWave(4).scale);
    });

    it('scores battlegrounds and ranks rating', () => {
        const r = bgScore(BATTLEGROUNDS[0], 3, 'x');
        expect(r.ours).toBeGreaterThanOrEqual(3);
        expect(bgRewards(true, 1000).rating).toBeGreaterThan(0);
        expect(bgRewards(false, 1000).rating).toBeLessThan(0);
        expect(pvpRank(1000)).toBe('COMBATANT');
        expect(pvpRank(5000)).toBe('GLADIATOR');
    });

    it('finds holidays, wrapping the year end', () => {
        expect(activeHolidays(new Date(2026, 11, 4)).map((h) => h.id)).toContain('winter');
        expect(activeHolidays(new Date(2027, 0, 1)).map((h) => h.id)).toContain('winter');
        expect(activeHolidays(new Date(2026, 4, 15))).toEqual([]);
        expect(HOLIDAYS.length).toBe(7);
    });

    it('gives four world quests a day, one elite', () => {
        const q = dailyWorldQuests(100, 20);
        expect(q.length).toBe(4);
        expect(q.filter((x) => x.kind === 'elite').length).toBe(1);
        expect(dailyWorldQuests(100, 20)).toEqual(q);
    });

    it('has distinct strongholds and forms', () => {
        expect(new Set(STRONGHOLDS.map((s) => s.region)).size).toBe(STRONGHOLDS.length);
        expect(FORMS.length).toBe(5);
        expect(weekOf(0)).toBe(0);
    });
});
