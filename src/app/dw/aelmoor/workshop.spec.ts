import { beforeAll, describe, expect, it } from 'vitest';
import worldJson from '../../../../public/res/world.json';
import enemiesJson from '../../../../public/res/enemies.json';
import {
    CRAFT_RECIPES, GATHERING_PROFESSIONS, MAX_PRIMARY, PRIMARY_PROFESSIONS, attemptCraft, canLearnPrimary, craftRecipesFor, gearTierForSlot,
    materialName, materialSlotForLevel, slotForGearTier,
} from './crafting';
import {
    MAX_MASTERWORK, TEMPER_CHARGES, affixMax, createItemForge, itemForgeMods, masterwork, masterworkCost, masterworkMultiplier, salvageYield,
    temper,
} from './forge';
import { BOONS, boonSlotsFor, boonstoneId, fuseBoonstones, slotBoonstone, slottedBoonMods } from './boonstones';
import {
    GREATER_RIFT_STEPS, MAX_GREATER_TIER, addRiftProgress, createRift, greaterRiftLevel, isSeasonalKeystoneRun, keystoneUpgrade, parseRiftMap, riftParagon, riftReward,
} from './rifts';
import {
    ARCH_BOSSES, archBossAwake, archBossZone, bossBaseStats, bossFightLevel, riftOnlyBiomes, zoneBossFirstFlag, zoneBosses,
} from './worldBosses';
import { seededRng } from '@/app/dw/systems/rng';
import { createProfessionState } from '@/app/dw/systems/professions';
import { LEGACY_ZONE_COUNT, RIFT_BIOMES, WorldData, ZONES, setWorldData } from '@/app/dw/systems/world';

describe('professions', () => {
    it('has eight primary and three gathering professions', () => {
        expect(PRIMARY_PROFESSIONS).toHaveLength(8);
        expect(GATHERING_PROFESSIONS.map((p) => p.name)).toEqual([ 'MINING', 'HERBALISM', 'SKINNING' ]);
        PRIMARY_PROFESSIONS.forEach((p) => {
            expect(craftRecipesFor(p.id).length).toBeGreaterThan(0);
        });
        expect(new Set(CRAFT_RECIPES.map((r) => r.id)).size).toBe(CRAFT_RECIPES.length);
    });

    it('limits primary professions to two', () => {
        expect(canLearnPrimary([], 'alchemy').ok).toBe(true);
        expect(canLearnPrimary([ 'alchemy' ], 'alchemy').ok).toBe(false);
        expect(canLearnPrimary([ 'alchemy', 'tailoring' ], 'enchanting').ok).toBe(false);
        expect(MAX_PRIMARY).toBe(2);
    });

    it('crafts when skill and materials allow', () => {
        const recipe = craftRecipesFor('weaponsmithing')[0];
        const state = createProfessionState();
        state.skill = 1;
        const bag: Record<string, number> = {};
        expect(attemptCraft(seededRng(1), recipe, state, bag).ok).toBe(false);
        recipe.materials.forEach((m) => {
            bag[m.id] = m.count;
        });
        const result = attemptCraft(seededRng(1), recipe, state, bag);
        expect(result.ok).toBe(true);
        expect(result.count).toBe(1);
        expect(recipe.materials.every((m) => bag[m.id] === 0)).toBe(true);
        const high = craftRecipesFor('weaponsmithing').find((r) => r.slot === 9)!;
        expect(attemptCraft(seededRng(1), high, state, {}).reason).toMatch(/skill/);
    });

    it('maps material slots to gear tiers and back', () => {
        expect(gearTierForSlot(0)).toBe(1);
        expect(gearTierForSlot(9)).toBe(12);
        expect(slotForGearTier(12)).toBe(9);
        expect(materialSlotForLevel(1)).toBe(0);
        expect(materialSlotForLevel(720)).toBe(9);
        expect(materialName('riftshard')).toBe('Rift Shard');
    });
});

describe('forge', () => {
    it('tempers with limited tries', () => {
        const item = createItemForge('weapon');
        expect(item.tempers).toHaveLength(2);
        expect(createItemForge('helm').tempers).toHaveLength(1);
        expect(temper(seededRng(2), item, 0, 'bulwark', 1, 'weapon').ok).toBe(false);
        for (let i = 0; i < TEMPER_CHARGES; i++) {
            expect(temper(seededRng(i), item, 0, 'brutality', 10, 'weapon').ok).toBe(true);
        }
        expect(temper(seededRng(9), item, 1, 'precision', 10, 'weapon').ok).toBe(false);
        expect(item.tempers[0]!.value).toBeLessThanOrEqual(affixMax({ id: 'x', name: 'X', category: 'weapon', stat: 'dmg', base: 3 }, 10));
    });

    it('masterworks to twelve with rising costs and stronger affixes', () => {
        const item = createItemForge('weapon');
        item.tempers[0] = { id: 'brutality', value: 10 };
        for (let i = 0; i < MAX_MASTERWORK; i++) {
            expect(masterwork(item).ok).toBe(true);
        }
        expect(masterwork(item).ok).toBe(false);
        expect(masterworkMultiplier(12)).toBeCloseTo(2.35);
        expect(masterworkCost(0).materials.map((m) => m.id)).toEqual([ 'riftshard' ]);
        expect(masterworkCost(8).materials.map((m) => m.id)).toEqual([ 'riftshard', 'starsteel', 'archember' ]);
        const mods = itemForgeMods(item, { power: 100 }, 'weapon');
        expect(mods.dmg).toBe(24);
        expect(mods.hit).toBe(60);
    });

    it('salvages by armour class', () => {
        const out = salvageYield({ tier: 12, armorClass: 'cloth' }, 'armor', seededRng(3));
        expect(out[0].id).toBe('fiber_9');
    });
});

