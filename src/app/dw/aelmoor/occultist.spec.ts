import { describe, expect, it } from 'vitest';
import { seededRng } from '../systems/rng';
import { ENCHANT_SLOT, applyEnchant, enchantCost, enchantableAffixes, rollEnchantOptions, stoneCraftFee } from './occultist';
import { ItemForge } from './forge';

const piece = (): ItemForge => ({
    tempers: [ { id: 'brutality', value: 6, tier: 2 }, null, { id: 'precision', value: 2, tier: 2 } ],
    charges: 0,
    masterwork: 0,
    enchant: { id: 'ruin', value: 10, tier: 2 },
});

describe('occultist enchanting', () => {
    it('offers every affix until one has been enchanted, then only that one', () => {
        const forge = piece();
        const slots = enchantableAffixes(forge);
        expect(slots.map((s) => s.index)).toEqual([ 0, 2, ENCHANT_SLOT ]);
        applyEnchant(forge, slots[1], undefined);
        expect(enchantableAffixes(forge).map((s) => s.index)).toEqual([ 2 ]);
        expect(forge.occult).toEqual({ lock: 2, rerolls: 1 });
    });

    it('rolls two distinct new affixes of the same tier, none already on the piece', () => {
        const forge = piece();
        const slot = enchantableAffixes(forge)[0];
        const options = rollEnchantOptions(seededRng(3), forge, slot, 'weapon');
        expect(options).toHaveLength(2);
        expect(new Set(options.map((o) => o.id)).size).toBe(2);
        for (const o of options) {
            expect([ 'brutality', 'precision', 'ruin' ]).not.toContain(o.id);
            expect(o.tier).toBe(2);
        }
    });

    it('puts a chosen affix in place and keeps the old one when none is chosen', () => {
        const forge = piece();
        const [ temper, , ench ] = enchantableAffixes(forge);
        applyEnchant(forge, temper, { id: 'bloodthirst', value: 3, tier: 2 });
        expect(forge.tempers[0]?.id).toBe('bloodthirst');
        const other = piece();
        applyEnchant(other, ench, undefined);
        expect(other.enchant?.id).toBe('ruin');
    });

    it('costs more with each reroll and with higher tiers', () => {
        expect(enchantCost(2, 1)).toBeGreaterThan(enchantCost(2, 0));
        expect(enchantCost(5, 0)).toBeGreaterThan(enchantCost(2, 0));
    });

    it('charges for crafting stones, but not past the top tier', () => {
        expect(stoneCraftFee('ruby_t2')).toBe(100);
        expect(stoneCraftFee('ruby_t9')).toBeUndefined();
    });
});
