import { BaseState } from './BaseState';
import { DwGame } from './DwGame';
import { AdventureLogSummary, deleteAdventureLog, getLatestSave, getSaveSlots } from './AdventureLog';
import { ChoiceBubble } from './ChoiceBubble';
import { CharacterCreationState } from './CharacterCreationState';
import { SAVE_SLOTS } from './aelmoor/creation';
import { getJob } from './systems/jobs';
import { describeLocation } from './systems/world';
import { GUEST, getRealm, getSession, loadAccounts } from './aelmoor/accounts';
import { RealmSelectState } from './RealmSelectState';
import { accountStore } from './AccountState';
import { StartOptionsState } from './StartOptionsState';
import { openSharedStashRestore } from './SharedStashBackup';
import { panelOpen } from './multiplayer/overlay';

/** The account and realm whose characters this menu shows. */
const currentScope = (): { account: string; realm: string } => {
    const s = getSession(accountStore());
    return { account: s?.account ?? GUEST, realm: getRealm(s?.realm).id };
};

type Substate = 'mainMenu' | 'slots' | 'confirm';
type SlotMode = 'new' | 'load' | 'delete';

const MENU = [ 'CONTINUE', 'NEW GAME', 'LOAD GAME', 'DELETE GAME', 'CHANGE REALM', 'OPTIONS & SETTINGS', 'RESTORE STASH' ] as const;

/**
 * The menu after the title screen: CONTINUE the latest quest, start a NEW GAME (choose one of
 * the five slots, then create the hero), LOAD GAME from any slot, or DELETE GAME.
 */
export class InitialMenuState extends BaseState {

    private readonly menuBubble: ChoiceBubble<string>;
    private slotBubble?: ChoiceBubble<string>;
    private confirmBubble?: ChoiceBubble<string>;
    private substate: Substate = 'mainMenu';
    private mode: SlotMode = 'load';
    private slots: (AdventureLogSummary | undefined)[] = [];
    private pendingSlot = 0;
    private message = '';

    constructor(game: DwGame) {
        super(game);
        this.menuBubble = this.createMenuBubble();
    }

    private createMenuBubble(): ChoiceBubble<string> {
        const game: DwGame = this.game;
        const tileSize: number = game.getTileSize();
        const w: number = game.getWidth() - 4 * tileSize;
        const h: number = 7 * tileSize;
        const x: number = (game.getWidth() - w) / 2;
        const y: number = 2 * tileSize;
        const bubble = new ChoiceBubble<string>(this.game, x, y, w, h, [ ...MENU ]);
        bubble.setYInc(14);
        return bubble;
    }

    private slotLabel(i: number): string {
        const s = this.slots[i];
        if (!s) {
            return `${i + 1}: - EMPTY -`;
        }
        let job = '';
        try {
            job = s.job ? getJob(s.job).name.substring(0, 8) : '';
        } catch {
            job = '';
        }
        return `${i + 1}: ${s.heroName.substring(0, 8)} LV${s.level} ${job}`.substring(0, 27);
    }

    private openSlots(mode: SlotMode) {
        this.mode = mode;
        this.slots = getSaveSlots(SAVE_SLOTS, currentScope());
        const game = this.game;
        const ts = game.getTileSize();
        const w = game.getWidth() - 2 * ts;
        const h = (SAVE_SLOTS + 2) * 18 * game.scale;
        const titles: Record<SlotMode, string> = { new: 'NEW GAME', load: 'LOAD GAME', delete: 'DELETE GAME' };
        this.slotBubble = new ChoiceBubble(game, ts, 7 * ts, w, h, this.slots.map((unused, i) => this.slotLabel(i)), undefined, true,
            titles[mode]);
        this.menuBubble.setActive(false);
        this.substate = 'slots';
        this.message = '';
    }

    private openConfirm(question: string) {
        const game = this.game;
        const ts = game.getTileSize();
        this.confirmBubble = new ChoiceBubble(game, ts * 4, ts * 9, game.getWidth() - ts * 8, 4 * 18 * game.scale,
            [ 'YES', 'NO' ], undefined, true, question);
        this.substate = 'confirm';
    }

    private backToMenu() {
        this.substate = 'mainMenu';
        delete this.slotBubble;
        delete this.confirmBubble;
        this.menuBubble.setActive(true);
    }

    override enter() {
        super.enter();
        this.backToMenu();
        this.game.audio.playMusic('MUSIC_TOWN');
    }

    override update(delta: number) {
        this.handleDefaultKeys();
        if (panelOpen()) return;
        switch (this.substate) {
            case 'mainMenu':
                this.updateMain(delta);
                break;
            case 'slots':
                this.updateSlots(delta);
                break;
            case 'confirm':
                this.updateConfirm(delta);
                break;
        }
    }

