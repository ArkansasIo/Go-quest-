import { BaseState } from './BaseState';
import { DwGame } from './DwGame';
import { ChoiceBubble } from './ChoiceBubble';
import { InitialMenuState } from './InitialMenuState';
import { controllers } from './engine/systems/input/Controllers';
import { COLOR_MODES, DISPLAY_SIZES } from './aelmoor/accessibility';
import { PAD_LAYOUT, buttonName } from './engine/systems/input/controllerMaps';
import { clearText, drawAelBackdrop, drawAelCaption, drawAelHeading } from './ui/aelmoorTheme';

/** Settings available before a character is loaded. Choices are persisted by their owning systems. */
export class StartOptionsState extends BaseState {
    private bubble: ChoiceBubble<string>;
    /** The screen BACK returns to: the start menu, or the title screen when opened from there. */
    private readonly back: () => BaseState;

    constructor(game: DwGame, back?: () => BaseState) {
        super(game);
        this.back = back ?? (() => new InitialMenuState(this.game));
        this.bubble = this.makeBubble();
    }

    private makeBubble(): ChoiceBubble<string> {
        const g = this.game;
        const ts = g.getTileSize();
        const w = 14 * ts;
        const labels = [
            `GAMEPAD: ${controllers.current.gamepad ? 'ON' : 'OFF'}`,
            `TOUCH CONTROLS: ${controllers.current.touch.toUpperCase()}`,
            `MOUSE: ${controllers.current.mouse ? 'ON' : 'OFF'}`,
            `CONTROLLER VIBRATION: ${controllers.current.rumble ? 'ON' : 'OFF'}`,
            `COLOUR MODE: ${COLOR_MODES.find((m) => m.id === g.ui.colorMode)?.name ?? 'OFF'}`,
            `SCREEN SIZE: ${DISPLAY_SIZES.find((d) => d.id === g.ui.displaySize)?.name ?? 'NORMAL'}`,
            'CONTROLLER BUTTON GUIDE',
            'FULL SCREEN',
            'BACK',
        ];
        const bubble = new ChoiceBubble(g, g.getWidth() - w - ts / 2, 4 * ts, w, 10 * 18 * g.scale, labels, undefined, true, 'OPTIONS & SETTINGS');
        bubble.skin = 'aelmoor';
        return bubble;
    }

    override enter() {
        super.enter();
        this.bubble.reset();
    }

    override update(delta: number) {
        this.handleDefaultKeys();
        this.bubble.update(delta);
        if (!this.bubble.handleInput()) return;
        const selected = this.bubble.getSelectedIndex();
        switch (selected) {
            case -1:
            case 8:
                this.game.audio.playSound('menu');
                this.game.setState(this.back());
                return;
            case 0:
                controllers.set('gamepad', !controllers.current.gamepad);
                break;
            case 1:
                controllers.set('touch', controllers.current.touch === 'auto' ? 'on' : controllers.current.touch === 'on' ? 'off' : 'auto');
                break;
            case 2:
                controllers.set('mouse', !controllers.current.mouse);
                break;
            case 3:
                controllers.set('rumble', !controllers.current.rumble);
                break;
            case 4: {
                const modes = COLOR_MODES;
                const index = modes.findIndex((m) => m.id === this.game.ui.colorMode);
                this.game.ui.setColorMode(modes[(index + 1) % modes.length].id);
                break;
            }
            case 5: {
                const sizes = DISPLAY_SIZES;
                const index = sizes.findIndex((d) => d.id === this.game.ui.displaySize);
                this.game.ui.setDisplaySize(sizes[(index + 1) % sizes.length].id);
                break;
            }
            case 6: {
                const family = controllers.connectedPad?.family ?? 'playstation';
                const lines = [
                    'D-PAD / LEFT STICK: NAVIGATE',
                    ...PAD_LAYOUT.filter((b) => b.index < 12 || b.index > 15).map((b) => `${buttonName(b, family)}: ${b.label}`),
                    family === 'xbox' ? 'A CONFIRMS / B CANCELS' : 'CROSS CONFIRMS / CIRCLE CANCELS',
                    family === 'xbox' ? 'LT + A/B/X/Y: SKILL SLOTS 1-4' : 'L2 + CROSS/CIRCLE/SQUARE/TRIANGLE: SKILL SLOTS 1-4',
                    family === 'xbox' ? 'RT + A/B/X/Y: SKILL SLOTS 5-8' : 'R2 + CROSS/CIRCLE/SQUARE/TRIANGLE: SKILL SLOTS 5-8',
                    'OPTIONS / MENU: ADVENTURER MENU',
                    'RELEASE TRIGGER FOR NORMAL BUTTON ACTIONS',
                ];
                this.game.setStatusMessage(lines.join(' | '));
                break;
            }
            case 7:
                if (typeof document !== 'undefined') {
                    if (!document.fullscreenElement) {
                        void Promise.resolve(document.documentElement.requestFullscreen?.()).catch(() => undefined);
                    } else {
                        void Promise.resolve(document.exitFullscreen?.()).catch(() => undefined);
                    }
                }
                break;
        }
        this.bubble = this.makeBubble();
        this.bubble.setSelectedIndex(selected);
    }

    override render(ctx: CanvasRenderingContext2D) {
        const game = this.game;
        drawAelBackdrop(ctx, game);
        const b = this.bubble;
        drawAelHeading(ctx, 'Options', b.x + b.w / 2, 70, 40, 'Controls, display and comfort');
        clearText(game, () => {
            b.paint(ctx);
        });
        drawAelCaption(ctx, 'Arrows / D-pad: move     Z / Cross / A: change     X / Circle / B: back',
            game.getWidth() / 2, game.getHeight() - 18, 15);
    }
}
