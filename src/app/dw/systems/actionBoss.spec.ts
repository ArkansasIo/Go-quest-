import { describe, expect, it } from 'vitest';
import { absorbActionBossBarrier, actionBossDrain, createActionBossState, stepActionBoss } from './actionBoss';
import { seededRng } from './rng';

describe('real-time boss mechanics', () => {
    it('transitions phases from health thresholds, not turns', () => {
        const state = createActionBossState([ 'phases' ]);
        expect(stepActionBoss(state, 16, 0.6, 1000, seededRng(1))[0]?.type).toBe('phase');
        expect(state.phase).toBe(2);
        expect(stepActionBoss(state, 16, 0.3, 1000, seededRng(1))[0]?.type).toBe('phase');
        expect(state.phase).toBe(3);
    });
    it('enrages after elapsed combat time', () => {
        const state = createActionBossState([ 'enrage' ]);
        expect(stepActionBoss(state, 59.9, 1, 1000, seededRng(2)).some((e) => e.type === 'enrage')).toBe(false);
        expect(stepActionBoss(state, 0.2, 1, 1000, seededRng(2)).some((e) => e.type === 'enrage')).toBe(true);
    });
    it('raises and consumes a barrier', () => {
        const state = createActionBossState([ 'barrier' ]);
        stepActionBoss(state, 0.05, 0.5, 1000, seededRng(3));
        expect(state.barrier).toBe(150);
        expect(absorbActionBossBarrier(state, 200)).toEqual({ damage: 50, absorbed: 150, broke: true });
    });
    it('applies drain to damage received by the player', () => {
        expect(actionBossDrain(createActionBossState([ 'drain' ]), 100)).toBe(30);
    });
    it('creates telegraphed real-time attacks', () => {
        const state = createActionBossState([ 'telegraph' ]);
        const charge = stepActionBoss(state, 5.1, 1, 1000, seededRng(4)).find((e) => e.type === 'charge');
        expect(charge?.type).toBe('charge');
        const crush = stepActionBoss(state, 1.2, 1, 1000, seededRng(4)).find((e) => e.type === 'crush');
        expect(crush?.type).toBe('crush');
    });
});
