import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { xpForLevel } from './progression';
import {
    JOURNEY, RANKING_CATEGORIES, WEEKLY_POOL, createSeasonState, recordSeasonProgress, refreshSeason, seasonReport, seasonScores, weekKey, weeklyQuests,
} from './seasons';

// the realm server's catalogues (CommonJS modules that must match this game's)
const load = createRequire(import.meta.url);
const server = load('../../../../server/season.cjs') as Record<string, unknown>;
const authority = load('../../../../server/authority.cjs') as Record<string, unknown>;
const serverWeekly = server.WEEKLY_DEFS as Record<string, { objective: string; target: number }>;
const serverJourney = server.JOURNEY as { chapter: number; objective: string; target: number; reward: Record<string, number> }[];
const serverCategories = server.CATEGORIES as string[];
const serverWeeklyObjectives = server.weeklyObjectives as (key: string) => string[];
const serverXpForLevel = authority.xpForLevel as (level: number) => number;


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

describe('season progress report', () => {
    it('carries the counters, this week\'s baseline and this month\'s world bosses', () => {
        const day = new Date('2026-12-02T00:00:00Z');
        const st = createSeasonState(day);
        recordSeasonProgress(st, 'kills', 10, day);
        recordSeasonProgress(st, 'worldBosses', 1, day);
        refreshSeason(st, new Date('2026-12-08T00:00:00Z')); // a new week: the baseline moves up
        recordSeasonProgress(st, 'kills', 5, new Date('2026-12-08T00:00:00Z'));
        const report = seasonReport(st, new Date('2026-12-08T00:00:00Z'));
        expect(report).toEqual({
            key: 'Y2026_suncrown', progress: { kills: 15, worldBosses: 1 }, weekKey: '2026-W50',
            weekBaseline: { kills: 10, worldBosses: 1 }, eventKey: '2026-12', eventBossKills: 1,
        });
        report.progress.kills = 999;
        expect(st.progress.kills).toBe(15);
    });
});

describe('agreement with the realm server', () => {
    it('uses the same weekly quests, objectives and targets', () => {
        expect(Object.fromEntries(WEEKLY_POOL.map((q) => [ q.id, { objective: q.objective, target: q.target } ]))).toEqual(serverWeekly);
        expect(weeklyQuests(new Date('2026-12-07T00:00:00Z')).map((q) => q.id)).toEqual(serverWeeklyObjectives('2026-W50'));
    });

    it('uses the same journey chapters and rewards', () => {
        expect(JOURNEY.map(({ chapter, objective, target, reward }) => ({ chapter, objective, target, reward }))).toEqual(serverJourney);
        expect(serverCategories).toEqual([ ...RANKING_CATEGORIES ]);
    });

    it('checks saves with the same XP curve', () => {
        for (const level of [ 1, 2, 17, 30, 31, 100, 500, 720 ]) {
            expect(serverXpForLevel(level)).toBe(xpForLevel(level));
        }
    });
});
