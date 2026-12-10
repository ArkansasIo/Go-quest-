import { describe, expect, it } from 'vitest';
import equipmentJson from '../../../../public/res/equipment.json';
import territoriesJson from '../../../../public/res/enemyTerritories.json';
import { INSTANCES, InstanceDef } from '../systems/instances';
import { CAPSTONES } from '../systems/capstones';
import { REGIONS } from '../systems/world';
import type { DwGame } from '../DwGame';
import { allGeneratedMapNames, buildGeneratedMap, isGeneratedMap } from './maps';
import { MAPPED_KINDS, instanceMapName, instanceTheme, instancesInZone, parseInstanceMap } from './instanceMaps';
import { createStoryState } from './story';

const MAPPED = INSTANCES.filter((i) => MAPPED_KINDS.includes(i.kind));

/** A game with just what the map builder reads, and a run that can be moved along. */
const fakeGame = (run?: { instanceId: string; stage: number }) => ({
    assets: { get: (k: string) => k === 'equipment' ? equipmentJson : k === 'enemyTerritories' ? territoriesJson : undefined },
    maps: {},
    story: createStoryState(),
    ext: { save: { activeRun: run } },
}) as unknown as DwGame;

interface MapData {
    width: number;
    height: number;
    layers: { name: string; data?: number[]; objects?: { type: string; name: string; x: number; y: number; properties?: { name: string; value: unknown }[] }[] }[];
}

