import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DwGame } from '@/app/dw/DwGame';
import { createStoryState } from '@/app/dw/aelmoor/story';
import { REGIONS } from '@/app/dw/systems/world';

describe('vendor access by faction standing', () => {
    let game: DwGame;

    beforeEach(() => {
        game = new DwGame();
        game.story = createStoryState();
        vi.spyOn(game, 'currentRegion').mockReturnValue(REGIONS[0].id);
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('serves neutral heroes at list price', () => {
        vi.spyOn(game.ext, 'factionReputation').mockReturnValue(0);
        expect(game.community.vendorAccess()).toBe('normal');
        expect(game.community.discountedPrice(100)).toBe(100);
    });

    it('charges unfriendly heroes more and refuses hostile ones', () => {
        vi.spyOn(game.ext, 'factionReputation').mockReturnValue(-1000);
        expect(game.community.vendorAccess()).toBe('surcharge');
        expect(game.community.discountedPrice(100)).toBe(115);
        vi.spyOn(game.ext, 'factionReputation').mockReturnValue(-4000);
        expect(game.community.vendorAccess()).toBe('refused');
    });

    it('still discounts friendly heroes', () => {
        vi.spyOn(game.ext, 'factionReputation').mockReturnValue(10000);
        expect(game.community.discountedPrice(100)).toBeLessThan(100);
    });
});
