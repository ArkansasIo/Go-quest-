import { describe, expect, it } from 'vitest';
import {
    MAX_ITEM_LEVEL, averageItemLevel, baseItemLevel, combatPower, forgeItemLevel, itemLevel, powerRating, recommendedPower, referenceItemLevel,
} from './power';
import { createItemForge } from './forge';

describe('item level and combat power', () => {
    it('rates pieces by level, set, legendary and forge work', () => {
        expect(baseItemLevel({ level: 10 })).toBe(40);
        expect(baseItemLevel({ level: 10, set: 'x' })).toBe(52);
        expect(baseItemLevel({ level: 27, legendary: true })).toBe(138);
        const forged = createItemForge('weapon');
        forged.masterwork = 12;
        forged.tempers = [ { id: 'brutality', value: 10, tier: 10 }, { id: 'ruin', value: 10, tier: 10 } ];
        forged.enchant = { id: 'e_might', value: 5, tier: 10 };
        expect(forgeItemLevel(forged)).toBe(480 + 120 + 40);
        expect(itemLevel({ level: 27, legendary: true }, forged)).toBe(778);
        expect(itemLevel({ level: 200 }, forged)).toBe(MAX_ITEM_LEVEL);
        expect(itemLevel(undefined)).toBe(0);
        expect(averageItemLevel([ 120, 120, 0 ], 3)).toBe(80);
    });

    it('grows combat power with stats and substats', () => {
        const base = { attack: 100, defense: 50, maxHp: 200, maxMp: 50, mods: {}, itemLevel: 100 };
        const plain = combatPower(base).total;
        expect(combatPower({ ...base, mods: { dmg: 50 } }).total).toBeGreaterThan(plain);
        expect(combatPower({ ...base, mods: { resist: 30 } }).total).toBeGreaterThan(plain);
        expect(combatPower({ ...base, itemLevel: 500 }).total).toBeGreaterThan(plain);
    });

    it('recommends more power for harder content and rates the gap', () => {
        expect(recommendedPower(720)).toBeGreaterThan(recommendedPower(100));
        expect(recommendedPower(100)).toBeGreaterThan(recommendedPower(10));
        expect(referenceItemLevel(720)).toBeLessThanOrEqual(MAX_ITEM_LEVEL);
        expect(powerRating(200, 100)).toBe('TRIVIAL');
        expect(powerRating(100, 100)).toBe('FAIR');
        expect(powerRating(50, 100)).toBe('DEADLY');
    });
});
