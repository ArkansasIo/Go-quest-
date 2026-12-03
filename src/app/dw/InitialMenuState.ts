import { BaseState } from './BaseState';
import { DwGame } from './DwGame';
import { NameEntryState } from './NameEntryState';
import { AdventureLogSummary, deleteAdventureLog, getAdventureLogSummaries } from './AdventureLog';
import { ChoiceBubble } from './ChoiceBubble';

type Substate = 'mainMenu' | 'saveSelect';

/**
 * The initial menu shown to the user after pressing Enter on the title screen.
 */
export class InitialMenuState extends BaseState {

    private saves: AdventureLogSummary[] = [];
    private erasing = false;

    private readonly menuBubble: ChoiceBubble<string>;
    private saveSelectBubble: ChoiceBubble<string> | undefined;
    private substate: Substate;

    constructor(game: DwGame) {
        super(game);
        this.menuBubble = this.createMenuBubble();
        this.substate = 'mainMenu';
    }

    private createMenuBubble(): ChoiceBubble<string> {

        const game: DwGame = this.game;
        const tileSize: number = game.getTileSize();
        const w: number = game.getWidth() - 4 * tileSize;
        const h: number = 7 * tileSize;
        const x: number = (game.getWidth() - w) / 2;
        const y: number = (game.getHeight() - h) / 2;

        const choices: string[] = [
            'CONTINUE A QUEST',
            'CHANGE MESSAGE SPEED',
            'BEGIN A NEW QUEST',
            'COPY A QUEST',
            'ERASE A QUEST',
        ];

        return new ChoiceBubble(this.game, x, y, w, h, choices);
    }

    private createSaveSelectBubble(): ChoiceBubble<string> {


        const game: DwGame = this.game;
        const tileSize: number = game.getTileSize();
        const w: number = game.getWidth() - 4 * tileSize;
        const h: number = 2 * tileSize;
        const x: number = (game.getWidth() - w) / 2 + tileSize;
        const y: number = (game.getHeight() - h) / 2;

        this.saves = getAdventureLogSummaries().sort((a, b) => b.modifiedAt.localeCompare(a.modifiedAt)).slice(0, 8);
        const choices: string[] = this.saves.length ?
            this.saves.map((save, i) => `${i + 1}: ${save.heroName.substring(0, 8)} LV ${save.level}`) : [ 'NO QUESTS RECORDED' ];
        const listH = Math.max(h, (choices.length + 1) * 18 * game.scale);
        return new ChoiceBubble(this.game, x, y - listH / 2 + h / 2, w, listH, choices, undefined, true);
    }

    override enter() {
        super.enter();
        this.substate = 'mainMenu';
        this.game.audio.playMusic('MUSIC_TOWN');
    }

    override update(delta: number) {

        this.handleDefaultKeys();

        switch (this.substate) {

            default:
            case 'mainMenu':
                this.menuBubble.update(delta);
                if (this.menuBubble.handleInput()) {
                    const selection: number = this.menuBubble.getSelectedIndex();
                    if (0 === selection || 4 === selection) { // Continue or erase a quest
                        this.game.audio.playSound('menu');
                        this.erasing = selection === 4;
                        this.substate = 'saveSelect';
                        this.menuBubble.setActive(false);
                        this.saveSelectBubble = this.createSaveSelectBubble();
                    } else if (2 === selection) { // Begin a new quest: name the hero first
                        this.game.audio.playSound('menu');
                        this.game.setState(new NameEntryState(this.game, (name) => {
                            this.game.startNewGame(name);
                        }));
                    } else { // Message speed and copying are not implemented
                        this.game.audio.playSound('missed1');
                    }
                }
                break;

            case 'saveSelect':
                this.saveSelectBubble!.update(delta);
                if (this.saveSelectBubble!.handleInput()) {
                    const selection: number = this.saveSelectBubble!.getSelectedIndex();
                    if (-1 === selection) {
                        this.substate = 'mainMenu';
                        this.menuBubble.setActive(true);
                    } else if (!this.saves.length) {
                        this.game.audio.playSound('bump');
                        this.substate = 'mainMenu';
                        this.menuBubble.setActive(true);
                    } else if (this.erasing) {
                        deleteAdventureLog(this.saves[selection].id);
                        this.game.audio.playSound('receiveDamage');
                        this.game.setStatusMessage(`Erased the quest of ${this.saves[selection].heroName}.`);
                        this.substate = 'mainMenu';
                        this.menuBubble.setActive(true);
                    } else {
                        this.game.audio.playSound('menu');
                        this.game.continueGame(this.saves[selection].id);
                    }
                }
                break;
        }
    }

    override render(ctx: CanvasRenderingContext2D) {

        const game: DwGame = this.game;
        game.clearScreen();

        this.menuBubble.paint(ctx);

        if (this.substate === 'saveSelect') {
            this.saveSelectBubble!.paint(ctx);
        }
    }
}
