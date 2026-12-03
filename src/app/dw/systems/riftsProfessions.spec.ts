import { describe, expect, it } from 'vitest';
import {
    activateBoonstone, advanceRiftWave, completeRift, createRift, createWorldBosses,
    craftItem, masterworkGear, PROFESSIONS, temperGear,
} from './riftsProfessions';

const world = {
    worldId: 'aelmoor',
    zoneId: 'ashen-wood',
    biome: 'forest' as const,
    recommendedLevel: 40,
    worldTier: 3,
};

describe('rifts and biome encounters', () => {
    it('builds biome-specific rifts with escalating waves and modifiers', () => {
        const rift = createRift(world, 6);
        expect(rift.waves).toBe(9);
        expect(rift.modifiers).toContain('Elite Affixes');
        expect(rift.boonstoneId).toBe('forest');
    });

    it('creates zone, world and arc bosses for a world zone', () => {
        const bosses = createWorldBosses(world);
        expect(bosses.map((boss) => boss.role)).toEqual([ 'zone', 'world', 'arc' ]);
        expect(bosses[2].phases).toBe(4);
    });

    it('requires the guardian defeat before a rift can be claimed', () => {
        const run = {
            riftId: 'test-rift', tier: 1 as const, wave: 4, deaths: 0,
            startedAt: 1000, completed: false, bossDefeated: false, participantIds: [ 'player-1' ],
        };
        expect(() => completeRift(run, 2000)).toThrow();
        const bossReady = advanceRiftWave(run);
        expect(bossReady.bossDefeated).toBe(true);
        expect(completeRift(bossReady, 2000).completed).toBe(true);
    });
});

describe('boonstones', () => {
    it('grants biome blessing and enforces daily use limits', () => {
        const result = activateBoonstone({ playerId: 'p1', biome: 'forest', usesToday: 0, now: 1000 });
        expect(result.expiresAt).toBe(1000 + 1800 * 1000);
        expect(result.effects.xpPct).toBe(8);
        expect(() => activateBoonstone({ playerId: 'p1', biome: 'forest', usesToday: 3, now: 1000 })).toThrow();
    });
});

describe('professions and gear upgrades', () => {
    it('defines exactly eight primary and three gathering professions', () => {
        expect(Object.values(PROFESSIONS).filter((p) => p.category === 'primary')).toHaveLength(8);
        expect(Object.values(PROFESSIONS).filter((p) => p.category === 'gathering')).toHaveLength(3);
    });

    it('crafts only when profession, skill and material costs are met', () => {
        const recipe = {
            id: 'test-blade', name: 'Test Blade', profession: 'blacksmithing' as const,
            skillRequired: 1, materials: [ { material: 'iron-ore', quantity: 3 } ],
            output: 'test-blade', outputQuantity: 1,
        };
        const result = craftItem(recipe, { profession: 'blacksmithing', skill: 10, maxSkill: 720 }, { ['iron-ore']: 3 });
        expect(result['iron-ore']).toBe(0);
        expect(result['test-blade']).toBe(1);
        expect(() => craftItem(recipe, { profession: 'alchemy', skill: 10, maxSkill: 720 }, { ['iron-ore']: 3 })).toThrow();
    });

    it('tempers to rank 12 and gates masterworking on temper rank', () => {
        const gear = { itemId: 'blade-1', itemLevel: 50, temper: 0, masterwork: 0, durability: 100 };
        expect(() => masterworkGear(gear, { ['masterwork-core']: 2, gold: 10000 })).toThrow();
        const tempered = temperGear(gear, { ['tempering-stone']: 3, gold: 100 });
        expect(tempered.gear.temper).toBe(1);
        expect(tempered.materials['tempering-stone']).toBe(0);
    });
});
