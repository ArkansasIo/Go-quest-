import { describe, expect, it } from 'vitest';
import {
    OUTFIT_PRESET_COUNT, applyOutfit, createWardrobe, saveOutfit,
} from './wardrobe';

describe('wardrobe outfit presets', () => {
    it('saves three independent cosmetic presets', () => {
        const wardrobe = createWardrobe();
        wardrobe.slotDyes = { armor: 'crimson', cloak: 'teal' };
        wardrobe.weaponDye = 'gold';
        wardrobe.weaponLook = 'Katana';
        wardrobe.hideShield = true;

        expect(saveOutfit(wardrobe, 2, 'Night Guard', 0)).toBe(true);
        wardrobe.slotDyes.armor = 'royal';
        wardrobe.weaponDye = 'violet';
        expect(saveOutfit(wardrobe, 4, 'Royal Knight', 1)).toBe(true);

        expect(wardrobe.outfits).toHaveLength(OUTFIT_PRESET_COUNT);
        expect(wardrobe.outfits?.[0]).toMatchObject({
            name: 'Night Guard', heroLook: 2, slotDyes: { armor: 'crimson', cloak: 'teal' },
            weaponDye: 'gold', weaponLook: 'Katana', hideShield: true,
        });
        expect(wardrobe.outfits?.[1]).toMatchObject({
            name: 'Royal Knight', heroLook: 4, slotDyes: { armor: 'royal', cloak: 'teal' }, weaponDye: 'violet',
        });
    });

    it('loads a preset without changing dye ownership or equipment state', () => {
        const wardrobe = createWardrobe();
        wardrobe.dyes.push('crimson', 'gold');
        wardrobe.slotDyes = { armor: 'crimson' };
        wardrobe.weaponDye = 'gold';
        wardrobe.weaponLook = 'Greatsword';
        saveOutfit(wardrobe, 3, 'Vanguard', 0);

        wardrobe.slotDyes = { armor: 'royal' };
        wardrobe.weaponDye = 'none';
        wardrobe.weaponLook = undefined;
        wardrobe.hideShield = true;

        expect(applyOutfit(wardrobe, 0)).toBe(3);
        expect(wardrobe.slotDyes).toEqual({ armor: 'crimson' });
        expect(wardrobe.weaponDye).toBe('gold');
        expect(wardrobe.weaponLook).toBe('Greatsword');
        expect(wardrobe.hideShield).toBe(false);
        expect(wardrobe.dyes).toEqual([ 'none', 'crimson', 'gold' ]);
    });

    it('rejects invalid preset slots and leaves existing presets untouched', () => {
        const wardrobe = createWardrobe();
        expect(saveOutfit(wardrobe, 0, 'Invalid', -1)).toBe(false);
        expect(saveOutfit(wardrobe, 0, 'Invalid', OUTFIT_PRESET_COUNT)).toBe(false);
        expect(saveOutfit(wardrobe, -1, 'Invalid', 0)).toBe(false);
        expect(applyOutfit(wardrobe, 0)).toBeUndefined();
        expect(applyOutfit(wardrobe, 99)).toBeUndefined();
        expect(wardrobe.outfits).toBeUndefined();
    });

    it('normalizes outfit names and copies slot dyes rather than sharing references', () => {
        const wardrobe = createWardrobe();
        wardrobe.slotDyes = { greaves: 'onyx' };
        expect(saveOutfit(wardrobe, 1, '  ', 2)).toBe(true);
        wardrobe.slotDyes.greaves = 'snow';
        expect(wardrobe.outfits?.[2]).toMatchObject({ name: 'OUTFIT 3', slotDyes: { greaves: 'onyx' } });
    });
});
