import { describe, expect, it } from 'vitest';
import { createFieldCombat, createFieldCombatant, fieldStrike, stepFieldCombat } from './topDownCombat';
import { seededRng } from './rng';

const actor = (id: string, x: number, facing: 'north' | 'east' | 'south' | 'west', hp = 30) =>
    createFieldCombatant({ id, name: id, hp, maxHp: hp, attack: 12, defense: 2, speed: 4, x, y: 2, facing });
const blocked = () => false;

describe('top-down real-time combat', () => {
    it('uses facing and melee range for directional attacks', () => {
        const hero = actor('hero', 1, 'east'), front = actor('front', 2, 'west'), behind = actor('behind', 0, 'east');
        const state = createFieldCombat(hero, [front, behind]);
        const events = fieldStrike(state, hero, state.enemies);
        expect(events.some((event) => event.target === 'front' && event.type === 'hit')).toBe(true);
        expect(events.some((event) => event.target === 'behind')).toBe(false);
        expect(state.combo).toBe(1);
        expect(state.comboTimer).toBeGreaterThan(0);
    });
    it('supports charged heavy strikes with increased stagger', () => {
        const hero = actor('hero', 1, 'east'), foe = actor('foe', 2, 'west');
        const events = fieldStrike(createFieldCombat(hero, [foe]), hero, [foe], true);
        expect(events[0].amount).toBeGreaterThan(12);
        expect(foe.stagger).toBe(0.65);
    });
    it('moves enemies toward the hero during real-time combat', () => {
        const hero = actor('hero', 1, 'east'), foe = actor('foe', 5, 'west');
        stepFieldCombat(createFieldCombat(hero, [foe]), 100, { dx: 0, dy: 0 }, blocked, seededRng(4));
        expect(foe.x).toBeLessThan(5);
    });
    it('does not pause or enter a turn-based mode', () => {
        const hero = actor('hero', 1, 'east'), foe = actor('foe', 2, 'west');
        const state = createFieldCombat(hero, [foe]);
        const events = stepFieldCombat(state, 100, { dx: 0, dy: 0 }, blocked, seededRng(5));
        expect(events.some((event) => event.type === 'telegraph')).toBe(false);
        expect(state.hero).toBe(hero);
    });
});
