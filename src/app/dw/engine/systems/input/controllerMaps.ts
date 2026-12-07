/**
 * Button layouts for every controller the game supports: PS5 DualSense (and any standard
 * gamepad), touch screens, mouse and keyboard. Each control resolves to one of the game's
 * key codes, so every screen that reads the keyboard works with every controller.
 *
 * Everything here is pure, so it can be unit tested without a browser.
 */
import type { Bindings, HotkeyAction } from '../../../aelmoor/keybinds';
import { CORE_KEYCODE, CoreControl } from '../../../aelmoor/interfaceKit';

/** What a controller button does: a core control, a field hotkey, or the minimap toggle. */
export type ControlAction = CoreControl | HotkeyAction | 'minimap';

/** Key code of the minimap toggle (N). */
export const MINIMAP_KEYCODE = 78;

/** The game key code for an action, using the player's current hotkey bindings. */
export const keyCodeFor = (action: ControlAction, bindings: Bindings): number => {
    if (action === 'minimap') {
        return MINIMAP_KEYCODE;
    }
    if (action in CORE_KEYCODE) {
        return CORE_KEYCODE[action as CoreControl];
    }
    return bindings[action as HotkeyAction];
};

// ------------------------------------------------------------------------------ gamepad

export type PadFamily = 'playstation' | 'xbox' | 'generic';

export interface PadButtonDef {
    /** Index in the W3C "standard" gamepad mapping. */
    index: number;
    /** Name on a PS5 DualSense. */
    ps: string;
    /** Name on an Xbox-style pad. */
    xbox: string;
    action: ControlAction;
    label: string;
}

/**
 * The PS5 DualSense layout (W3C standard mapping, which Chrome, Edge, Firefox and Safari use
 * for the DualSense). Other standard pads get the same buttons in the same places.
 */
export const PAD_LAYOUT: PadButtonDef[] = [
    { index: 0, ps: 'CROSS', xbox: 'A', action: 'confirm', label: 'CONFIRM' },
    { index: 1, ps: 'CIRCLE', xbox: 'B', action: 'cancel', label: 'CANCEL / BACK' },
    { index: 2, ps: 'SQUARE', xbox: 'X', action: 'talk', label: 'TALK' },
    { index: 3, ps: 'TRIANGLE', xbox: 'Y', action: 'start', label: 'COMMAND MENU' },
    { index: 4, ps: 'L1', xbox: 'LB', action: 'items', label: 'ITEMS' },
    { index: 5, ps: 'R1', xbox: 'RB', action: 'spells', label: 'SPELLS' },
    { index: 6, ps: 'L2', xbox: 'LT', action: 'equip', label: 'EQUIPMENT' },
    { index: 7, ps: 'R2', xbox: 'RT', action: 'status', label: 'STATUS' },
    { index: 8, ps: 'CREATE', xbox: 'VIEW', action: 'map', label: 'WORLD MAP' },
    { index: 9, ps: 'OPTIONS', xbox: 'MENU', action: 'hub', label: 'ADVENTURER MENU' },
    { index: 10, ps: 'L3', xbox: 'LS', action: 'codex', label: 'CODEX JOURNAL' },
    { index: 11, ps: 'R3', xbox: 'RS', action: 'minimap', label: 'MINIMAP' },
    { index: 12, ps: 'D-PAD UP', xbox: 'D-PAD UP', action: 'up', label: 'MOVE / CHOOSE' },
    { index: 13, ps: 'D-PAD DOWN', xbox: 'D-PAD DOWN', action: 'down', label: 'MOVE / CHOOSE' },
    { index: 14, ps: 'D-PAD LEFT', xbox: 'D-PAD LEFT', action: 'left', label: 'MOVE / CHOOSE' },
    { index: 15, ps: 'D-PAD RIGHT', xbox: 'D-PAD RIGHT', action: 'right', label: 'MOVE / CHOOSE' },
    { index: 16, ps: 'PS', xbox: 'GUIDE', action: 'controls', label: 'CONTROLS' },
    { index: 17, ps: 'TOUCHPAD', xbox: '-', action: 'map', label: 'WORLD MAP' },
];

/** The right stick is a quick-action wheel. */
export const RIGHT_STICK: Record<'up' | 'down' | 'left' | 'right', { action: ControlAction; label: string }> = {
    up: { action: 'stairs', label: 'STAIRS' },
    down: { action: 'take', label: 'TAKE / CHEST' },
    left: { action: 'door', label: 'OPEN DOOR' },
    right: { action: 'search', label: 'SEARCH' },
};

/** Stick dead zone (0-1). */
export const STICK_DEAD_ZONE = 0.5;

