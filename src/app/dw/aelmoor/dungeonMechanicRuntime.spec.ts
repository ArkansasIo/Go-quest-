import { describe, expect, it } from 'vitest';
import { advanceMechanicRuntime, createMechanicRuntime, interactWithMechanic, isMechanicHazardActive } from './dungeonMechanicRuntime';
import type { DungeonMechanic } from './dungeonMechanics';

const mechanic = (kind: DungeonMechanic['kind'], id = 'test-mechanic'): DungeonMechanic => ({
    id, kind, title: 'Test mechanism', description: 'Test fixture', row: 4, col: 5, roomIndex: 1, difficulty: 4,
});

describe('dungeon mechanic runtime', () => {
    it('creates stable state and does not mutate the supplied plan', () => {
        const plan = [ mechanic('spikeLane') ];
        const runtime = createMechanicRuntime(plan, 12);
        expect(runtime.tick).toBe(12);
        expect(runtime.states['test-mechanic'].phase).toBe('safe');
        expect(plan).toHaveLength(1);
    });

    it('cycles through warning, active, recovery and safe phases deterministically', () => {
        const plan = [ mechanic('spikeLane') ];
        const first = createMechanicRuntime(plan);
        const offset = first.states['test-mechanic'].offset;
        const cycle = 10;
        const at = (tick: number) => advanceMechanicRuntime(first, tick, {
            warningTicks: 2, activeTicks: 2, recoveryTicks: 2, safeTicks: 4,
        }).states['test-mechanic'].phase;
        expect(at((cycle - offset) % cycle)).toBe('warning');
        expect(at((cycle + 2 - offset + cycle) % cycle)).toBe('active');
        expect(at((cycle + 4 - offset + cycle) % cycle)).toBe('recovery');
        expect(at((cycle + 6 - offset + cycle) % cycle)).toBe('safe');
        expect(first.tick).toBe(0);
    });

    it('requires repeated operations for complex locks and disables them on completion', () => {
        const lock = mechanic('runeLock', 'vault-lock');
        let runtime = createMechanicRuntime([ lock ]);
        for (let i = 0; i < 2; i++) {
            const result = interactWithMechanic(runtime, lock, 'interact');
            expect(result.accepted).toBe(true);
            expect(result.completed).toBe(false);
            runtime = result.runtime;
        }
        const completed = interactWithMechanic(runtime, lock, 'interact');
        expect(completed.completed).toBe(true);
        expect(completed.runtime.states['vault-lock'].phase).toBe('disabled');
        expect(interactWithMechanic(completed.runtime, lock, 'interact').accepted).toBe(false);
    });

    it('requires attacks against exposed cores and operations against consoles', () => {
        const core = mechanic('crystalReactor', 'reactor');
        const runtime = createMechanicRuntime([ core ]);
        expect(interactWithMechanic(runtime, core, 'interact').accepted).toBe(false);
        expect(interactWithMechanic(runtime, core, 'attack').accepted).toBe(true);
        expect(isMechanicHazardActive(runtime, 'reactor')).toBe(false);
    });

    it('treats warning as a cue rather than damage and only active phase as hazardous', () => {
        const spike = mechanic('spikeLane');
        const runtime = createMechanicRuntime([ spike ]);
        const offset = runtime.states[spike.id].offset;
        const warning = advanceMechanicRuntime(runtime, (10 - offset) % 10, {
            warningTicks: 2, activeTicks: 2, recoveryTicks: 2, safeTicks: 4,
        });
        const active = advanceMechanicRuntime(runtime, (12 - offset + 10) % 10, {
            warningTicks: 2, activeTicks: 2, recoveryTicks: 2, safeTicks: 4,
        });
        expect(warning.states[spike.id].phase).toBe('warning');
        expect(isMechanicHazardActive(warning, spike.id)).toBe(false);
        expect(isMechanicHazardActive(active, spike.id)).toBe(true);
    });
});
