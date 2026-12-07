import { afterEach, describe, expect, it } from 'vitest';
import { defaultBindings } from '../../../aelmoor/keybinds';
import { PAD_LAYOUT, keyCodeFor, padAction, padKeyCodes, swapConfirmCancel } from './controllerMaps';
import { loadControllerSettings } from './Controllers';

const buttons = (...pressed: number[]) => Array.from({ length: 18 }, (v, i) => ({ pressed: pressed.includes(i), value: pressed.includes(i) ? 1 : 0 }));

describe('pad button remapping', () => {
    const bindings = defaultBindings();

    afterEach(() => {
        localStorage.removeItem('aelmoor:controllers');
    });

    it('uses the player\'s action for a remapped button', () => {
        expect([ ...padKeyCodes(buttons(2), [], bindings, { [2]: 'map' }) ]).toEqual([ keyCodeFor('map', bindings) ]);
        expect([ ...padKeyCodes(buttons(2), [], bindings) ]).toEqual([ keyCodeFor('talk', bindings) ]);
        expect(padAction(PAD_LAYOUT[4], { [4]: 'codex' })).toBe('codex');
    });

    it('swaps confirm and cancel, and swaps back', () => {
        const swapped = swapConfirmCancel({});
        expect([ ...padKeyCodes(buttons(0), [], bindings, swapped) ]).toEqual([ keyCodeFor('cancel', bindings) ]);
        expect([ ...padKeyCodes(buttons(1), [], bindings, swapped) ]).toEqual([ keyCodeFor('confirm', bindings) ]);
        const back = swapConfirmCancel(swapped);
        expect(padAction(PAD_LAYOUT[0], back)).toBe('confirm');
    });

    it('keeps skill-bar chords on the face buttons even when remapped', () => {
        expect([ ...padKeyCodes(buttons(6, 0), [], bindings, { [0]: 'map' }) ]).toEqual([ 49 ]);
    });

    it('loads only valid remaps from storage', () => {
        localStorage.setItem('aelmoor:controllers', JSON.stringify({ padRemap: { [2]: 'map', [12]: 'map', [3]: 'fly', [4]: 'codex' } }));
        expect(loadControllerSettings().padRemap).toEqual({ [2]: 'map', [4]: 'codex' });
    });
});
