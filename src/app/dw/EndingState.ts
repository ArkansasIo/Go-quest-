import { FadeOutInState, Image } from 'gtp';
import { BaseState } from './BaseState';
import { TitleScreenState } from './TitleScreenState';
import { DEVELOPER, ENGINE_NAME, ENGINE_VERSION, versionLabel } from './version';

const EPILOGUE: string[][] = [
    [ 'The twelfth page settled into the Ember Codex,', 'and the book remembered its fire.' ],
    [ 'Across Aelmoor, a thousand cold lanterns', 'flickered, and caught, and burned.' ],
    [ 'Over Duskmoor, the long night thinned', 'like smoke before a hearth.' ],
    [ 'And then, for the first time in a year,', 'the sun rose.' ],
    [ 'In Elderwood, the Elder wept to see it.', '"The lantern chose well," she said.' ],
];

const CREDITS = [
    'LANTERNS OF AELMOOR',
    'THE EMBER CODEX',
    '',
    'A game by',
    DEVELOPER,
    '',
    'Aelmoor world, story and systems:',
    DEVELOPER,
    '',
    `${ENGINE_NAME} ${ENGINE_VERSION}`,
    'Original DragonWarriorJS foundation by bobbylight',
    'and the gtp game library',
    'Rules content: SRD 5.2.1 (CC BY 4.0)',
    '',
    versionLabel(),
    '',
    'Twelve pages recovered.',
    'Twelve tyrants fallen.',
    'One light remains - and it is enough.',
    '',
    'Thank you for playing.',
    '',
    'THE END',
];

/**
 * The ending: an epilogue told in fading pages, a sunrise, then the credits.
 */
export class EndingState extends BaseState {

    private time = 0;
    private page = 0;
    private phase: 'epilogue' | 'credits' | 'done' = 'epilogue';
    private creditsY = 0;

    override enter() {
        super.enter();
        this.game.audio.playMusic('MUSIC_TITLE_SCREEN');
        this.game.story.complete = true;
        this.game.saveAdventureLog();
        this.creditsY = this.game.getHeight();
    }

    override update(delta: number) {
        this.handleDefaultKeys();
        this.time += delta;
        if (this.phase === 'epilogue') {
            if (this.time > 4200 || this.time > 600 && this.game.anyKeyDown()) {
                this.time = 0;
                this.page++;
                if (this.page >= EPILOGUE.length) {
                    this.phase = 'credits';
                }
            }
        } else if (this.phase === 'credits') {
            this.creditsY -= delta * 0.035 * this.game.scale;
            const end = -CREDITS.length * 22 * this.game.scale + this.game.getHeight() / 2;
            if (this.creditsY < end) {
                this.phase = 'done';
            }
        } else if (this.game.anyKeyDown()) {
            this.game.setState(new FadeOutInState(this, new TitleScreenState(this.game)));
        }
    }

    override render(ctx: CanvasRenderingContext2D) {
        const game = this.game;
        const w = game.getWidth();
        const h = game.getHeight();
        // the sky brightens page by page
        const t = Math.min(1, (this.page + (this.phase === 'epilogue' ? this.time / 4200 : 1)) / EPILOGUE.length);
        const sky = ctx.createLinearGradient(0, 0, 0, h);
        sky.addColorStop(0, `rgb(${Math.round(12 + 90 * t)}, ${Math.round(10 + 120 * t)}, ${Math.round(30 + 170 * t)})`);
        sky.addColorStop(1, `rgb(${Math.round(30 + 210 * t)}, ${Math.round(20 + 150 * t)}, ${Math.round(40 + 60 * t)})`);
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, w, h);
        // the sun
        const sunY = h * (0.95 - 0.45 * t);
        ctx.fillStyle = `rgba(255, 220, 140, ${0.3 + 0.7 * t})`;
        ctx.beginPath();
        ctx.arc(w / 2, sunY, 26 * game.scale, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgb(20, 30, 24)';
        ctx.fillRect(0, h * 0.8, w, h * 0.2);

        try {
            const codex: Image = game.assets.get('aelmoorCodex');
            codex.drawScaled(ctx, w / 2 - 34, h * 0.8 - 76, 68, 68);
        } catch {
            // title art not loaded (tests)
        }

        const center = (text: string, y: number, color?: string) => {
            game.drawString(text, (w - game.stringWidth(text)) / 2, y, color);
        };
        if (this.phase === 'epilogue' && this.page < EPILOGUE.length) {
            const lines = EPILOGUE[this.page];
            const lh = game.stringHeight() + 6 * game.scale;
            lines.forEach((line, i) => {
                center(line, h * 0.28 + i * lh);
            });
        } else {
            const lh = 22 * game.scale;
            CREDITS.forEach((line, i) => {
                const y = this.creditsY + i * lh;
                if (y > -lh && y < h) {
                    center(line, y);
                }
            });
            if (this.phase === 'done') {
                center('PRESS ANY KEY', h - 40 * game.scale);
            }
        }
    }
}
