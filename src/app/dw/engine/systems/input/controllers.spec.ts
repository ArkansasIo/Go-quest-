import { afterEach, describe, expect, it, vi } from 'vitest';
import { defaultBindings } from '../../../aelmoor/keybinds';
import {
    KEYBOARD_ALIASES, MINIMAP_KEYCODE, PAD_LAYOUT, RIGHT_STICK, buttonName, diffKeys, dpadDirection, isDualSense, keyCodeFor, keyNameForCode, padFamily,
    padKeyCodes, pointerDirection, stickToDirection, wheelDirection,
} from './controllerMaps';
import { heldKeys, releaseAll, setKey, tapKey } from './virtualKeys';
import { Controllers, loadControllerSettings } from './Controllers';

const KEY = (ch: string) => ch.charCodeAt(0);
/** The legacy key code the game reads. */
const codeOf = (e: KeyboardEvent): number => (e as unknown as { keyCode: number }).keyCode;
const buttons = (...pressed: number[]) => Array.from({ length: 18 }, (v, i) => ({ pressed: pressed.includes(i), value: pressed.includes(i) ? 1 : 0 }));

describe('controller maps', () => {
    const bindings = defaultBindings();

    it('resolves actions to key codes using the hotkey bindings', () => {
        expect(keyCodeFor('confirm', bindings)).toBe(KEY('Z'));
        expect(keyCodeFor('cancel', bindings)).toBe(KEY('X'));
        expect(keyCodeFor('map', bindings)).toBe(KEY('M'));
        expect(keyCodeFor('minimap', bindings)).toBe(MINIMAP_KEYCODE);
        expect(keyCodeFor('map', { ...bindings, map: KEY('P') })).toBe(KEY('P'));
    });

    it('maps the PS5 face buttons, shoulders and d-pad', () => {
        expect([ ...padKeyCodes(buttons(0), [], bindings) ]).toEqual([ KEY('Z') ]);
        expect([ ...padKeyCodes(buttons(1), [], bindings) ]).toEqual([ KEY('X') ]);
        expect([ ...padKeyCodes(buttons(3), [], bindings) ]).toEqual([ 13 ]);
        expect([ ...padKeyCodes(buttons(4, 5), [], bindings) ].sort()).toEqual([ KEY('I'), KEY('Q') ].sort());
        expect([ ...padKeyCodes(buttons(12), [], bindings) ]).toEqual([ 38 ]);
        expect([ ...padKeyCodes(buttons(17), [], bindings) ]).toEqual([ KEY('M') ]);
        expect(PAD_LAYOUT.map((b) => b.index)).toEqual(Array.from({ length: 18 }, (v, i) => i));
    });

    it('maps LT/L2 and RT/R2 plus face buttons to skill bar slots 1-8', () => {
        expect([ ...padKeyCodes(buttons(0, 6), [], bindings) ].sort()).toEqual([ 49 ]);
        expect([ ...padKeyCodes(buttons(3, 6), [], bindings) ].sort()).toEqual([ 52 ]);
        expect([ ...padKeyCodes(buttons(0, 7), [], bindings) ].sort()).toEqual([ 53 ]);
        expect([ ...padKeyCodes(buttons(3, 7), [], bindings) ].sort()).toEqual([ 56 ]);
        expect([ ...padKeyCodes(buttons(6), [], bindings) ]).toEqual([ KEY('E') ]);
        expect([ ...padKeyCodes(buttons(7), [], bindings) ]).toEqual([ KEY('C') ]);
    });

    it('reads analog triggers past the threshold', () => {
        const b = buttons();
        b[6] = { pressed: false, value: 0.7 };
        expect([ ...padKeyCodes(b, [], bindings) ]).toEqual([ KEY('E') ]);
        b[6] = { pressed: false, value: 0.1 };
        expect(padKeyCodes(b, [], bindings).size).toBe(0);
    });

    it('moves with the left stick and uses the right stick for quick actions', () => {
        expect([ ...padKeyCodes(buttons(), [ 0.9, 0.1 ], bindings) ]).toEqual([ 39 ]);
        expect([ ...padKeyCodes(buttons(), [ 0.1, 0.1 ], bindings) ]).toEqual([]);
        expect([ ...padKeyCodes(buttons(), [ 0, 0, 0, -0.9 ], bindings) ]).toEqual([ keyCodeFor(RIGHT_STICK.up.action, bindings) ]);
        expect(stickToDirection(-0.8, 0.2)).toBe('left');
        expect(stickToDirection(0.1, 0.9)).toBe('down');
    });

    it('recognises PS5 DualSense pads and names buttons for the pad', () => {
        expect(isDualSense('DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)')).toBe(true);
        expect(isDualSense('054c-0df2-DualSense Edge')).toBe(true);
        expect(isDualSense('054c-0ce6-Wireless Controller')).toBe(true);
        expect(isDualSense('Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)')).toBe(false);
        expect(padFamily('Wireless Controller (Vendor: 054c Product: 0ce6)')).toBe('playstation');
        expect(padFamily('Xbox 360 Controller (XInput STANDARD GAMEPAD)')).toBe('xbox');
        expect(padFamily('Generic USB Joystick')).toBe('generic');
        expect(buttonName(PAD_LAYOUT[0], 'playstation')).toBe('CROSS');
        expect(buttonName(PAD_LAYOUT[0], 'xbox')).toBe('A');
    });

    it('diffs held keys between frames', () => {
        expect(diffKeys(new Set([ 1, 2 ]), new Set([ 2, 3 ]))).toEqual({ pressed: [ 3 ], released: [ 1 ] });
    });

    it('turns touch and mouse positions into directions', () => {
        expect(dpadDirection(0, -50, 70)).toBe('up');
        expect(dpadDirection(5, 5, 70)).toBeUndefined();
        expect(pointerDirection(272, 240, 544, 480)).toBeUndefined();
        expect(pointerDirection(500, 250, 544, 480)).toBe('right');
        expect(pointerDirection(280, 20, 544, 480)).toBe('up');
        expect(wheelDirection(-3)).toBe('up');
        expect(wheelDirection(10)).toBe('down');
        expect(wheelDirection(0)).toBeUndefined();
    });

    it('aliases Escape and the number pad', () => {
        expect(KEYBOARD_ALIASES.get('Escape')).toBe(KEY('X'));
        expect(KEYBOARD_ALIASES.get('Numpad8')).toBe(38);
    });

    it('gives letter hotkeys no printable key, so name entry does not type them', () => {
        expect(keyNameForCode(KEY('M'))).toBe('Unidentified');
        expect(keyNameForCode(38)).toBe('ArrowUp');
        expect(keyNameForCode(KEY('Z'))).toBe('z');
    });
});

