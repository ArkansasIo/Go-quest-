import { describe, expect, it } from 'vitest';
import { mapForWarpDestination, WARP_DESTINATION_CATEGORIES } from './warpCatalog';

describe('developer warp destination catalog', () => {
    it('provides the expected nested destination groups', () => {
        expect(WARP_DESTINATION_CATEGORIES.map((category) => category.id)).toEqual([
            'regions', 'towns', 'dungeons', 'towers', 'special',
        ]);
        expect(WARP_DESTINATION_CATEGORIES.every((category) => category.destinations.length > 0)).toBe(true);
        const regions = WARP_DESTINATION_CATEGORIES.find((category) => category.id === 'regions')!;
        const towers = WARP_DESTINATION_CATEGORIES.find((category) => category.id === 'towers')!;
        expect(regions.destinations).toHaveLength(12);
        expect(regions.destinations[0]).toMatch(/^REGION: /);
        expect(towers.destinations).toHaveLength(100);
        expect(towers.destinations[0]).toBe('Tower of Trials 1F');
        expect(towers.destinations[99]).toBe('Tower of Trials 100F');
    });

    it('does not expose duplicate labels within or across categories', () => {
        const labels = WARP_DESTINATION_CATEGORIES.flatMap((category) => category.destinations);
        expect(new Set(labels).size).toBe(labels.length);
    });

    it('resolves region and tower labels to valid entry maps', () => {
        expect(mapForWarpDestination('REGION: Elderwood')).toBe('erdricksCave1');
        expect(mapForWarpDestination('REGION: Hollowmere')).toBe('hollowmereTown');
        expect(mapForWarpDestination('Tower of Trials 1F')).toBe('tower1');
        expect(mapForWarpDestination('Tower of Trials 100F')).toBe('tower100');
        expect(mapForWarpDestination('Tower of Trials 101F')).toBeUndefined();
        expect(mapForWarpDestination('REGION: NotARegion')).toBeUndefined();
    });

    it('keeps every destination label non-empty and displayable', () => {
        for (const category of WARP_DESTINATION_CATEGORIES) {
            expect(category.title.length).toBeGreaterThan(0);
            expect(category.destinations.every((label) => label.trim().length > 0)).toBe(true);
        }
    });
});
