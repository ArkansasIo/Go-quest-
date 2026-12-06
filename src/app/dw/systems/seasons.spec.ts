import { describe, expect, it } from 'vitest';
import { RANKING_CATEGORIES, createSeasonState, recordSeasonProgress, seasonScores, weekKey, weeklyQuests } from './seasons';

describe('season weeks', () => {
    it('uses ISO weeks starting Monday 00:00 UTC, matching the realm server', () => {
        expect(weekKey(new Date('2026-12-06T23:59:59Z'))).toBe('2026-W49');
        expect(weekKey(new Date('2026-12-07T00:00:00Z'))).toBe('2026-W50');
        expect(weekKey(new Date('2027-01-01T12:00:00Z'))).toBe('2026-W53');
        expect(weekKey(new Date('2024-12-30T00:00:00Z'))).toBe('2025-W01');
        expect(weekKey(new Date('2024-02-29T00:00:00Z'))).toBe('2024-W09');
    });

    it('rotates the same weekly quests for every day of a week', () => {
        const ids = (iso: string) => weeklyQuests(new Date(iso)).map((q) => q.id);
        expect(ids('2026-12-07T01:00:00Z')).toEqual(ids('2026-12-13T22:00:00Z'));
    });
});

describe('season scores', () => {
    it('scores each ranking category', () => {
        const st = createSeasonState(new Date('2026-12-06T00:00:00Z'));
        st.renown = 120;
        st.claimedChapters = [ 1, 2 ];
        recordSeasonProgress(st, 'worldBosses', 2);
        recordSeasonProgress(st, 'raids', 1);
        const scores = seasonScores(st);
        expect(Object.keys(scores)).toEqual([ ...RANKING_CATEGORIES ]);
        expect(scores).toMatchObject({ renown: 120, journey: 2, bosses: 3 });
        expect(scores.pass).toBe(0);
    });
});
