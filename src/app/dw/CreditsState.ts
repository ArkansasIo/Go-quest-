import { Keys } from 'gtp';
import { BaseState } from './BaseState';
import { DwGame } from './DwGame';
import { CreditLine, creditRoll } from './credits';
import { AEL, AEL_SERIF, drawAelBackdrop, drawAelCaption, drawAelHeading } from './ui/aelmoorTheme';

/** Height of one name line, in canvas pixels at the 1200 x 800 screen. */
const LINE = 34;
/** Scroll speed, in pixels per second. */
const SPEED = 42;
/** Pixels over which lines fade in at the bottom and out at the top. */
const FADE = 120;

/** How tall a line of the roll is. */
export const creditLineHeight = (line: CreditLine): number => {
    switch (line.kind) {
        case 'title':
            return line.sub ? 120 : 90;
        case 'heading':
            return 64;
        case 'role':
            return Math.max(1, line.names.length) * LINE + 8;
        case 'name':
            return LINE + 2;
        case 'text':
            return 30;
        case 'gap':
            return line.size * LINE;
    }
};

/** The total height of a roll. */
export const creditRollHeight = (lines: CreditLine[]): number => lines.reduce((sum, l) => sum + creditLineHeight(l), 0);

/**
 * The credits roll, over the key art: the title, who made the game section by section, special
 * thanks and what it was made with. Hold down (or Z) to speed it up, up to rewind; X, ENTER or a
 * click leaves. Shown from the title screen and after the ending.
 */
export class CreditsState extends BaseState {

    private readonly lines: CreditLine[];
    private readonly height: number;
    private readonly back: () => BaseState;
    private scroll = 0;
    private finished = false;
    private readonly pointerDown = () => {
        this.leave();
    };

    constructor(game: DwGame, back: () => BaseState, outro: string[] = []) {
        super(game);
        this.back = back;
        this.lines = creditRoll(outro);
        this.height = creditRollHeight(this.lines);
    }

    override enter() {
        super.enter();
        this.scroll = 0;
        this.finished = false;
        this.game.audio.playMusic('MUSIC_CREDITS');
        this.game.canvas.addEventListener('pointerdown', this.pointerDown);
    }

    override leaving() {
        this.game.canvas.removeEventListener('pointerdown', this.pointerDown);
    }

    /** How far the roll travels before the closing line rests in the middle of the screen. */
    private get maxScroll(): number {
        const last = this.lines[this.lines.length - 1];
        return this.height - creditLineHeight(last) / 2 + this.game.getHeight() / 2;
    }

    private leave() {
        this.game.audio.playSound('menu');
        this.game.setState(this.back());
    }

    override update(delta: number) {
        this.handleDefaultKeys();
        const game = this.game;
        const im = game.inputManager;
        if (game.cancelKeyPressed() || im.enter(true)) {
            this.leave();
            return;
        }
        if (this.finished) {
            if (game.actionKeyPressed()) {
                this.leave();
            }
            return;
        }
        let speed = SPEED;
        if (im.down() || im.isKeyDown(Keys.KEY_Z)) {
            speed *= 6;
        } else if (im.up()) {
            speed *= -4;
        }
        this.scroll = Math.max(0, Math.min(this.maxScroll, this.scroll + speed * delta / 1000));
        if (this.scroll >= this.maxScroll) {
            this.finished = true;
        }
    }

    override render(ctx: CanvasRenderingContext2D) {
        const game = this.game;
        const w = game.getWidth();
        const h = game.getHeight();
        // the roll runs down the frosted right of the painting, clear of the knight
        const cx = w * 0.62;
        drawAelBackdrop(ctx, game, 0.45);

        let y = h - this.scroll;
        for (const line of this.lines) {
            const lh = creditLineHeight(line);
            if (y + lh > 0 && y < h) {
                const mid = y + lh / 2;
                const alpha = Math.max(0, Math.min(1, mid / FADE, (h - mid) / FADE));
                if (alpha > 0) {
                    ctx.save();
                    ctx.globalAlpha = alpha;
                    this.paintLine(ctx, line, cx, y, lh);
                    ctx.restore();
                }
            }
            y += lh;
        }

        drawAelCaption(ctx, this.finished ? 'Press any button to return' : 'Hold ↓ / Z: faster     ↑: back     X / Enter: leave',
            cx, h - 18, 15);
    }

    private paintLine(ctx: CanvasRenderingContext2D, line: CreditLine, cx: number, y: number, lh: number) {
        const text = (s: string, x: number, ty: number, size: number, color: string, align: CanvasTextAlign, style = '') => {
            ctx.font = `${style}${size}px ${AEL_SERIF}`;
            ctx.textAlign = align;
            ctx.textBaseline = 'middle';
            ctx.lineJoin = 'round';
            ctx.lineWidth = 4;
            ctx.strokeStyle = 'rgba(6, 4, 8, 0.85)';
            ctx.strokeText(s, x, ty);
            ctx.fillStyle = color;
            ctx.fillText(s, x, ty);
        };
        switch (line.kind) {
            case 'title':
                drawAelHeading(ctx, line.text, cx, y + 38, line.sub ? 52 : 40, line.sub);
                break;
            case 'heading':
                drawAelHeading(ctx, line.text, cx, y + 26, 28);
                break;
            case 'role': {
                // the role on the left of the centre line, its names on the right, joined by a dotted leader
                const ty = y + LINE / 2;
                text(line.role, cx - 22, ty, 21, AEL.textDim, 'right');
                ctx.fillStyle = 'rgba(199, 154, 72, 0.7)';
                for (let dx = -14; dx <= 14; dx += 7) {
                    ctx.fillRect(Math.round(cx + dx - 1), Math.round(ty + 5), 2, 2);
                }
                line.names.forEach((name, i) => {
                    text(name, cx + 22, ty + i * LINE, 23, AEL.text, 'left');
                });
                break;
            }
            case 'name':
                text(line.text, cx, y + lh / 2, 24, AEL.text, 'center');
                break;
            case 'text':
                text(line.text, cx, y + lh / 2, 18, AEL.textDim, 'center', 'italic ');
                break;
            case 'gap':
                break;
        }
    }
}
