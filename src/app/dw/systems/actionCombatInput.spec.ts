import { describe, expect, it } from 'vitest';
import { NO_INPUT } from './actionCombat';
import { consumeTouchActions, mergeActionInput } from './actionCombatInput';

describe('action combat input', () => {
    it('combines keyboard movement with touch attack and guard', () => {
        expect(mergeActionInput({ ...NO_INPUT, dx: -1 }, { attack: true, guard: true })).toMatchObject({
            dx: -1, attack: true, guard: true, dodge: false,
        });
    });

    it('lets touch direction and skill selection override keyboard input', () => {
        expect(mergeActionInput({ ...NO_INPUT, dx: 1, skill: 0 }, { dx: 0, dy: -1, skill: 3 })).toMatchObject({
            dx: 0, dy: -1, skill: 3,
        });
    });

    it('clamps virtual joystick values to the supported input range', () => {
        expect(mergeActionInput(NO_INPUT, { dx: 8, dy: -5 })).toMatchObject({ dx: 1, dy: -1 });
    });

    it('consumes touch skill, dodge and potion presses after one frame', () => {
        const next = consumeTouchActions({ dx: 1, attack: true, skill: 2, dodge: true, potion: true });
        expect(next).toMatchObject({ dx: 1, attack: true, dodge: false, potion: false });
        expect(next.skill).toBeUndefined();
    });

    it('does not erase held movement or attack when consuming a tap action', () => {
        expect(consumeTouchActions({ dx: -1, dy: 1, attack: true, guard: true })).toMatchObject({
            dx: -1, dy: 1, attack: true, guard: true,
        });
    });
});
