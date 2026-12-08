import { describe, expect, it } from 'vitest';
import { seededRng } from '../systems/rng';
import {
    CRUSH_GUARDED, EncounterState, absorbWithBarrier, bossMechanics, createEncounter, drainHeal, encounterStatus, encounterTurn, interruptCharge,
} from './encounters';

const withMechanics = (mechanics: EncounterState['mechanics']): EncounterState => ({ ...createEncounter('TEST', 'boss'), mechanics });

describe('encounters', () => {
    it('gives bosses a stable set of mechanics sized by kind', () => {
        expect(bossMechanics('KING GRUK', 'boss')).toEqual(bossMechanics('KING GRUK', 'boss'));
        expect(bossMechanics('KING GRUK', 'boss').length).toEqual(2);
        expect(bossMechanics('KING GRUK', 'raid').length).toEqual(3);
        expect(bossMechanics('THE DUSK KING', 'final').length).toEqual(6);
        expect(new Set(bossMechanics('X', 'arch')).size).toEqual(3);
    });

    it('uses authored mechanics for a bespoke raid boss', () => {
        const s = createEncounter('Serrin, Unshadowed', 'raid', [ 'phases', 'telegraph', 'barrier', 'enrage' ]);
        expect(s.mechanics).toEqual([ 'phases', 'telegraph', 'barrier', 'enrage' ]);
        expect(s.enrageTurn).toBe(12);
    });

    it('changes phase at 66% and 33% health', () => {
        const s = withMechanics([ 'phases' ]);
        const rng = seededRng(1);
        expect(encounterTurn(s, 0.9, 100, rng).strengthMult).toEqual(1);
        expect(encounterTurn(s, 0.6, 100, rng).strengthMult).toBeGreaterThan(1);
        expect(s.phase).toEqual(2);
        encounterTurn(s, 0.2, 100, rng);
        expect(s.phase).toEqual(3);
    });

    it('enrages once at the turn limit', () => {
        const s = withMechanics([ 'enrage' ]);
        const rng = seededRng(2);
        let mult = 1;
        for (let i = 0; i < s.enrageTurn + 3; i++) {
            mult *= encounterTurn(s, 1, 100, rng).strengthMult;
        }
        expect(s.enraged).toBe(true);
        expect(mult).toBeCloseTo(1.5);
    });

    it('charges a crushing blow on one turn and lands it the next', () => {
        const s = withMechanics([ 'telegraph' ]);
        const rng = seededRng(3);
        let charged = false;
        for (let i = 0; i < 8 && !charged; i++) {
            charged = encounterTurn(s, 1, 100, rng).skipAttack;
        }
        expect(charged).toBe(true);
        const strike = encounterTurn(s, 1, 100, rng);
        expect(strike.crushing).toBe(true);
        expect(strike.damageMult).toBeCloseTo(2.5);
        expect(2.5 * CRUSH_GUARDED).toBeLessThan(1);
    });

    it('lets a stun break the charge', () => {
        const s = withMechanics([ 'telegraph' ]);
        s.charging = true;
        expect(interruptCharge(s)).toBe(true);
        expect(encounterTurn(s, 1, 100, seededRng(4)).crushing).toBe(false);
        expect(interruptCharge(s)).toBe(false);
    });

    it('raises a barrier at half health that soaks damage', () => {
        const s = withMechanics([ 'barrier' ]);
        encounterTurn(s, 0.4, 1000, seededRng(5));
        expect(s.barrier).toEqual(150);
        expect(absorbWithBarrier(s, 100)).toEqual({ damage: 0, absorbed: 100, broke: false });
        expect(absorbWithBarrier(s, 100)).toEqual({ damage: 50, absorbed: 50, broke: true });
        encounterTurn(s, 0.3, 1000, seededRng(5));
        expect(s.barrier).toEqual(0); // only once
    });

    it('drains health and frenzies at low health', () => {
        expect(drainHeal(withMechanics([ 'drain' ]), 100)).toEqual(30);
        expect(drainHeal(withMechanics([ 'phases' ]), 100)).toEqual(0);
        const s = withMechanics([ 'frenzy' ]);
        const a = encounterTurn(s, 0.2, 100, seededRng(6)).damageMult;
        const b = encounterTurn(s, 0.2, 100, seededRng(6)).damageMult;
        expect(b).toBeGreaterThan(a);
    });

    it('summarises the state for the HUD', () => {
        const s = withMechanics([ 'phases', 'enrage' ]);
        expect(encounterStatus(s)).toContain('PHASE 1');
        expect(encounterStatus(s)).toContain('ENRAGE IN');
    });
});
