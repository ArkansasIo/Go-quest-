import { BaseState } from './BaseState';
import { DwGame } from './DwGame';
import {
    Bindings, HOTKEYS, RESERVED_KEYS, defaultBindings, keyCodeFromCode, keyName, rebind, saveBindings,
} from './aelmoor/keybinds';

/**
 * The CONTROLS screen: every key, and rebinding. Choose an action with the arrows, press Z,
 * then press the new key. The last row restores the defaults. X goes back.
 */
export class ControlsState extends BaseState {

    private readonly returnTo: BaseState;
    private selection = 0;
    private waiting = false;
    private message = '';
    private readonly listener = (e: KeyboardEvent) => {
        this.onKey(e);
    };

    constructor(game: DwGame, returnTo: BaseState) {
        super(game);
        this.returnTo = returnTo;
    }

    override enter() {
        super.enter();
        window.addEventListener('keydown', this.listener, true);
    }

    override leaving() {
        window.removeEventListener('keydown', this.listener, true);
    }

    private get bindings(): Bindings {
        return this.game.keybinds;
    }

    private onKey(e: KeyboardEvent) {
        if (!this.waiting) {
            return;
        }
        e.preventDefault();
        e.stopPropagation();
        const action = HOTKEYS[this.selection].action;
        const code = keyCodeFromCode(e.code);
        if (code === undefined) {
            this.message = 'That key cannot be used.';
            return;
        }
        if (code === 27) {
            this.waiting = false;
            this.message = 'Cancelled.';
        } else if (RESERVED_KEYS.has(code)) {
            this.message = `${keyName(code)} is reserved. Try another key.`;
            this.game.audio.playSound('bump');
            return;
        } else if (rebind(this.bindings, action, code)) {
            saveBindings(this.bindings);
            this.waiting = false;
            this.message = `${HOTKEYS[this.selection].label}: ${keyName(code)}`;
            this.game.audio.playSound('confirmation');
        }
        this.game.inputManager.clearKeyStates();
    }

    override update(delta: number) {
        if (this.waiting) {
            return;
        }
        this.handleDefaultKeys();
        const im = this.game.inputManager;
        const rows = HOTKEYS.length + 1; // + reset row
        if (im.up(true)) {
            this.selection = (this.selection - 1 + rows) % rows;
        } else if (im.down(true)) {
            this.selection = (this.selection + 1) % rows;
        } else if (this.game.actionKeyPressed()) {
            if (this.selection === HOTKEYS.length) {
                Object.assign(this.bindings, defaultBindings());
                saveBindings(this.bindings);
                this.message = 'Default keys restored.';
                this.game.audio.playSound('confirmation');
            } else {
                this.waiting = true;
                this.message = 'Press a key (ESC cancels)...';
                this.game.audio.playSound('menu');
            }
        } else if (this.game.cancelKeyPressed()) {
            this.game.setState(this.returnTo);
        }
    }

    override render(ctx: CanvasRenderingContext2D) {
        const game = this.game;
        const sc = game.scale;
        const w = game.getWidth();
        const h = game.getHeight();
        ctx.fillStyle = '#0b0f18';
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = '#d8b048';
        ctx.lineWidth = sc;
        ctx.strokeRect(4 * sc, 4 * sc, w - 8 * sc, h - 8 * sc);
        game.drawString('CONTROLS & KEYBINDS', 10 * sc, 10 * sc);
        const lh = game.stringHeight() + 2 * sc;
        let y = 24 * sc;
        game.drawString('ARROWS MOVE   Z CONFIRM/MENU', 14 * sc, y, 'blue');
        y += lh;
        game.drawString('X CANCEL   ENTER CONFIRM', 14 * sc, y, 'blue');
        y += lh + 4 * sc;
        ctx.fillStyle = 'rgba(216, 176, 72, 0.5)';
        ctx.fillRect(10 * sc, y - 3 * sc, w - 20 * sc, sc);
        HOTKEYS.forEach((hk, i) => {
            const rowY = y + i * lh;
            if (i === this.selection) {
                ctx.fillStyle = this.waiting ? 'rgba(240, 140, 50, 0.3)' : 'rgba(216, 176, 72, 0.2)';
                ctx.fillRect(8 * sc, rowY - 2 * sc, w - 16 * sc, lh);
                game.drawArrow(9 * sc, rowY);
            }
            const key = this.waiting && i === this.selection ? '...' : keyName(this.bindings[hk.action]);
            game.drawString(key.padEnd(7), 18 * sc, rowY, 'blue');
            game.drawString(hk.label, 18 * sc + game.stringWidth('XXXXXXX '), rowY);
        });
        const resetY = y + HOTKEYS.length * lh;
        if (this.selection === HOTKEYS.length) {
            game.drawArrow(9 * sc, resetY);
        }
        game.drawString('RESTORE DEFAULT KEYS', 18 * sc, resetY, 'statIncrease');
        game.drawString((this.message || 'Z: REBIND   X: BACK').substring(0, 33), 10 * sc, h - 16 * sc);
    }
}
