/**
 * Installs every controller: PS5 DualSense / gamepads, on-screen touch controls for phones
 * and tablets, mouse, and extra keyboard keys. Settings live in localStorage and are changed
 * from ADVENTURER (H) > INTERFACE & STORY > CONTROLS & GAMEPAD.
 */
import type { Bindings } from '../../../aelmoor/keybinds';
import { defaultBindings } from '../../../aelmoor/keybinds';
import { CORE_KEYCODE } from '../../../aelmoor/interfaceKit';
import {
    ControlAction, KEYBOARD_ALIASES, MOUSE_BUTTONS, MOUSE_HOLD_MS, PAD_ACTIONS, PadFamily, PadRemap, REMAPPABLE_BUTTONS, TOUCH_FACE, TOUCH_SHORTCUTS,
    WHEEL_STEP_MS, diffKeys,
    dpadDirection, isDualSense, keyCodeFor, padFamily, padKeyCodes, pointerDirection, wheelDirection,
} from './controllerMaps';
import { isSynthetic, releaseAll, setKey, tapKey } from './virtualKeys';

export type TouchMode = 'auto' | 'on' | 'off';

export interface ControllerSettings {
    gamepad: boolean;
    touch: TouchMode;
    mouse: boolean;
    rumble: boolean;
    /** The player's own pad button assignments. */
    padRemap?: PadRemap;
}

const STORAGE_KEY = 'aelmoor:controllers';
const LEGACY_DEVICE_KEY = 'aelmoor.device';

/** The parts of the game the controllers need. */
export interface ControllerHost {
    canvas?: HTMLCanvasElement;
    keybinds?: Bindings;
}

const storage = (): Storage | undefined => {
    try {
        return typeof localStorage === 'undefined' ? undefined : localStorage;
    } catch {
        return undefined;
    }
};

export const loadControllerSettings = (): ControllerSettings => {
    const settings: ControllerSettings = { gamepad: true, touch: 'auto', mouse: true, rumble: true };
    try {
        const raw = storage()?.getItem(STORAGE_KEY);
        if (raw) {
            const saved = JSON.parse(raw) as Partial<ControllerSettings>;
            if (typeof saved.gamepad === 'boolean') {
                settings.gamepad = saved.gamepad;
            }
            if (saved.touch === 'auto' || saved.touch === 'on' || saved.touch === 'off') {
                settings.touch = saved.touch;
            }
            if (typeof saved.mouse === 'boolean') {
                settings.mouse = saved.mouse;
            }
            if (typeof saved.rumble === 'boolean') {
                settings.rumble = saved.rumble;
            }
            if (saved.padRemap && typeof saved.padRemap === 'object') {
                const remap: PadRemap = {};
                for (const [ index, action ] of Object.entries(saved.padRemap)) {
                    if (REMAPPABLE_BUTTONS.includes(Number(index)) && PAD_ACTIONS.includes(action!)) {
                        remap[Number(index)] = action!;
                    }
                }
                settings.padRemap = remap;
            }
        } else {
            // Older saves kept the gamepad switch with the device settings
            const legacy = storage()?.getItem(LEGACY_DEVICE_KEY);
            if (legacy && (JSON.parse(legacy) as { gamepad?: boolean }).gamepad === false) {
                settings.gamepad = false;
            }
        }
    } catch {
        // corrupt storage: defaults
    }
    return settings;
};

/** Whether this device's main pointer is a finger. */
export const isTouchDevice = (): boolean => {
    if (typeof window === 'undefined') {
        return false;
    }
    const coarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
    return coarse || typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0 && !window.matchMedia?.('(pointer: fine)').matches;
};

export class Controllers {

    private settings: ControllerSettings = loadControllerSettings();
    private host?: ControllerHost;
    private padHeld = new Set<number>();
    private padId?: string;
    private frame?: number;
    private touchRoot?: HTMLElement;
    private toastEl?: HTMLElement;
    private toastTimer?: ReturnType<typeof setTimeout>;
    private mouseHoldTimer?: ReturnType<typeof setTimeout>;
    /**
     * Until this time (performance.now()), left clicks on the canvas belong to an open window
     * that hit-tests them itself: they neither confirm nor start a mouse walk.
     */
    clickClaimUntil = 0;

    private clicksClaimed(): boolean {
        return typeof performance !== 'undefined' && performance.now() < this.clickClaimUntil;
    }
    private mouseWalking = false;
    private mouseDirKey?: number;
    private lastWheel = 0;
    private installed = false;

    get current(): Readonly<ControllerSettings> {
        return this.settings;
    }

    /** The connected pad's family, for button names (undefined when none is connected). */
    get connectedPad(): { family: PadFamily; dualSense: boolean; id: string } | undefined {
        return this.padId ? { family: padFamily(this.padId), dualSense: isDualSense(this.padId), id: this.padId } : undefined;
    }

