/**
 * Sends game key presses from non-keyboard controllers. Each press is dispatched as a real
 * KeyboardEvent on the document, so the game's input manager and every screen that listens
 * for keys (name entry, the CONTROLS screen, menus, cutscenes) see it exactly like a key.
 */
import { keyNameForCode } from './controllerMaps';

/** Marks events this module created, so keyboard aliasing does not loop on them. */
export const SYNTHETIC = Symbol('aelmoor.syntheticKey');

/** How long a tap holds the key down (ms): long enough for the game loop to read it. */
export const TAP_MS = 90;

const held = new Map<number, number>();

const dispatch = (code: number, down: boolean): void => {
    if (typeof document === 'undefined' || typeof KeyboardEvent === 'undefined') {
        return;
    }
    const e = new KeyboardEvent(down ? 'keydown' : 'keyup', { key: keyNameForCode(code), bubbles: true, cancelable: true });
    Object.defineProperty(e, 'keyCode', { get: () => code });
    Object.defineProperty(e, 'which', { get: () => code });
    Object.defineProperty(e, SYNTHETIC, { value: true });
    document.dispatchEvent(e);
};

/** Whether an event came from a controller rather than the keyboard. */
export const isSynthetic = (e: Event): boolean => (e as unknown as Record<symbol, unknown>)[SYNTHETIC] === true;

/**
 * Presses or releases a key. Several controllers can hold the same key at once (say the
 * d-pad and the stick); the key is only released when the last one lets go.
 */
export const setKey = (code: number, down: boolean): void => {
    const count = held.get(code) ?? 0;
    if (down) {
        held.set(code, count + 1);
        if (count === 0) {
            dispatch(code, true);
        }
    } else if (count > 0) {
        if (count === 1) {
            held.delete(code);
            dispatch(code, false);
        } else {
            held.set(code, count - 1);
        }
    }
};

/** Presses a key briefly. */
export const tapKey = (code: number, ms = TAP_MS): void => {
    setKey(code, true);
    setTimeout(() => {
        setKey(code, false);
    }, ms);
};

/** Releases every key a controller is holding (on blur, or when a controller is turned off). */
export const releaseAll = (): void => {
    for (const code of [ ...held.keys() ]) {
        held.delete(code);
        dispatch(code, false);
    }
};

/** Keys currently held by controllers (for tests). */
export const heldKeys = (): number[] => [ ...held.keys() ];