describe('boonstones', () => {
    it('opens slots by level and fuses three of a kind', () => {
        expect(BOONS).toHaveLength(12);
        expect(boonSlotsFor(1)).toBe(0);
        expect(boonSlotsFor(720)).toBe(3);
        const bag = [ boonstoneId('ember', 1), boonstoneId('ember', 1), boonstoneId('ember', 1) ];
        expect(fuseBoonstones(bag, 'ember:1').created).toBe('ember:2');
        expect(bag).toEqual([ 'ember:2' ]);
        const slots: (string | null)[] = [ null, null, null ];
        expect(slotBoonstone(bag, slots, 0, 'ember:2', 10).ok).toBe(false);
        expect(slotBoonstone(bag, slots, 0, 'ember:2', 30).ok).toBe(true);
        expect(slottedBoonMods(slots, 30)).toEqual({ dmg: 8 });
    });
});

describe('rifts', () => {
    it('counts only completed greater rifts for seasonal keystone progress', () => {
        const normal = createRift('normal', 40, 0, 7);
        const greater = createRift('greater', 40, 1, 7);
        expect(isSeasonalKeystoneRun(normal)).toBe(false);
        expect(isSeasonalKeystoneRun(greater)).toBe(false);
        greater.guardianDefeated = true;
        expect(isSeasonalKeystoneRun(greater)).toBe(true);
    });

    it('scales greater rift tiers to level 720', () => {
        expect(greaterRiftLevel(1)).toBe(15);
        expect(greaterRiftLevel(142)).toBe(720);
        expect(greaterRiftLevel(MAX_GREATER_TIER)).toBe(720);
        const top = createRift('greater', 720, MAX_GREATER_TIER, 1);
        expect(riftParagon(top)).toBeGreaterThan(12.5);
        expect(top.stepsLeft).toBe(GREATER_RIFT_STEPS);
    });

    it('fills progress and rewards time left', () => {
        const run = createRift('normal', 40, 0, 7);
        expect(run.level).toBe(40);
        let ready = false;
        for (let i = 0; i < 20 && !ready; i++) {
            ready = addRiftProgress(run, 10);
        }
        expect(ready).toBe(true);
        expect(riftReward(run).keystones).toBe(1);
        expect(keystoneUpgrade(600, 700)).toBe(3);
        expect(keystoneUpgrade(200, 700)).toBe(2);
        expect(keystoneUpgrade(10, 700)).toBe(1);
        expect(keystoneUpgrade(0, 700)).toBe(0);
        expect(parseRiftMap('rift2')).toBe(2);
        expect(parseRiftMap('rift9')).toBeUndefined();
    });
});

describe('world bosses', () => {
    beforeAll(() => {
        setWorldData(worldJson as unknown as WorldData);
    });

    it('gives each zone a boss', () => {
        const bosses = zoneBosses();
        expect(bosses).toHaveLength(ZONES.length);
        expect(bosses).toHaveLength(102);
        expect(new Set(bosses.map((b) => b.id)).size).toBe(102);
    });

    it('has an arch-boss per biome, in the overworld or the rifts', () => {
        expect(ARCH_BOSSES).toHaveLength(17);
        const enemies: Record<string, unknown> = enemiesJson;
        expect(ARCH_BOSSES.filter((boss) => !enemies[boss.base])).toEqual([]);
        const riftOnly = riftOnlyBiomes();
        ARCH_BOSSES.forEach((a) => {
            expect(!!archBossZone(a.biome) || riftOnly.includes(a.biome)).toBe(true);
        });
        expect(riftOnly.sort()).toEqual([ 'badlands', 'coast', 'crystal' ]);
    });

    it('keeps new frontier biomes out of legacy rift selection and gives them themed bosses', () => {
        for (const [ index, biome, base ] of [
            [ 90, 'lanternwood', 'Druin' ], [ 91, 'siltsong', 'BogOoze' ], [ 100, 'mirrorglass', 'MirrorKnight' ],
        ] as const) {
            expect(ZONES[index].biome).toBe(biome);
            expect(RIFT_BIOMES.some((b) => b.id === biome)).toBe(false);
            expect(zoneBosses().find((boss) => boss.zone.index === index)?.base).toBe(base);
        }
    });

    it('wakes an arch-boss when its biome is cleared', () => {
        const biome = 'swamp';
        const flags = zoneBosses().filter((b) => b.zone.index < LEGACY_ZONE_COUNT && b.zone.biome === biome).map((b) => zoneBossFirstFlag(b.id));
        expect(archBossAwake(flags.slice(1), biome)).toBe(false);
        expect(archBossAwake(flags, biome)).toBe(true);
        expect(bossFightLevel(20, 300, false)).toBe(20);
        expect(bossFightLevel(20, 300, true)).toBe(300);
        expect(bossBaseStats(6).str).toBeLessThan(bossBaseStats(30).str);
        expect(bossBaseStats(500)).toEqual(bossBaseStats(30));
    });

    it('wakes each frontier arch-boss when its zone boss has fallen', () => {
        for (const [ index, biome ] of [ [ 90, 'lanternwood' ], [ 91, 'siltsong' ], [ 100, 'mirrorglass' ] ] as const) {
            expect(archBossZone(biome)?.index).toBe(index);
            expect(archBossAwake([], biome)).toBe(false);
            expect(archBossAwake([ zoneBossFirstFlag(`zb${index}`) ], biome)).toBe(true);
        }
    });
});
