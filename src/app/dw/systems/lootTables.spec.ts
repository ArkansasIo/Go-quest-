import { describe, expect, it } from 'vitest';
import equipmentJson from '../../../../public/res/equipment.json';
import { EquipmentTables, GEAR_SLOTS, SLOT_TABLE, findGear } from '../aelmoor/gearSystem';
import { RARITY_BASE_WEIGHTS } from '../aelmoor/rarity';
import { getItemByName } from '../Item';
import {
    LOOT_SOURCES, LOOT_TABLES, LootDrop, LootSourceId, baseGold, instanceKindForMap, lootSourceFor, rollLootTable,
} from './lootTables';
import { seededRng } from './rng';
import { GEM_FAMILIES, RUNE_FAMILIES, parseSocketable } from './sockets';

const eq = equipmentJson as unknown as EquipmentTables;

const rollMany = (source: LootSourceId, times: number, level = 20, partySize = 1): LootDrop[][] => {
    const rng = seededRng(1234);
    return Array.from({ length: times }, () => rollLootTable(source, { rng, level, eq, partySize }));
};

const count = (runs: LootDrop[][], kind: LootDrop['kind']) => runs.reduce((n, drops) => n + drops.filter((d) => d.kind === kind).length, 0);

describe('loot tables data', () => {
    it('has a table for every source', () => {
        expect(Object.keys(LOOT_TABLES.sources).sort()).toEqual([ ...LOOT_SOURCES ].sort());
        for (const id of LOOT_SOURCES) {
            const t = LOOT_TABLES.sources[id];
            expect(t.table.length).toBeGreaterThan(0);
            expect(t.table.every((e) => e.weight > 0)).toBe(true);
            expect(t.gold[0]).toBeLessThanOrEqual(t.gold[1]);
        }
    });

    it('matches the game\'s rarity weights and gear tables, which the server rolls from', () => {
        expect(LOOT_TABLES.rarityWeights).toEqual(RARITY_BASE_WEIGHTS);
        expect(LOOT_TABLES.gearTables).toEqual(GEAR_SLOTS.map((slot) => SLOT_TABLE[slot]));
    });

    it('lists the same gem and rune families as the forge', () => {
        expect(LOOT_TABLES.gemFamilies).toEqual(GEM_FAMILIES.map((f) => f.id));
        expect(LOOT_TABLES.runeFamilies).toEqual(RUNE_FAMILIES.map((f) => f.id));
    });

    it('only drops consumables that exist', () => {
        const items = Object.values(LOOT_TABLES.itemPools).flatMap((p) => p.items);
        expect(items.filter((name) => !getItemByName(name))).toEqual([]);
    });
});

describe('rolling loot', () => {
    it('drops only real gear, items and socketables', () => {
        const isValid = (d: LootDrop): boolean => {
            switch (d.kind) {
                case 'gear': return !!findGear(eq, d.key) && d.rarity >= 1;
                case 'item': return !!getItemByName(d.name);
                case 'gem': case 'rune': return parseSocketable(d.id)?.kind === d.kind;
                case 'gold': return d.amount > 0;
            }
        };
        const invalid = LOOT_SOURCES.flatMap((id) => rollMany(id, 50).flat().filter((d) => !isValid(d)));
        expect(invalid).toEqual([]);
    });

    it('always gives bosses their guaranteed drops', () => {
        for (const drops of rollMany('raidFinal', 30)) {
            expect(drops.filter((d) => d.kind === 'gear').length).toBeGreaterThanOrEqual(2);
            expect(drops.filter((d) => d.kind === 'gold')).toHaveLength(1);
            expect(drops.some((d) => d.kind === 'rune')).toBe(true);
        }
        for (const drops of rollMany('archBoss', 30)) {
            expect(drops.filter((d) => d.kind === 'gear').length).toBeGreaterThanOrEqual(2);
            expect(drops.some((d) => d.kind === 'gem')).toBe(true);
        }
    });

    it('makes trash drop rarely and raid bosses drop richly', () => {
        const trash = rollMany('dungeonMob', 400);
        expect(trash.filter((d) => d.length === 0).length).toBeGreaterThan(200);
        const raid = rollMany('raidBoss', 100);
        const dungeon = rollMany('dungeonBoss', 100);
        expect(count(raid, 'gear')).toBeGreaterThan(count(dungeon, 'gear'));
    });

    it('rolls rarer gear from raid finals than from dungeon trash gear', () => {
        const avg = (runs: LootDrop[][]) => {
            const gear = runs.flat().filter((d): d is Extract<LootDrop, { kind: 'gear' }> => d.kind === 'gear');
            return gear.reduce((s, g) => s + g.rarity, 0) / gear.length;
        };
        expect(avg(rollMany('raidFinal', 100))).toBeGreaterThan(avg(rollMany('dungeonBoss', 100)));
    });

    it('gives bigger raid groups extra rolls', () => {
        const solo = rollMany('raidBoss', 100, 20, 1).flat().length;
        const twenty = rollMany('raidBoss', 100, 20, 20).flat().length;
        expect(twenty).toBeGreaterThan(solo);
    });

    it('honours a minimum number of gear drops and can skip gems and runes', () => {
        const rng = seededRng(7);
        for (let i = 0; i < 20; i++) {
            const drops = rollLootTable('worldBoss', { rng, level: 12, eq, minGear: 3, skipSocketables: true });
            expect(drops.filter((d) => d.kind === 'gear').length).toBeGreaterThanOrEqual(3);
            expect(drops.some((d) => d.kind === 'gem' || d.kind === 'rune')).toBe(false);
        }
    });

    it('is repeatable from the same seed', () => {
        const a = rollLootTable('raidFinal', { rng: seededRng(99), level: 25, eq });
        const b = rollLootTable('raidFinal', { rng: seededRng(99), level: 25, eq });
        expect(a).toEqual(b);
    });

    it('scales gold with level', () => {
        expect(baseGold(30)).toBeGreaterThan(baseGold(5));
        expect(baseGold(400)).toBe(baseGold(30));
    });
});

