import type { MechanicId } from '../aelmoor/encounters';
import type { Rng } from './rng';

export type ActionBossEvent =
    | { type: 'phase' | 'enrage' | 'barrier' | 'frenzy'; message: string; value?: number }
    | { type: 'charge'; message: string; duration: number; radius: number; power: number }
    | { type: 'crush'; message: string; radius: number; power: number }
    | { type: 'drain'; amount: number };

export interface ActionBossState {
    readonly mechanics: readonly MechanicId[];
    elapsed: number;
    phase: 1 | 2 | 3;
    enraged: boolean;
    barrier: number;
    barrierUsed: boolean;
    charging: boolean;
    chargeTime: number;
    chargeRadius: number;
    chargePower: number;
    frenzyStacks: number;
    attackMultiplier: number;
    nextSpecial: number;
}

const has = (s: ActionBossState, id: MechanicId) => s.mechanics.includes(id);
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));

/** Real-time replacement for turn-count boss mechanics. All timers are seconds. */
export const createActionBossState = (mechanics: readonly MechanicId[]): ActionBossState => ({
    mechanics: [...mechanics], elapsed: 0, phase: 1, enraged: false, barrier: 0, barrierUsed: false,
    charging: false, chargeTime: 0, chargeRadius: 1.35, chargePower: 1, frenzyStacks: 0,
    attackMultiplier: 1, nextSpecial: 5,
});

export const stepActionBoss = (
    state: ActionBossState, deltaSeconds: number, hpRatio: number, maxHp: number, rng: Rng,
): ActionBossEvent[] => {
    const dt = clamp(deltaSeconds, 0, 0.1);
    state.elapsed += dt;
    const events: ActionBossEvent[] = [];
    if (has(state, 'phases')) {
        const next = hpRatio <= 0.33 ? 3 : hpRatio <= 0.66 ? 2 : 1;
        if (next > state.phase) {
            state.phase = next;
            state.attackMultiplier *= 1.15;
            events.push({ type: 'phase', message: next === 3 ? 'The boss enters its final phase!' : `The boss enters phase ${next}!`, value: next });
        }
    }
    if (has(state, 'enrage') && !state.enraged && state.elapsed >= 60) {
        state.enraged = true;
        state.attackMultiplier *= 1.5;
        events.push({ type: 'enrage', message: 'The boss becomes ENRAGED!' });
    }
    if (has(state, 'barrier') && !state.barrierUsed && hpRatio <= 0.5) {
        state.barrierUsed = true;
        state.barrier = Math.max(1, Math.round(maxHp * 0.15));
        events.push({ type: 'barrier', message: `The boss raises a ${state.barrier} point barrier!`, value: state.barrier });
    }
    if (has(state, 'frenzy') && hpRatio <= 0.25) {
        state.frenzyStacks = Math.min(10, state.frenzyStacks + dt);
        state.attackMultiplier = Math.max(state.attackMultiplier, 1 + state.frenzyStacks * 0.1);
        if (state.frenzyStacks > 0 && state.frenzyStacks <= dt + 0.0001) {
            events.push({ type: 'frenzy', message: 'The boss flies into a frenzy!' });
        }
    }
    if (has(state, 'telegraph')) {
        state.chargeTime = Math.max(0, state.chargeTime - dt);
        if (!state.charging && state.elapsed >= state.nextSpecial) {
            state.charging = true;
            state.chargeTime = 1.15;
            state.nextSpecial = state.elapsed + 8 + rng() * 4;
            state.chargePower = state.attackMultiplier * 2.5;
            events.push({ type: 'charge', message: 'The boss gathers power! Leave the marked area or dodge!', duration: state.chargeTime, radius: state.chargeRadius, power: state.chargePower });
        } else if (state.charging && state.chargeTime <= 0) {
            state.charging = false;
            events.push({ type: 'crush', message: 'The boss unleashes a crushing blow!', radius: state.chargeRadius, power: state.chargePower });
        }
    }
    return events;
};

/** Absorb a player's hit with the active boss barrier. */
export const absorbActionBossBarrier = (state: ActionBossState, incoming: number): { damage: number; absorbed: number; broke: boolean } => {
    if (state.barrier <= 0 || incoming <= 0) return { damage: incoming, absorbed: 0, broke: false };
    const absorbed = Math.min(state.barrier, incoming);
    state.barrier -= absorbed;
    return { damage: incoming - absorbed, absorbed, broke: state.barrier === 0 };
};

/** Boss life drain is based on damage actually dealt to the player. */
export const actionBossDrain = (state: ActionBossState, damage: number): number =>
    has(state, 'drain') ? Math.floor(Math.max(0, damage) * 0.3) : 0;
