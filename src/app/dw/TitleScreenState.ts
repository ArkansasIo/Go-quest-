import { Delay, Image } from 'gtp';
import { BaseState } from './BaseState';
import { DwGame } from './DwGame';
import { AccountState } from './AccountState';
import { DEVELOPER, ENGINE_NAME, versionLabel } from './version';

type TitlePanel = 'options' | 'credits' | undefined;

const MENU_ITEMS = [ 'NEW GAME', 'CONTINUE', 'OPTIONS', 'CREDITS' ] as const;
type MenuItem = typeof MENU_ITEMS[number];

/** Interactive dark-fantasy title menu. Pointer, touch, keyboard and controller confirm are supported. */
export class TitleScreenState extends BaseState {
    private delay?: Delay;
    private blink = true;
    private selectedIndex = 0;
    private panel: TitlePanel = undefined;
    private pointerListener?: (event: PointerEvent) => void;
    private keyListener?: (event: KeyboardEvent) => void;

    constructor(game: DwGame) {
        super(game);
    }

    override enter() {
        super.enter();
        this.delay = new Delay({ millis: [ 600, 400 ] });
        this.blink = true;
        this.game.audio.playMusic('MUSIC_TITLE_SCREEN');

        this.pointerListener = (event: PointerEvent) => {
            const rect = this.game.canvas.getBoundingClientRect();
            if (!rect.width || !rect.height) return;
            const x = (event.clientX - rect.left) * this.game.canvas.width / rect.width;
            const y = (event.clientY - rect.top) * this.game.canvas.height / rect.height;
            this.activateAt(x, y);
        };
        this.keyListener = (event: KeyboardEvent) => {
            if (event.key === 'ArrowUp' || event.key === 'w' || event.key === 'W') {
                event.preventDefault();
                this.moveSelection(-1);
            } else if (event.key === 'ArrowDown' || event.key === 's' || event.key === 'S') {
                event.preventDefault();
                this.moveSelection(1);
            } else if (event.key === 'Enter' || event.key === ' ' || event.key === 'z' || event.key === 'Z') {
                event.preventDefault();
                this.activateSelection();
            } else if (event.key === 'Escape' || event.key === 'Backspace') {
                if (this.panel) {
                    event.preventDefault();
                    this.panel = undefined;
                }
            }
        };
        this.game.canvas.addEventListener('pointerdown', this.pointerListener);
        if (typeof window !== 'undefined') window.addEventListener('keydown', this.keyListener);
    }

    override leaving() {
        if (this.pointerListener) this.game.canvas.removeEventListener('pointerdown', this.pointerListener);
        if (this.keyListener && typeof window !== 'undefined') window.removeEventListener('keydown', this.keyListener);
    }

    override update(delta: number) {
        this.handleDefaultKeys();
        if (this.delay?.update(delta)) {
            this.delay.reset();
            this.blink = !this.blink;
        }
        // Keep the engine's configured confirm binding (keyboard and controller) working.
        if (this.game.inputManager.enter(true)) this.activateSelection();
    }

    private moveSelection(direction: number) {
        if (this.panel) return;
        this.selectedIndex = (this.selectedIndex + direction + MENU_ITEMS.length) % MENU_ITEMS.length;
        this.game.audio.playSound('cursor');
    }

    private activateSelection() {
        if (this.panel) {
            this.panel = undefined;
            return;
        }
        const choice: MenuItem = MENU_ITEMS[this.selectedIndex];
        this.game.audio.playSound('confirmation');
        if (choice === 'NEW GAME' || choice === 'CONTINUE') {
            // AccountState handles remembered accounts, saved heroes, login and guest play.
            this.game.setState(new AccountState(this.game));
        } else if (choice === 'OPTIONS') {
            this.panel = 'options';
        } else {
            this.panel = 'credits';
        }
    }

    private activateAt(x: number, y: number) {
        const { x: left, y: top, width, height } = this.menuBounds();
        if (this.panel) {
            if (x >= left && x <= left + width && y >= top + height * 4 + 28 && y <= top + height * 4 + 62) {
                this.panel = undefined;
            }
            return;
        }
        MENU_ITEMS.forEach((_, index) => {
            const buttonY = top + index * (height + 8);
            if (x >= left && x <= left + width && y >= buttonY && y <= buttonY + height) {
                this.selectedIndex = index;
                this.activateSelection();
            }
        });
    }

    private menuBounds() {
        const w = this.game.getWidth();
        const h = this.game.getHeight();
        const width = Math.min(224, Math.max(156, w * 0.30));
        const height = Math.max(28, Math.min(40, h * 0.085));
        return { x: w * 0.64, y: h * 0.59, width, height };
    }