    install(host: ControllerHost): void {
        this.host = host;
        if (this.installed || typeof window === 'undefined' || typeof document === 'undefined') {
            return;
        }
        this.installed = true;
        window.addEventListener('keydown', (e) => {
            this.onKeyboard(e, true);
        }, true);
        window.addEventListener('keyup', (e) => {
            this.onKeyboard(e, false);
        }, true);
        window.addEventListener('blur', () => {
            this.releaseEverything();
        });
        window.addEventListener('gamepadconnected', (e) => {
            this.onPadConnected(e.gamepad);
        });
        window.addEventListener('gamepaddisconnected', () => {
            this.onPadDisconnected();
        });
        this.installMouse();
        this.applyTouch();
        this.startPadLoop();
    }

    set<K extends keyof ControllerSettings>(key: K, value: ControllerSettings[K]): void {
        this.settings = { ...this.settings, [key]: value };
        try {
            storage()?.setItem(STORAGE_KEY, JSON.stringify(this.settings));
        } catch {
            // storage may be unavailable
        }
        if (key === 'gamepad' && !value) {
            this.releasePad();
        }
        if (key === 'touch') {
            this.applyTouch();
        }
        if (key === 'mouse' && !value) {
            this.stopMouseWalk();
        }
    }

    /** Whether the touch controls are showing. */
    get touchVisible(): boolean {
        return !!this.touchRoot && !this.touchRoot.hidden;
    }

    private bindings(): Bindings {
        return this.host?.keybinds ?? defaultBindings();
    }

    private code(action: ControlAction): number {
        return keyCodeFor(action, this.bindings());
    }

    private releaseEverything() {
        this.padHeld.clear();
        this.stopMouseWalk();
        releaseAll();
    }

    // ------------------------------------------------------------------------------ keyboard

    private onKeyboard(e: KeyboardEvent, down: boolean) {
        if (isSynthetic(e) || e.repeat) {
            return;
        }
        // never steal keys from a text box (the chat box, name and code panels)
        const target = e.target as HTMLElement | null;
        if (target && (/INPUT|TEXTAREA|SELECT/.test(target.tagName) || target.isContentEditable)) {
            return;
        }
        const to = KEYBOARD_ALIASES.get(e.code);
        if (to !== undefined) {
            e.preventDefault();
            setKey(to, down);
        }
    }

    // ------------------------------------------------------------------------------ gamepad

    private onPadConnected(pad: Gamepad) {
        this.padId = pad.id;
        if (this.settings.gamepad) {
            this.toast(isDualSense(pad.id) ? 'PS5 DualSense connected' : `Controller connected: ${pad.id.split('(')[0].trim() || 'gamepad'}`);
        }
    }

    private onPadDisconnected() {
        this.releasePad();
        this.padId = undefined;
        this.toast('Controller disconnected');
    }

    private releasePad() {
        for (const code of this.padHeld) {
            setKey(code, false);
        }
        this.padHeld.clear();
    }

    private startPadLoop() {
        if (typeof requestAnimationFrame !== 'function' || this.frame !== undefined) {
            return;
        }
        const loop = () => {
            this.pollPad();
            this.frame = requestAnimationFrame(loop);
        };
        this.frame = requestAnimationFrame(loop);
    }

    /** Reads the first connected gamepad and presses or releases keys to match it. */
    pollPad(): void {
        if (!this.settings.gamepad || typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') {
            return;
        }
        let pad: Gamepad | null | undefined;
        try {
            pad = [ ...navigator.getGamepads() ].find((p) => !!p && p.connected);
        } catch {
            pad = undefined; // blocked by a permissions policy
        }
        if (!pad) {
            if (this.padHeld.size) {
                this.releasePad();
            }
            return;
        }
        if (this.padId !== pad.id) {
            this.padId = pad.id;
        }
        const now = padKeyCodes(pad.buttons, pad.axes, this.bindings(), this.settings.padRemap);
        const { pressed, released } = diffKeys(this.padHeld, now);
        for (const code of pressed) {
            setKey(code, true);
        }
        const confirm = keyCodeFor('confirm', this.bindings());
        const cancel = keyCodeFor('cancel', this.bindings());
        if (pressed.includes(confirm) || pressed.includes(cancel)) {
            this.rumble(45, 0.18);
        }
        for (const code of released) {
            setKey(code, false);
        }
        this.padHeld = now;
    }

