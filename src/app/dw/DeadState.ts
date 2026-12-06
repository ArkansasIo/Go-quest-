import { Keys } from 'gtp';
import { BaseState } from './BaseState';
import { DwGame } from './DwGame';
import { BattleState } from './BattleState';
import { TitleScreenState } from './TitleScreenState';

type DeathChoice = 'corpse' | 'healer' | 'title';

const CHOICE_LABELS: Record<DeathChoice, string> = {
    corpse: 'Return to your corpse',
    healer: 'Spirit healer (Brecconary)',
    title: 'Return to the title screen',
};

/**
 * WoW-inspired death recovery. A defeated character can recover at the corpse
 * or accept a weaker resurrection at the home spirit healer instead of losing
 * the character/save and being sent to the title screen. A hardcore hero's save
 * is already gone, so the only way on is back to the title screen.
 *
 * The screen must never trap the player: until the choice unlocks it shows how
 * long is left, and if a resurrection fails it falls back to the spirit healer
 * and then to the title screen.
 */
export class DeadState extends BaseState {

    private readonly battleState: BattleState;
    private readonly corpse: { map: string; row: number; col: number };
    private readonly choices: DeathChoice[];
    private selected = 0;
    private allowUserInput = false;
    /** Milliseconds spent on this screen, so the choice unlocks even if the death jingle never reports its end. */
    private waited = 0;
    private chosen = false;
    private pointerListener?: (e: PointerEvent) => void;

    /** The death jingle runs about 6.3 seconds; past this, accept input even without its "done" callback. */
    static readonly INPUT_UNLOCK_MILLIS = 7000;

    private static readonly WIDTH = 300;
    private static readonly HEIGHT = 124;
    private static readonly FIRST_ROW_Y = 49;
    private static readonly ROW_HEIGHT = 19;

    constructor(game: DwGame, battleState: BattleState) {
        super(game);
        this.battleState = battleState;
        const map = game.getMap();
        this.corpse = {
            map: map.name,
            row: game.hero.mapRow,
            col: game.hero.mapCol,
        };
        this.choices = DeadState.isHardcore(game) ? [ 'title' ] : [ 'corpse', 'healer' ];
        this.game.audio.playMusic(null);
        const soundId = this.game.audio.playSound('dead', false, () => {
            this.allowUserInput = true;
        });
        // With no audio (muted, blocked or unsupported) the jingle never plays, so never ends either.
        if (soundId < 0) {
            this.allowUserInput = true;
        }
    }

    private static isHardcore(game: DwGame): boolean {
        const cp = (game as Partial<DwGame>).combatPlus as { state?: { hardcore?: boolean } } | undefined;
        return !!cp?.state?.hardcore;
    }

    /** Milliseconds until a choice can be made, or 0 once it can. */
    get millisUntilUnlock(): number {
        return this.allowUserInput ? 0 : Math.max(0, DeadState.INPUT_UNLOCK_MILLIS - this.waited);
    }

    override enter() {
        super.enter();
        const canvas = (this.game as Partial<DwGame>).canvas;
        if (!canvas || typeof canvas.addEventListener !== 'function') {
            return;
        }
        // Mouse and touch players can click a choice directly.
        this.pointerListener = (e: PointerEvent) => {
            const rect = canvas.getBoundingClientRect();
            if (!rect.width || !rect.height) {
                return;
            }
            const x = (e.clientX - rect.left) * canvas.width / rect.width;
            const y = (e.clientY - rect.top) * canvas.height / rect.height;
            this.clickAt(x, y);
        };
        canvas.addEventListener('pointerdown', this.pointerListener);
    }

    override leaving() {
        const canvas = (this.game as Partial<DwGame>).canvas;
        if (this.pointerListener && canvas && typeof canvas.removeEventListener === 'function') {
            canvas.removeEventListener('pointerdown', this.pointerListener);
        }
        this.pointerListener = undefined;
    }

    private box(): { x: number; y: number; width: number; height: number } {
        const width = Math.min(DeadState.WIDTH, this.game.canvas.width - 24);
        const height = DeadState.HEIGHT;
        return {
            x: Math.floor((this.game.canvas.width - width) / 2),
            y: Math.floor((this.game.canvas.height - height) / 2),
            width,
            height,
        };
    }

    /** Selects (and, once unlocked, takes) the choice under a canvas point. */
    clickAt(x: number, y: number) {
        const box = this.box();
        if (x < box.x || x > box.x + box.width) {
            return;
        }
        const index = Math.floor((y - box.y - DeadState.FIRST_ROW_Y + DeadState.ROW_HEIGHT * 0.75) / DeadState.ROW_HEIGHT);
        if (index < 0 || index >= this.choices.length) {
            return;
        }
        this.selected = index;
        if (this.allowUserInput) {
            this.resurrect();
        }
    }

