import { describe, expect, it } from 'vitest';
import {
    emptyAttributeBlock,
    evaluateStat,
    normalizeAttributes,
    type StatDefinition,
} from './rpgMmoFramework';

const definition: StatDefinition = {
    id: 'maxHealth',
    base: 100,
    minimum: 1,
    softCap: 500,
    hardCap: 1000,
    dependencies: [ 'VIT', 'CON' ],
};

describe('RPG/MMO framework stat layer', () => {
    it('creates all nine attributes at zero', () => {
        expect(Object.values(emptyAttributeBlock())).toEqual([ 0, 0, 0, 0, 0, 0, 0, 0, 0, 0 ]);
    });

    it('normalizes missing, negative and non-finite attributes safely', () => {
        const normalized = normalizeAttributes({ STR: 12, DEX: -4, INT: Number.NaN });
        expect(normalized.STR).toBe(12);
        expect(normalized.DEX).toBe(0);
        expect(normalized.INT).toBe(0);
        expect(normalized.VIT).toBe(0);
    });

    it('applies flat, additive percentage and multiplier modifiers in order', () => {
        const result = evaluateStat(definition, [
            { source: 'gear', flat: 20 },
            { source: 'aura', additivePercent: 10 },
            { source: 'talent', multiplier: 1.5 },
        ]);
        expect(result.value).toBe(198);
        expect(result.sources).toEqual([ 'gear', 'aura', 'talent' ]);
        expect(result.capped).toBe(false);
    });

    it('enforces minimum and hard cap', () => {
        expect(evaluateStat({ ...definition, base: -50 }).value).toBe(1);
        const capped = evaluateStat({ ...definition, base: 2000 });
        expect(capped.value).toBe(1000);
        expect(capped.capped).toBe(true);
    });

    it('ignores modifiers containing non-finite numeric values', () => {
        const result = evaluateStat(definition, [
            { source: 'invalid', flat: Number.POSITIVE_INFINITY },
            { source: 'valid', flat: 5 },
        ]);
        expect(result.value).toBe(105);
        expect(result.sources).toEqual([ 'valid' ]);
    });
});
