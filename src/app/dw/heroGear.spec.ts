import { describe, expect, it } from 'vitest';
import { gearPixels, metalForTier, weaponShapeFor } from './heroGear';

describe('heroGear', () => {
    it('draws nothing for an unarmed, unarmoured hero', () => {
        expect(gearPixels({}, 'south', 0)).toEqual([]);
    });

    it('maps weapon classes to shape families', () => {
        expect(weaponShapeFor('Greatsword')).toEqual('heavy');
        expect(weaponShapeFor('Bow')).toEqual('ranged');
        expect(weaponShapeFor('Unknown Thing')).toEqual('blade');
        expect(weaponShapeFor(undefined)).toBeUndefined();
    });

    it('keeps every pixel on the 16x16 sprite', () => {
        const look = { weaponClass: 'Spear', weaponRarity: 9, armorTier: 12, armorRarity: 7, shield: true, shieldRarity: 4 };
        for (const facing of [ 'south', 'north', 'east', 'west' ] as const) {
            for (const p of gearPixels(look, facing, 1)) {
                expect(p.x).toBeGreaterThanOrEqual(0);
                expect(p.x).toBeLessThan(16);
                expect(p.y).toBeGreaterThanOrEqual(0);
                expect(p.y).toBeLessThan(16);
            }
        }
    });

    it('adds shoulder plates and a crest at higher armour tiers', () => {
        const low = gearPixels({ armorTier: 1 }, 'south', 0).length;
        const mid = gearPixels({ armorTier: 6 }, 'south', 0).length;
        const high = gearPixels({ armorTier: 10 }, 'south', 0).length;
        expect(mid).toBeGreaterThan(low);
        expect(high).toBeGreaterThan(mid);
        expect(metalForTier(11)).not.toEqual(metalForTier(1));
    });

    it('puts the weapon behind the hero when facing north', () => {
        const pixels = gearPixels({ weaponClass: 'Dagger' }, 'north', 0);
        expect(pixels.length).toBeGreaterThan(0);
        expect(pixels.every((p) => p.behind)).toBe(true);
    });

    it('hides the shield when facing east', () => {
        const withShield = gearPixels({ shield: true }, 'east', 0);
        expect(withShield).toEqual([]);
    });
    it('renders independent armour slot dye colours', () => {
        const look = {
            armorTier: 12,
            slotColors: {
                helm: '#ff0000',
                armor: '#00ff00',
                gauntlets: '#0000ff',
                greaves: '#ffff00',
                cloak: '#ff00ff',
                belt: '#00ffff',
            },
        };
        const pixels = gearPixels(look, 'south', 0);
        const colours = new Set(pixels.map((pixel) => pixel.color));
        for (const color of Object.values(look.slotColors)) {
            expect(colours.has(color)).toBe(true);
        }
        expect(pixels.some((pixel) => pixel.behind && pixel.color === look.slotColors.cloak)).toBe(true);
    });
});
