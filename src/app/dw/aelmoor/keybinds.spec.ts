import { describe, expect, it } from 'vitest';
import { HOTKEYS, RESERVED_KEYS, defaultBindings, keyCodeFromCode, keyName, loadBindings, rebind, saveBindings } from './keybinds';

describe('keybinds', () => {
    it('gives every action its own non-reserved default key', () => {
        const keys = HOTKEYS.map((h) => h.defaultKey);
        expect(new Set(keys).size).toBe(keys.length);
        expect(keys.filter((k) => RESERVED_KEYS.has(k))).toEqual([]);
    });

    it('swaps keys instead of sharing them, and refuses reserved keys', () => {
        const b = defaultBindings();
        const mapKey = b.map;
        expect(rebind(b, 'equip', mapKey)).toBe(true);
        expect(b.equip).toBe(mapKey);
        expect(b.map).toBe(defaultBindings().equip);
        expect(rebind(b, 'map', 'Z'.charCodeAt(0))).toBe(false);
    });

    it('saves and loads bindings', () => {
        const b = defaultBindings();
        rebind(b, 'codex', 'P'.charCodeAt(0));
        saveBindings(b);
        expect(loadBindings().codex).toBe('P'.charCodeAt(0));
        saveBindings(defaultBindings());
    });

    it('names keys and reads KeyboardEvent codes', () => {
        expect(keyName(77)).toBe('M');
        expect(keyName(113)).toBe('F2');
        expect(keyName(32)).toBe('SPACE');
        expect(keyCodeFromCode('KeyM')).toBe(77);
        expect(keyCodeFromCode('Digit3')).toBe(51);
        expect(keyCodeFromCode('F1')).toBe(112);
        expect(keyCodeFromCode('Escape')).toBe(27);
        expect(keyCodeFromCode('Unknown')).toBeUndefined();
    });
});