describe('choosing a loot source', () => {
    it('knows dungeon and raid maps', () => {
        expect(instanceKindForMap('gate_raid_3_f2')).toBe('raid');
        expect(instanceKindForMap('zoneactivity_emberwaste_raid')).toBe('raid');
        expect(instanceKindForMap('gate_dungeon_0_f1')).toBe('dungeon');
        expect(instanceKindForMap('zoneactivity_hollowmere_dungeon')).toBe('dungeon');
        expect(instanceKindForMap('greypeakDungeon2')).toBe('dungeon');
        expect(instanceKindForMap('overworld')).toBeUndefined();
        expect(instanceKindForMap('brecconary')).toBeUndefined();
    });

    it('picks the table for each kind of fight', () => {
        expect(lootSourceFor({ archBoss: 'tundra' })).toBe('archBoss');
        expect(lootSourceFor({ zoneBoss: 'z1' })).toBe('worldBoss');
        expect(lootSourceFor({ raid: true, raidFinal: true, flag: 'inst:raid_0' })).toBe('raidFinal');
        expect(lootSourceFor({ raid: true, zoneEncounterId: 'zone:x:raid:wing-1', name: 'Vanguard' })).toBe('raidBoss');
        expect(lootSourceFor({ raid: true, bossName: 'Champion I', flag: 'inst:raid_0:f1:c0' })).toBe('elite');
        expect(lootSourceFor({ flag: 'zoneTrash:zone:x:raid:123:0', raid: true })).toBe('elite');
        expect(lootSourceFor({ flag: 'dungeon:greypeakDungeon1:champion' })).toBe('elite');
        expect(lootSourceFor({ pageId: 3, flag: 'boss:Khalvorn' })).toBe('dungeonBoss');
        expect(lootSourceFor({ flag: 'inst:dungeon_4' })).toBe('dungeonBoss');
        expect(lootSourceFor({ zoneEncounterId: 'zone:x:dungeon:final' })).toBe('dungeonBoss');
    });

    it('uses catalogue boss categories and menu runs', () => {
        expect(lootSourceFor({ bossId: 'b', instance: true }, { bossCategory: 'raid' })).toBe('raidFinal');
        expect(lootSourceFor({ bossId: 'b' }, { bossCategory: 'arc' })).toBe('archBoss');
        expect(lootSourceFor({ instance: true }, { runKind: 'raid' })).toBe('raidMob');
        expect(lootSourceFor({ instance: true }, { runKind: 'dungeon' })).toBe('dungeonMob');
    });

    it('gives trash loot only inside dungeons and raids', () => {
        expect(lootSourceFor({}, { mapName: 'gate_raid_2_f1' })).toBe('raidMob');
        expect(lootSourceFor({}, { mapName: 'thornwoodDungeon1' })).toBe('dungeonMob');
        expect(lootSourceFor({}, { mapName: 'overworld' })).toBeUndefined();
        expect(lootSourceFor({ arena: 'rival' }, { mapName: 'gate_raid_2_f1' })).toBeUndefined();
    });

    it('still rewards guardians that promise gear', () => {
        expect(lootSourceFor({ towerFloor: 10, loot: { level: 12 } }, { mapName: 'tower10' })).toBe('elite');
    });
});
