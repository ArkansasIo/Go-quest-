import { BaseState } from './BaseState';
import { DwGame } from './DwGame';
import { ChoiceBubble } from './ChoiceBubble';
import { InitialMenuState } from './InitialMenuState';
import { controllers } from './engine/systems/input/Controllers';
import { COLOR_MODES, DISPLAY_SIZES } from './aelmoor/accessibility';
import { PAD_LAYOUT, buttonName } from './engine/systems/input/controllerMaps';

/** Settings available before a character is loaded. Choices are persisted by their owning systems. */
export class StartOptionsState extends BaseState {
    private bubble: ChoiceBubble<string>;

    constructor(game: DwGame) {
        super(game);
        this.bubble = this.makeBubble();
    }

    private makeBubble(): ChoiceBubble<string> {
        const g = this.game;
        const ts = g.getTileSize();
        const w = g.getWidth() - 2 * ts;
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
        return new ChoiceBubble(g, ts, 3 * ts, w, 9 * 18 * g.scale, labels, undefined, true, 'OPTIONS & SETTINGS');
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
                this.game.setState(new InitialMenuState(this.game));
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
    }

    override render(ctx: CanvasRenderingContext2D) {
        this.game.clearScreen();
        const heading = 'OPTIONS';
        this.game.drawString(heading, (this.game.getWidth() - this.game.stringWidth(heading)) / 2, 2 * this.game.scale * 16);
        this.bubble.paint(ctx);
        this.game.drawString('D-PAD / STICK: MOVE   CROSS/A: SELECT   CIRCLE/B: BACK',
            2 * this.game.scale, this.game.getHeight() - 8 * this.game.scale);
    }
}
