import { beforeAll, describe, expect, it } from 'vitest';
import worldJson from '../../../../public/res/world.json';
import {
    QuestWorld, actUnlocked, campaign, campaignTotals, countKill, currentMainQuests, expansionActLevels, getQuest, questComplete, startProgress,
} from './quests';
import { BASE_ACTS, EXPANSIONS } from './campaignData';
import { WorldData, setWorldData } from '@/app/dw/systems/world';

const world = (over: Partial<QuestWorld> = {}): QuestWorld => ({
    flags: [], shrines: [], heroLevel: 1, counters: { gathered: 0, crafted: 0, rifts: 0 }, greaterBest: 0, maxMasterwork: 0, ...over,
});

describe('campaign', () => {
    beforeAll(() => {
        setWorldData(worldJson as unknown as WorldData);
    });

    it('has 12 base acts and 9 expansions of 6 acts', () => {
        expect(BASE_ACTS).toHaveLength(12);
        expect(EXPANSIONS).toHaveLength(9);
        EXPANSIONS.forEach((e) => {
            expect(e.acts).toHaveLength(6);
        });
        const t = campaignTotals();
        expect(t.acts).toBe(66);
        expect(t.main).toBe(12 * 8 + 54 * 6);
        expect(t.side).toBe(12 * 25 + 54 * 18);
        expect(new Set([ ...campaign().quests.keys() ]).size).toBe(t.main + t.side);
    });

    it('spans levels 1 to 720', () => {
        expect(expansionActLevels(1, 1)[0]).toBe(31);
        expect(expansionActLevels(9, 6)[1]).toBe(720);
        const levels = [ ...campaign().quests.values() ].map((q) => q.level);
        expect(Math.min(...levels)).toBe(1);
        expect(Math.max(...levels)).toBe(720);
    });

    it('preserves existing quest definitions when frontier zones and sites are added', () => {
        const data = worldJson as unknown as WorldData;
        setWorldData({ ...data, zones: data.zones?.slice(0, 90), sites: data.sites?.slice(0, 178) });
        const original = [ ...campaign().quests.values() ];
        setWorldData(data);
        expect([ ...campaign().quests.values() ]).toEqual(original);
    });

    it('opens acts in order and starts with the first main quest', () => {
        const acts = campaign().acts;
        expect(actUnlocked(acts[0], [])).toBe(true);
        expect(actUnlocked(acts[1], [])).toBe(false);
        expect(actUnlocked(acts[1], acts[0].main)).toBe(true);
        const firstExp = acts.find((a) => a.id === 'x1a1')!;
        expect(actUnlocked(firstExp, acts[0].main)).toBe(false);
        expect(currentMainQuests([]).map((q) => q.id)).toEqual([ 'base1:m1' ]);
    });

    it('tracks objectives', () => {
        const q = getQuest('base1:m3')!;
        const p = startProgress(q, world());
        expect(questComplete(q, p, world())).toBe(false);
        for (let i = 0; i < 8; i++) {
            countKill(q, p, { region: 'elderwood' });
        }
        expect(questComplete(q, p, world())).toBe(true);
        const tyrant = getQuest('base1:m8')!;
        expect(questComplete(tyrant, startProgress(tyrant, world()), world({ flags: [ 'boss:KingGruk' ] }))).toBe(true);
        const side = campaign().acts[0].side.map((id) => getQuest(id)!).find((s) => s.objectives[0].type === 'counter')!;
        const sp = startProgress(side, world({ counters: { gathered: 5, crafted: 5, rifts: 0 } }));
        expect(questComplete(side, sp, world({ counters: { gathered: 5, crafted: 5, rifts: 0 } }))).toBe(false);
        expect(questComplete(side, sp, world({ counters: { gathered: 50, crafted: 50, rifts: 0 } }))).toBe(true);
    });
});
