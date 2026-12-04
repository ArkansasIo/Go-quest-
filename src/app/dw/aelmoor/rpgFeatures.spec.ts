import { describe, expect, it } from 'vitest';
import { seededRng } from '../systems/rng';
import { SUBSTATS } from '../systems/stats';
import { MAX_RANK, TALENTS, learn, respecCost, spentIn, talentMods, talentPoints, tierOpen } from './talents';
import { MAX_PET_LEVEL, PETS, addPet, createPetState, feedPetXp, getPet, hatchEgg, petBonus, petMods, rollPetDrop } from './pets';
import { DYES, dyeColor } from './wardrobe';
import { CALENDAR_DAYS, claimLogin, createLoginState, loginReward, streakBonus } from './loginRewards';
import { BOARDS, RIVALS, rivals, standings } from './leaderboards';

describe('talents', () => {
    it('has 45 talents in 3 trees of 5 tiers, with unique ids and real substats', () => {
        expect(TALENTS.length).toEqual(45);
        expect(new Set(TALENTS.map((t) => t.id)).size).toEqual(45);
        expect(TALENTS.every((t) => t.key in SUBSTATS)).toBe(true);
    });

    it('earns points from levels', () => {
        expect(talentPoints(1)).toEqual(1);
        expect(talentPoints(30)).toEqual(30);
        expect(talentPoints(720)).toEqual(87);
    });

    it('opens tiers by points spent in the tree and caps ranks', () => {
        const ranks = {};
        const t1 = TALENTS.find((t) => t.tree === 'offense' && t.tier === 1)!;
        const t2 = TALENTS.find((t) => t.tree === 'offense' && t.tier === 2)!;
        expect(learn(ranks, t2.id, 30).ok).toBe(false);
        for (let i = 0; i < MAX_RANK; i++) {
            expect(learn(ranks, t1.id, 30).ok).toBe(true);
        }
        expect(learn(ranks, t1.id, 30).ok).toBe(false);
        const other = TALENTS.filter((t) => t.tree === 'offense' && t.tier === 1 && t.id !== t1.id);
        learn(ranks, other[0].id, 30);
        learn(ranks, other[0].id, 30);
        expect(spentIn(ranks, 'offense')).toEqual(5);
        expect(tierOpen(ranks, 'offense', 2)).toBe(true);
        expect(learn(ranks, t2.id, 30).ok).toBe(true);
        expect(talentMods(ranks)[t1.key]).toBeGreaterThan(0);
    });

    it('limits spending to the points earned', () => {
        const ranks = {};
        expect(learn(ranks, TALENTS[0].id, 1).ok).toBe(true);
        expect(learn(ranks, TALENTS[0].id, 1).ok).toBe(false);
        expect(respecCost(720)).toBeLessThanOrEqual(5000);
    });
});

describe('pets', () => {
    it('has 40 pets with real substats', () => {
        expect(PETS.length).toEqual(40);
        expect(new Set(PETS.map((p) => p.id)).size).toEqual(40);
        expect(PETS.every((p) => p.key in SUBSTATS && p.max > p.min)).toBe(true);
    });

    it('adds, summons and levels a pet, growing its bonus', () => {
        const s = createPetState();
        expect(addPet(s, 'jelly')).toBe(true);
        expect(addPet(s, 'jelly')).toBe(false);
        expect(s.active).toEqual('jelly');
        expect(petMods(s)).toEqual({ hp: 2 });
        expect(feedPetXp(s, 100000)).toBe(true);
        expect(s.owned.jelly?.level).toEqual(MAX_PET_LEVEL);
        expect(petBonus(getPet('jelly')!, MAX_PET_LEVEL)).toEqual(20);
    });

    it('hatches only missing pets and drops rarely', () => {
        const s = createPetState();
        const ids = new Set<string>();
        for (const unused of PETS) {
            void unused;
            const id = hatchEgg(s, 'ark')!;
            expect(ids.has(id)).toBe(false);
            ids.add(id);
            addPet(s, id);
        }
        expect(hatchEgg(s, 'ark')).toBeUndefined();
        const fresh = createPetState();
        const rng = seededRng(3);
        const drops = Array.from({ length: 1000 }, () => rollPetDrop(fresh, rng, false)).filter(Boolean).length;
        expect(drops).toBeGreaterThan(50);
        expect(drops).toBeLessThan(800);
    });
});

describe('wardrobe, login rewards and leaderboards', () => {
    it('colours dyes and leaves NO DYE uncoloured', () => {
        expect(dyeColor('none')).toBeUndefined();
        expect(dyeColor('crimson')).toEqual('rgb(200,48,48)');
        expect(new Set(DYES.map((d) => d.id)).size).toEqual(DYES.length);
    });

    it('claims once a day, keeps streaks and resets them after a gap', () => {
        const s = createLoginState();
        expect(claimLogin(s, '2026-12-01')?.day).toEqual(1);
        expect(claimLogin(s, '2026-12-01')).toBeUndefined();
        claimLogin(s, '2026-12-02');
        expect(s.streak).toEqual(2);
        claimLogin(s, '2026-12-05');
        expect(s.streak).toEqual(1);
        expect(s.bestStreak).toEqual(2);
        expect(s.claimed).toEqual(3);
        expect(loginReward(CALENDAR_DAYS).kind).toEqual('title');
        expect(loginReward(CALENDAR_DAYS + 1).day).toEqual(1);
        expect(streakBonus(1)).toEqual(0);
        expect(streakBonus(100)).toEqual(300);
    });

    it('ranks the hero among simulated rivals', () => {
        const board = BOARDS.find((b) => b.id === 'level')!;
        expect(rivals(board, 0).length).toEqual(RIVALS);
        expect(standings(board, 0, 'Ark', 720).rank).toEqual(1);
        expect(standings(board, 0, 'Ark', 1).rank).toBeGreaterThan(90);
        const r = rivals(board, 0);
        expect(r.every((e, i) => i === 0 || e.score <= r[i - 1].score)).toBe(true);
    });
});
