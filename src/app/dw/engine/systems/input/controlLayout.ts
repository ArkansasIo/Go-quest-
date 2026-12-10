/**
 * The single readable control reference used by the in-game controls menu and help pages.
 * Keep these descriptions aligned with ActionBattle.readInput and controllerMaps.ts.
 */
import { HOTKEYS, keyName, type Bindings } from '../../../aelmoor/keybinds';
import { CORE_KEYCODE } from '../../../aelmoor/interfaceKit';
import {
    buttonName, PAD_LAYOUT, padAction, RIGHT_STICK, type PadFamily, type PadRemap,
} from './controllerMaps';

export interface ControlLayoutSections {
    keyboard: string[];
    combat: string[];
    mouse: string[];
    controller: string[];
}

/** Build a live layout using the player's current field hotkeys and controller remaps. */
export const controlLayoutSections = (
    bindings: Bindings,
    family: PadFamily = 'playstation',
    remap?: PadRemap,
): ControlLayoutSections => ({
    keyboard: [
        'FIELD MOVEMENT: ARROW KEYS',
        'MENU CONFIRM / INTERACT: Z OR ENTER',
        'MENU BACK / CANCEL: X OR ESCAPE',
        'EXTRA MOVEMENT: NUMPAD 8 / 4 / 6 / 2',
        'FIELD SPELL: HOLD SHIFT + FIELD ATTACK KEY',
        'FIELD HOTKEYS (LIVE BINDINGS):',
        ...HOTKEYS.map((hotkey) => `${keyName(bindings[hotkey.action])}: ${hotkey.label}`),
        'OPEN THIS CONTROLS SCREEN: K (default; rebindable)',
    ],
    combat: [
        'MOVE: ARROWS OR W / A / S / D',
        'BASIC WEAPON ATTACK: Z / J / SPACE',
        'HEAVY ATTACK: C',
        'GUARD: V',
        'DODGE / EVADE: X / K / SHIFT',
        'COMBAT SKILL SLOTS: 1 / 2 / 3 / 4',
        'HEALING POTION: H',
        'MOUSE: LEFT CLICK ATTACKS; RIGHT CLICK DODGES',
        'CONTROLLER: CROSS / A ATTACKS; CIRCLE / B DODGES',
        'CONTROLLER SKILLS: HOLD L2 / LT + CROSS, CIRCLE, SQUARE, TRIANGLE / A, B, X, Y',
        'SKILL SLOTS 1-4 FOLLOW THE FOUR FACE-BUTTON POSITIONS.',
    ],
    mouse: [
        'LEFT CLICK: CONFIRM / INTERACT / BASIC ATTACK',
        'HOLD LEFT CLICK (220 MS): WALK TOWARD THE POINTER',
        'RIGHT CLICK: CANCEL / BACK / DODGE IN ACTION COMBAT',
        'MIDDLE CLICK: OPEN THE COMMAND MENU',
        'MOUSE BACK BUTTON: CANCEL / BACK',
        'MOUSE FORWARD BUTTON: WORLD MAP',
        'MOUSE WHEEL: MOVE UP / DOWN THROUGH MENUS',
        'MOUSE INPUT CAN BE DISABLED IN CONTROLS & GAMEPAD.',
    ],
    controller: [
        `CONNECTED LAYOUT: ${family === 'playstation' ? 'PLAYSTATION / DUALSENSE' : family === 'xbox' ? 'XBOX' : 'STANDARD GAMEPAD'}`,
        'LEFT STICK OR D-PAD: MOVE / MENU NAVIGATION',
        ...PAD_LAYOUT.map((button) => `${buttonName(button, family)}: ${padAction(button, remap).toUpperCase()} — ${button.label}`),
        'LEFT STICK CLICK: CODEX JOURNAL (DEFAULT)',
        'RIGHT STICK CLICK: MINIMAP (DEFAULT)',
        'HOLD L2 / LT + FACE BUTTON: ACTION SKILL SLOT 1-4',
        'L2 / LT ALONE: EQUIPMENT; R2 / RT ALONE: STATUS',
        ...Object.entries(RIGHT_STICK).map(([ direction, action ]) =>
            `RIGHT STICK ${direction.toUpperCase()}: ${action.label}`),
        'PAD BUTTONS CAN BE REASSIGNED IN PAD BUTTONS (REMAP).',
    ],
});

/** The fixed core keyboard codes, useful to verify the visible labels stay truthful. */
export const CORE_KEY_LABELS = {
    up: keyName(CORE_KEYCODE.up),
    down: keyName(CORE_KEYCODE.down),
    left: keyName(CORE_KEYCODE.left),
    right: keyName(CORE_KEYCODE.right),
    confirm: keyName(CORE_KEYCODE.confirm),
    cancel: keyName(CORE_KEYCODE.cancel),
    start: keyName(CORE_KEYCODE.start),
};
