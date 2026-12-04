import { beforeAll, describe, expect, it } from 'vitest';
import worldJson from '../../../../public/res/world.json';
import { atlasPois, atlasTotals, gatePortals, poiDiscovered, poiStatus } from './atlas';
import { WorldData, setWorldData } from '@/app/dw/systems/world';
import overworldJson from '../../../../public/res/maps/overworld.json';
import { ZONE_INSTANCES, zoneActivityMapName } from '../systems/zoneInstances';
import { landmarkForMap } from '@/app/dw/systems/world';

describe('world atlas', () => {
    beforeAll(() => {
        setWorldData(worldJson as unknown as WorldData);
    });

    it('puts one instance gate in each zone, matched by level', () => {
        const portals = gatePortals();
        expect(portals).toHaveLength(90);
        expect(new Set(portals.map((p) => p.zone.index)).size).toBe(90);
        const first = portals.find((p) => p.gate.kind === 'dungeon' && p.gate.index === 0)!;
        const last = [ ...portals ].sort((a, b) => b.gate.level - a.gate.level)[0];
        expect(first.zone.maxLevel).toBeLessThanOrEqual(last.zone.maxLevel);
    });

    it('lists every category of place', () => {
        const pois = atlasPois();
        const ctx = { flags: [] as string[], shrines: [] as string[], towerFloor: 0, heroLevel: 1 };
        const totals = atlasTotals(pois, ctx);
        expect(totals.raid.total).toBe(42);
        expect(totals.trial.total).toBe(30);
        expect(totals.boss.total).toBe(90 + 11 + 6);
        expect(totals.town.total).toBeGreaterThan(30);
        expect(totals.tower.total).toBeGreaterThan(20);
        expect(totals.hub.total).toBe(1);
        expect(totals.raid.found).toBe(0);
    });

    it('connects every regional dungeon and raid POI to an overworld warp', () => {
        const warpLayer = overworldJson.layers.find((layer) => layer.name === 'warpLayer') as { objects: { name: string; x: number; y: number; properties?: { name: string; value: unknown }[] }[] } | undefined;
        expect(warpLayer).toBeDefined();
        const warps = warpLayer?.objects ?? [];
        for (const zone of ZONE_INSTANCES) {
            for (const activity of [ zone.dungeon, zone.raid ]) {
                const mapName = zoneActivityMapName(activity.id);
                const landmark = landmarkForMap(mapName);
                const poi = atlasPois().find((p) => p.map === mapName);
                const warp = warps.find((object) => object.properties?.some((property) => property.name === 'map' && property.value === mapName));
                expect(landmark).toBeDefined();
                expect(poi).toMatchObject({ map: mapName, category: activity.kind, region: zone.zoneId });
                expect(warp).toBeDefined();
                expect(warp?.name).toBe(landmark?.name);
                expect(warp?.x).toBe(landmark!.col * 16);
                expect(warp?.y).toBe(landmark!.row * 16);
            }
        }
    });

    it('places the fortress atlas marker at its current roaming position', () => {
        const poi = atlasPois({ row: 74, col: 121 }).find((p) => p.id === 'sky:fortress');
        expect(poi).toMatchObject({ row: 74, col: 121, kind: 'FLOATING FORTRESS' });
    });

    it('discovers places by zone or region and reports status', () => {
        const raid = atlasPois().find((p) => p.category === 'raid')!;
        const ctx = { flags: [ `zone:${raid.zone!.index}` ], shrines: [] as string[], towerFloor: 0, heroLevel: 1 };
        expect(poiDiscovered(raid, ctx)).toBe(true);
        expect(poiStatus(raid, ctx)).toMatch(/^LOCKED LV|^OPEN$/);
        expect(poiStatus(raid, { ...ctx, flags: [ ...ctx.flags, `inst:${raid.gate!.id}` ] })).toBe('CLEARED');
    });
});
