import { beforeAll, describe, expect, it } from 'vitest';
import worldJson from '../../../../public/res/world.json';
import equipmentJson from '../../../../public/res/equipment.json';
import territoriesJson from '../../../../public/res/enemyTerritories.json';
import { ZONE_INSTANCES, zoneActivityMapName } from '../systems/zoneInstances';
import { GATES, gateMapName, towerMapName } from './gates';
import { buildGeneratedMap } from './maps';
import { DUNGEON_THEMES } from './procgen';
import { LayoutStyle, planInstanceLayout } from './instanceLayouts';
import { createStoryState } from './story';
import { DUNGEONS } from './regions';
import { WorldData, setWorldData } from '@/app/dw/systems/world';
import { DwGame } from '@/app/dw/DwGame';

const fakeGame = (): DwGame => {
    const assets: Record<string, unknown> = { equipment: equipmentJson, enemyTerritories: territoriesJson };
    return { assets: { get: (k: string) => assets[k] }, maps: {}, story: createStoryState() } as unknown as DwGame;
};

interface MapObject {
    type: string;
    name: string;
    x: number;
    y: number;
}

interface MapData {
    width: number;
    height: number;
    layers: { name: string; data?: number[]; objects?: MapObject[] }[];
}

/** Every walkable tile reachable from a start tile. */
const reachable = (map: MapData, start: { row: number; col: number }): Set<string> => {
    const coll = map.layers.find((l) => l.name === 'collisionLayer')!.data!;
    const seen = new Set<string>([ `${start.row},${start.col}` ]);
    const queue = [ start ];
    while (queue.length) {
        const cur = queue.shift()!;
        for (const [ dr, dc ] of [ [ 1, 0 ], [ -1, 0 ], [ 0, 1 ], [ 0, -1 ] ]) {
            const r = cur.row + dr;
            const c = cur.col + dc;
            if (r >= 0 && c >= 0 && r < map.height && c < map.width && !seen.has(`${r},${c}`) && coll[r * map.width + c] === 0) {
                seen.add(`${r},${c}`);
                queue.push({ row: r, col: c });
            }
        }
    }
    return seen;
};

const unreachableObjects = (name: string): string[] => {
    const gen = buildGeneratedMap(fakeGame(), name);
    if (!gen) {
        return [ `${name}: not built` ];
    }
    const map = gen.data as unknown as MapData;
    const reach = reachable(map, gen.entry);
    const near = (row: number, col: number) => [ [ 0, 0 ], [ 1, 0 ], [ -1, 0 ], [ 0, 1 ], [ 0, -1 ] ]
        .some(([ dr, dc ]) => reach.has(`${row + dr},${col + dc}`));
    return map.layers.flatMap((l) => l.objects ?? [])
        .filter((o) => !near(o.y / 16, o.x / 16))
        .map((o) => `${name}: ${o.type} ${o.name}`);
};

const npcsOf = (name: string): MapObject[] => {
    const gen = buildGeneratedMap(fakeGame(), name)!;
    return (gen.data as unknown as MapData).layers.find((l) => l.name === 'npcLayer')!.objects!.filter((o) => o.type === 'npc');
};

