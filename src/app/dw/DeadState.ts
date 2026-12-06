import { Keys } from 'gtp';
import { BaseState } from './BaseState';
import { DwGame } from './DwGame';
import { BattleState } from './BattleState';

/**
 * WoW-inspired death recovery. A defeated character can recover at the corpse
 * or accept a weaker resurrection at the home spirit healer instead of losing
 * the character/save and being sent to the title screen.
 */
export class DeadState extends BaseState {

    private readonly battleState: BattleState;
    private readonly corpse: { map: string; row: number; col: number };
    private selected = 0;
    private allowUserInput = false;
    /** Milliseconds spent on this screen, so the choice unlocks even if the death jingle never reports its end. */
    private waited = 0;

    /** The death jingle runs about 6.3 seconds; past this, accept input even without its "done" callback. */
    static readonly INPUT_UNLOCK_MILLIS = 7000;

    constructor(game: DwGame, battleState: BattleState) {
        super(game);
        this.battleState = battleState;
        const map = game.getMap();
        this.corpse = {
            map: map.name,
            row: game.hero.mapRow,
            col: game.hero.mapCol,
        };
        this.game.audio.playMusic(null);
        const soundId = this.game.audio.playSound('dead', false, () => {
            this.allowUserInput = true;
        });
        // With no audio (muted, blocked or unsupported) the jingle never plays, so never ends either.
        if (soundId < 0) {
            this.allowUserInput = true;
        }
    }

    override render(ctx: CanvasRenderingContext2D) {
        this.battleState.render(ctx);
        const width = Math.min(300, this.game.canvas.width - 24);
        const height = 116;
        const x = Math.floor((this.game.canvas.width - width) / 2);
        const y = Math.floor((this.game.canvas.height - height) / 2);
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
        ctx.fillText(this.selected === 0 ? '> Return to your corpse' : '  Return to your corpse', x + width / 2, y + 49);
        ctx.fillText(this.selected === 1 ? '> Spirit healer (Brecconary)' : '  Spirit healer (Brecconary)', x + width / 2, y + 68);
        ctx.fillStyle = '#b8ad9a';
        ctx.font = '9px sans-serif';
        ctx.fillText('UP/DOWN: choose   ENTER: resurrect', x + width / 2, y + 96);
        ctx.restore();
    }

    override update(delta: number) {
        if (delta <= 0) {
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
        if (input.isKeyDown(Keys.KEY_UP_ARROW, true) || input.isKeyDown(Keys.KEY_DOWN_ARROW, true)) {
            this.selected = this.selected === 0 ? 1 : 0;
        } else if (input.isKeyDown(Keys.KEY_ENTER, true) || input.isKeyDown(Keys.KEY_Z, true)) {
            this.resurrect();
        }
    }

    private resurrect() {
        const hero = this.game.hero;
        if (this.selected === 0) {
            // Corpse recovery is deliberately weaker than a full service resurrection.
            hero.hp = Math.max(1, Math.ceil(hero.maxHp * 0.5));
            hero.mp = 0;
            this.game.setStatusMessage('You have reclaimed your corpse. Health restored; mana remains depleted.');
            this.game.respawnAt(this.corpse.map, this.corpse.row, this.corpse.col);
        } else {
            // Safe fallback graveyard until regional spirit-healer locations are authored.
            hero.hp = Math.max(1, Math.ceil(hero.maxHp * 0.5));
            hero.mp = Math.max(0, Math.floor(hero.maxMp * 0.25));
            this.game.setStatusMessage('The spirit healer in Brecconary has returned you to life.');
            this.game.respawnAt('brecconary', 7, 6);
        }
        this.game.saveAdventureLog();
    }
}