    override render(ctx: CanvasRenderingContext2D) {
        try {
            this.battleState.render(ctx);
        } catch {
            ctx.fillStyle = '#000';
            ctx.fillRect(0, 0, this.game.canvas.width, this.game.canvas.height);
        }
        const { x, y, width, height } = this.box();
        ctx.save();
        ctx.fillStyle = 'rgba(12, 10, 20, 0.94)';
        ctx.fillRect(x, y, width, height);
        ctx.strokeStyle = '#b99a61';
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 1, y + 1, width - 2, height - 2);
        ctx.textAlign = 'center';
        ctx.fillStyle = '#e8c7c0';
        ctx.font = 'bold 16px sans-serif';
        ctx.fillText('YOU HAVE DIED', x + width / 2, y + 22);
        ctx.font = '11px sans-serif';
        ctx.fillStyle = '#e8dfc8';
        this.choices.forEach((choice, i) => {
            const label = CHOICE_LABELS[choice];
            ctx.fillText(i === this.selected ? `> ${label}` : `  ${label}`, x + width / 2, y + DeadState.FIRST_ROW_Y + i * DeadState.ROW_HEIGHT);
        });
        ctx.fillStyle = '#b8ad9a';
        ctx.font = '9px sans-serif';
        const wait = this.millisUntilUnlock;
        const hint = wait > 0 ? `Your spirit gathers... ${Math.ceil(wait / 1000)}` :
            this.choices.length > 1 ? 'UP/DOWN: choose   ENTER/Z or click: resurrect' : 'ENTER/Z or click: continue';
        ctx.fillText(hint, x + width / 2, y + 96);
        if (this.choices.length > 1) {
            ctx.fillText('A short spirit ward keeps monsters away after.', x + width / 2, y + 112);
        } else {
            ctx.fillText('HARDCORE: this hero is gone.', x + width / 2, y + 112);
        }
        ctx.restore();
    }

    override update(delta: number) {
        if (delta <= 0 || this.chosen) {
            return;
        }
        this.waited += delta;
        if (!this.allowUserInput && this.waited >= DeadState.INPUT_UNLOCK_MILLIS) {
            this.allowUserInput = true;
            this.game.inputManager.clearKeyStates(); // don't act on keys mashed while the jingle played
            return;
        }
        if (!this.allowUserInput) {
            return;
        }
        const input = this.game.inputManager;
        if (input.isKeyDown(Keys.KEY_UP_ARROW, true) || input.isKeyDown(Keys.KEY_W, true)) {
            this.selected = (this.selected + this.choices.length - 1) % this.choices.length;
        } else if (input.isKeyDown(Keys.KEY_DOWN_ARROW, true) || input.isKeyDown(Keys.KEY_S, true)) {
            this.selected = (this.selected + 1) % this.choices.length;
        } else if (input.isKeyDown(Keys.KEY_ENTER, true) || input.isKeyDown(Keys.KEY_Z, true) || input.isKeyDown(Keys.KEY_SPACE, true)) {
            this.resurrect();
        }
    }

    private resurrect() {
        if (this.chosen) {
            return;
        }
        this.chosen = true;
        const choice = this.choices[this.selected];
        if (choice === 'title') {
            this.toTitle();
            return;
        }
        const hero = this.game.hero;
        hero.hp = Math.max(1, Math.ceil(hero.maxHp * 0.5));
        try {
            if (choice === 'corpse') {
                // Corpse recovery is deliberately weaker than a full service resurrection.
                hero.mp = 0;
                this.game.setStatusMessage('You have reclaimed your corpse. Health restored; mana remains depleted.');
                this.game.respawnAt(this.corpse.map, this.corpse.row, this.corpse.col);
            } else {
                // Safe fallback graveyard until regional spirit-healer locations are authored.
                hero.mp = Math.max(0, Math.floor(hero.maxMp * 0.25));
                this.game.setStatusMessage('The spirit healer in Brecconary has returned you to life.');
                const healer = DwGame.SPIRIT_HEALER;
                this.game.respawnAt(healer.map, healer.row, healer.col);
            }
        } catch (e) {
            // Even the spirit healer could not be reached: never leave the player on this screen.
            console.error('Resurrection failed', e);
            this.toTitle();
            return;
        }
        try {
            this.game.saveAdventureLog();
        } catch (e) {
            console.error('Could not save after resurrecting', e);
            this.game.setStatusMessage('Resurrected, but the game could not be saved.');
        }
    }

    private toTitle() {
        this.game.inputManager.clearKeyStates();
        this.game.setState(new TitleScreenState(this.game));
    }
}
