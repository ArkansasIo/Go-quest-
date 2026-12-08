import { beforeAll, describe, expect, it } from 'vitest';
import worldJson from '../../../../public/res/world.json';
import enemiesJson from '../../../../public/res/enemies.json';
import {
    COLLECTION_TIERS, FIELD_BOSSES, MASTERY_MAX, advanceContracts, clockLabel, collectionMods, darkness, fieldBossFlag, fieldBossZone,
    generateContracts, isNight, masteryLevel, masteryMods, masteryXpFor, timeOfDay, weatherFor,
} from './features';
import { WorldData, ZONES, setWorldData } from '@/app/dw/systems/world';
import { SKILL_CORES, coreSlotsFor, fusionResult, rollCore } from '@/app/dw/systems/characters';
import { seededRng } from '@/app/dw/systems/rng';

const enemies = enemiesJson as unknown as Record<string, unknown>;

describe('weapon mastery', () => {
    it('levels from experience up to the cap', () => {
        expect(masteryLevel(0)).toBe(0);
        expect(masteryLevel(masteryXpFor(5))).toBe(5);
        expect(masteryLevel(masteryXpFor(5) - 1)).toBe(4);
        expect(masteryLevel(10_000_000)).toBe(MASTERY_MAX);
    });

    it('grants damage per level and perks every five', () => {
        expect(masteryMods(0)).toEqual({});
        expect(masteryMods(5).crit).toBe(2);
        expect(masteryMods(30).dmg).toBeGreaterThan(30);
    });
});

describe('day and night', () => {
    it('runs a 24-hour day', () => {
        expect(timeOfDay(8 * 60)).toMatchObject({ day: 1, hour: 8, phase: 'day' });
        expect(timeOfDay(22 * 60).phase).toBe('night');
        expect(timeOfDay(24 * 60 + 6 * 60)).toMatchObject({ day: 2, phase: 'dawn' });
        expect(isNight(2 * 60)).toBe(true);
        expect(clockLabel(8 * 60 + 5)).toBe('DAY 1 08:05');
    });

    it('is dark at night and bright by day', () => {
        expect(darkness(12 * 60)).toBe(0);
        expect(darkness(0)).toBeGreaterThan(0.5);
        expect(darkness(19 * 60)).toBeGreaterThan(0);
    });

    it('rolls the same weather for a biome and time', () => {
        expect(weatherFor('tundra', 1000)).toBe(weatherFor('tundra', 1000));
        expect([ 'snow', 'clear', 'blizzard' ]).toContain(weatherFor('tundra', 5000));
        expect(weatherFor('nowhere', 0)).toBe('clear');
    });

    it('gives frontier biomes their own deterministic weather', () => {
        for (const biome of [ 'lanternwood', 'siltsong', 'mirrorglass' ]) {
            const cycle = Array.from({ length: 32 }, (unused, i) => weatherFor(biome, i * 180));
            expect(new Set(cycle).size).toBeGreaterThan(1);
            expect(cycle).toEqual(Array.from({ length: 32 }, (unused, i) => weatherFor(biome, i * 180)));
        }
    });
});

describe('contracts', () => {
    beforeAll(() => {
        setWorldData(worldJson as unknown as WorldData);
    });

    it('offers three contracts a day and tracks them', () => {
        const list = generateContracts('2026-12-3', 5);
        expect(list.map((c) => c.kind)).toEqual([ 'slay', 'explore', 'guardian' ]);
        expect(generateContracts('2026-12-3', 5)).toEqual(list);
        const slay = list[0];
        for (let i = 0; i < slay.goal - 1; i++) {
            expect(advanceContracts(list, { kind: 'slay', target: slay.target })).toEqual([]);
        }
        expect(advanceContracts(list, { kind: 'slay', target: 'elsewhere' })).toEqual([]);
        expect(advanceContracts(list, { kind: 'slay', target: slay.target })).toEqual([ slay ]);
        expect(advanceContracts(list, { kind: 'guardian' })).toEqual([ list[2] ]);
        expect(ZONES[Number(list[1].target)]).toBeDefined();
    });
});

describe('collection and field bosses', () => {
    beforeAll(() => {
        setWorldData(worldJson as unknown as WorldData);
    });

    it('grows the collection bonus with kinds defeated', () => {
        expect(collectionMods(0)).toEqual({});
        expect(collectionMods(COLLECTION_TIERS[1].count).dmg).toBe(3);
    });

    it('has a field boss for every kingdom, placed in its region', () => {
        expect(FIELD_BOSSES).toHaveLength(6);
        expect(FIELD_BOSSES.filter((b) => !enemies[b.base])).toEqual([]);
        for (const boss of FIELD_BOSSES) {
            expect(fieldBossZone(boss)?.country).toBe(boss.region);
        }
        expect(fieldBossFlag(FIELD_BOSSES[0], 0)).not.toBe(fieldBossFlag(FIELD_BOSSES[0], 24 * 60));
    });
});

describe('skill cores', () => {
    it('has 60 cores in 12 schools and 5 tiers, with fusion and 5 slots', () => {
        expect(SKILL_CORES).toHaveLength(60);
        expect(new Set(SKILL_CORES.map((c) => c.school)).size).toBe(12);
        expect(fusionResult('core_dawn_1')?.id).toBe('core_dawn_2');
        expect(fusionResult('core_dawn_5')).toBeUndefined();
        expect([ 1, 10, 20, 30, 45 ].map(coreSlotsFor)).toEqual([ 1, 2, 3, 4, 5 ]);
        expect(rollCore(seededRng(1), 700).tier).toBeLessThanOrEqual(5);
    });
});
