import { FadeOutInState } from 'gtp';
import { BaseState } from './BaseState';
import { DwGame } from './DwGame';
import { TitleScreenState } from './TitleScreenState';
import { SceneArt, drawScene, preloadScenes, sceneImage } from './sceneArt';
import { AEL, AEL_SERIF, aelNow, drawAelAtmosphere, drawAelCaption, drawAelHeading } from './ui/aelmoorTheme';

export interface PrologueShot {
    art: SceneArt;
    text: string;
}

/** The story so far, told before the title screen. */
export const PROLOGUE: PrologueShot[] = [
    { art: 'world', text: 'Once, twelve lanterns kept the night at bay across Aelmoor.' },
    { art: 'wardens', text: 'Each was kept by a warden sworn to the light, and the land was bright.' },
    { art: 'dusk_king', text: 'Then the Dusk King rose, and one by one the lanterns died.' },
    { art: 'tyrants', text: 'Tyrants crawled out of the long night: dragons, liches, things without names.' },
    { art: 'lantern', text: 'Only one light remains. It burns in thy hand.' },
];

/** How long each shot lasts, and how long it takes to fade between them (milliseconds). */
const SHOT_MS = 6200;
const FADE_MS = 900;

/**
 * The prologue: painted scenes drifting slowly, the story written beneath them, before the title
 * screen. Any key, button or click moves on; ESC or X skips to the title.
 */
export class PrologueState extends BaseState {

    private time = 0;
    private shot = 0;
    private done = false;
    private readonly click = () => {
        this.advance();
    };

    constructor(game: DwGame) {
        super(game);
        preloadScenes(PROLOGUE.map((s) => s.art));
    }

    override enter() {
        super.enter();
        this.time = 0;
        this.shot = 0;
        this.done = false;
        this.game.canvas.addEventListener('pointerdown', this.click);
        this.game.audio.playMusic('MUSIC_TITLE_SCREEN');
    }

    override leaving() {
        this.game.canvas.removeEventListener('pointerdown', this.click);
    }

    private advance() {
        if (this.shot >= PROLOGUE.length - 1) {
            this.finish();
            return;
        }
        this.shot++;
        this.time = 0;
    }

    private finish() {
        if (this.done) {
            return;
        }
        this.done = true;
        this.game.setState(new FadeOutInState(this, new TitleScreenState(this.game)));
    }

    override update(delta: number) {
        this.handleDefaultKeys();
        const game = this.game;
        const im = game.inputManager;
        if (game.cancelKeyPressed()) {
            this.finish();
            return;
        }
        if (game.actionKeyPressed() || im.enter(true)) {
            this.advance();
            return;
        }
        // wait for a picture before its clock starts, so a slow connection does not skip it
        if (sceneImage(PROLOGUE[this.shot].art)) {
            this.time += delta;
        }
        if (this.time > SHOT_MS) {
            this.advance();
        }
    }

    override render(ctx: CanvasRenderingContext2D) {
        const game = this.game;
        const w = game.getWidth();
        const h = game.getHeight();
        ctx.fillStyle = '#05040a';
        ctx.fillRect(0, 0, w, h);
        const shot = PROLOGUE[this.shot];
        const img = sceneImage(shot.art);
        const t = Math.min(1, this.time / SHOT_MS);
        // the picture in a wide band, letterboxed like a film
        const bandH = Math.round(w * 9 / 16 * 0.86);
        const bandY = Math.round((h - bandH) / 2) - 40;
        if (img) {
            drawScene(ctx, img, 0, bandY, w, bandH, t, this.shot);
        }
        // fade in and out of each shot
        const fade = Math.min(1, this.time / FADE_MS, Math.max(0, (SHOT_MS - this.time) / FADE_MS));
        ctx.save();
        ctx.fillStyle = `rgba(5, 4, 10, ${1 - fade})`;
        ctx.fillRect(0, bandY, w, bandH);
        ctx.restore();
        drawAelAtmosphere(ctx, w, h, aelNow(), game.scale, 0.5);
        // a gilded rule above and below the picture
        ctx.fillStyle = 'rgba(199, 154, 72, 0.6)';
        ctx.fillRect(w * 0.08, bandY - 6, w * 0.84, 2);
        ctx.fillRect(w * 0.08, bandY + bandH + 4, w * 0.84, 2);
        if (this.shot === 0) {
            drawAelHeading(ctx, 'The Last Lantern', w / 2, Math.max(36, bandY / 2), 34);
        }
        // the story, written out as the shot plays
        const chars = Math.floor(Math.max(0, this.time - FADE_MS * 0.4) / 32);
        const text = shot.text.substring(0, chars);
        ctx.save();
        ctx.font = `italic 26px ${AEL_SERIF}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineJoin = 'round';
        ctx.lineWidth = 5;
        ctx.strokeStyle = 'rgba(4, 3, 8, 0.9)';
        const ty = bandY + bandH + 52;
        ctx.strokeText(text, w / 2, ty);
        ctx.fillStyle = AEL.text;
        ctx.shadowColor = 'rgba(255, 180, 80, 0.35)';
        ctx.shadowBlur = 8;
        ctx.fillText(text, w / 2, ty);
        ctx.restore();
        // which shot of how many, and how to move on
        for (let i = 0; i < PROLOGUE.length; i++) {
            ctx.fillStyle = i === this.shot ? AEL.goldLight : 'rgba(199, 154, 72, 0.35)';
            ctx.fillRect(w / 2 - PROLOGUE.length * 9 + i * 18, h - 44, 10, 3);
        }
        drawAelCaption(ctx, 'Enter / Z / click: next      X: skip', w / 2, h - 22, 14);
    }
}