    /** A short rumble on pads that support it (DualSense in Chrome and Edge). */
    rumble(ms = 120, strength = 0.6): void {
        if (!this.settings.gamepad || !this.settings.rumble || typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') {
            return;
        }
        const pad = [ ...navigator.getGamepads() ].find((p) => !!p) as Gamepad & { vibrationActuator?: { playEffect?: (t: string, p: object) => Promise<unknown> } } | undefined;
        pad?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: strength, weakMagnitude: strength })?.catch(() => undefined);
    }

    // ------------------------------------------------------------------------------ mouse

    private installMouse() {
        const canvas = this.host?.canvas;
        if (!canvas) {
            return;
        }
        canvas.addEventListener('contextmenu', (e) => {
            if (this.settings.mouse) {
                e.preventDefault();
            }
        });
        canvas.addEventListener('pointerdown', (e) => {
            this.onMouseDown(e, canvas);
        });
        canvas.addEventListener('pointermove', (e) => {
            this.onMouseMove(e, canvas);
        });
        canvas.addEventListener('pointerup', (e) => {
            this.onMouseUp(e);
        });
        canvas.addEventListener('pointercancel', () => {
            this.stopMouseWalk();
        });
        canvas.addEventListener('lostpointercapture', () => {
            this.stopMouseWalk();
        });
        canvas.addEventListener('wheel', (e) => {
            this.onWheel(e);
        }, { passive: false });
        canvas.style.cursor = 'pointer';
    }

    private onMouseDown(e: PointerEvent, canvas: HTMLCanvasElement) {
        if (!this.settings.mouse || e.pointerType !== 'mouse') {
            return;
        }
        e.preventDefault();
        if (e.button === 0 && this.clicksClaimed()) {
            return;
        }
        if (e.button === 0) {
            try {
                canvas.setPointerCapture(e.pointerId);
            } catch {
                // capture is optional
            }
            clearTimeout(this.mouseHoldTimer);
            this.mouseHoldTimer = setTimeout(() => {
                this.mouseHoldTimer = undefined;
                this.mouseWalking = true;
                this.updateMouseWalk(e.clientX, e.clientY, canvas);
            }, MOUSE_HOLD_MS);
            return;
        }
        const action = MOUSE_BUTTONS.get(e.button);
        if (action) {
            tapKey(this.code(action));
        }
    }

    private onMouseMove(e: PointerEvent, canvas: HTMLCanvasElement) {
        if (this.mouseWalking && e.pointerType === 'mouse') {
            this.updateMouseWalk(e.clientX, e.clientY, canvas);
        }
    }

    private onMouseUp(e: PointerEvent) {
        if (e.pointerType !== 'mouse' || e.button !== 0) {
            return;
        }
        if (this.clicksClaimed()) {
            clearTimeout(this.mouseHoldTimer);
            this.mouseHoldTimer = undefined;
            this.stopMouseWalk();
            return;
        }
        if (this.mouseHoldTimer !== undefined) {
            // A quick click: confirm
            clearTimeout(this.mouseHoldTimer);
            this.mouseHoldTimer = undefined;
            if (this.settings.mouse) {
                tapKey(CORE_KEYCODE.confirm);
            }
        }
        this.stopMouseWalk();
    }

    private updateMouseWalk(clientX: number, clientY: number, canvas: HTMLCanvasElement) {
        const r = canvas.getBoundingClientRect();
        const dir = pointerDirection(clientX - r.left, clientY - r.top, r.width, r.height);
        const code = dir ? CORE_KEYCODE[dir] : undefined;
        if (code === this.mouseDirKey) {
            return;
        }
        if (this.mouseDirKey !== undefined) {
            setKey(this.mouseDirKey, false);
        }
        this.mouseDirKey = code;
        if (code !== undefined) {
            setKey(code, true);
        }
    }

    private stopMouseWalk() {
        clearTimeout(this.mouseHoldTimer);
        this.mouseHoldTimer = undefined;
        this.mouseWalking = false;
        if (this.mouseDirKey !== undefined) {
            setKey(this.mouseDirKey, false);
            this.mouseDirKey = undefined;
        }
    }

    private onWheel(e: WheelEvent) {
        if (!this.settings.mouse) {
            return;
        }
        e.preventDefault();
        const now = Date.now();
        const dir = wheelDirection(e.deltaY);
        if (!dir || now - this.lastWheel < WHEEL_STEP_MS) {
            return;
        }
        this.lastWheel = now;
        tapKey(CORE_KEYCODE[dir]);
    }

    // ------------------------------------------------------------------------------ touch

    private applyTouch() {
        if (typeof document === 'undefined') {
            return;
        }
        const show = this.settings.touch === 'on' || this.settings.touch === 'auto' && isTouchDevice();
        if (show && !this.touchRoot) {
            this.touchRoot = this.buildTouch();
        }
        if (this.touchRoot) {
            if (!show) {
                releaseAll();
            }
            this.touchRoot.hidden = !show;
            document.body.classList.toggle('touch-controls-on', show);
        }
    }

    private buildTouch(): HTMLElement {
        const root = document.createElement('div');
        root.className = 'touch-controls';
        root.setAttribute('aria-label', 'Touch controls');

        const top = document.createElement('div');
        top.className = 'touch-shortcuts';
        for (const def of TOUCH_SHORTCUTS) {
            top.appendChild(this.touchButton(def.glyph, def.label, def.action, 'touch-btn touch-small'));
        }

        const dpad = document.createElement('div');
        dpad.className = 'touch-dpad';
        dpad.setAttribute('role', 'group');
        dpad.setAttribute('aria-label', 'Direction pad');
        for (const dir of [ 'up', 'left', 'right', 'down' ] as const) {
            const arrow = document.createElement('span');
            arrow.className = `touch-dpad-${dir}`;
            arrow.textContent = { up: '▲', down: '▼', left: '◀', right: '▶' }[dir];
            dpad.appendChild(arrow);
        }
        this.wireDpad(dpad);

        const face = document.createElement('div');
        face.className = 'touch-face';
        for (const def of TOUCH_FACE) {
            face.appendChild(this.touchButton(def.glyph, def.label, def.action, `touch-btn touch-face-${def.id}`));
        }

        const bottom = document.createElement('div');
        bottom.className = 'touch-main';
        bottom.append(dpad, face);
        root.append(top, bottom);

        const frame = document.querySelector('.game-frame') ?? document.getElementById('parent')?.parentElement ?? document.body;
        frame.appendChild(root);
        return root;
    }

    private touchButton(text: string, label: string, action: ControlAction, className: string): HTMLButtonElement {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = className;
        b.textContent = text;
        b.setAttribute('aria-label', label);
        let code: number | undefined;
        const release = () => {
            if (code !== undefined) {
                setKey(code, false);
                code = undefined;
                b.classList.remove('pressed');
            }
        };
        b.addEventListener('pointerdown', (e) => {
            e.preventDefault();
            release();
            code = this.code(action);
            setKey(code, true);
            b.classList.add('pressed');
            try {
                b.setPointerCapture(e.pointerId);
            } catch {
                // capture is optional
            }
            navigator.vibrate?.(8);
        });
        b.addEventListener('pointerup', release);
        b.addEventListener('pointercancel', release);
        b.addEventListener('lostpointercapture', release);
        b.addEventListener('contextmenu', (e) => {
            e.preventDefault();
        });
        return b;
    }

    /** The d-pad follows the finger, so sliding from one direction to another turns. */
    private wireDpad(dpad: HTMLElement) {
        let pointer: number | undefined;
        let code: number | undefined;
        const set = (next: number | undefined) => {
            if (next === code) {
                return;
            }
            if (code !== undefined) {
                setKey(code, false);
            }
            code = next;
            if (code !== undefined) {
                setKey(code, true);
                navigator.vibrate?.(6);
            }
            dpad.dataset.dir = Object.entries(CORE_KEYCODE).find(([ , c ]) => c === code)?.[0] ?? '';
        };
        const track = (e: PointerEvent) => {
            const r = dpad.getBoundingClientRect();
            const dir = dpadDirection(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2), r.width / 2);
            set(dir ? CORE_KEYCODE[dir] : undefined);
        };
        dpad.addEventListener('pointerdown', (e) => {
            e.preventDefault();
            pointer = e.pointerId;
            try {
                dpad.setPointerCapture(e.pointerId);
            } catch {
                // capture is optional
            }
            track(e);
        });
        dpad.addEventListener('pointermove', (e) => {
            if (e.pointerId === pointer) {
                track(e);
            }
        });
        const end = (e: PointerEvent) => {
            if (e.pointerId === pointer) {
                pointer = undefined;
                set(undefined);
            }
        };
        dpad.addEventListener('pointerup', end);
        dpad.addEventListener('pointercancel', end);
        dpad.addEventListener('lostpointercapture', end);
        dpad.addEventListener('contextmenu', (e) => {
            e.preventDefault();
        });
    }

    // ------------------------------------------------------------------------------ toast

    private toast(text: string) {
        if (typeof document === 'undefined') {
            return;
        }
        if (!this.toastEl) {
            this.toastEl = document.createElement('div');
            this.toastEl.className = 'controller-toast';
            this.toastEl.setAttribute('role', 'status');
            document.body.appendChild(this.toastEl);
        }
        this.toastEl.textContent = text;
        this.toastEl.classList.add('show');
        clearTimeout(this.toastTimer);
        this.toastTimer = setTimeout(() => this.toastEl?.classList.remove('show'), 2400);
    }
}

/** The one set of controllers for the page. */
export const controllers = new Controllers();