/** Analog trigger press threshold (0-1). */
export const TRIGGER_THRESHOLD = 0.4;

/** A stick position to a direction, or undefined inside the dead zone. */
export const stickToDirection = (x: number, y: number, deadZone = STICK_DEAD_ZONE): 'up' | 'down' | 'left' | 'right' | undefined => {
    if (Math.hypot(x, y) < deadZone) {
        return undefined;
    }
    return Math.abs(x) > Math.abs(y) ? x > 0 ? 'right' : 'left' : y > 0 ? 'down' : 'up';
};

/** Which kind of pad a Gamepad.id describes (for button names). */
export const padFamily = (id: string): PadFamily => {
    const s = id.toLowerCase();
    if (/dualsense|dualshock|playstation|wireless controller|054c/.test(s)) {
        return 'playstation';
    }
    if (/xbox|xinput|045e/.test(s)) {
        return 'xbox';
    }
    return 'generic';
};

/** Whether a Gamepad.id is a PS5 DualSense or DualSense Edge (Sony 054c, product 0ce6 / 0df2). */
export const isDualSense = (id: string): boolean => /dualsense/i.test(id) || /054c[^0-9a-f]*(?:product:?\s*)?(0ce6|0df2)/i.test(id);

/** Button name for the pad family. */
export const buttonName = (def: PadButtonDef, family: PadFamily): string => family === 'xbox' ? def.xbox : def.ps;

export interface PadButtonState {
    pressed: boolean;
    value?: number;
}

/** Player's own button assignments: pad button index to action. */
export type PadRemap = Partial<Record<number, ControlAction>>;

/** Buttons the player may reassign (face buttons, shoulders, sticks, CREATE/OPTIONS). */
export const REMAPPABLE_BUTTONS = [ 0, 1, 2, 3, 4, 5, 8, 9, 10, 11 ];

/** Actions a pad button can be given. */
export const PAD_ACTIONS: ControlAction[] = [ 'confirm', 'cancel', 'talk', 'start', 'items', 'spells', 'equip', 'status', 'map', 'hub', 'codex', 'minimap' ];

/** The action a button does, with the player's remap applied. */
export const padAction = (def: PadButtonDef, remap?: PadRemap): ControlAction => remap?.[def.index] ?? def.action;

/** Swaps CONFIRM and CANCEL (the Nintendo-style layout), keeping other remaps. */
export const swapConfirmCancel = (remap: PadRemap): PadRemap => {
    const out = { ...remap };
    const confirm = padAction(PAD_LAYOUT[0], remap);
    const cancel = padAction(PAD_LAYOUT[1], remap);
    out[0] = cancel;
    out[1] = confirm;
    return out;
};

/** Every game key code a pad is holding right now. */
export const padKeyCodes = (buttons: readonly (PadButtonState | undefined)[], axes: readonly number[], bindings: Bindings, remap?: PadRemap): Set<number> => {
    const out = new Set<number>();
    const held = (index: number): boolean => {
        const b = buttons[index];
        return !!b && (b.pressed || (b.value ?? 0) >= TRIGGER_THRESHOLD);
    };
    // Hold LT/L2 for skill slots 1-4 or RT/R2 for slots 5-8, then press a face button.
    // A trigger modifier suppresses its normal EQUIPMENT/STATUS action while held.
    const leftSkillLayer = held(6);
    const rightSkillLayer = held(7);
    const faceButtonHeld = [ 0, 1, 2, 3 ].some(held);
    for (const def of PAD_LAYOUT) {
        const b = buttons[def.index];
        if (!b || !(b.pressed || (b.value ?? 0) >= TRIGGER_THRESHOLD)) {
            continue;
        }
        if (def.index === 6 || def.index === 7) {
            // Triggers are modifiers while any face button is held; on their own they
            // retain their normal EQUIPMENT / STATUS action.
            if (!faceButtonHeld) {
                out.add(keyCodeFor(def.action, bindings));
            }
            continue;
        }
        if (def.index <= 3 && (leftSkillLayer || rightSkillLayer)) {
            out.add(49 + def.index + (rightSkillLayer ? 4 : 0));
            continue;
        }
        out.add(keyCodeFor(padAction(def, remap), bindings));
    }
    const move = stickToDirection(axes[0] ?? 0, axes[1] ?? 0);
    if (move) {
        out.add(CORE_KEYCODE[move]);
    }
    const quick = stickToDirection(axes[2] ?? 0, axes[3] ?? 0);
    if (quick) {
        out.add(keyCodeFor(RIGHT_STICK[quick].action, bindings));
    }
    return out;
};

