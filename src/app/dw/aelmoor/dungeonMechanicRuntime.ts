/**
 * Runtime state for the environmental set-pieces placed by dungeonMechanics.ts.
 *
 * Map rendering owns the visual warning/active effects. This module owns deterministic
 * phase timing and safe interaction decisions so generated hazards can be simulated,
 * tested and synchronized with combat encounters.
 */
import type { DungeonMechanic } from './dungeonMechanics';

export type MechanicPhase = 'safe' | 'warning' | 'active' | 'recovery' | 'disabled';

export interface MechanicRuntimeState {
    id: string;
    phase: MechanicPhase;
    /** Tick at which the current phase began. */
    phaseStartedAt: number;
    /** Number of successful interactions/charges applied to a console. */
    progress: number;
    /** Stable per-mechanic offset prevents every trap firing in unison. */
    offset: number;
    disabled: boolean;
}

export interface MechanicRuntime {
    tick: number;
    states: Record<string, MechanicRuntimeState>;
}

export interface MechanicTickOptions {
    warningTicks?: number;
    activeTicks?: number;
    recoveryTicks?: number;
    safeTicks?: number;
}

export interface MechanicInteractionResult {
    runtime: MechanicRuntime;
    accepted: boolean;
    completed: boolean;
    message: string;
}

const positiveInt = (value: number | undefined, fallback: number): number =>
    Number.isFinite(value) ? Math.max(1, Math.floor(value!)) : fallback;

const hash = (value: string): number => {
    let result = 2166136261;
    for (let i = 0; i < value.length; i++) {
        result ^= value.charCodeAt(i);
        result = Math.imul(result, 16777619);
    }
    return result >>> 0;
};

const INTERACTION_GOALS: Partial<Record<DungeonMechanic['kind'], number>> = {
    pressurePlate: 1,
    floodgate: 1,
    runeLock: 3,
    gearEngine: 3,
    soulConduit: 3,
    crystalReactor: 2,
    wardPylon: 2,
};

/** Create stable runtime state for a generated floor's mechanic plan. */
export const createMechanicRuntime = (mechanics: readonly DungeonMechanic[], tick = 0): MechanicRuntime => {
    const states: Record<string, MechanicRuntimeState> = {};
    for (const mechanic of mechanics) {
        if (!mechanic.id || states[mechanic.id]) continue;
        states[mechanic.id] = {
            id: mechanic.id,
            phase: 'safe',
            phaseStartedAt: Math.max(0, Math.floor(tick)),
            progress: 0,
            offset: hash(mechanic.id) % 8,
            disabled: false,
        };
    }
    return { tick: Math.max(0, Math.floor(tick)), states };
};

/**
 * Advance the floor clock. The same tick + mechanic ID always yields the same phase,
 * which makes replays and multiplayer state reconciliation deterministic.
 */
export const advanceMechanicRuntime = (
    runtime: MechanicRuntime,
    elapsedTicks = 1,
    options: MechanicTickOptions = {},
): MechanicRuntime => {
    const elapsed = Number.isFinite(elapsedTicks) ? Math.max(0, Math.floor(elapsedTicks)) : 0;
    const warning = positiveInt(options.warningTicks, 2);
    const active = positiveInt(options.activeTicks, 2);
    const recovery = positiveInt(options.recoveryTicks, 2);
    const safe = positiveInt(options.safeTicks, 4);
    const cycle = warning + active + recovery + safe;
    const tick = runtime.tick + elapsed;
    const states: Record<string, MechanicRuntimeState> = {};

    for (const [ id, current ] of Object.entries(runtime.states)) {
        if (current.disabled) {
            states[id] = { ...current, phase: 'disabled' };
            continue;
        }
        const phaseTick = ((tick + current.offset) % cycle + cycle) % cycle;
        const phase: MechanicPhase = phaseTick < warning ? 'warning'
            : phaseTick < warning + active ? 'active'
                : phaseTick < warning + active + recovery ? 'recovery' : 'safe';
        states[id] = {
            ...current,
            phase,
            phaseStartedAt: tick - phaseTick,
        };
    }
    return { tick, states };
};

/** Apply a console interaction without mutating the original runtime. */
export const interactWithMechanic = (
    runtime: MechanicRuntime,
    mechanic: DungeonMechanic,
    action: 'interact' | 'attack',
): MechanicInteractionResult => {
    const current = runtime.states[mechanic.id];
    if (!current || current.disabled) {
        return { runtime, accepted: false, completed: false, message: 'The mechanism is already silent.' };
    }
    const attackable = mechanic.kind === 'crystalReactor' || mechanic.kind === 'wardPylon' || mechanic.kind === 'soulConduit';
    if (action === 'attack' !== attackable) {
        return { runtime, accepted: false, completed: false, message: attackable ? 'The exposed core must be struck.' : 'This mechanism must be operated.' };
    }

    const goal = INTERACTION_GOALS[mechanic.kind] ?? 1;
    const progress = Math.min(goal, current.progress + 1);
    const completed = progress >= goal;
    const states = {
        ...runtime.states,
        [mechanic.id]: {
            ...current,
            progress,
            disabled: completed,
            phase: completed ? 'disabled' as const : current.phase,
        },
    };
    return {
        runtime: { ...runtime, states },
        accepted: true,
        completed,
        message: completed ? 'The mechanism powers down.' : `Mechanism progress: ${progress}/${goal}.`,
    };
};

/** True only while a hazard is actively dangerous; warnings remain a readable dodge cue. */
export const isMechanicHazardActive = (runtime: MechanicRuntime, mechanicId: string): boolean =>
    runtime.states[mechanicId]?.phase === 'active';