describe('instance layouts', () => {
    beforeAll(() => {
        setWorldData(worldJson as unknown as WorldData);
    });

    it.each<[LayoutStyle, 'dungeon' | 'raid', number]>([
        [ 'spine', 'dungeon', 1 ], [ 'spine', 'dungeon', 3 ], [ 'serpent', 'dungeon', 2 ],
        [ 'hub', 'raid', 2 ], [ 'hub', 'raid', 3 ], [ 'spine', 'raid', 3 ],
    ])('carves a %s %s floor with %i wing bosses and a final chamber', (style, kind, bosses) => {
        for (let i = 0; i < 10; i++) {
            const plan = planInstanceLayout(`spec:${style}:${i}`, DUNGEON_THEMES.crypt, { kind, bosses, vaults: 1, styles: [ style ] });
            expect(plan.style).toBe(style);
            expect(plan.bossRooms).toHaveLength(bosses);
            expect(plan.bossSpots).toHaveLength(bosses);
            plan.bossSpots.forEach((spot, b) => {
                const room = plan.bossRooms[b];
                expect(spot.row).toBeGreaterThanOrEqual(room.r0);
                expect(spot.row).toBeLessThanOrEqual(room.r1);
            });
            const f = plan.finalRoom;
            expect(plan.down.row).toBeGreaterThanOrEqual(f.r0);
            expect(plan.down.row).toBeLessThanOrEqual(f.r1);
            expect(plan.rooms[0]).toBe(plan.entrance);
            expect(plan.rooms[plan.rooms.length - 1]).toBe(plan.finalRoom);
        }
    });

    it('builds the same floor from the same seed', () => {
        const a = planInstanceLayout('same', DUNGEON_THEMES.forge, { kind: 'raid', bosses: 3 });
        const b = planInstanceLayout('same', DUNGEON_THEMES.forge, { kind: 'raid', bosses: 3 });
        expect(a.builder.tiles).toEqual(b.builder.tiles);
    });

    it('builds every Gatehall dungeon and raid floor with everything reachable', () => {
        const names = GATES.filter((g) => g.kind !== 'trial')
            .flatMap((g) => Array.from({ length: g.floors }, (u, i) => gateMapName(g, i + 1)));
        expect(names.flatMap(unreachableObjects)).toEqual([]);
    });

    it('builds every zone dungeon and raid with everything reachable', () => {
        const names = ZONE_INSTANCES.flatMap((z) => [ z.dungeon, z.raid ]).map((a) => zoneActivityMapName(a.id));
        expect(names.flatMap(unreachableObjects)).toEqual([]);
    });

    it('builds every story dungeon floor with everything reachable and the tyrant at the end', () => {
        const generated = DUNGEONS.filter((d) => d.prefix !== 'erdricksCave');
        const names = generated.flatMap((d) => Array.from({ length: d.floors }, (u, i) => `${d.prefix}${i + 1}`));
        expect(names.flatMap(unreachableObjects)).toEqual([]);
        for (const def of generated) {
            const floors = Array.from({ length: def.floors }, (u, i) => npcsOf(`${def.prefix}${i + 1}`));
            expect(floors.every((npcs) => npcs.some((n) => n.name === 'champion_0'))).toBe(true);
            expect(floors[floors.length - 1].some((n) => n.name === 'tyrant')).toBe(true);
        }
    });

    it('gives every raid floor two wing champions and every dungeon floor an optional one', () => {
        const raid = GATES.find((g) => g.kind === 'raid')!;
        const dungeon = GATES.find((g) => g.kind === 'dungeon')!;
        expect(npcsOf(gateMapName(raid, 1)).filter((n) => n.name.startsWith('champion_'))).toHaveLength(2);
        expect(npcsOf(gateMapName(dungeon, 1)).filter((n) => n.name.startsWith('champion_'))).toHaveLength(1);
    });

    it('places every zone boss at its own spot, the final boss last', () => {
        for (const activity of ZONE_INSTANCES.flatMap((z) => [ z.dungeon, z.raid ])) {
            const bosses = npcsOf(zoneActivityMapName(activity.id)).filter((n) => n.name.startsWith('zone_boss_'));
            expect(bosses).toHaveLength(activity.encounters.length);
            expect(new Set(bosses.map((n) => `${n.x},${n.y}`)).size).toBe(bosses.length);
        }
    });

    it('adds interactable environmental set-pieces to dungeons, raids, trials, towers and zone instances', () => {
        const dungeon = GATES.find((gate) => gate.kind === 'dungeon')!;
        const raid = GATES.find((gate) => gate.kind === 'raid')!;
        const trial = GATES.find((gate) => gate.kind === 'trial')!;
        const storyDungeon = DUNGEONS.find((def) => def.prefix !== 'erdricksCave')!;
        const names = [
            gateMapName(dungeon, 1), gateMapName(raid, 1), gateMapName(trial, 1),
            towerMapName(1), `${storyDungeon.prefix}1`,
            zoneActivityMapName(ZONE_INSTANCES[0].dungeon.id),
        ];
        for (const name of names) {
            const mechanics = npcsOf(name).filter((npc) => npc.name.includes('_mechanic_'));
            expect(mechanics.length, `${name} should contain a mechanism console`).toBeGreaterThan(0);
        }
    });

    it('builds all four Glasswake raid-role patrols into its hub layout', () => {
        const activity = ZONE_INSTANCES.find((zone) => zone.zoneId === 'silverhaven')!.raid;
        const gen = buildGeneratedMap(fakeGame(), zoneActivityMapName(activity.id))!;
        const patrols = (gen.data as unknown as MapData).layers.flatMap((layer) => layer.objects ?? [])
            .filter((object) => object.name.startsWith('zone_patrol_'));
        expect(patrols).toHaveLength(4);
        const starts: { enemy: string; options: Record<string, unknown> }[] = [];
        const game = Object.assign(fakeGame(), {
            zoneInstancePartySize: 12,
            zoneInstanceStartedAt: 123,
            queueAfterTalk: (run: () => void) => {
                run();
            },
            startEncounter: (enemy: string, options: Record<string, unknown>) => starts.push({ enemy, options }),
        }) as unknown as DwGame;
        const runLastAction = (npcName: string) => {
            const segments = gen.talks[npcName](game);
            if (!Array.isArray(segments)) {
                throw new Error(`${npcName} conversation has no action segment.`);
            }
            const last = segments[segments.length - 1];
            if (typeof last === 'string') {
                throw new Error(`${npcName} conversation has no action.`);
            }
            last.action?.();
        };
        for (let i = 0; i < 4; i++) {
            runLastAction(`zone_patrol_${i}`);
        }
        expect(starts.map((start) => start.options.monsterJob)).toEqual([ 'ARCHER', 'HEXER', 'GUARDIAN', 'MENDER' ]);
        expect(starts[0]).toMatchObject({
            enemy: 'Glassfang', options: { name: 'Glassfang Scout', monsterJob: 'ARCHER', raid: true },
        });
        runLastAction('zone_boss_3');
        expect(starts[4]).toMatchObject({
            enemy: 'Serrin', options: {
                bossName: 'Serrin, Unshadowed', mechanics: [ 'phases', 'telegraph', 'barrier', 'enrage' ], raidFinal: true,
            },
        });
    });
});
