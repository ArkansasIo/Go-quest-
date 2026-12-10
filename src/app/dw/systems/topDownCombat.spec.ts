import { describe, expect, it } from 'vitest';
import {
    createFieldCombat, createFieldCombatant, fieldStrike, resolveTacticalTurn, stepFieldCombat,
} from './topDownCombat';
import { seededRng } from './rng';
import { createEncounter } from '../aelmoor/encounters';

const actor = (id: string, x: number, facing: 'north' | 'east' | 'south' | 'west', hp = 30) =>
    createFieldCombatant({ id, name: id, hp, maxHp: hp, attack: 12, defense: 2, speed: 4, x, y: 2, facing });
const blocked = () => false;

describe('hybrid top-down combat', () => {
    it('uses facing and short melee range for directional sword attacks', () => {
        const hero = actor('hero', 1, 'east');
        const front = actor('front', 2, 'west');
        const behind = actor('behind', 0, 'east');
        const state = createFieldCombat(hero, [front, behind]);
        const events = fieldStrike(state, hero, state.enemies);
        expect(events.some((event) => event.target === 'front' && event.type === 'hit')).toBe(true);
        expect(events.some((event) => event.target === 'behind')).toBe(false);
        expect(state.combo).toBe(1);
        expect(state.comboTimer).toBeGreaterThan(0);
    });

    it('moves nearby enemies toward the hero during real-time field combat', () => {
        const hero = actor('hero', 1, 'east');
        const foe = actor('foe', 5, 'west');
        const state = createFieldCombat(hero, [foe]);
        stepFieldCombat(state, 100, { dx: 0, dy: 0 }, blocked, seededRng(4));
        expect(foe.x).toBeLessThan(5);
    });

    it('absorbs boss damage with the encounter barrier', () => {
        const hero = actor('hero', 1, 'east');
        const boss = actor('boss', 2, 'west', 100);
        const encounter = createEncounter('boss', 'final', ['barrier']);
        encounter.barrier = 20;
        const state = createFieldCombat(hero, [boss], encounter);
        const events = fieldStrike(state, hero, state.enemies, true);
        expect(encounter.barrier).toBeLessThan(20);
        expect(events.some((event) => event.detail?.includes('Barrier absorbed'))).toBe(true);
    });

    it('switches into a paused tactical command mode', () => {
        const hero = actor('hero', 1, 'east');
        const foe = actor('foe', 2, 'west');
        const state = createFieldCombat(hero, [foe]);
        const events = stepFieldCombat(state, 16, { dx: 0, dy: 0, tactical: true }, blocked, seededRng(4));
        expect(events[0]?.type).toBe('mode');
        expect(state.mode).toBe('tactical');
        expect(state.paused).toBe(true);
    });

    it('resolves a tactical attack as one command and one enemy response', () => {
        const hero = actor('hero', 1, 'east');
        const foe = actor('foe', 2, 'west');
        const state = createFieldCombat(hero, [foe]);
        state.mode = 'tactical';
        state.paused = true;
        const events = resolveTacticalTurn(state, 'attack', seededRng(4));
        expect(state.turn).toBe(1);
        expect(events.some((event) => event.type === 'hit' && event.source === 'hero')).toBe(true);
        expect(hero.hp).toBeLessThan(hero.maxHp);
    });
});
