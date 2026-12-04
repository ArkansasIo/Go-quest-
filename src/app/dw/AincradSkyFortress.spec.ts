import { describe, expect, it } from 'vitest';
import { AINCRAD_SKY_FORTRESS, getSkyFortressPosition } from './AincradSkyFortress';

const route = [
    { row: 10, col: 20, name: 'ELDERWOOD', zoneIndex: 0 },
    { row: 30, col: 60, name: 'SALTREACH', zoneIndex: 1 },
    { row: 70, col: 100, name: 'DUSKMOOR', zoneIndex: 2 },
];

describe('Aincrad Sky Fortress route', () => {
    it('requires at least two route waypoints', () => {
        expect(getSkyFortressPosition(0, [])).toBeUndefined();
        expect(getSkyFortressPosition(0, route.slice(0, 1))).toBeUndefined();
    });

    it('returns a stable, bounded position for the same route time', () => {
        const first = getSkyFortressPosition(4 * 60 * 1000, route);
        const second = getSkyFortressPosition(4 * 60 * 1000, route);
        expect(first).toEqual(second);
        expect(first?.row).toBeGreaterThanOrEqual(10);
        expect(first?.row).toBeLessThanOrEqual(70);
        expect(first?.col).toBeGreaterThanOrEqual(20);
        expect(first?.col).toBeLessThanOrEqual(100);
        expect(first?.floorCount).toBe(AINCRAD_SKY_FORTRESS.floorCount);
    });

    it('enters docking phase at the end of the travel leg', () => {
        const position = getSkyFortressPosition(AINCRAD_SKY_FORTRESS.routeDurationMs, route);
        expect(position?.phase).toBe('docking');
        expect(position?.row).toBeCloseTo(route[0].row, 2);
        expect(position?.col).toBeCloseTo(route[0].col, 2);
    });

    it('starts a new synchronized route cycle after docking', () => {
        const cycle = AINCRAD_SKY_FORTRESS.routeDurationMs + AINCRAD_SKY_FORTRESS.dockingDurationMs;
        expect(getSkyFortressPosition(cycle, route)).toEqual(getSkyFortressPosition(0, route));
    });
});
