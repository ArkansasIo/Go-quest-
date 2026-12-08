import { Image, SpriteSheet } from 'gtp';
import { BaseState } from './BaseState';
import { DwGame } from './DwGame';
import { NameEntryState } from './NameEntryState';
import { HERO_LOOKS, STARTING_CLASSES, STARTING_RACES, classArtAsset, classSummary, portraitAsset, raceSummary } from './aelmoor/creation';
import { AEL, AEL_SERIF, AEL_TEXT, aelNow, clearText, drawAelBackdrop, drawAelCaption, drawAelHeading, drawAelPanel, drawAelSelection } from './ui/aelmoorTheme';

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
        drawAelBackdrop(ctx, game);
        const panel = { x: 300, y: 128, w: w - 300 - 36, h: h - 128 - 50 };
        drawAelHeading(ctx, 'Create Thy Hero', panel.x + panel.w / 2, 58, 40, `Save slot ${this.slot}`);
        drawAelPanel(ctx, panel, sc, { crest: true });
        this.paintClassCard(ctx, { x: 30, y: panel.y, w: panel.x - 30 - 14, h: panel.h });

        // preview: the hero turning and walking, drawn large in a lantern-lit alcove
        const px = panel.x + 12 * sc;
        const py = panel.y + 12 * sc;
        const size = 64 * sc;
        ctx.save();
        ctx.fillStyle = 'rgba(6, 4, 8, 0.65)';
        ctx.fillRect(px, py, size, size);
        const flicker = 0.85 + 0.15 * Math.sin(aelNow() / 140);
        const glow = ctx.createRadialGradient(px + size / 2, py + size * 0.6, 4, px + size / 2, py + size * 0.6, size * 0.6);
        glow.addColorStop(0, `rgba(255, 190, 100, ${0.28 * flicker})`);
        glow.addColorStop(1, 'rgba(255, 190, 100, 0)');
        ctx.fillStyle = glow;
        ctx.fillRect(px, py, size, size);
        ctx.strokeStyle = AEL.gold;
        ctx.lineWidth = sc / 1.5;
        ctx.strokeRect(px + 0.5, py + 0.5, size - 1, size - 1);
        ctx.restore();
        // the look's portrait fills the alcove; the walking map sprite turns in its corner
        let portrait: Image | undefined;
        try {
            portrait = game.assets.get(portraitAsset(this.look));
        } catch {
            portrait = undefined;
        }
        const sheet: SpriteSheet = game.assets.get('hero');
        const facing = PREVIEW_COLS[Math.floor(this.time / 1200) % 4];
        const step = Math.floor(this.time / 300) % 2;
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        if (portrait?.width) {
            const bob = Math.round(Math.sin(this.time / 450) * sc);
            const s = Math.min((size - 8 * sc) / portrait.width, (size - 8 * sc) / portrait.height);
            const pw = portrait.width * s;
            const ph = portrait.height * s;
            portrait.drawScaled(ctx, px + (size - pw) / 2, py + size - ph - 4 * sc + bob, pw, ph);
            ctx.translate(px + size - 18 * sc, py + size - 18 * sc);
            sheet.drawSprite(ctx, 0, 0, this.look, facing + step);
        } else {
            ctx.translate(px + size / 2 - 32 * sc, py + size / 2 - 32 * sc);
            ctx.scale(4, 4);
            sheet.drawSprite(ctx, 0, 0, this.look, facing + step);
        }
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
        const right = panel.x + panel.w - 6 * sc;
        ROWS.forEach((row, i) => {
            if (i === this.row) {
                drawAelSelection(ctx, { x: x0 - 4 * sc, y: py + 2 * sc + i * lh - 3 * sc, w: right - x0 + 4 * sc, h: lh - 2 * sc }, sc);
            }
        });
        clearText(game, () => {
            ROWS.forEach((row, i) => {
                const y = py + 2 * sc + i * lh;
                if (i === this.row) {
                    game.drawArrow(x0 - 3 * sc, y);
                }
                if (row === 'begin') {
                    game.drawString('BEGIN THE QUEST', x0 + 8 * sc, y, 'statIncrease');
                    return;
                }
                game.drawString(row.toUpperCase(), x0 + 8 * sc, y, AEL_TEXT.gold);
                const value = row === 'name' ? values[row] : `< ${values[row]} >`;
                game.drawString(value.substring(0, 16), x0 + 8 * sc + game.stringWidth('CLASS '), y);
            });
        });

        // description of the current choice, below both the preview and the last row
        const dy = Math.max(py + size, py + 2 * sc + ROWS.length * lh) + 12 * sc;
        const rule = ctx.createLinearGradient(panel.x, 0, panel.x + panel.w, 0);
        rule.addColorStop(0, 'rgba(199, 154, 72, 0)');
        rule.addColorStop(0.5, 'rgba(243, 212, 145, 0.75)');
        rule.addColorStop(1, 'rgba(199, 154, 72, 0)');
        ctx.fillStyle = rule;
        ctx.fillRect(panel.x + 10 * sc, dy - 6 * sc, panel.w - 20 * sc, Math.max(1, sc / 1.5));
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
        clearText(game, () => {
            lines.filter(Boolean).forEach((line, i) => {
                this.wrap(line, 32).forEach((part, j) => {
                    game.drawString(part, panel.x + 12 * sc, dy + (i * 2 + j) * dlh, i === 0 && j === 0 ? AEL_TEXT.gold : undefined);
                });
            });
        });
        drawAelCaption(ctx, 'Arrows: choose     Z: OK     X: back', w / 2, h - 18, 15);
    }

    /** The chosen class's painted figure in a gilded frame, its name beneath. */
    private paintClassCard(ctx: CanvasRenderingContext2D, box: { x: number; y: number; w: number; h: number }) {
        const game = this.game;
        const sc = game.scale;
        const job = STARTING_CLASSES[this.job];
        let art: Image | undefined;
        try {
            art = game.assets.get(classArtAsset(job.id));
        } catch {
            art = undefined;
        }
        if (!art?.width) {
            return;
        }
        drawAelPanel(ctx, box, sc, { glow: ROWS[this.row] === 'class' });
        const inner = { x: box.x + 4 * sc, y: box.y + 4 * sc, w: box.w - 8 * sc, h: box.h - 8 * sc };
        // cover the frame: fill its height, crop the sides evenly
        const s = Math.max(inner.w / art.width, inner.h / art.height);
        const dw = art.width * s;
        const dh = art.height * s;
        ctx.save();
        ctx.beginPath();
        ctx.rect(inner.x, inner.y, inner.w, inner.h);
        ctx.clip();
        ctx.imageSmoothingEnabled = true;
        art.drawScaled(ctx, inner.x + (inner.w - dw) / 2, inner.y + (inner.h - dh) / 2, dw, dh);
        const shade = ctx.createLinearGradient(0, inner.y + inner.h - 90, 0, inner.y + inner.h);
        shade.addColorStop(0, 'rgba(8, 5, 10, 0)');
        shade.addColorStop(1, 'rgba(8, 5, 10, 0.92)');
        ctx.fillStyle = shade;
        ctx.fillRect(inner.x, inner.y + inner.h - 90, inner.w, 90);
        ctx.font = `600 26px ${AEL_SERIF}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.letterSpacing = '2px';
        ctx.fillStyle = AEL.goldLight;
        ctx.shadowColor = 'rgba(255, 176, 70, 0.6)';
        ctx.shadowBlur = 10;
        const name = job.name.charAt(0) + job.name.slice(1).toLowerCase();
        ctx.fillText(name, inner.x + inner.w / 2, inner.y + inner.h - 30);
        ctx.restore();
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
