import { Delay, FadeOutInState, Image } from 'gtp';
import { BaseState } from './BaseState';
import { DwGame } from './DwGame';
import { PrologueState } from './PrologueState';
import { DEVELOPER, ENGINE_NAME, ENGINE_VERSION, versionLabel } from './version';

/** Milliseconds each splash card shows. */
const CARD_MILLIS = 2200;

/**
 * Opening splash: the studio card ("ArkansasIo presents"), then the engine card
 * ("Powered by Arklight Engine"). Any key skips straight to the title screen.
 */
export class GameStudioAdvertState extends BaseState {

    private readonly delay: Delay;
    private elapsed = 0;

    constructor(game: DwGame) {
        super(game);
        this.delay = new Delay({ millis: CARD_MILLIS * 2 });
    }

    override update(delta: number) {

        this.handleDefaultKeys();
        this.elapsed += delta;

        if (this.delay.update(delta) || this.game.anyKeyDown(true)) {
            this.startGame();
        }
    }

    private image(name: string): Image | undefined {
        try {
            return this.game.assets.get(name);
        } catch {
            return undefined;
        }
    }

    override render(ctx: CanvasRenderingContext2D) {

        const game: DwGame = this.game;
        game.clearScreen();
        const w: number = game.getWidth();
        const h: number = game.getHeight();
        const engineCard = this.elapsed >= CARD_MILLIS;
        // fade each card in and out
        const t = this.elapsed % CARD_MILLIS / CARD_MILLIS;
        const alpha = Math.max(0, Math.min(1, Math.min(t * 4, (1 - t) * 4)));
        ctx.save();
        ctx.globalAlpha = alpha;
        const logo = this.image('arklightLogo');
        const center = (text: string, y: number, color?: string) => {
            game.drawString(text, (w - game.stringWidth(text)) / 2, y, color);
        };
        if (!engineCard) {
            const size = 64 * game.scale / 2;
            logo?.drawScaled(ctx, (w - size) / 2, h / 2 - size - 10, size, size);
            center(DEVELOPER, h / 2 + 4, 'blue');
            center('presents', h / 2 + 4 + game.stringHeight() + 8);
        } else {
            const size = 128 * game.scale / 2;
            logo?.drawScaled(ctx, (w - size) / 2, h / 2 - size + 4, size, size);
            center('Powered by', h / 2 + 18);
            center(`${ENGINE_NAME.toUpperCase()} ${ENGINE_VERSION}`, h / 2 + 18 + game.stringHeight() + 8, 'blue');
            ctx.globalAlpha = alpha * 0.7;
            center(versionLabel(), h - game.stringHeight() - 10);
        }
        ctx.restore();
    }

    private startGame() {
        // the story's prologue plays before the title screen
        this.game.setState(new FadeOutInState(this, new PrologueState(this.game)));
    }
}
