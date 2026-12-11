import { describe, expect, it } from 'vitest';
import {
    advanceMapMechanics, createMapMechanicState, ensureMapMechanicState,
    interactWithDungeonMechanic, interactWithWorldPuzzle, isMapHazardActive, restoreWorldMechanicSave,
} from './worldMechanicSystem';
import type { DungeonMechanic } from './dungeonMechanics';

const plate: DungeonMechanic = {
    id: 'dungeon_mechanic_1', kind: 'pressurePlate', title: 'Pressure Plate', description: 'A floor plate.',
    row: 4, col: 5, roomIndex: 1, difficulty: 1,
};

describe('world mechanic save orchestration', () => {
    it('creates map-scoped state and adds newly generated mechanics without losing progress', () => {
        const first = ensureMapMechanicState({}, 'crypt', [ plate ]);
        const progressed = interactWithDungeonMechanic(first, 'crypt', plate, 'interact');
        const next = ensureMapMechanicState(progressed.save, 'crypt', [ plate, { ...plate, id: 'new_plate' } ]);
        expect(next.crypt?.dungeonRuntime.states[plate.id]?.disabled).toBe(true);
        expect(next.crypt?.dungeonRuntime.states.new_plate).toBeDefined();
    });

    it('persists puzzle changes independently for each map', () => {
        const result = interactWithWorldPuzzle({}, 'elderwood', { id: 'west_switch', kind: 'switch' }, 'activate');
        expect(result.result.changed).toBe(true);
        expect(result.save.elderwood?.puzzleState.west_switch).toBe(true);
        expect(result.save.hollowmere).toBeUndefined();
    });

    it('does not consume keys when a gate cannot be opened', () => {
        const result = interactWithWorldPuzzle({}, 'crypt', { id: 'iron_gate', kind: 'key-gate', keyCost: 2 }, 'unlock', { keys: 1 });
        expect(result.result.changed).toBe(false);
        expect(result.result.keys).toBe(1);
    });

    it('keeps hazard clocks deterministic and advances them by simulation ticks', () => {
        const initial = { crypt: createMapMechanicState([ plate ]) };
        const one = advanceMapMechanics(initial, 'crypt', 3);
        const two = advanceMapMechanics(initial, 'crypt', 3);
        expect(one).toEqual(two);
        expect(one.crypt?.dungeonRuntime.tick).toBe(3);
    });

    it('restores only valid save fields and drops malformed entries', () => {
        const restored = restoreWorldMechanicSave({
            crypt: { puzzleState: { door: true, bad: 'yes' }, dungeonRuntime: { tick: 7, states: {} } },
            ['../bad']: { puzzleState: {}, dungeonRuntime: { tick: 0, states: {} } },
        });
        expect(restored.crypt?.puzzleState).toEqual({ door: true });
        expect(restored['../bad']).toBeUndefined();
        expect(restored.crypt?.dungeonRuntime.tick).toBe(7);
    });

    it('reports only active hazard phases as dangerous', () => {
        const save = { crypt: createMapMechanicState([ plate ]) };
        expect(isMapHazardActive(save, 'crypt', plate.id)).toBe(false);
    });
});
