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
import { takeTitleIntent } from './titleIntent';
import { AEL_TEXT, clearText, drawAelBackdrop, drawAelCaption, drawAelHeading, drawAelPanel } from './ui/aelmoorTheme';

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
        const w: number = 13 * tileSize;
        const h: number = 8 * tileSize;
        const x: number = game.getWidth() - w - tileSize;
        const y = 160;
        const bubble = new ChoiceBubble<string>(this.game, x, y, w, h, [ ...MENU ], undefined, false, 'ADVENTURE');
        bubble.setYInc(14);
        bubble.skin = 'aelmoor';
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
        const w = 31 * ts / 2;
        const h = (SAVE_SLOTS + 2) * 18 * game.scale;
        const titles: Record<SlotMode, string> = { new: 'NEW GAME', load: 'LOAD GAME', delete: 'DELETE GAME' };
        this.slotBubble = new ChoiceBubble(game, game.getWidth() - w - ts / 2, 220, w, h, this.slots.map((unused, i) => this.slotLabel(i)), undefined, true,
            titles[mode]);
        this.slotBubble.skin = 'aelmoor';
        this.menuBubble.setActive(false);
        this.substate = 'slots';
        this.message = '';
    }

    private openConfirm(question: string) {
        const game = this.game;
        const ts = game.getTileSize();
        const w = 12 * ts;
        const slots = this.slotBubble;
        const cx = slots ? slots.x + slots.w / 2 : game.getWidth() / 2;
        this.confirmBubble = new ChoiceBubble(game, cx - w / 2, slots ? slots.y + slots.h - ts : ts * 9, w, 4 * 18 * game.scale,
            [ 'YES', 'NO' ], undefined, true, question);
        this.confirmBubble.skin = 'aelmoor';
        slots?.setActive(false);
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
        // straight on to what was picked on the title screen
        const intent = takeTitleIntent();
        if (intent === 'new') {
            this.openSlots('new');
        } else if (intent === 'load') {
            this.menuBubble.setSelectedIndex(MENU.indexOf('LOAD GAME'));
            this.openSlots('load');
        } else if (intent === 'continue') {
            this.menuBubble.setSelectedIndex(MENU.indexOf('CONTINUE'));
            this.continueLatest();
        }
    }

    /** Loads the latest quest on this realm, or says there is none. */
    private continueLatest() {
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
            case 'CONTINUE':
                this.continueLatest();
                break;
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
        drawAelBackdrop(ctx, game, this.substate === 'mainMenu' ? 0 : 0.25);
        const sc = game.scale;
        const scope = currentScope();
        const acc = loadAccounts(accountStore())[scope.account];
        const menu = this.menuBubble;
        drawAelHeading(ctx, getRealm(scope.realm).name.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()), menu.x + menu.w / 2, 70, 40,
            `Realm of ${acc?.display ?? 'a guest'}`);
        menu.paint(ctx);
        const latest = getLatestSave(scope);
        if (this.substate === 'mainMenu') {
            // the hero last played here, under the menu
            const lines = latest ? [ `LAST: ${latest.heroName} LV ${latest.level}`,
                latest.map ? describeLocation(latest.map).label.substring(0, 22) : '' ] : [ 'NO HEROES ON THIS REALM.' ];
            const shown = lines.filter(Boolean);
            const lh = game.stringHeight() + 4 * sc;
            const box = { x: menu.x, y: menu.y + menu.h + 6 * sc, w: menu.w, h: shown.length * lh + 12 * sc };
            drawAelPanel(ctx, box, sc, { studs: false });
            clearText(game, () => {
                shown.forEach((line, i) => {
                    game.drawString(line, box.x + 9 * sc, box.y + 7 * sc + i * lh, i === 0 ? AEL_TEXT.gold : AEL_TEXT.dim);
                });
            });
        }
        this.slotBubble?.paint(ctx);
        this.confirmBubble?.paint(ctx);
        if (this.message) {
            clearText(game, () => {
                game.drawString(this.message.substring(0, 33), game.getWidth() - 34 * game.stringWidth('M'), game.getHeight() - 52, AEL_TEXT.gold);
            });
        }
        drawAelCaption(ctx, this.substate === 'mainMenu' ? 'Z / Enter: select     Arrows: move' : 'Z / Enter: select     X: back',
            game.getWidth() / 2, game.getHeight() - 14, 15);
    }
}
