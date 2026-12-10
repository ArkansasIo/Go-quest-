/**
 * Zelda-style world puzzle rules for Aelmoor.
 *
 * This is a pure gameplay layer: map scripts supply puzzle definitions and the
 * current map's persisted puzzle state, then apply the returned state. Rendering,
 * animation and audio remain owned by the map/runtime.
 */
export type WorldPuzzleKind = 'switch' | 'pressure-plate' | 'breakable' | 'push-block' | 'key-gate' | 'warp';
export type WorldPuzzleAction = 'activate' | 'step-on' | 'step-off' | 'attack' | 'push' | 'unlock';

export interface WorldPuzzleDef {
    id: string;
    kind: WorldPuzzleKind;
    /** Other puzzle IDs activated by this puzzle (for linked doors and mechanisms). */
    linkedIds?: string[];
    /** Optional story/map flag that must already be true. */
    requiresFlag?: string;
    /** Number of keys consumed by a key gate. Defaults to one. */
    keyCost?: number;
    /** Destination for a warp puzzle. */
    destination?: { map: string; row: number; col: number };
    /** Whether the puzzle can be reset after activation. Defaults to false. */
    resettable?: boolean;
    message?: string;
}

export type WorldPuzzleState = Record<string, boolean>;

export interface WorldPuzzleContext {
    state: WorldPuzzleState;
    flags?: Readonly<Record<string, boolean>>;
    keys?: number;
}

export interface WorldPuzzleResult {
    state: WorldPuzzleState;
    keys: number;
    changed: boolean;
    activated: boolean;
    message?: string;
    warp?: { map: string; row: number; col: number };
}

const validId = (id: string): boolean => /^[a-zA-Z0-9:_-]{1,96}$/.test(id);
const clampKeys = (keys: number): number => Math.max(0, Math.floor(Number.isFinite(keys) ? keys : 0));

/** Apply one player interaction without mutating the supplied save state. */
export const resolveWorldPuzzle = (
    puzzle: WorldPuzzleDef,
    action: WorldPuzzleAction,
    context: WorldPuzzleContext,
): WorldPuzzleResult => {
    if (!validId(puzzle.id)) {
        throw new Error(`Invalid world puzzle id: ${puzzle.id}`);
    }
    const state = { ...context.state };
    const keys = clampKeys(context.keys ?? 0);
    const wasActive = state[puzzle.id] === true;
    const blocked = !!puzzle.requiresFlag && context.flags?.[puzzle.requiresFlag] !== true;
    const unchanged = (message?: string): WorldPuzzleResult => ({
        state, keys, changed: false, activated: false, message,
    });

    if (blocked) {
        return unchanged('The mechanism is sealed by an unseen force.');
    }

    let nextActive = wasActive;
    switch (puzzle.kind) {
        case 'switch':
            if (action !== 'activate' || (wasActive && !puzzle.resettable)) return unchanged();
            nextActive = !wasActive;
            break;
        case 'pressure-plate':
            if (action !== 'step-on' && action !== 'step-off') return unchanged();
            nextActive = action === 'step-on';
            break;
        case 'breakable':
            if (action !== 'attack' || wasActive) return unchanged();
            nextActive = true;
            break;
        case 'push-block':
            if (action !== 'push' || wasActive) return unchanged();
            nextActive = true;
            break;
        case 'key-gate': {
            if (action !== 'unlock' || wasActive) return unchanged();
            const requestedCost = puzzle.keyCost ?? 1;
            const cost = Math.max(1, Math.floor(Number.isFinite(requestedCost) ? requestedCost : 1));
            if (keys < cost) return unchanged('A key is required to open this gate.');
            state[puzzle.id] = true;
            for (const id of puzzle.linkedIds ?? []) {
                if (validId(id)) state[id] = true;
            }
            return { state, keys: keys - cost, changed: true, activated: true, message: puzzle.message ?? 'The gate unlocks.' };
        }
        case 'warp':
            if (action !== 'activate' && action !== 'step-on') return unchanged();
            if (!puzzle.destination || !puzzle.destination.map || !Number.isInteger(puzzle.destination.row) || puzzle.destination.row < 0 || !Number.isInteger(puzzle.destination.col) || puzzle.destination.col < 0) {
                return unchanged('The waystone is dormant.');
            }
            return {
                state, keys, changed: false, activated: true,
                message: puzzle.message ?? 'The waystone carries thee away.',
                warp: { ...puzzle.destination },
            };
    }

    if (nextActive === wasActive) return unchanged();
    state[puzzle.id] = nextActive;
    if (nextActive) {
        for (const id of puzzle.linkedIds ?? []) {
            if (validId(id)) state[id] = true;
        }
    }
    return {
        state, keys, changed: true, activated: nextActive,
        message: puzzle.message ?? (nextActive ? 'A hidden mechanism clicks into place.' : 'The mechanism resets.'),
    };
};
