import { describe, expect, it } from 'vitest';
import { seededRng } from '../systems/rng';
import { CASKET_SLOTS, CasketItem, REFINE_COUNT, RollGear, matchRecipe, transmute } from './casket';

const gem = (id: string): CasketItem => ({ kind: 'gem', id });
const rune = (id: string): CasketItem => ({ kind: 'rune', id });
const mat = (id: string): CasketItem => ({ kind: 'material', id });
const gear = (slot: 'weapon' | 'armor' | 'helm', key: string, rarity: number): CasketItem => ({ kind: 'gear', slot, key, rarity });

const rollGear: RollGear = (rarity, slots, exceptKey) => ({ kind: 'gear', slot: slots[0], key: exceptKey === 'new' ? 'other' : 'new', rarity });

describe('casket recipes', () => {
    it('upgrades three identical gems or runes a tier', () => {
        const g = transmute([ gem('ruby_t2'), gem('ruby_t2'), gem('ruby_t2') ], seededRng(1), rollGear);
        expect(g).toMatchObject({ ok: true, contents: [ gem('ruby_t3') ] });
        const r = transmute([ rune('flame_t1'), rune('flame_t1'), rune('flame_t1') ], seededRng(1), rollGear);
        expect(r).toMatchObject({ ok: true, recipe: { id: 'rune_upgrade' }, contents: [ rune('flame_t2') ] });
    });

    it('makes a random gem a tier higher from three different families', () => {
        const result = transmute([ gem('ruby_t4'), gem('sapphire_t4'), gem('emerald_t4') ], seededRng(7), rollGear);
        expect(result.ok && result.recipe.id).toBe('gem_prism');
        expect(result.ok && result.contents[0].kind === 'gem' && result.contents[0].id.endsWith('_t5')).toBe(true);
    });

    it('does not mix tiers in a prism', () => {
        expect(matchRecipe([ gem('ruby_t4'), gem('sapphire_t4'), gem('emerald_t3') ])).toBeUndefined();
    });

    it('refines a stack of one material into the next grade', () => {
        const result = transmute(Array.from({ length: REFINE_COUNT }, () => mat('ore_0')), seededRng(1), rollGear);
        expect(result).toMatchObject({ ok: true, contents: [ mat('ore_1') ] });
        expect(matchRecipe(Array.from({ length: REFINE_COUNT - 1 }, () => mat('ore_0')))).toBeUndefined();
    });

    it('ascends three pieces of one rarity to one of the next', () => {
        const result = transmute([ gear('weapon', 'a', 3), gear('armor', 'b', 3), gear('helm', 'c', 3) ], seededRng(1), rollGear);
        expect(result.ok && result.contents[0]).toMatchObject({ kind: 'gear', rarity: 4 });
        expect(matchRecipe([ gear('weapon', 'a', 3), gear('armor', 'b', 3), gear('helm', 'c', 4) ])).toBeUndefined();
    });

    it('reforges a piece with three high-tier gems into a different key, same slot and rarity', () => {
        const result = transmute([ gear('weapon', 'new', 5), gem('ruby_t3'), gem('opal_t4'), gem('onyx_t3') ], seededRng(1), rollGear);
        expect(result.ok && result.contents[0]).toEqual({ kind: 'gear', slot: 'weapon', key: 'other', rarity: 5 });
        expect(matchRecipe([ gear('weapon', 'x', 5), gem('ruby_t2'), gem('opal_t4'), gem('onyx_t3') ])).toBeUndefined();
    });

    it('refuses contents that match nothing and leaves them alone', () => {
        const contents = [ gem('ruby_t1'), mat('ore_0') ];
        expect(transmute(contents, seededRng(1), rollGear).ok).toBe(false);
        expect(contents).toHaveLength(2);
        expect(CASKET_SLOTS).toBeGreaterThanOrEqual(REFINE_COUNT);
    });
});