/** Tiles reachable on foot from a start tile. */
const reachable = (m: MapData, start: { row: number; col: number }): Set<string> => {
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

/** Every object on the map (NPCs, warps, chests), found by name. */
const objectsOf = (m: MapData) => m.layers.flatMap((l) => l.objects ?? []);

describe('instance maps', () => {

    it('gives every zone at least one dungeon, raid and trial', () => {
        for (const region of REGIONS) {
            const kinds = new Set(instancesInZone(region.id).map((i) => i.kind));
            expect([ ...kinds ].sort()).toEqual([ 'dungeon', 'raid', 'trial' ]);
        }
        expect(REGIONS.flatMap((r) => instancesInZone(r.id)).length).toBe(MAPPED.length);
    });

    it('names a map for every dungeon, raid and trial, and only those', () => {
        expect(MAPPED.length).toBe(104 + 35 + 16);
        for (const inst of MAPPED) {
            expect(parseInstanceMap(instanceMapName(inst.id))).toBe(inst);
            expect(isGeneratedMap(instanceMapName(inst.id))).toBe(true);
        }
        const tower = INSTANCES.find((i) => i.kind === 'tower')!;
        expect(parseInstanceMap(instanceMapName(tower.id))).toBeUndefined();
        expect(parseInstanceMap('instance_nope')).toBeUndefined();
        expect(allGeneratedMapNames()).toContain(instanceMapName(MAPPED[0].id));
    });

    it('registers all eight capstone dungeons as walkable generated maps', () => {
        expect(CAPSTONES).toHaveLength(8);
        for (const capstone of CAPSTONES) {
            const name = instanceMapName(capstone.id);
            expect(parseInstanceMap(name)).toBe(capstone);
            expect(isGeneratedMap(name)).toBe(true);
            expect(allGeneratedMapNames()).toContain(name);
            const gen = buildGeneratedMap(fakeGame({ instanceId: capstone.id, stage: 0 }), name)!;
            expect(gen).toBeDefined();
            expect(gen.talks.instance_warden).toBeDefined();
            expect(gen.talks.instance_stage_0).toBeDefined();
            expect(gen.talks.instance_boss).toBeDefined();
            expect(objectsOf(gen.data as unknown as MapData).some((n) => n.name === 'instance_boss')).toBe(true);
        }
    });

    it('takes its look from the instance name', () => {
        const byName = (name: string, kind: InstanceDef['kind'] = 'dungeon') => instanceTheme({ ...MAPPED[0], name, kind });
        expect(byName('FROZEN CRYPT')).toBe('ice');
        expect(byName('BLACK MINES')).toBe('cave');
        expect(byName('SILENT CATACOMBS')).toBe('crypt');
        expect(byName('IRON ARENA', 'trial')).toBe('arena');
    });

    it('builds the same map for the same instance', () => {
        const name = instanceMapName(MAPPED[5].id);
        expect(JSON.stringify(buildGeneratedMap(fakeGame(), name)!.data)).toEqual(JSON.stringify(buildGeneratedMap(fakeGame(), name)!.data));
    });

    it('builds every map with its warden, a guardian per stage and the boss, all reachable from the entrance', () => {
        for (const inst of MAPPED) {
            const gen = buildGeneratedMap(fakeGame(), instanceMapName(inst.id))!;
            expect(gen).toBeDefined();
            const talkers = [ 'instance_warden', 'instance_boss', ...[ ...Array(inst.stages).keys() ].map((i) => `instance_stage_${i}`) ];
            talkers.forEach((t) => {
                expect(gen.talks[t]).toBeDefined();
            });
            const data = gen.data as unknown as MapData;
            const seen = reachable(data, gen.entry);
            const npcs = objectsOf(data);
            for (const t of talkers) {
                const npc = npcs.find((n) => n.name === t);
                expect(npc).toBeDefined();
                const row = Math.round(npc!.y / 16);
                const col = Math.round(npc!.x / 16);
                const beside = [ [ 1, 0 ], [ -1, 0 ], [ 0, 1 ], [ 0, -1 ] ].some(([ dr, dc ]) => seen.has(`${row + dr},${col + dc}`));
                expect(beside ? 'reachable' : `${inst.id}: ${t} at ${row},${col}`).toBe('reachable');
            }
            // the way out is at the entrance
            const warps = data.layers.find((l) => l.name === 'warpLayer')?.objects ?? [];
            expect(warps.some((w) => Math.round(w.y / 16) === gen.entry.row && Math.round(w.x / 16) === gen.entry.col)).toBe(true);
        }
    });

    it('shows each guardian only on its turn, then the boss', () => {
        const raid = MAPPED.find((i) => i.kind === 'raid')!;
        const name = instanceMapName(raid.id);
        const visible = (stage?: number) => {
            const game = fakeGame(stage === undefined ? undefined : { instanceId: raid.id, stage });
            const gen = buildGeneratedMap(game, name)!;
            return Object.entries(gen.npcConditions).filter(([ name, cond ]) => !name.includes('_mechanic_') && cond(game)).map(([ name ]) => name);
        };
        expect(visible()).toEqual([]);
        expect(visible(0)).toEqual([ 'instance_stage_0' ]);
        expect(visible(2)).toEqual([ 'instance_stage_2' ]);
        expect(visible(raid.stages)).toEqual([ 'instance_boss' ]);
        // another instance's run shows nothing here
        const other = fakeGame({ instanceId: MAPPED[0].id, stage: 0 });
        const gen = buildGeneratedMap(other, name)!;
        expect(Object.entries(gen.npcConditions).some(([ name, cond ]) => !name.includes('_mechanic_') && cond(other))).toBe(false);
    });

    it('needs no torch, even in caves and crypts', () => {
        const dark = MAPPED.filter((i) => [ 'cave', 'crypt' ].includes(instanceTheme(i)));
        expect(dark.length).toBeGreaterThan(0);
        for (const inst of dark) {
            const props = (buildGeneratedMap(fakeGame(), instanceMapName(inst.id))!.data as unknown as { properties?: { name: string }[] }).properties ?? [];
            expect(props.some((p) => p.name === 'requiresTorch')).toBe(false);
        }
    });

    it('makes trials a single arena fight against the boss', () => {
        const trial = MAPPED.find((i) => i.kind === 'trial')!;
        expect(trial.stages).toBe(0);
        const gen = buildGeneratedMap(fakeGame(), instanceMapName(trial.id))!;
        expect(Object.keys(gen.talks).filter((name) => !name.includes('_mechanic_')).sort()).toEqual([ 'instance_boss', 'instance_warden' ]);
    });
});