describe('virtual keys', () => {
    afterEach(() => {
        releaseAll();
        document.onkeydown = null;
        document.onkeyup = null;
        vi.useRealTimers();
    });

    it('dispatches keyboard events the game input manager can read', () => {
        const seen: string[] = [];
        document.onkeydown = (e) => seen.push(`down ${codeOf(e)}`);
        document.onkeyup = (e) => seen.push(`up ${codeOf(e)}`);
        setKey(90, true);
        setKey(90, false);
        expect(seen).toEqual([ 'down 90', 'up 90' ]);
    });

    it('holds a key until every controller pressing it lets go', () => {
        const seen: string[] = [];
        document.onkeydown = (e) => seen.push(`down ${codeOf(e)}`);
        document.onkeyup = (e) => seen.push(`up ${codeOf(e)}`);
        setKey(38, true);
        setKey(38, true);
        setKey(38, false);
        expect(heldKeys()).toEqual([ 38 ]);
        setKey(38, false);
        expect(seen).toEqual([ 'down 38', 'up 38' ]);
    });

    it('taps for long enough to be read', () => {
        vi.useFakeTimers();
        tapKey(88);
        expect(heldKeys()).toEqual([ 88 ]);
        vi.advanceTimersByTime(200);
        expect(heldKeys()).toEqual([]);
    });
});

describe('controller settings and gamepad polling', () => {
    afterEach(() => {
        if (typeof localStorage !== 'undefined' && typeof localStorage.clear === 'function') {
            localStorage.clear();
        }
        releaseAll();
        vi.unstubAllGlobals();
    });

    it('defaults, saves and honours the old gamepad switch', () => {
        expect(loadControllerSettings()).toEqual({ gamepad: true, touch: 'auto', mouse: true, rumble: true });
        localStorage.setItem('aelmoor.device', JSON.stringify({ gamepad: false }));
        expect(loadControllerSettings().gamepad).toBe(false);
        const c = new Controllers();
        c.set('touch', 'off');
        c.set('mouse', false);
        c.set('rumble', false);
        expect(loadControllerSettings()).toMatchObject({ touch: 'off', mouse: false, rumble: false });
    });

    it('vibrates briefly on confirm and cancel only when vibration is enabled', () => {
        const playEffect = vi.fn(() => Promise.resolve());
        const pad = {
            id: 'DualSense Wireless Controller',
            connected: true,
            buttons: buttons(),
            axes: [ 0, 0, 0, 0 ],
            vibrationActuator: { playEffect },
        };
        vi.stubGlobal('navigator', { getGamepads: () => [ pad ] });
        const c = new Controllers();
        pad.buttons = buttons(0);
        c.pollPad();
        expect(playEffect).toHaveBeenCalledWith('dual-rumble', {
            duration: 45, strongMagnitude: 0.18, weakMagnitude: 0.18,
        });
        c.set('rumble', false);
        pad.buttons = buttons();
        c.pollPad();
        pad.buttons = buttons(1);
        c.pollPad();
        expect(playEffect).toHaveBeenCalledTimes(1);
        expect(heldKeys()).toContain(KEY('X')); // vibration OFF must not disable gamepad input
    });

    it('presses and releases keys as the PS5 pad changes', () => {
        const pad = { id: 'DualSense Wireless Controller', connected: true, buttons: buttons(0), axes: [ 0, 0, 0, 0 ] };
        vi.stubGlobal('navigator', { getGamepads: () => [ pad ] });
        const seen: string[] = [];
        document.onkeydown = (e) => seen.push(`down ${codeOf(e)}`);
        document.onkeyup = (e) => seen.push(`up ${codeOf(e)}`);
        const c = new Controllers();
        c.pollPad();
        expect(c.connectedPad?.dualSense).toBe(true);
        pad.buttons = buttons();
        c.pollPad();
        expect(seen).toEqual([ 'down 90', 'up 90' ]);
        c.set('gamepad', false);
        pad.buttons = buttons(1);
        c.pollPad();
        expect(seen).toHaveLength(2);
        document.onkeydown = null;
        document.onkeyup = null;
    });
});
