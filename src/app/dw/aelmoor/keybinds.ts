/**
 * Remappable hotkeys for the field. The arrows, Z (confirm), X (cancel) and Enter are fixed;
 * every other action can be bound to any free key from the CONTROLS screen (K). Bindings
 * are kept in localStorage.
 */

export type HotkeyAction = 'menu' | 'attack' | 'map' | 'equip' | 'codex' | 'status' | 'spells' | 'items' | 'inventory' | 'talk' | 'search' |
    'stairs' | 'door' | 'take' | 'hub' | 'controls';

export interface HotkeyDef {
    action: HotkeyAction;
    label: string;
    defaultKey: number;
}

/** Key codes (KeyboardEvent.keyCode). */
const KEY = (ch: string): number => ch.toUpperCase().charCodeAt(0);

export const HOTKEYS: HotkeyDef[] = [
    { action: 'attack', label: 'FIELD ATTACK', defaultKey: 32 },
    { action: 'map', label: 'WORLD MAP', defaultKey: KEY('M') },
    { action: 'equip', label: 'EQUIPMENT', defaultKey: KEY('E') },
    { action: 'codex', label: 'CODEX JOURNAL', defaultKey: KEY('J') },
    { action: 'status', label: 'STATUS', defaultKey: KEY('C') },
    { action: 'spells', label: 'SPELLS', defaultKey: KEY('Q') },
    { action: 'items', label: 'ITEMS', defaultKey: KEY('I') },
    { action: 'inventory', label: 'INVENTORY', defaultKey: KEY('B') },
    { action: 'talk', label: 'TALK', defaultKey: KEY('T') },
    { action: 'search', label: 'SEARCH', defaultKey: KEY('F') },
    { action: 'stairs', label: 'STAIRS', defaultKey: KEY('G') },
    { action: 'door', label: 'OPEN DOOR', defaultKey: KEY('D') },
    { action: 'take', label: 'TAKE / CHEST', defaultKey: KEY('V') },
    { action: 'hub', label: 'ADVENTURER MENU', defaultKey: KEY('H') },
    { action: 'controls', label: 'CONTROLS', defaultKey: KEY('K') },
];

/** Keys that cannot be rebound: arrows, Z, X, Enter, Shift, Ctrl, Alt, Escape. */
export const RESERVED_KEYS = new Set<number>([ 32, 37, 38, 39, 40, KEY('Z'), KEY('X'), 13, 16, 17, 18, 27 ]);

/** The fixed controls, for the help screen. */
export const FIXED_CONTROLS: [string, string][] = [
    [ 'ARROWS', 'MOVE / CHOOSE' ],
    [ 'Z', 'CONFIRM / COMMAND MENU' ],
    [ 'X', 'CANCEL / BACK' ],
    [ 'ENTER', 'CONFIRM' ],
];

const STORAGE_KEY = 'aelmoor:keybinds';

export type Bindings = Record<HotkeyAction, number>;

export const defaultBindings = (): Bindings =>
    Object.fromEntries(HOTKEYS.map((h) => [ h.action, h.defaultKey ])) as Bindings;

const storage = (): Storage | undefined => {
    try {
        return typeof localStorage === 'undefined' ? undefined : localStorage;
    } catch {
        return undefined;
    }
};

export const loadBindings = (): Bindings => {
    const defaults = defaultBindings();
    try {
        const raw = storage()?.getItem(STORAGE_KEY);
        if (!raw) {
            return defaults;
        }
        const saved = JSON.parse(raw) as Partial<Bindings>;
        for (const h of HOTKEYS) {
            const code = saved[h.action];
            if (typeof code === 'number' && !RESERVED_KEYS.has(code)) {
                defaults[h.action] = code;
            }
        }
    } catch {
        // corrupt storage: fall back to the defaults
    }
    return defaults;
};

export const saveBindings = (b: Bindings): void => {
    try {
        storage()?.setItem(STORAGE_KEY, JSON.stringify(b));
    } catch {
        // storage unavailable (private mode): bindings last for this session only
    }
};

/**
 * Binds an action to a key. A key already used by another action is swapped onto that
 * action, so no two actions share a key. Returns false for reserved keys.
 */
export const rebind = (b: Bindings, action: HotkeyAction, keyCode: number): boolean => {
    if (RESERVED_KEYS.has(keyCode)) {
        return false;
    }
    const clash = (Object.keys(b) as HotkeyAction[]).find((a) => a !== action && b[a] === keyCode);
    if (clash) {
        b[clash] = b[action];
    }
    b[action] = keyCode;
    return true;
};

const KEY_NAMES = new Map<number, string>([
    [ 8, 'BKSP' ], [ 9, 'TAB' ], [ 32, 'SPACE' ], [ 186, ';' ], [ 187, '=' ], [ 188, ',' ], [ 189, '-' ], [ 190, '.' ], [ 191, '/' ],
    [ 192, '`' ], [ 219, '[' ], [ 220, '\\' ], [ 221, ']' ], [ 222, '\'' ], [ 33, 'PGUP' ], [ 34, 'PGDN' ], [ 35, 'END' ], [ 36, 'HOME' ],
    [ 45, 'INS' ], [ 46, 'DEL' ],
]);

/** A readable name for a key code. */
export const keyName = (code: number): string => {
    if (code >= 65 && code <= 90) {
        return String.fromCharCode(code);
    }
    if (code >= 48 && code <= 57) {
        return String.fromCharCode(code);
    }
    if (code >= 112 && code <= 123) {
        return `F${code - 111}`;
    }
    return KEY_NAMES.get(code) ?? `#${code}`;
};

const CODE_TO_KEYCODE = new Map<string, number>([
    [ 'Backspace', 8 ], [ 'Tab', 9 ], [ 'Enter', 13 ], [ 'ShiftLeft', 16 ], [ 'ShiftRight', 16 ], [ 'ControlLeft', 17 ],
    [ 'ControlRight', 17 ], [ 'AltLeft', 18 ], [ 'AltRight', 18 ], [ 'Escape', 27 ], [ 'Space', 32 ], [ 'PageUp', 33 ],
    [ 'PageDown', 34 ], [ 'End', 35 ], [ 'Home', 36 ], [ 'ArrowLeft', 37 ], [ 'ArrowUp', 38 ], [ 'ArrowRight', 39 ],
    [ 'ArrowDown', 40 ], [ 'Insert', 45 ], [ 'Delete', 46 ], [ 'Semicolon', 186 ], [ 'Equal', 187 ], [ 'Comma', 188 ],
    [ 'Minus', 189 ], [ 'Period', 190 ], [ 'Slash', 191 ], [ 'Backquote', 192 ], [ 'BracketLeft', 219 ], [ 'Backslash', 220 ],
    [ 'BracketRight', 221 ], [ 'Quote', 222 ],
]);

/** The legacy key code (what gtp's InputManager tracks) for a KeyboardEvent.code value. */
export const keyCodeFromCode = (code: string): number | undefined => {
    const letter = /^Key([A-Z])$/.exec(code);
    if (letter) {
        return letter[1].charCodeAt(0);
    }
    const digit = /^Digit(\d)$/.exec(code);
    if (digit) {
        return 48 + parseInt(digit[1], 10);
    }
    const fn = /^F(\d{1,2})$/.exec(code);
    if (fn) {
        return 111 + parseInt(fn[1], 10);
    }
    return CODE_TO_KEYCODE.get(code);
};
