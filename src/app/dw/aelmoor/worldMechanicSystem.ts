/**
 * Save-ready orchestration for Aelmoor's overworld puzzles and dungeon machinery.
 *
 * The game loop owns when ticks advance and the map/NPC layer owns presentation.
 * This module keeps all gameplay transitions pure and serializable so the same
 * state can be restored after loading or reconciled by an online world server.
 */
import type { DungeonMechanic } from './dungeonMechanics';
import {
    advanceMechanicRuntime, createMechanicRuntime, interactWithMechanic,
    isMechanicHazardActive, type MechanicRuntime, type MechanicTickOptions,
} from './dungeonMechanicRuntime';
import {
    resolveWorldPuzzle, type WorldPuzzleAction, type WorldPuzzleContext,
    type WorldPuzzleDef, type WorldPuzzleResult, type WorldPuzzleState,
} from './worldPuzzles';

export interface SavedMapMechanicState {
    puzzleState: WorldPuzzleState;
    dungeonRuntime: MechanicRuntime;
}

export type WorldMechanicSaveData = Record<string, SavedMapMechanicState>;

export interface WorldMechanicTransition {
    save: WorldMechanicSaveData;
    result: WorldPuzzleResult;
}

const validMapId = (id: string): boolean => typeof id === 'string' && /^[a-zA-Z0-9:_-]{1,128}$/.test(id);
const safeTick = (tick: number): number => Number.isFinite(tick) ? Math.max(0, Math.floor(tick)) : 0;

/** Create an empty map state from its generated dungeon plan. */
export const createMapMechanicState = (
    mechanics: readonly DungeonMechanic[] = [],
    tick = 0,
): SavedMapMechanicState => ({
    puzzleState: {},
    dungeonRuntime: createMechanicRuntime(mechanics, safeTick(tick)),
});

/** Restore untrusted save data, keeping only structurally valid state. */
export const restoreWorldMechanicSave = (value: unknown): WorldMechanicSaveData => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
    const restored: WorldMechanicSaveData = {};
    for (const [ mapId, raw ] of Object.entries(value as Record<string, unknown>)) {
        if (!validMapId(mapId) || !raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
        const entry = raw as Record<string, unknown>;
        const rawPuzzle = entry.puzzleState;
        const puzzleState: WorldPuzzleState = {};
        if (rawPuzzle && typeof rawPuzzle === 'object' && !Array.isArray(rawPuzzle)) {
            for (const [ id, active ] of Object.entries(rawPuzzle as Record<string, unknown>)) {
                if (/^[a-zA-Z0-9:_-]{1,96}$/.test(id) && typeof active === 'boolean') puzzleState[id] = active;
            }
        }
        const rawRuntime = entry.dungeonRuntime as Partial<MechanicRuntime> | undefined;
        const runtimeStates: MechanicRuntime['states'] = {};
        if (rawRuntime?.states && typeof rawRuntime.states === 'object') {
            for (const [ id, rawState ] of Object.entries(rawRuntime.states)) {
                if (!/^[a-zA-Z0-9:_-]{1,96}$/.test(id) || !rawState || typeof rawState !== 'object') continue;
                const state = rawState as unknown as Record<string, unknown>;
                const phase = state.phase;
                if (![ 'safe', 'warning', 'active', 'recovery', 'disabled' ].includes(String(phase))) continue;
                runtimeStates[id] = {
                    id,
                    phase: phase as MechanicRuntime['states'][string]['phase'],
                    phaseStartedAt: safeTick(Number(state.phaseStartedAt)),
                    progress: Math.max(0, Math.floor(Number.isFinite(state.progress) ? Number(state.progress) : 0)),
                    offset: Math.max(0, Math.floor(Number.isFinite(state.offset) ? Number(state.offset) : 0)) % 8,
                    disabled: state.disabled === true || phase === 'disabled',
                };
            }
        }
        restored[mapId] = {
            puzzleState,
            dungeonRuntime: { tick: safeTick(Number(rawRuntime?.tick)), states: runtimeStates },
        };
    }
    return restored;
};

/** Ensure the requested map exists and includes every mechanic in the current generated plan. */
export const ensureMapMechanicState = (
    save: WorldMechanicSaveData,
    mapId: string,
    mechanics: readonly DungeonMechanic[] = [],
): WorldMechanicSaveData => {
    if (!validMapId(mapId)) throw new Error(`Invalid map id: ${mapId}`);
    const current = save[mapId] ?? createMapMechanicState(mechanics);
    const runtime = { ...current.dungeonRuntime, states: { ...current.dungeonRuntime.states } };
    for (const [ id, state ] of Object.entries(createMechanicRuntime(mechanics).states)) {
        runtime.states[id] ??= state;
    }
    return { ...save, [mapId]: { puzzleState: { ...current.puzzleState }, dungeonRuntime: runtime } };
};

/** Resolve a puzzle interaction and store its state under the active map. */
export const interactWithWorldPuzzle = (
    save: WorldMechanicSaveData,
    mapId: string,
    puzzle: WorldPuzzleDef,
    action: WorldPuzzleAction,
    context: Omit<WorldPuzzleContext, 'state'> = {},
): WorldMechanicTransition => {
    const current = save[mapId] ?? createMapMechanicState();
    const result = resolveWorldPuzzle(puzzle, action, { ...context, state: current.puzzleState });
    return {
        save: result.changed ? { ...save, [mapId]: { ...current, puzzleState: result.state } } : save,
        result,
    };
};

/** Advance one map's deterministic dungeon hazard clock by simulation ticks, not render frames. */
export const advanceMapMechanics = (
    save: WorldMechanicSaveData,
    mapId: string,
    elapsedTicks = 1,
    options: MechanicTickOptions = {},
): WorldMechanicSaveData => {
    const current = save[mapId] ?? createMapMechanicState();
    return {
        ...save,
        [mapId]: {
            ...current,
            dungeonRuntime: advanceMechanicRuntime(current.dungeonRuntime, elapsedTicks, options),
        },
    };
};

/** Operate or attack a generated mechanism console; progress survives save/load. */
export const interactWithDungeonMechanic = (
    save: WorldMechanicSaveData,
    mapId: string,
    mechanic: DungeonMechanic,
    action: 'interact' | 'attack',
): { save: WorldMechanicSaveData; accepted: boolean; completed: boolean; message: string } => {
    const current = save[mapId] ?? createMapMechanicState([ mechanic ]);
    const result = interactWithMechanic(current.dungeonRuntime, mechanic, action);
    return {
        save: result.accepted ? { ...save, [mapId]: { ...current, dungeonRuntime: result.runtime } } : save,
        accepted: result.accepted,
        completed: result.completed,
        message: result.message,
    };
};

export const isMapHazardActive = (save: WorldMechanicSaveData, mapId: string, mechanicId: string): boolean =>
    isMechanicHazardActive(save[mapId]?.dungeonRuntime ?? createMapMechanicState().dungeonRuntime, mechanicId);
