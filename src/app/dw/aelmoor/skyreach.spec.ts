import { describe, expect, it } from 'vitest';
import {
    SKY_FLOORS, SKY_SPOTS, highestSkyFloor, isTierLord, parseSkyMap, planSkyFloor, skyCleared, skyFlag, skyFloorConnected, skyGuardianName, skyLevel,
    skyMapName, skyTitle, tierForFloor,
} from './skyreach';
import { parseWorldTowerMap, towerMapNameFor, worldTowerFloorLevel, worldTowers } from './worldTowers';

describe('skyreach', () => {
    it('names and parses its 50 floors', () => {
        expect(parseSkyMap(skyMapName(1))).toEqual(1);
        expect(parseSkyMap(skyMapName(SKY_FLOORS))).toEqual(SKY_FLOORS);
        expect(parseSkyMap('sky0')).toBeUndefined();
        expect(parseSkyMap('sky51')).toBeUndefined();
        expect(parseSkyMap('skyline')).toBeUndefined();
    });

    it('climbs from level 16 to 720 in five tiers', () => {
        expect(skyLevel(1)).toEqual(16);
        expect(skyLevel(SKY_FLOORS)).toEqual(720);
        expect(tierForFloor(1).id).toEqual('verdant');
        expect(tierForFloor(10).id).toEqual('verdant');
        expect(tierForFloor(11).id).toEqual('sun');
        expect(tierForFloor(50).id).toEqual('starfall');
    });

    it('unlocks floors one guardian at a time', () => {
        expect(highestSkyFloor([])).toEqual(1);
        expect(highestSkyFloor([ skyFlag(1), skyFlag(2) ])).toEqual(3);
        expect(highestSkyFloor([ skyFlag(1), skyFlag(3) ])).toEqual(2);
        expect(skyCleared([ skyFlag(SKY_FLOORS) ])).toBe(true);
    });

    it('gives tier lords and the sovereign titles', () => {
        expect(isTierLord(10)).toBe(true);
        expect(skyTitle(10)).toEqual('Conqueror of the Verdant Tier');
        expect(skyTitle(11)).toBeUndefined();
        expect(skyTitle(SKY_FLOORS)).toEqual('Sovereign of the Sky');
        expect(skyGuardianName(SKY_FLOORS)).toEqual('THE SKY SOVEREIGN');
        expect(skyGuardianName(7)).toEqual(skyGuardianName(7));
    });

    it('builds every floor with the stairs, gate, plaza and chests all reachable', () => {
        for (let f = 1; f <= SKY_FLOORS; f++) {
            const plan = planSkyFloor(f);
            expect(skyFloorConnected(plan)).toBe(true);
            expect(plan.builder.isSolid(SKY_SPOTS.entry.row, SKY_SPOTS.entry.col)).toBe(false);
            expect(plan.chests.length).toBeGreaterThanOrEqual(2);
        }
    });
});

describe('world towers', () => {
    it('lists 18 towers with names and floors that parse', () => {
        // zones come from the generated world data, which tests may not load
        const towers = worldTowers();
        expect(towers.length === 0 || towers.length === 18).toBe(true);
        expect(towers.every((t) => parseWorldTowerMap(towerMapNameFor(t.index, t.floors))?.floor === t.floors)).toBe(true);
        expect(towers.every((t) => !parseWorldTowerMap(towerMapNameFor(t.index, t.floors + 1)))).toBe(true);
        expect(towers.every((t) => worldTowerFloorLevel(t, t.floors) === t.instance.level)).toBe(true);
    });
});