/** Which key codes went down and which came up between two frames. */
export const diffKeys = (before: ReadonlySet<number>, now: ReadonlySet<number>): { pressed: number[]; released: number[] } => ({
    pressed: [ ...now ].filter((c) => !before.has(c)),
    released: [ ...before ].filter((c) => !now.has(c)),
});

// ------------------------------------------------------------------------------ touch

export interface TouchButtonDef {
    id: string;
    glyph: string;
    label: string;
    action: ControlAction;
}

/** The four face buttons on the right of the touch layout (PlayStation shapes). */
export const TOUCH_FACE: TouchButtonDef[] = [
    { id: 'confirm', glyph: '✕', label: 'Confirm', action: 'confirm' },
    { id: 'cancel', glyph: '○', label: 'Cancel', action: 'cancel' },
    { id: 'menu', glyph: '△', label: 'Command menu', action: 'start' },
    { id: 'talk', glyph: '□', label: 'Talk', action: 'talk' },
];

/** The small shortcut row along the top of the touch layout. */
export const TOUCH_SHORTCUTS: TouchButtonDef[] = [
    { id: 'map', glyph: 'MAP', label: 'World map', action: 'map' },
    { id: 'items', glyph: 'ITEMS', label: 'Items', action: 'items' },
    { id: 'spells', glyph: 'SPELLS', label: 'Spells', action: 'spells' },
    { id: 'equip', glyph: 'EQUIP', label: 'Equipment', action: 'equip' },
    { id: 'hub', glyph: 'HUB', label: 'Adventurer menu', action: 'hub' },
];

/**
 * The d-pad direction for a touch at (dx, dy) from the pad's centre, where radius is half
 * the pad's size. A small dead zone in the middle means "no direction".
 */
export const dpadDirection = (dx: number, dy: number, radius: number): 'up' | 'down' | 'left' | 'right' | undefined =>
    stickToDirection(dx / Math.max(1, radius), dy / Math.max(1, radius), 0.2);

// ------------------------------------------------------------------------------ mouse

/** Hold the left button this long (ms) to walk toward the pointer instead of confirming. */
export const MOUSE_HOLD_MS = 220;

/** Minimum time between wheel steps (ms). */
export const WHEEL_STEP_MS = 120;

/** MouseEvent.button -> action for a click. Left (0) is handled separately (click or hold). */
export const MOUSE_BUTTONS = new Map<number, ControlAction>([
    [ 1, 'start' ], // middle: command menu
    [ 2, 'cancel' ], // right: cancel
    [ 3, 'cancel' ], // back: cancel
    [ 4, 'map' ], // forward: world map
]);

/**
 * Direction from the canvas centre (where the hero stands) to the pointer, or undefined
 * when the pointer is on the hero's own tile.
 */
export const pointerDirection = (x: number, y: number, width: number, height: number, tiles = { cols: 17, rows: 15 }):
    'up' | 'down' | 'left' | 'right' | undefined => {
    const tileW = width / tiles.cols;
    const tileH = height / tiles.rows;
    const dx = (x - width / 2) / tileW;
    const dy = (y - height / 2) / tileH;
    if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) {
        return undefined;
    }
    return Math.abs(dx) > Math.abs(dy) ? dx > 0 ? 'right' : 'left' : dy > 0 ? 'down' : 'up';
};

/** Wheel delta to a menu direction. */
export const wheelDirection = (deltaY: number): 'up' | 'down' | undefined => deltaY < 0 ? 'up' : deltaY > 0 ? 'down' : undefined;

// ------------------------------------------------------------------------------ keyboard

/**
 * Extra keyboard keys that act as a core control (KeyboardEvent.code -> game key code):
 * Escape cancels, and the number pad's 8/2/4/6 move.
 */
export const KEYBOARD_ALIASES = new Map<string, number>([
    [ 'Escape', CORE_KEYCODE.cancel ],
    [ 'Numpad8', CORE_KEYCODE.up ],
    [ 'Numpad2', CORE_KEYCODE.down ],
    [ 'Numpad4', CORE_KEYCODE.left ],
    [ 'Numpad6', CORE_KEYCODE.right ],
]);

/** KeyboardEvent.key for a synthetic key code (letters report as 'Unidentified' so name entry ignores them). */
export const keyNameForCode = (code: number): string => {
    switch (code) {
        case 37: return 'ArrowLeft';
        case 38: return 'ArrowUp';
        case 39: return 'ArrowRight';
        case 40: return 'ArrowDown';
        case 13: return 'Enter';
        case CORE_KEYCODE.confirm: return 'z';
        case CORE_KEYCODE.cancel: return 'x';
        default: return 'Unidentified';
    }
};