    private updateMain(delta: number) {
        this.menuBubble.update(delta);
        if (!this.menuBubble.handleInput()) {
            return;
        }
        switch (MENU[this.menuBubble.getSelectedIndex()]) {
            case 'CONTINUE': {
                const latest = getLatestSave(currentScope());
                if (latest) {
                    this.game.audio.playSound('confirmation');
                    try {
                        this.game.continueGame(latest.id);
                    } catch (error) {
                        this.game.audio.playSound('bump');
                        this.message = error instanceof Error ? error.message : 'Unable to load this save.';
                    }
                } else {
                    this.game.audio.playSound('bump');
                    this.message = 'No quest has been recorded yet.';
                }
                break;
            }
            case 'NEW GAME':
                this.game.audio.playSound('menu');
                this.openSlots('new');
                break;
            case 'LOAD GAME':
                this.game.audio.playSound('menu');
                this.openSlots('load');
                break;
            case 'DELETE GAME':
                this.game.audio.playSound('menu');
                this.openSlots('delete');
                break;
            case 'CHANGE REALM':
                this.game.audio.playSound('menu');
                this.game.setState(new RealmSelectState(this.game));
                break;
            case 'OPTIONS & SETTINGS':
                this.game.audio.playSound('menu');
                this.game.setState(new StartOptionsState(this.game));
                break;
            case 'RESTORE STASH':
                openSharedStashRestore(currentScope);
                break;
        }
    }

    private updateSlots(delta: number) {
        const bubble = this.slotBubble!;
        bubble.update(delta);
        if (!bubble.handleInput()) {
            return;
        }
        const index = bubble.getSelectedIndex();
        if (index < 0) {
            this.backToMenu();
            return;
        }
        const save = this.slots[index];
        this.pendingSlot = index;
        switch (this.mode) {
            case 'new':
                if (save) {
                    this.openConfirm(`OVERWRITE ${save.heroName.substring(0, 8)}?`);
                } else {
                    this.startCreation();
                }
                break;
            case 'load':
                if (save) {
                    this.game.audio.playSound('confirmation');
                    try {
                        this.game.continueGame(save.id);
                    } catch (error) {
                        this.game.audio.playSound('bump');
                        this.openSlots('load');
                        this.message = error instanceof Error ? error.message : 'Unable to load this save.';
                    }
                } else {
                    this.game.audio.playSound('bump');
                    this.message = 'That slot is empty.';
                    this.openSlots('load');
                }
                break;
            case 'delete':
                if (save) {
                    this.openConfirm(`DELETE ${save.heroName.substring(0, 8)}?`);
                } else {
                    this.game.audio.playSound('bump');
                    this.openSlots('delete');
                }
                break;
        }
    }

    private updateConfirm(delta: number) {
        const bubble = this.confirmBubble!;
        bubble.update(delta);
        if (!bubble.handleInput()) {
            return;
        }
        const yes = bubble.getSelectedIndex() === 0;
        const save = this.slots[this.pendingSlot];
        delete this.confirmBubble;
        if (!yes || !save) {
            this.openSlots(this.mode);
            return;
        }
        deleteAdventureLog(save.id);
        if (this.mode === 'new') {
            this.startCreation();
        } else {
            this.game.audio.playSound('receiveDamage');
            this.openSlots('delete');
            this.message = `The quest of ${save.heroName} is erased.`;
        }
    }

    private startCreation() {
        this.game.audio.playSound('confirmation');
        this.game.setState(new CharacterCreationState(this.game, this.pendingSlot + 1, this));
    }

    override render(ctx: CanvasRenderingContext2D) {
        const game: DwGame = this.game;
        game.clearScreen();
        const sc = game.scale;
        const scope = currentScope();
        const acc = loadAccounts(accountStore())[scope.account];
        const title = `${getRealm(scope.realm).name} - ${acc?.display.toUpperCase() ?? 'GUEST'}`.substring(0, 34);
        game.drawString(title, (game.getWidth() - game.stringWidth(title)) / 2, 10 * sc);
        this.menuBubble.paint(ctx);
        const latest = getLatestSave(scope);
        if (this.substate === 'mainMenu') {
            const lines = latest ? [ `LAST: ${latest.heroName} LV ${latest.level}`,
                latest.map ? describeLocation(latest.map).label.substring(0, 30) : '' ] : [ 'NO HEROES ON THIS REALM.' ];
            lines.filter(Boolean).forEach((line, i) => {
                game.drawString(line, 24 * sc, 136 * sc + i * (game.stringHeight() + 4 * sc));
            });
        }
        this.slotBubble?.paint(ctx);
        this.confirmBubble?.paint(ctx);
        if (this.message) {
            game.drawString(this.message.substring(0, 33), 10 * sc, game.getHeight() - 18 * sc);
        }
    }
}
