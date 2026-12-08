import { SpriteSheet } from 'gtp';
import { BaseState } from './BaseState';
import { DwGame } from './DwGame';
import { NameEntryState } from './NameEntryState';
import { HERO_LOOKS, STARTING_CLASSES, STARTING_RACES, classSummary, raceSummary } from './aelmoor/creation';

type Row = 'name' | 'race' | 'class' | 'look' | 'begin';
const ROWS: Row[] = [ 'name', 'race', 'class', 'look', 'begin' ];

/** Hero sheet columns per facing, cycled in the preview: south, west, north, east. */
const PREVIEW_COLS = [ 0, 2, 4, 6 ];

/**
 * CREATE THY HERO: name, race, class and appearance, with a turning preview of the hero.
 * Up/down picks a row, left/right changes it, Z on NAME opens the name screen, Z on BEGIN
 * starts the quest in the chosen save slot. X goes back to the title menu.
 */
export class CharacterCreationState extends BaseState {

    private row = 0;
    private race = 0;
    private job = 0;
    private look = 0;
    private name = 'Aren';
    private time = 0;
    private readonly slot: number;
    private readonly returnTo: BaseState;

    constructor(game: DwGame, slot: number, returnTo: BaseState) {
        super(game);
        this.slot = slot;
        this.returnTo = returnTo;
    }

    override enter() {
        super.enter();
        this.game.audio.playMusic('MUSIC_TITLE_SCREEN');
    }

    private cycle(delta: number) {
        switch (ROWS[this.row]) {
            case 'race':
                this.race = (this.race + delta + STARTING_RACES.length) % STARTING_RACES.length;
                break;
            case 'class':
                this.job = (this.job + delta + STARTING_CLASSES.length) % STARTING_CLASSES.length;
                break;
            case 'look':
                this.look = (this.look + delta + HERO_LOOKS.length) % HERO_LOOKS.length;
                break;
            default:
                return;
        }
        this.game.audio.playSound('menu');
    }

    private begin() {
        this.game.audio.playSound('confirmation');
        this.game.startNewGame(this.name, {
            race: STARTING_RACES[this.race].id, job: STARTING_CLASSES[this.job].id, look: this.look, slot: this.slot,
        });
    }

    override update(delta: number) {
        this.handleDefaultKeys();
        this.time += delta;
        const im = this.game.inputManager;
        if (im.up(true)) {
            this.row = (this.row - 1 + ROWS.length) % ROWS.length;
        } else if (im.down(true)) {
            this.row = (this.row + 1) % ROWS.length;
        } else if (im.left(true)) {
            this.cycle(-1);
        } else if (im.right(true)) {
            this.cycle(1);
        } else if (this.game.actionKeyPressed() || im.enter(true)) {
            const row = ROWS[this.row];
            if (row === 'name') {
                this.game.setState(new NameEntryState(this.game, (name) => {
                    this.name = name;
                    this.game.setState(this);
                }, this.name));
            } else if (row === 'begin') {
                this.begin();
            } else {
                this.cycle(1);
            }
        } else if (this.game.cancelKeyPressed()) {
            this.game.setState(this.returnTo);
        }
    }

    override render(ctx: CanvasRenderingContext2D) {
        const game = this.game;
        const sc = game.scale;
        const w = game.getWidth();
        const h = game.getHeight();
        game.clearScreen('#080c12');
        ctx.strokeStyle = '#d8b048';
        ctx.lineWidth = sc;
        ctx.strokeRect(4 * sc, 4 * sc, w - 8 * sc, h - 8 * sc);
        game.drawString(`CREATE THY HERO  (SLOT ${this.slot})`, 10 * sc, 10 * sc);

        // preview: the hero turning and walking, drawn large
        const px = 18 * sc;
        const py = 28 * sc;
        const size = 64 * sc;
        ctx.fillStyle = 'rgba(30, 90, 92, 0.25)';
        ctx.fillRect(px, py, size, size);
        ctx.strokeStyle = 'rgba(216, 176, 72, 0.6)';
        ctx.strokeRect(px, py, size, size);
        const sheet: SpriteSheet = game.assets.get('hero');
        const facing = PREVIEW_COLS[Math.floor(this.time / 1200) % 4];
        const step = Math.floor(this.time / 300) % 2;
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.translate(px + size / 2 - 32 * sc, py + size / 2 - 32 * sc);
        ctx.scale(4, 4);
        sheet.drawSprite(ctx, 0, 0, this.look, facing + step);
        ctx.restore();

        const race = STARTING_RACES[this.race];
        const job = STARTING_CLASSES[this.job];
        const values: Record<Row, string> = {
            name: this.name,
            race: race.name,
            class: job.name,
            look: `${this.look + 1}/${HERO_LOOKS.length}`,
            begin: '',
        };
        const lh = game.stringHeight() + 9 * sc;
        const x0 = px + size + 12 * sc;
        ROWS.forEach((row, i) => {
            const y = py + 2 * sc + i * lh;
            if (i === this.row) {
                ctx.fillStyle = 'rgba(216, 176, 72, 0.2)';
                ctx.fillRect(x0 - 4 * sc, y - 3 * sc, w - x0 - 6 * sc, lh - 2 * sc);
                game.drawArrow(x0 - 3 * sc, y);
            }
            if (row === 'begin') {
                game.drawString('BEGIN THE QUEST', x0 + 8 * sc, y, 'statIncrease');
                return;
            }
            game.drawString(row.toUpperCase(), x0 + 8 * sc, y, 'blue');
            const value = row === 'name' ? values[row] : `< ${values[row]} >`;
            game.drawString(value.substring(0, 18), x0 + 8 * sc + game.stringWidth('CLASS '), y);
        });

        // description of the current choice, below both the preview and the last row
        const dy = Math.max(py + size, py + 2 * sc + ROWS.length * lh) + 14 * sc;
        ctx.fillStyle = 'rgba(216, 176, 72, 0.5)';
        ctx.fillRect(10 * sc, dy - 6 * sc, w - 20 * sc, sc);
        const dlh = game.stringHeight() + 4 * sc;
        const lines: string[] = [];
        switch (ROWS[this.row]) {
            case 'race':
                lines.push(`RACE: ${race.name}`, raceSummary(race), race.trait);
                break;
            case 'class': {
                const first = job.abilities[0];
                lines.push(`CLASS: ${job.name}`, classSummary(job), first ? `ABILITY: ${first.name}` : '');
                break;
            }
            case 'look':
                lines.push('APPEARANCE', HERO_LOOKS[this.look]);
                break;
            case 'name':
                lines.push('Z: CHANGE NAME', 'The Elder will call thee by it.');
                break;
            default:
                lines.push(`${this.name}, ${race.name} ${job.name}.`, 'Press Z to begin. X returns.');
                break;
        }
        lines.filter(Boolean).forEach((line, i) => {
            this.wrap(line, 32).forEach((part, j) => {
                game.drawString(part, 14 * sc, dy + (i * 2 + j) * dlh);
            });
        });
        game.drawString('ARROWS: CHOOSE   Z: OK   X: BACK', 10 * sc, h - 18 * sc);
    }

    private wrap(text: string, width: number): string[] {
        if (text.length <= width) {
            return [ text ];
        }
        const cut = text.lastIndexOf(' ', width);
        const at = cut > 0 ? cut : width;
        return [ text.substring(0, at), text.substring(at + 1, at + 1 + width) ];
    }
}
