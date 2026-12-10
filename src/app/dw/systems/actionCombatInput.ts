import type { ActionInput } from './actionCombat';

/**
 * Combines keyboard/controller input with the virtual touch controls.
 * Touch input takes precedence for direction and selected skill; held actions are
 * combined so a physical controller and touch button can be used together.
 */
export const mergeActionInput = (primary: ActionInput, touch: Partial<ActionInput>): ActionInput => ({
    dx: Math.max(-1, Math.min(1, touch.dx ?? primary.dx)),
    dy: Math.max(-1, Math.min(1, touch.dy ?? primary.dy)),
    attack: primary.attack || !!touch.attack,
    heavy: !!primary.heavy || !!touch.heavy,
    guard: !!primary.guard || !!touch.guard,
    dodge: primary.dodge || !!touch.dodge,
    skill: touch.skill ?? primary.skill,
    potion: primary.potion || !!touch.potion,
});

/** Clears one-shot touch actions after one simulation read, keeping held controls. */
export const consumeTouchActions = (touch: Partial<ActionInput>): Partial<ActionInput> => ({
    ...touch,
    skill: undefined,
    dodge: false,
    potion: false,
});
