import { describe, expect, it } from 'vitest';
import { resolveWorldPuzzle } from './worldPuzzles';

describe('Zelda-style world puzzles', () => {
    it('toggles a switch and activates linked doors without mutating the input', () => {
        const state = { oldDoor: false };
        const result = resolveWorldPuzzle(
            { id: 'lever-east', kind: 'switch', linkedIds: [ 'oldDoor' ] },
            'activate',
            { state },
        );
        expect(result.state).toEqual({ oldDoor: true, ['lever-east']: true });
        expect(state).toEqual({ oldDoor: false });
        expect(result.changed).toBe(true);
    });

    it('supports pressure plates that release when the player steps away', () => {
        const puzzle = { id: 'plate-a', kind: 'pressure-plate' as const };
        const pressed = resolveWorldPuzzle(puzzle, 'step-on', { state: {} });
        const released = resolveWorldPuzzle(puzzle, 'step-off', { state: pressed.state });
        expect(pressed.state['plate-a']).toBe(true);
        expect(released.state['plate-a']).toBe(false);
    });

    it('lets attacks break objects and push actions move blocks once', () => {
        const breakable = resolveWorldPuzzle({ id: 'cracked-wall', kind: 'breakable' }, 'attack', { state: {} });
        const block = resolveWorldPuzzle({ id: 'stone-block', kind: 'push-block' }, 'push', { state: {} });
        expect(breakable.activated).toBe(true);
        expect(block.activated).toBe(true);
        expect(resolveWorldPuzzle({ id: 'cracked-wall', kind: 'breakable' }, 'attack', { state: breakable.state }).changed).toBe(false);
    });

    it('consumes the configured number of keys when a gate opens', () => {
        const puzzle = { id: 'crypt-gate', kind: 'key-gate' as const, keyCost: 2, linkedIds: [ 'crypt-door' ] };
        const denied = resolveWorldPuzzle(puzzle, 'unlock', { state: {}, keys: 1 });
        expect(denied.keys).toBe(1);
        expect(denied.activated).toBe(false);
        const opened = resolveWorldPuzzle(puzzle, 'unlock', { state: {}, keys: 3 });
        expect(opened.keys).toBe(1);
        expect(opened.state['crypt-gate']).toBe(true);
        expect(opened.state['crypt-door']).toBe(true);
    });

    it('requires story flags before allowing a mechanism to activate', () => {
        const puzzle = { id: 'sealed-altar', kind: 'switch' as const, requiresFlag: 'foundRune' };
        expect(resolveWorldPuzzle(puzzle, 'activate', { state: {} }).activated).toBe(false);
        expect(resolveWorldPuzzle(puzzle, 'activate', { state: {}, flags: { foundRune: true } }).activated).toBe(true);
    });

    it('returns a validated warp destination without changing puzzle state', () => {
        const result = resolveWorldPuzzle(
            { id: 'moonwell', kind: 'warp', destination: { map: 'moon-temple', row: 8, col: 12 } },
            'step-on',
            { state: {} },
        );
        expect(result.warp).toEqual({ map: 'moon-temple', row: 8, col: 12 });
        expect(result.changed).toBe(false);
    });
});
