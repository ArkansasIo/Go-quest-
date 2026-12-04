import { describe, expect, it } from 'vitest';
import { ARMOR_CLASSES, armorClassMods } from './characters';
import { ARMOR_AC, heroArmorClass } from './d20';

describe('armor classes', () => {
    it('uses the same ids as the gear data and the AC table', () => {
        expect(ARMOR_CLASSES.map((a) => a.id)).toEqual([ 'cloth', 'leather', 'chain', 'plate' ]);
        for (const a of ARMOR_CLASSES) {
            expect(ARMOR_AC[a.id]).toBeGreaterThan(0);
        }
    });

    it('gives each class its bonuses, and accepts mail as an alias for chain', () => {
        expect(armorClassMods('cloth')).toEqual({ mp: 6, saves: 4 });
        expect(armorClassMods('leather')).toEqual({ dodge: 3 });
        expect(armorClassMods('chain')).toEqual({ acb: 2, resist: 2 });
        expect(armorClassMods('mail')).toEqual(armorClassMods('chain'));
        expect(armorClassMods('plate')).toEqual({ acb: 4, dodge: -2 });
        expect(armorClassMods(undefined)).toEqual({});
        expect(armorClassMods('unknown')).toEqual({});
    });

    it('treats mail like chain for D20 armor class', () => {
        expect(heroArmorClass(4, 'mail', false, 0)).toBe(heroArmorClass(4, 'chain', false, 0));
        expect(heroArmorClass(4, 'chain', false, 0)).toBe(10 + 2 + 4);
    });
});
