import { describe, expect, it } from 'vitest';
import { WARP_DESTINATION_CATEGORIES } from './warpCatalog';

describe('developer warp destination catalog', () => {
    it('provides the expected nested destination groups', () => {
        expect(WARP_DESTINATION_CATEGORIES.map((category) => category.id)).toEqual([
            'towns', 'dungeons', 'special',
        ]);
        expect(WARP_DESTINATION_CATEGORIES.every((category) => category.destinations.length > 0)).toBe(true);
    });

    it('does not expose duplicate labels within or across categories', () => {
        const labels = WARP_DESTINATION_CATEGORIES.flatMap((category) => category.destinations);
        expect(new Set(labels).size).toBe(labels.length);
    });

    it('keeps every destination label non-empty and displayable', () => {
        for (const category of WARP_DESTINATION_CATEGORIES) {
            expect(category.title.length).toBeGreaterThan(0);
            expect(category.destinations.every((label) => label.trim().length > 0)).toBe(true);
        }
    });
});
