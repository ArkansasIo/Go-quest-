import { BaseState } from './BaseState';
import { DwGame } from './DwGame';

const MAX_LENGTH = 8;
const GRID = [ 'ABCDEFGHI', 'JKLMNOPQR', 'STUVWXYZ-', 'abcdefghi', 'jklmnopqr', 'stuvwxyz\'' ];
const ACTIONS = [ 'BACK', 'END' ];

/**
 * "What is thy name?" Type with the keyboard, or pick letters from the grid with the arrows
 * and Z. Enter (or END) accepts; the name is passed to the callback.
 */
export class NameEntryState extends BaseState {

    private name: string;
    private row = 0;
    private col = 0;
    private readonly onDone: (name: string) => void;
    private readonly keyListener = (e: KeyboardEvent) => {
        this.onKey(e);
    };
    private finished = false;

    constructor(game: DwGame, onDone: (name: string) => void, initial = 'Aren') {
        super(game);
        this.onDone = onDone;
        this.name = initial;
    }

    override enter() {
        super.enter();
        window.addEventListener('keydown', this.keyListener, true);
    }

    override leaving() {
        window.removeEventListener('keydown', this.keyListener, true);
    }

    private onKey(e: KeyboardEvent) {
        if (e.key.length === 1 && /[A-Za-z'\- ]/.test(e.key) && this.name.length < MAX_LENGTH && !e.ctrlKey && !e.metaKey) {
            // Arrow-key navigation and Z/X are read by update(); typing letters adds them
            if (e.key.toLowerCase() === 'z' || e.key.toLowerCase() === 'x') {
                return;
            }
            this.name += e.key;
            e.preventDefault();
        } else if (e.key === 'Backspace') {
            this.name = this.name.slice(0, -1);
            e.preventDefault();
        }
    }

    private finish() {
        if (this.finished) {
            return;
        }
        const name = this.name.trim();
        if (!name) {
            this.game.audio.playSound('bump');
            return;
        }
        this.finished = true;
        this.game.audio.playSound('confirmation');
        this.onDone(name);
    }

    override update(delta: number) {
        this.handleDefaultKeys();
        const im = this.game.inputManager;
        const rows = GRID.length + 1;
        if (im.enter(true)) {
            this.finish();
            return;
        }
        if (im.up(true)) {
            this.row = (this.row - 1 + rows) % rows;
        } else if (im.down(true)) {
            this.row = (this.row + 1) % rows;
        } else if (im.left(true)) {
            this.col = Math.max(0, this.col - 1);
        } else if (im.right(true)) {
            this.col = Math.min(this.row === GRID.length ? ACTIONS.length - 1 : 8, this.col + 1);
        } else if (this.game.cancelKeyPressed()) {
            this.name = this.name.slice(0, -1);
        } else if (this.game.actionKeyPressed()) {
            if (this.row === GRID.length) {
                if (ACTIONS[Math.min(this.col, ACTIONS.length - 1)] === 'END') {
                    this.finish();
                } else {
                    this.name = this.name.slice(0, -1);
                }
            } else if (this.name.length < MAX_LENGTH) {
                this.name += GRID[this.row][this.col];
                this.game.audio.playSound('menu');
            }
        }
        if (this.row === GRID.length) {
            this.col = Math.min(this.col, ACTIONS.length - 1);
        }
    }

    override render(ctx: CanvasRenderingContext2D) {
        const game = this.game;
        const sc = game.scale;
        const w = game.getWidth();
        game.clearScreen('#080c12');
        ctx.strokeStyle = '#d8b048';
        ctx.lineWidth = sc;
        ctx.strokeRect(8 * sc, 8 * sc, w - 16 * sc, game.getHeight() - 16 * sc);
        const title = 'WHAT IS THY NAME?';
        game.drawString(title, (w - game.stringWidth(title)) / 2, 20 * sc);
        const shown = (this.name + '_'.repeat(MAX_LENGTH)).substring(0, MAX_LENGTH);
        game.drawString(shown, (w - game.stringWidth(shown)) / 2, 40 * sc, 'blue');
        const cellW = game.stringWidth('M') * 2;
        const x0 = (w - cellW * 9) / 2;
        const lh = game.stringHeight() + 8 * sc;
        GRID.forEach((line, r) => {
            line.split('').forEach((ch, c) => {
                const x = x0 + c * cellW;
                const y = 64 * sc + r * lh;
                if (r === this.row && c === this.col) {
                    game.drawArrow(x - game.stringWidth('>'), y);
                }
                game.drawString(ch, x + 2 * sc, y);
            });
        });
        const ay = 64 * sc + GRID.length * lh + 6 * sc;
        ACTIONS.forEach((label, c) => {
            const x = x0 + c * cellW * 5;
            if (this.row === GRID.length && this.col === c) {
                game.drawArrow(x - game.stringWidth('>'), ay);
            }
            game.drawString(label, x + 2 * sc, ay);
        });
        const help = 'TYPE OR USE ARROWS + Z. ENTER: DONE';
        game.drawString(help.substring(0, 33), 12 * sc, game.getHeight() - 22 * sc);
    }
}
