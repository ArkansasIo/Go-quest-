import { describe, expect, it } from 'vitest';
import { defaultBindings, HOTKEYS, rebind } from '../../../aelmoor/keybinds';
import type { PadRemap } from './controllerMaps';
import { controlLayoutSections } from './controlLayout';

describe('unified control layout', () => {
    it('lists every live field hotkey and reflects player rebinding', () => {
        const bindings = defaultBindings();
        expect(rebind(bindings, 'map', 'P'.charCodeAt(0))).toBe(true);
        const layout = controlLayoutSections(bindings);

        expect(layout.keyboard).toContain('P: WORLD MAP');
        for (const hotkey of HOTKEYS) {
            expect(layout.keyboard.some((line) => line.endsWith(`: ${hotkey.label}`))).toBe(true);
        }
    });

    it('documents every action-combat keyboard input', () => {
        const layout = controlLayoutSections(defaultBindings());

        expect(layout.combat).toEqual(expect.arrayContaining([
            'MOVE: ARROWS OR W / A / S / D',
            'BASIC WEAPON ATTACK: Z / J / SPACE',
            'HEAVY ATTACK: C',
            'GUARD: V',
            'DODGE / EVADE: X / K / SHIFT',
            'COMBAT SKILL SLOTS: 1 / 2 / 3 / 4',
            'HEALING POTION: H',
        ]));
    });

    it('shows the correct mouse actions and hold-to-walk behavior', () => {
        const layout = controlLayoutSections(defaultBindings());

        expect(layout.mouse).toContain('LEFT CLICK: CONFIRM / INTERACT / BASIC ATTACK');
        expect(layout.mouse).toContain('HOLD LEFT CLICK (220 MS): WALK TOWARD THE POINTER');
        expect(layout.mouse).toContain('RIGHT CLICK: CANCEL / BACK / DODGE IN ACTION COMBAT');
        expect(layout.mouse).toContain('MIDDLE CLICK: OPEN THE COMMAND MENU');
        expect(layout.mouse).toContain('MOUSE FORWARD BUTTON: WORLD MAP');
    });

    it('renders PlayStation and Xbox labels and respects button remaps', () => {
        const bindings = defaultBindings();
        const playstation = controlLayoutSections(bindings, 'playstation');
        const xbox = controlLayoutSections(bindings, 'xbox');
        const padRemap: PadRemap = {};
        padRemap[0] = 'map';
        const remapped = controlLayoutSections(bindings, 'xbox', padRemap);

        expect(playstation.controller).toContain('CROSS: CONFIRM — CONFIRM');
        expect(xbox.controller).toContain('A: CONFIRM — CONFIRM');
        expect(remapped.controller).toContain('A: MAP — CONFIRM');
        expect(xbox.controller).toContain('HOLD L2 / LT + FACE BUTTON: ACTION SKILL SLOT 1-4');
        expect(xbox.controller).toContain('RIGHT STICK UP: STAIRS');
    });
});
