import { describe, expect, it } from 'vitest';
import {
    addSeasonFavor, addTerritoryInfluence, addWeaponMasteryXp, claimSeasonTier, contributeToEvent,
    createParagonBoardState, createRiftKey, createSeasonTrack, eventIsActive, glyphBonus,
    leadingTerritoryGuild, riftKeyMonsterPower, riftKeyRewardMultiplier, spendParagonPoint,
} from './endgameSystems';

describe('endgame systems', () => {
    it('normalizes rift keys and scales challenge and rewards', () => {
        const key = createRiftKey('key-1', 150, 900, [ 'volatile', 'volatile', 'hunters', 'echoing', 'warded' ]);
        expect(key.tier).toBe(100);
        expect(key.level).toBe(720);
        expect(key.affixes).toHaveLength(3);
        expect(riftKeyMonsterPower(key, 1000)).toBeGreaterThan(1000);
        expect(riftKeyRewardMultiplier(key)).toBeGreaterThan(1);
    });
    it('caps paragon point spending and scales glyph node bonuses', () => {
        const state = createParagonBoardState();
        expect(spendParagonPoint(state, 2)?.pointsSpent).toBe(2);
        expect(spendParagonPoint({ ...state, pointsSpent: 1000 })).toBeUndefined();
        expect(glyphBonus({ id: 'g', name: 'test', radius: 2, level: 20, bonusPerNode: 3 }, 4)).toBeCloseTo(14.4);
    });
    it('converts seasonal favor and prevents duplicate claims', () => {
        const track = addSeasonFavor(createSeasonTrack('s1'), 250);
        expect(track.tier).toBe(3);
        expect(track.favor).toBe(50);
        expect(claimSeasonTier(track, 2)?.claimed).toEqual([ 2 ]);
        expect(claimSeasonTier({ ...track, claimed: [ 2 ] }, 2)).toBeUndefined();
    });
    it('tracks timed public events and caps completion progress', () => {
        const event = { id: 'e', kind: 'world-boss' as const, zoneId: 'z', recommendedLevel: 50,
            startsAt: 10, endsAt: 100, participants: 4, progress: 2, goal: 5, completed: false };
        expect(eventIsActive(event, 50)).toBe(true);
        expect(contributeToEvent(event, 8)).toMatchObject({ progress: 5, completed: true });
    });
    it('resolves territory influence ties without awarding a leader', () => {
        const stone = { id: 's', zoneId: 'z', challengerGuildIds: [], influence: {} as Record<string, number> };
        const tied = addTerritoryInfluence(addTerritoryInfluence(stone, 'guild-a', 20), 'guild-b', 20);
        expect(leadingTerritoryGuild(tied)).toBeUndefined();
        expect(leadingTerritoryGuild(addTerritoryInfluence(tied, 'guild-a', 1))).toBe('guild-a');
    });
    it('levels weapon mastery from accumulated experience', () => {
        expect(addWeaponMasteryXp({ weaponType: 'greatsword', experience: 0, rank: 0 }, 250))
            .toMatchObject({ rank: 1, experience: 150 });
    });
});
