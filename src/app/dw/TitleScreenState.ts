import { Image } from 'gtp';
import { BaseState } from './BaseState';
import { DwGame } from './DwGame';
import { AccountState } from './AccountState';
import { StartOptionsState } from './StartOptionsState';
import { CreditsState } from './CreditsState';
import { DEVELOPER, ENGINE_NAME, versionLabel } from './version';
import { getAdventureLogSummaries } from './AdventureLog';
import { setTitleIntent } from './titleIntent';
import { controllers } from './engine/systems/input/Controllers';
import {
    AelBox, LANTERN, aelNow, boxAt, drawAelAtmosphere, drawAelCaption, drawAelCursor, drawAelLanternGlow, drawAelPlate, titlePlateBoxes,
} from './ui/aelmoorTheme';

/** The title menu, in the order of the buttons painted on the key art. */
export const TITLE_MENU = [ 'New Game', 'Continue', 'Options', 'Credits' ] as const;
export type TitleChoice = typeof TITLE_MENU[number];

/**
 * Where the buttons go, in canvas pixels of the 1200 x 800 screen. They sit exactly over the
 * buttons painted into the key art (softened in title_screen.png by scripts/make-title-screen.py).
 */
export const titleButtonBoxes = (width: number, height: number): AelBox[] => {
    const sx = width / 1200;
    const sy = height / 800;
    return titlePlateBoxes(TITLE_MENU.length, 905 * sx, 503 * sy, 262 * sx, 42 * sy, 48 * sy);
};

/**
 * The title screen: the key art, with live NEW GAME / CONTINUE / OPTIONS / CREDITS buttons laid
 * over the painted ones, the knight's lantern flickering and embers rising through the fog.
 * Arrows, mouse, touch or a gamepad choose; NEW GAME and CONTINUE go on through the account and
 * realm screens to the start menu.
 */
export class TitleScreenState extends BaseState {

    private selected = 0;
    private readonly pointerMove = (e: PointerEvent) => {
        const i = boxAt(titleButtonBoxes(this.game.getWidth(), this.game.getHeight()), ...this.canvasPoint(e));
        if (i > -1 && i !== this.selected) {
            this.selected = i;
            this.game.audio.playSound('menu');
        }
    };
    private readonly pointerDown = (e: PointerEvent) => {
        if (e.button !== 0) {
            return;
        }
        const i = boxAt(titleButtonBoxes(this.game.getWidth(), this.game.getHeight()), ...this.canvasPoint(e));
        if (i > -1) {
            this.selected = i;
            this.choose();
        }
    };

    override enter() {
        super.enter();
        this.selected = this.hasSaves() ? TITLE_MENU.indexOf('Continue') : 0;
        this.game.canvas.addEventListener('pointermove', this.pointerMove);
        this.game.canvas.addEventListener('pointerdown', this.pointerDown);
        this.game.audio.playMusic('MUSIC_TITLE_SCREEN');
    }

    override leaving() {
        this.game.canvas.removeEventListener('pointermove', this.pointerMove);
        this.game.canvas.removeEventListener('pointerdown', this.pointerDown);
    }

    /** Whether any quest has been saved in this browser (CONTINUE is then chosen first). */
    private hasSaves(): boolean {
        try {
            return getAdventureLogSummaries().length > 0;
        } catch {
            return false;
        }
    }

    private canvasPoint(e: PointerEvent): [ number, number ] {
        const canvas = this.game.canvas;
        const r = canvas.getBoundingClientRect();
        if (!r.width || !r.height) {
            return [ -1, -1 ];
        }
        return [ (e.clientX - r.left) * canvas.width / r.width, (e.clientY - r.top) * canvas.height / r.height ];
    }

    override update(delta: number) {
        this.handleDefaultKeys();
        const game = this.game;
        const im = game.inputManager;
        if (im.up(true)) {
            this.selected = (this.selected - 1 + TITLE_MENU.length) % TITLE_MENU.length;
            game.audio.playSound('menu');
        } else if (im.down(true)) {
            this.selected = (this.selected + 1) % TITLE_MENU.length;
            game.audio.playSound('menu');
        } else if (game.actionKeyPressed() || im.enter(true)) {
            this.choose();
        }
    }

    /** Carries out the chosen button. */
    choose(choice: TitleChoice = TITLE_MENU[this.selected]) {
        const game = this.game;
        switch (choice) {
            case 'New Game':
                game.audio.playSound('confirmation');
                setTitleIntent('new');
                game.setState(new AccountState(game));
                break;
            case 'Continue':
                game.audio.playSound('confirmation');
                setTitleIntent('continue');
                game.setState(new AccountState(game));
                break;
            case 'Options':
                game.audio.playSound('menu');
                game.setState(new StartOptionsState(game, () => new TitleScreenState(game)));
                break;
            case 'Credits':
                game.audio.playSound('menu');
                game.setState(new CreditsState(game, () => new TitleScreenState(game)));
                break;
        }
    }

    override render(ctx: CanvasRenderingContext2D) {
        const game: DwGame = this.game;
        const width = game.getWidth();
        const height = game.getHeight();
        const t = aelNow();
        const art: Image = game.assets.get('aelmoorTitleScreen');
        art.drawScaled(ctx, 0, 0, width, height);

        // the knight's lantern breathes, and its pulse lights the chosen button
        const flicker = drawAelLanternGlow(ctx, width * LANTERN.x, height * LANTERN.y, height * 0.2, t);
        drawAelAtmosphere(ctx, width, height, t, game.scale);

        // a soft shade behind the buttons keeps them readable over the fog
        const boxes = titleButtonBoxes(width, height);
        const first = boxes[0];
        const last = boxes[boxes.length - 1];
        ctx.save();
        const cx = first.x + first.w / 2;
        const cy = (first.y + last.y + last.h) / 2;
        const shade = ctx.createRadialGradient(cx, cy, 20, cx, cy, first.w * 0.85);
        shade.addColorStop(0, 'rgba(8, 5, 10, 0.55)');
        shade.addColorStop(1, 'rgba(8, 5, 10, 0)');
        ctx.fillStyle = shade;
        ctx.fillRect(cx - first.w, first.y - 60, first.w * 2, last.y + last.h - first.y + 120);
        ctx.restore();

        const glow = Math.max(0, Math.min(1, (flicker - 0.6) / 0.4));
        boxes.forEach((b, i) => {
            const selected = i === this.selected;
            const box = selected ? { x: b.x - 6, y: b.y - 2, w: b.w + 12, h: b.h + 4 } : b;
            drawAelPlate(ctx, box, TITLE_MENU[i], selected, glow);
            if (selected) {
                const bob = Math.sin(t / 260) * 3;
                drawAelCursor(ctx, box.x - 6 + bob, box.y + box.h / 2, glow);
            }
        });

        // version, developer and engine along the bottom edge; how to play in the middle
        drawAelCaption(ctx, versionLabel(), 10, height - 14, 13, 'left');
        drawAelCaption(ctx, `(c) ${DEVELOPER} - ${ENGINE_NAME}`, width - 10, height - 14, 13, 'right');
        drawAelCaption(ctx, '↑ ↓  choose      Enter / Z  select', last.x + last.w / 2, last.y + last.h + 26, 15);
        if (!game.audio.isInitialized()) {
            drawAelCaption(ctx, 'Sound is unavailable in this browser', width / 2, height - 14, 13);
        }

        // clicks on the canvas belong to these buttons (they would otherwise also confirm)
        controllers.clickClaimUntil = t + 250;
    }
}
