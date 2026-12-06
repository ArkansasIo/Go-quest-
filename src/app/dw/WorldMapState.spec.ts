import { describe, expect, it } from 'vitest';
import { EXPANSIONS } from './aelmoor/campaignData';
import { getBiome } from './systems/world';
import { WORLD_PAGES } from './WorldMapState';

describe('WORLD_PAGES', () => {
    it('starts with the base campaign, then every expansion in order', () => {
        expect(WORLD_PAGES[0].id).toEqual('base');
        expect(WORLD_PAGES.slice(1).map((p) => p.id)).toEqual(EXPANSIONS.map((e) => e.id));
    });

    it('lights the whole map for the base campaign', () => {
        expect(WORLD_PAGES[0].biomes).toEqual([]);
    });

    it('only names biomes that exist', () => {
        for (const page of WORLD_PAGES) {
            for (const b of page.biomes) {
                expect(getBiome(b), `${page.id}: ${b}`).toBeDefined();
            }
        }
    });
});