    override render(ctx: CanvasRenderingContext2D) {
        const game: DwGame = this.game;
        const width = game.getWidth();
        const height = game.getHeight();
        const background: Image = game.assets.get('aelmoorTitleBg');
        const hero: Image = game.assets.get('aelmoorHero');
        const codex: Image = game.assets.get('aelmoorCodex');
        const duskKing: Image = game.assets.get('aelmoorDuskKing');

        background.drawScaled(ctx, 0, 0, width, height);
        const shade = ctx.createLinearGradient(0, 0, 0, height);
        shade.addColorStop(0, 'rgba(3, 7, 15, 0.12)');
        shade.addColorStop(1, 'rgba(3, 7, 15, 0.38)');
        ctx.fillStyle = shade;
        ctx.fillRect(0, 0, width, height);

        // The existing layered Aelmoor assets remain supported beneath the title UI.
        hero.drawScaled(ctx, width * 0.025, height * 0.43, width * 0.30, height * 0.55);
        duskKing.drawScaled(ctx, width * 0.80, height * 0.20, width * 0.16, height * 0.42);
        codex.drawScaled(ctx, width - 72, height - 82, 54, 54);

        ctx.save();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = 'bold 25px Georgia, "Times New Roman", serif';
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(5, 8, 13, 0.86)';
        ctx.fillStyle = '#f4d99a';
        ctx.shadowColor = 'rgba(238, 163, 61, 0.55)';
        ctx.shadowBlur = 12;
        ctx.strokeText('LANTERNS OF AELMOOR', width * 0.67, height * 0.31);
        ctx.fillText('LANTERNS OF AELMOOR', width * 0.67, height * 0.31);
        ctx.font = 'italic 13px Georgia, "Times New Roman", serif';
        ctx.fillStyle = '#e5b75f';
        ctx.fillText('GO-QUEST  •  THE EMBER CODEX', width * 0.67, height * 0.39);
        ctx.restore();

        const bounds = this.menuBounds();
        if (this.panel) {
            this.drawPanel(ctx, bounds.x, bounds.y, bounds.width, bounds.height);
        } else {
            MENU_ITEMS.forEach((item, index) => {
                this.drawButton(ctx, item, bounds.x, bounds.y + index * (bounds.height + 8),
                    bounds.width, bounds.height, index === this.selectedIndex);
            });
        }

        ctx.save();
        ctx.font = '10px Georgia, "Times New Roman", serif';
        ctx.fillStyle = 'rgba(240, 217, 162, 0.9)';
        ctx.textAlign = 'left';
        ctx.fillText(versionLabel(), 6, height - 6);
        ctx.textAlign = 'right';
        ctx.fillText(`(c) ${DEVELOPER} - ${ENGINE_NAME}`, width - 6, height - 6);
        ctx.restore();
    }

    private drawButton(ctx: CanvasRenderingContext2D, label: string, x: number, y: number, w: number, h: number, selected: boolean) {
        ctx.save();
        ctx.fillStyle = selected ? 'rgba(67, 43, 20, 0.94)' : 'rgba(10, 12, 19, 0.88)';
        ctx.strokeStyle = selected ? '#f5c66e' : '#9b7442';
        ctx.lineWidth = selected ? 2.5 : 1.25;
        ctx.shadowColor = selected ? 'rgba(255, 184, 75, 0.72)' : 'rgba(0, 0, 0, 0.7)';
        ctx.shadowBlur = selected ? 12 : 4;
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, 7);
        ctx.fill();
        ctx.stroke();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = 'bold 14px Georgia, "Times New Roman", serif';
        ctx.fillStyle = selected ? '#fff0c7' : '#e8d6b2';
        ctx.fillText(label, x + w / 2, y + h / 2);
        if (selected && this.blink) {
            ctx.fillStyle = '#ffd47c';
            ctx.beginPath();
            ctx.moveTo(x - 12, y + h / 2);
            ctx.lineTo(x - 4, y + h / 2 - 6);
            ctx.lineTo(x - 4, y + h / 2 + 6);
            ctx.closePath();
            ctx.fill();
        }
        ctx.restore();
    }

    private drawPanel(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
        const title = this.panel === 'options' ? 'OPTIONS & CONTROLS' : 'CREDITS';
        const lines = this.panel === 'options'
            ? [ 'Navigate with Arrow Keys or WASD.', 'Confirm with Enter / controller confirm.', 'Touch or click a menu choice to select it.', 'Audio playback may require a user gesture.' ]
            : [ 'LANTERNS OF AELMOOR', 'An original fantasy RPG by ArkansasIo.', 'Powered by Arklight Engine.', 'All game characters, world lore and assets are original.' ];
        ctx.save();
        ctx.fillStyle = 'rgba(7, 9, 15, 0.95)';
        ctx.strokeStyle = '#c69a55';
        ctx.lineWidth = 2;
        ctx.shadowColor = 'rgba(0, 0, 0, 0.8)';
        ctx.shadowBlur = 18;
        ctx.beginPath();
        ctx.roundRect(x - 12, y - 12, w + 24, h * 4 + 100, 10);
        ctx.fill();
        ctx.stroke();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#f3d28f';
        ctx.font = 'bold 16px Georgia, "Times New Roman", serif';
        ctx.fillText(title, x + w / 2, y + 12);
        ctx.font = '11px Georgia, "Times New Roman", serif';
        ctx.fillStyle = '#e5dcc8';
        lines.forEach((line, index) => ctx.fillText(line, x + w / 2, y + 42 + index * 22));
        this.drawButton(ctx, 'BACK', x + w * 0.22, y + h * 4 + 28, w * 0.56, 34, true);
        ctx.restore();
    }
}
