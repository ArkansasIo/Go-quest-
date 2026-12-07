import { existsSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { seededRng } from '../systems/rng';
import { spellsForLevel, spellsLearned } from '../Spell';
import { getNpcSpriteRow, getNpcType } from '../NpcType';
import worldJson from '../../../../public/res/world.json';
import overworldJson from '../../../../public/res/maps/overworld.json';
import equipmentJson from '../../../../public/res/equipment.json';
import enemiesJson from '../../../../public/res/enemies.json';
import territoriesJson from '../../../../public/res/enemyTerritories.json';
import { ZONE_INSTANCES, startZoneActivity, zoneActivityMapName } from '../systems/zoneInstances';
import { GATES, GATE_COUNTS, TOWER_FLOORS, parseGateMap, parseTowerMap, towerMapName } from './gates';
import { MAP_PAD, allGeneratedMapNames, buildGeneratedMap, exitPointFor, isGeneratedMap } from './maps';
import { carveFloor, DUNGEON_THEMES } from './procgen';
import {
    EquipmentTables, SCREEN_SLOTS, WEAPON_CLASS_LIST, equippedMods, findGear, rollLoot, setBonuses, shopStock,
} from './gearSystem';
import { CODEX_PAGES, addPage, createStoryState, duskmoorOpen, migrateStoryState, nextObjective, roman, workshopOf } from './story';
import { createRift } from './rifts';
import { DUNGEONS, TOWNS } from './regions';

import {
    FRONTIER_ENCOUNTERS, KINGDOMS, REGIONS, SITES, WorldData, ZONES, biomeForLocation, describeLocation, getBiome, landmarkForMap, setWorldData, siteForMap,
} from '@/app/dw/systems/world';
import { DwGame } from '@/app/dw/DwGame';

const world = worldJson as unknown as WorldData & { regions: { id: string }[] };
const equipment = equipmentJson as unknown as EquipmentTables;
const OVERWORLD_MAP = 'overworld.json';
const enemies = enemiesJson as unknown as Record<string, unknown>;
const territories = territoriesJson;

/** Just enough of DwGame for the map registry. */
const fakeGame = (): DwGame => {
    const assets: Record<string, unknown> = { equipment, enemyTerritories: territories };
    return { assets: { get: (k: string) => assets[k] }, maps: {}, story: createStoryState() } as unknown as DwGame;
};

interface Layer {
    name: string;
    data?: number[];
    objects?: { type: string; name: string; x: number; y: number; width: number; height: number;
        properties?: { name: string; value: unknown }[] }[];
}

const layersOf = (data: unknown) => (data as { width: number; height: number; layers: Layer[] });

/** Tiles reachable on foot from a start tile. */
const reachable = (data: unknown, start: { row: number; col: number }): Set<string> => {
    const m = layersOf(data);
    const coll = m.layers.find((l) => l.name === 'collisionLayer')!.data!;
    const seen = new Set<string>([ `${start.row},${start.col}` ]);
    const queue = [ start ];
    while (queue.length) {
        const cur = queue.shift()!;
        for (const [ dr, dc ] of [ [ 1, 0 ], [ -1, 0 ], [ 0, 1 ], [ 0, -1 ] ]) {
            const r = cur.row + dr;
            const c = cur.col + dc;
            if (r < 0 || c < 0 || r >= m.height || c >= m.width || seen.has(`${r},${c}`) || coll[r * m.width + c] !== 0) {
                continue;
            }
            seen.add(`${r},${c}`);
            queue.push({ row: r, col: c });
        }
    }
    return seen;
};

describe('Aelmoor world data', () => {
    beforeAll(() => {
        setWorldData(world);
    });

    it('has the same 12 regions in the game and the generated world', () => {
        expect(world.regions.map((r) => r.id)).toEqual(REGIONS.map((r) => r.id));
    });

    it('returns players beside each zone entrance without landing on another warp', () => {
        const map = overworldJson as unknown as { width: number; height: number; layers: { name: string; data?: number[]; objects?: { x: number; y: number; width: number; height: number; type: string }[] }[] };
        const collision = map.layers.find((layer) => layer.name === 'collisionLayer')!.data!;
        const warps = map.layers.find((layer) => layer.name === 'warpLayer')!.objects!;
        const game = Object.assign(fakeGame(), {
            maps: {
                [OVERWORLD_MAP]: {
                    getLayerIfExists: (name: string) => name === 'collisionLayer'
                        ? { getData: (row: number, col: number) => collision[row * map.width + col] }
                        : name === 'warpLayer'
                            ? { getObjectIntersecting: (x: number, y: number) => warps.find((warp) =>
                                x < warp.x + warp.width && x + 16 > warp.x && y < warp.y + warp.height && y + 16 > warp.y) }
                            : undefined,
                },
            },
        }) as unknown as DwGame;

        for (const zone of ZONE_INSTANCES) {
            for (const activity of [ zone.dungeon, zone.raid ]) {
                const exit = exitPointFor(game, zoneActivityMapName(activity.id));
                expect(collision[exit.row * map.width + exit.col]).toBe(0);
                expect(warps.some((warp) => exit.col * 16 < warp.x + warp.width && exit.col * 16 + 16 > warp.x &&
                    exit.row * 16 < warp.y + warp.height && exit.row * 16 + 16 > warp.y)).toBe(false);
            }
        }
    });

    it('maps every zone dungeon and raid encounter to a shipped enemy asset', () => {
        const missing = ZONE_INSTANCES.flatMap((zone) => [ ...zone.dungeon.encounters, ...zone.raid.encounters ])
            .filter((encounter) => !enemies[encounter.enemy]).map((encounter) => encounter.enemy);
        expect(missing).toEqual([]);
    });

    it('builds explorable multi-room maps for every zone dungeon and raid', () => {
        const activities = ZONE_INSTANCES.flatMap((zone) => [ zone.dungeon, zone.raid ]);
        for (const activity of activities) {
            const mapName = zoneActivityMapName(activity.id);
            expect(isGeneratedMap(mapName)).toBe(true);
            const generated = buildGeneratedMap(fakeGame(), mapName);
            expect(generated).toBeDefined();
            expect(generated?.talks.zone_boss_0).toBeDefined();
            expect(generated?.talks[`zone_boss_${activity.encounters.length - 1}`]).toBeDefined();
            expect(generated?.npcConditions.zone_boss_0).toBeDefined();
            expect(generated?.data.width).toBeGreaterThan(MAP_PAD * 2);
            expect(generated?.data.height).toBeGreaterThan(MAP_PAD * 2);
        }
    });

    it('stores the selected party size on a zone activity run', () => {
        const zone = ZONE_INSTANCES[0];
        expect(startZoneActivity(zone.dungeon.id, 1, 123).partySize).toBe(1);
        expect(startZoneActivity(zone.raid.id, 12, 123).partySize).toBe(12);
    });

    it('gates wing guardians in sequence and removes cleared patrols for the active run', () => {
        for (const zone of ZONE_INSTANCES) {
            for (const activity of [ zone.dungeon, zone.raid ]) {
                let encounterIndex = 0;
                const game = Object.assign(fakeGame(), {
                    zoneInstancePartySize: activity.kind === 'raid' ? 12 : 1,
                    zoneInstanceStartedAt: 123,
                    currentZoneEncounter: () => activity.encounters[encounterIndex],
                }) as DwGame;
                const generated = buildGeneratedMap(game, zoneActivityMapName(activity.id))!;
                const conditions = generated.npcConditions;

                expect(conditions.zone_boss_0?.(game)).toBe(true);
                expect(conditions.zone_boss_1?.(game)).toBe(false);
                expect(conditions.zone_patrol_0?.(game)).toBe(false);

                encounterIndex = 1;
                expect(conditions.zone_boss_0?.(game)).toBe(false);
                expect(conditions.zone_boss_1?.(game)).toBe(true);
                expect(conditions.zone_patrol_0?.(game)).toBe(true);

                game.story.flags.push(`zoneTrash:${activity.id}:123:0`);
                expect(conditions.zone_patrol_0?.(game)).toBe(false);
            }
        }
    });

    it('has a landmark entrance for every town and region dungeon', () => {
        expect(TOWNS.filter((t) => !landmarkForMap(t.map)).map((t) => t.map)).toEqual([]);
        expect(DUNGEONS.filter((d) => !landmarkForMap(`${d.prefix}1`)).map((d) => d.prefix)).toEqual([]);
        expect(landmarkForMap('gatehall')).toBeDefined();
        expect(landmarkForMap('tower1')).toBeDefined();
        expect(world.landmarks.filter((l) => l.kind === 'shrine')).toHaveLength(12);
    });

    it('describes overworld spots by region and biome', () => {
        const loc = describeLocation('overworld', 1, 33);
        expect(loc.region?.id).toBe('hollowmere');
        expect(loc.biome?.id).toBe('swamp');
        expect(loc.label).toBe('HOLLOWMERE - SWAMP');
        expect(describeLocation('overworld', -1, 48).id).toBe('sea');
    });

    it('only uses enemies that exist in its encounter groups', () => {
        expect(territories).toHaveLength(REGIONS.length * 2);
        expect(territories.flat().filter((name) => !enemies[name])).toEqual([]);
        expect(CODEX_PAGES.filter((p) => !enemies[p.boss]).map((p) => p.boss)).toEqual([]);
        expect(enemies.DuskKingUnbound).toBeDefined();
    });
});

describe('generated maps', () => {
    beforeAll(() => {
        setWorldData(world);
    });

    it('knows every generated map name', () => {
        const names = allGeneratedMapNames();
        expect(names).toContain('gatehall');
        expect(names).toContain(towerMapName(100));
        expect(names.every(isGeneratedMap)).toBe(true);
        expect(isGeneratedMap('brecconary')).toBe(false);
        expect(isGeneratedMap('erdricksCave1')).toBe(false);
    });

    it('builds the same map from the same name', () => {
        const a = buildGeneratedMap(fakeGame(), 'emberwasteDungeon2')!;
        const b = buildGeneratedMap(fakeGame(), 'emberwasteDungeon2')!;
        expect(JSON.stringify(a.data)).toEqual(JSON.stringify(b.data));
    });

    const sample = [
        ...TOWNS.map((t) => t.map), 'gatehall',
        ...DUNGEONS.filter((d) => d.prefix !== 'erdricksCave').flatMap((d) => Array.from({ length: d.floors }, (u, i) => `${d.prefix}${i + 1}`)),
        'gate_dungeon_0_f1', 'gate_dungeon_29_f4', 'gate_raid_5_f1', 'gate_raid_29_f5', 'gate_trial_0_f1', 'gate_trial_17_f1',
        'tower1', 'tower2', 'tower10', 'tower55', 'tower99', 'tower100',
    ];

    it.each(sample)('%s: every exit, stair, chest and person can be reached from the entrance', (name) => {
        const gen = buildGeneratedMap(fakeGame(), name);
        expect(gen).toBeDefined();
        const m = layersOf(gen!.data);
        const reach = reachable(gen!.data, gen!.entry);
        const near = (row: number, col: number) => [ [ 0, 0 ], [ 1, 0 ], [ -1, 0 ], [ 0, 1 ], [ 0, -1 ] ]
            .some(([ dr, dc ]) => reach.has(`${row + dr},${col + dc}`));
        const unreachable: string[] = [];
        for (const layer of m.layers) {
            for (const o of layer.objects ?? []) {
                const row = o.y / 16;
                const col = o.x / 16;
                // shopkeepers stand behind counters: reachable across them
                if (o.type !== 'talkAcross' && !(near(row, col) || near(row + 2, col) || near(row - 2, col))) {
                    unreachable.push(`${o.type} ${o.name} at ${row},${col}`);
                }
            }
        }
        expect(unreachable).toEqual([]);
    });

    it('links dungeon floors stair to stair', () => {
        const f1 = buildGeneratedMap(fakeGame(), 'greypeakDungeon1')!;
        const f2 = buildGeneratedMap(fakeGame(), 'greypeakDungeon2')!;
        const down = layersOf(f1.data).layers.find((l) => l.name === 'warpLayer')!.objects!.find((o) => o.name === 'down')!;
        const prop = (name: string) => Number(down.properties!.find((p) => p.name === name)!.value);
        expect(prop('row')).toBe(f2.entry.row);
        expect(prop('col')).toBe(f2.entry.col);
        expect(f2.entry.row).toBeGreaterThanOrEqual(MAP_PAD);
    });

    it('builds reachable frontier rift floors with their biome backdrops', () => {
        for (const biome of [ 'lanternwood', 'siltsong', 'mirrorglass' ]) {
            const game = fakeGame();
            workshopOf(game.story).rift = createRift('normal', 40, 0, 123, biome);
            for (let floor = 1; floor <= 3; floor++) {
                const generated = buildGeneratedMap(game, `rift${floor}`)!;
                const data = generated.data as unknown as { properties: { name: string; value: unknown }[] };
                expect(data.properties.find((property) => property.name === 'battleBg')?.value).toBe(biome);
                const reach = reachable(generated.data, generated.entry);
                const warps = layersOf(generated.data).layers.find((layer) => layer.name === 'warpLayer')!.objects!;
                for (const warp of warps) {
                    expect(reach.has(`${warp.y / 16},${warp.x / 16}`)).toBe(true);
                }
            }
            for (let floor = 1; floor < 3; floor++) {
                const current = buildGeneratedMap(game, `rift${floor}`)!;
                const next = buildGeneratedMap(game, `rift${floor + 1}`)!;
                const warps = layersOf(current.data).layers.find((layer) => layer.name === 'warpLayer')!.objects!;
                const down = warps.find((warp) => warp.name === 'down')!;
                expect(Number(down.properties?.find((property) => property.name === 'row')?.value)).toBe(next.entry.row);
                expect(Number(down.properties?.find((property) => property.name === 'col')?.value)).toBe(next.entry.col);
            }
        }
    });

    it('carves floors whose stairs are connected', () => {
        for (let i = 0; i < 20; i++) {
            const plan = carveFloor(`test:${i}`, 40, 32, DUNGEON_THEMES.cave, 8);
            const reach = reachable(plan.builder.build(), plan.up);
            expect(reach.has(`${plan.down.row},${plan.down.col}`)).toBe(true);
        }
    });
});

describe('zones, kingdoms and sites', () => {
    beforeAll(() => {
        setWorldData(world);
    });

    it('divides the world into 6 kingdoms, 102 zones and 306 sub-zones', () => {
        expect(KINGDOMS).toHaveLength(6);
        expect(KINGDOMS.flatMap((k) => k.regions).sort()).toEqual(REGIONS.map((r) => r.id).sort());
        expect(ZONES).toHaveLength(102);
        expect(ZONES.flatMap((z) => z.subZones)).toHaveLength(306);
        expect(new Set(ZONES.map((z) => z.name)).size).toBe(102);
        for (const region of REGIONS) {
            expect(ZONES.filter((z) => z.country === region.id).length).toBeGreaterThanOrEqual(4);
        }
    });

    it('gives each new frontier an enterable watch with its story dialogue', () => {
        const frontiers = ZONES.slice(90);
        expect(frontiers.map((z) => z.country)).toEqual(REGIONS.map((r) => r.id));
        for (const zone of frontiers) {
            const site = SITES.find((s) => s.zone === zone.index)!;
            const game = fakeGame();
            const map = buildGeneratedMap(game, site.map);
            expect(site.kind).toBe('watchtower');
            expect(site.lore?.length).toBeGreaterThan(0);
            expect(map?.talks.scout(game)).toContain(site.lore);
        }
    });

    it('resolves frontier biomes from their areas while retaining terrain-based legacy biomes', () => {
        expect(biomeForLocation(26, 0)).toBe('grassland');
        expect(biomeForLocation(26)).toBe('grassland');
        for (const [ index, biome ] of [ [ 90, 'lanternwood' ], [ 91, 'siltsong' ], [ 100, 'mirrorglass' ] ] as const) {
            const zone = ZONES[index];
            const sub = index * 3 + 1;
            const region = REGIONS.findIndex((r) => r.id === zone.country);
            expect(biomeForLocation(26, sub)).toBe(biome);
            expect(describeLocation('overworld', region, 26, undefined, sub).biome?.id).toBe(biome);
            const backdrop = getBiome(biome)?.backdrop;
            expect(existsSync(`public/res/backdrops/${backdrop}.png`)).toBe(true);
            expect(FRONTIER_ENCOUNTERS[biome].every((key) => key in enemies)).toBe(true);
        }
    });

    it('names overworld spots by sub-zone', () => {
        const loc = describeLocation('overworld', 0, 26, undefined, 0);
        expect(loc.zone?.index).toBe(0);
        expect(loc.subZone?.name).toContain(ZONES[0].name);
    });

    it('places villages, towns, towers, underground areas and buildings', () => {
        const kinds = new Set(SITES.map((x) => x.kind));
        for (const k of [ 'village', 'town', 'tower', 'cave', 'mine', 'crypt', 'catacomb', 'ruin', 'temple', 'farm', 'camp' ]) {
            expect(kinds.has(k as never)).toBe(true);
        }
        expect(SITES.length).toBeGreaterThan(150);
        expect(siteForMap(SITES[0].map)?.site.id).toBe(SITES[0].id);
        expect(landmarkForMap(SITES[0].map)?.row).toBe(SITES[0].row);
    });

    it('builds every site map with everything reachable', () => {
        const unreachable: string[] = [];
        for (const site of SITES) {
            const names = site.floors ? Array.from({ length: site.floors }, (u, i) => `site${site.id}_f${i + 1}`) : [ site.map ];
            for (const name of names) {
                const gen = buildGeneratedMap(fakeGame(), name);
                if (!gen) {
                    unreachable.push(`${name}: not built`);
                    continue;
                }
                const reach = reachable(gen.data, gen.entry);
                const near = (row: number, col: number) => [ [ 0, 0 ], [ 1, 0 ], [ -1, 0 ], [ 0, 1 ], [ 0, -1 ] ]
                    .some(([ dr, dc ]) => reach.has(`${row + dr},${col + dc}`));
                for (const layer of layersOf(gen.data).layers) {
                    for (const o of layer.objects ?? []) {
                        const row = o.y / 16;
                        const col = o.x / 16;
                        if (o.type !== 'talkAcross' && !(near(row, col) || near(row + 2, col) || near(row - 2, col))) {
                            unreachable.push(`${name}: ${o.type} ${o.name}`);
                        }
                    }
                }
            }
        }
        expect(unreachable).toEqual([]);
    });
});

describe('gates and the tower', () => {
    it('has 90 instances: 30 dungeons, 30 raids and 30 trials', () => {
        expect(GATES).toHaveLength(90);
        expect(GATE_COUNTS).toEqual({ dungeon: 30, raid: 30, trial: 30 });
        expect(new Set(GATES.map((g) => g.name)).size).toBe(90);
        expect(GATES.filter((g) => !enemies[g.bossBase]).map((g) => g.bossBase)).toEqual([]);
    });

    it('locks raid wings and final guardians behind that floor\'s own champions', () => {
        const first = fakeGame();
        const floor1 = buildGeneratedMap(first, 'gate_raid_0_f1')!;
        expect(floor1.npcConditions.raid_seal?.(first)).toBe(true);
        first.story.flags.push('inst:raid_0:f1:c0');
        expect(floor1.npcConditions.raid_seal?.(first)).toBe(true);
        first.story.flags.push('inst:raid_0:f1:c1');
        expect(floor1.npcConditions.raid_seal?.(first)).toBe(false);

        const last = fakeGame();
        const finalFloor = buildGeneratedMap(last, 'gate_raid_0_f3')!;
        expect(finalFloor.npcConditions.guardian?.(last)).toBe(false);
        last.story.flags.push('inst:raid_0:f3:c0', 'inst:raid_0:f3:c1');
        expect(finalFloor.npcConditions.guardian?.(last)).toBe(true);
        last.story.flags.push('inst:raid_0');
        expect(finalFloor.npcConditions.guardian?.(last)).toBe(false);
    });

    it('parses instance and tower map names', () => {
        expect(parseGateMap('gate_raid_3_f2')?.gate.id).toBe('raid_3');
        expect(parseGateMap('gate_raid_3_f2')?.floor).toBe(2);
        expect(parseTowerMap('tower100')).toBe(TOWER_FLOORS);
        expect(parseTowerMap('tower101')).toBeUndefined();
    });
});

describe('gear', () => {
    it('has 23 weapon classes, four armour classes and every slot', () => {
        expect(WEAPON_CLASS_LIST).toHaveLength(23);
        const classes = new Set(Object.values(equipment.weapons).map((w) => w.class));
        expect(WEAPON_CLASS_LIST.filter((c) => !classes.has(c))).toEqual([]);
        const armorClasses = new Set(Object.values(equipment.armor).map((a) => a.armorClass).filter(Boolean));
        expect([ ...armorClasses ].sort()).toEqual([ 'chain', 'cloth', 'leather', 'plate' ]);
        expect(SCREEN_SLOTS).toHaveLength(12);
    });

    it('applies 2-piece and 4-piece set bonuses', () => {
        const pieces = [ 'stonekinOathguardGreathelm', 'stonekinOathguardPlate', 'stonekinOathguardGauntlets', 'stonekinOathguardGreaves' ]
            .map((k) => findGear(equipment, k)!);
        expect(pieces.every(Boolean)).toBe(true);
        expect(setBonuses(equipment, pieces.slice(0, 1))).toHaveLength(0);
        const two = setBonuses(equipment, pieces.slice(0, 2));
        expect(two[0].count).toBe(2);
        const four = setBonuses(equipment, pieces);
        expect(four[0].mods.acb).toBeGreaterThan(two[0].mods.acb!);
        expect(equippedMods(equipment, pieces).hp).toBeGreaterThan(0);
    });

    it('stocks shops and rolls loot by tier', () => {
        const stock = shopStock(equipment, 5, 'armor');
        expect(stock.length).toBeGreaterThanOrEqual(5);
        expect(shopStock(equipment, 5, 'weapons').length).toBeGreaterThan(0);
        const loot = rollLoot(equipment, seededRng(7), 12, 0, undefined);
        expect(loot).toBeDefined();
    });
});

describe('characters', () => {
    it('maps every Aelmoor character type to its own sprite row', () => {
        const types = [ 'elder', 'priest', 'child', 'smith', 'sailor', 'nomad', 'stonekin', 'fenfolk', 'gatekeeper', 'noble',
            'boss_shade', 'boss_beast', 'boss_royal' ];
        expect(types.map((t) => getNpcSpriteRow(getNpcType(t)))).toEqual([ 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19 ]);
    });
});

describe('story and spells', () => {
    it('tracks pages and opens Duskmoor at eleven', () => {
        const s = createStoryState();
        expect(nextObjective(s)).toContain('Elderwood');
        for (let p = 1; p <= 10; p++) {
            addPage(s, p);
        }
        expect(duskmoorOpen(s)).toBe(false);
        expect(addPage(s, 11)).toBe(true);
        expect(addPage(s, 11)).toBe(false);
        expect(duskmoorOpen(s)).toBe(true);
        expect(nextObjective(s)).toContain('Dusk Bridge');
        expect(migrateStoryState(undefined).pages).toEqual([]);
        expect(roman(12)).toBe('XII');
    });

    it('teaches spells by level', () => {
        expect(spellsForLevel(1).map((s) => s.name)).toEqual([ 'HEAL', 'HURT' ]);
        expect(spellsLearned(4, 7).map((s) => s.name)).toEqual([ 'SLEEP', 'GLOW' ]);
        expect(spellsForLevel(30)).toHaveLength(12);
    });
});
