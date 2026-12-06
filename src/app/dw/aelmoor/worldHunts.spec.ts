import { describe, expect, it, vi } from 'vitest';
import { REGIONS } from '../systems/world';
import { WorldEvents } from '../WorldEvents';
import type { DwGame } from '../DwGame';
import {
    RARE_RESPAWN_MINUTES, WORLD_BOSS_MINUTES, claimWorldBoss, createHuntState, rareElites, rareRespawnIn, rareReward, upcomingWorldBosses,
    weekOf, weeklyBounty, worldBossAt, worldBossFlag,
} from './worldHunts';

const ENEMIES = [ 'Slime', 'Drakee', 'Ghost', 'Magician', 'Scorpion', 'Skeleton', 'Wolf', 'Golem', 'Knight', 'Dragon' ];

describe('world boss schedule', () => {
    const noon = 3 * 1440 + 12 * 60;

    it('has a boss up at 12:00 and 20:00 for two hours', () => {
        expect(worldBossAt(noon)?.key).toEqual('3:12');
        expect(worldBossAt(noon + WORLD_BOSS_MINUTES - 1)?.key).toEqual('3:12');
        expect(worldBossAt(noon + WORLD_BOSS_MINUTES)).toBeUndefined();
        expect(worldBossAt(3 * 1440 + 20 * 60)?.key).toEqual('3:20');
        expect(worldBossAt(3 * 1440 + 9 * 60)).toBeUndefined();
    });

    it('is the same for every save', () => {
        expect(worldBossAt(noon)).toEqual(worldBossAt(noon + 30));
    });

    it('lists the current boss first, then the next ones', () => {
        const list = upcomingWorldBosses(noon + 10, 3);
        expect(list.map((s) => s.key)).toEqual([ '3:12', '3:20', '4:12' ]);
        expect(upcomingWorldBosses(3 * 1440 + 22 * 60, 2).map((s) => s.key)).toEqual([ '4:12', '4:20' ]);
    });

    it('pays each appearance once', () => {
        const state = createHuntState();
        const s = worldBossAt(noon)!;
        expect(claimWorldBoss(state, s)).toBe(true);
        expect(claimWorldBoss(state, s)).toBe(false);
        expect(state.worldBossKills).toEqual(1);
    });

    it('keeps only the last few claims', () => {
        const state = createHuntState();
        for (let d = 0; d < 20; d++) {
            claimWorldBoss(state, worldBossAt(d * 1440 + 12 * 60)!);
        }
        expect(state.bossesClaimed.length).toEqual(8);
        expect(state.worldBossKills).toEqual(20);
    });
});

describe('weekly bounty', () => {
    it('changes once a week', () => {
        expect(weekOf(0)).toEqual(0);
        expect(weekOf(7 * 1440 - 1)).toEqual(0);
        expect(weekOf(7 * 1440)).toEqual(1);
    });

    it('is in a region the hero can reach', () => {
        for (let week = 0; week < 20; week++) {
            const b = weeklyBounty(week, 1, ENEMIES);
            expect(REGIONS.find((r) => r.id === b.region)!.levels[0]).toBeLessThanOrEqual(4);
            expect(ENEMIES).toContain(b.enemy);
        }
    });

    it('pays more at higher levels', () => {
        expect(weeklyBounty(0, 30, ENEMIES).gold).toBeGreaterThan(weeklyBounty(0, 1, ENEMIES).gold);
    });
});

describe('rare elites', () => {
    it('gives every region one rare', () => {
        const rares = rareElites(ENEMIES);
        expect(rares.map((r) => r.region)).toEqual(REGIONS.map((r) => r.id));
    });

    it('names every rare differently', () => {
        expect(new Set(rareElites(ENEMIES).map((r) => r.name)).size).toEqual(REGIONS.length);
    });

    it('stays gone for six hours after a kill', () => {
        expect(rareRespawnIn(undefined, 500)).toEqual(0);
        expect(rareRespawnIn(100, 100)).toEqual(RARE_RESPAWN_MINUTES);
        expect(rareRespawnIn(100, 100 + RARE_RESPAWN_MINUTES)).toEqual(0);
    });

    it('pays double for the first kill', () => {
        expect(rareReward(10, true).gold).toEqual(rareReward(10, false).gold * 2);
    });
});

describe('WorldEvents hunts', () => {
    const makeGame = (clock: number) => {
        const addGold = vi.fn();
        const game = {
            story: { flags: [], clock },
            hero: { level: 5 },
            party: {},
            ext: { addGold, gainExperience: () => [ 'XP' ] },
            getEnemy: () => ({}),
            audio: { playSound: vi.fn() },
        } as unknown as DwGame;
        return { game, addGold };
    };

    it('meets the world boss in its region and pays once', () => {
        const clock = 2 * 1440 + 12 * 60 + 5;
        const boss = worldBossAt(clock)!;
        const { game, addGold } = makeGame(clock);
        const w = new WorldEvents(game);
        const enc = w.bountyEncounter(boss.region, () => 0);
        expect(enc?.options.flag).toEqual(worldBossFlag(boss));
        expect(enc?.message).toContain('WORLD BOSS');

        expect(w.onVictory(enc!.options, undefined)[0]).toContain('WORLD BOSS SLAIN');
        expect(addGold).toHaveBeenCalledTimes(1);
        expect(w.onVictory(enc!.options, undefined)).toEqual([]);
        // Once slain it no longer turns up this appearance.
        expect(w.bountyEncounter(boss.region, () => 0)?.options.flag).not.toEqual(worldBossFlag(boss));
    });

    it('sends a slain rare away until it respawns', () => {
        const { game } = makeGame(9 * 60);
        const w = new WorldEvents(game);
        // A region without the weekly target, so the roll finds the rare.
        const region = REGIONS.find((r) => r.id !== w.weekly().region)!.id;
        const enc = w.bountyEncounter(region, () => 0.03);
        expect(enc?.options.flag).toEqual(`rare:${region}`);
        expect(w.onVictory(enc!.options, undefined)[0]).toContain('first time');
        expect(w.rareRespawn(region)).toEqual(RARE_RESPAWN_MINUTES);
        expect(w.bountyEncounter(region, () => 0.03)?.options.flag).not.toEqual(`rare:${region}`);
    });
});
