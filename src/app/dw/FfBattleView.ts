import { Image, SpriteSheet } from 'gtp';
import { isHdFoe } from './hdFoes';
/**
 * The battle screen in a classic Final Fantasy style:
 *
 * - the battlefield fills the top of the screen, foe on the left, the party on the right
 * - a strip at the top for battle messages
 * - black windows with silver borders; along the bottom, a window of foes on the left (the command menu opens over it) and a
 *   party window on the right: name, HP, MP and a gauge for each member
 *
 * Layout and drawing only. BattleState decides what to show.
 */
import { drawFfWindow } from './Bubble';
import type { DwGame } from './DwGame';
import { WornLook, paintGear } from './heroGear';

export interface BattleLayout {
    margin: number;
    /** Height of the message strip at the top. */
    stripH: number;
    /** The battlefield runs from the top of the screen to here. */
    fieldBottom: number;
    panelY: number;
    panelH: number;
    leftW: number;
    rightX: number;
    rightW: number;
    /** Centre of the foe and where it stands. */
    foeX: number;
    /** Where the hero stands (the rest of the party lines up behind). */
    heroX: number;
    groundY: number;
}

/** Message lines shown in the top strip before it scrolls. */
export const STRIP_LINES = 3;

export const battleLayout = (width: number, height: number, scale: number): BattleLayout => {
    const margin = 4 * scale;
    const panelH = 76 * scale;
    const panelY = height - margin - panelH;
    const leftW = Math.round((width - 2 * margin) * 0.44);
    const fieldBottom = panelY - margin;
    return {
        margin,
        stripH: STRIP_LINES * 10 * scale + 14 * scale,
        fieldBottom,
        panelY,
        panelH,
        leftW,
        rightX: margin + leftW,
        rightW: width - 2 * margin - leftW,
        foeX: Math.round(width * 0.33),
        heroX: Math.round(width * 0.74),
        groundY: fieldBottom - 14 * scale,
    };
};

/** The backdrop scaled to cover the whole battlefield, anchored to the ground. */
export const paintField = (ctx: CanvasRenderingContext2D, backdrop: Image, width: number, layout: BattleLayout, shakeX = 0): void => {
    const s = Math.max(width / backdrop.width, layout.fieldBottom / backdrop.height);
    const w = backdrop.width * s;
    const h = backdrop.height * s;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.beginPath();
    ctx.rect(0, 0, width, layout.fieldBottom);
    ctx.clip();
    backdrop.drawScaled(ctx, (width - w) / 2 + shakeX, layout.fieldBottom - h, w, h);
    // a soft shade at the bottom so the windows read clearly
    const shade = ctx.createLinearGradient(0, layout.fieldBottom - 30, 0, layout.fieldBottom);
    shade.addColorStop(0, 'rgba(0,0,0,0)');
    shade.addColorStop(1, 'rgba(0,0,0,0.45)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, layout.fieldBottom - 30, width, 30);
    ctx.restore();
};

/** How much bigger to draw the foe: up to 2x, but never past the battlefield. */
export const foeScale = (imgW: number, imgH: number, width: number, layout: BattleLayout): number =>
    Math.max(1, Math.min(2, (layout.groundY - layout.stripH - 8) / Math.max(1, imgH), width * 0.5 / Math.max(1, imgW)));

/** Draws the foe standing on the ground at its spot. Returns its top and bottom. */
export const paintFoe = (ctx: CanvasRenderingContext2D, img: Image, width: number, layout: BattleLayout, shakeX = 0): { top: number; bottom: number } => {
    const s = foeScale(img.width, img.height, width, layout);
    const w = img.width * s;
    const h = img.height * s;
    const bottom = layout.groundY + 4;
    ctx.save();
    // painted foes are smoothed when enlarged; pixel-art foes keep their hard pixels
    ctx.imageSmoothingEnabled = isHdFoe(img);
    ctx.imageSmoothingQuality = 'high';
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(layout.foeX + shakeX, bottom, w * 0.4, Math.max(3, h * 0.06), 0, 0, Math.PI * 2);
    ctx.fill();
    img.drawScaled(ctx, layout.foeX - w / 2 + shakeX, bottom - h, w, h);
    ctx.restore();
    return { top: bottom - h, bottom };
};

export interface FieldFighter {
    row: number;
    look: WornLook;
    down?: boolean;
}

/**
 * The party standing on the right, facing the foe: the hero in front, the others stepped back
 * on a diagonal, as in the classic side view.
 */
export const paintParty = (ctx: CanvasRenderingContext2D, game: DwGame, fighters: FieldFighter[], layout: BattleLayout, time: number,
    stepForward = false): void => {
    const tile = game.getTileSize();
    const size = tile * 1.75;
    const sheet: SpriteSheet = game.assets.get('hero');
    const frame = Math.floor(time / 280) % 2;
    // the farthest back first, so nearer members overlap them
    for (let i = Math.min(fighters.length, 4) - 1; i >= 0; i--) {
        const f = fighters[i];
        const x = layout.heroX + i * size * 0.45 - (i === 0 && stepForward ? size * 0.3 : 0);
        const y = layout.groundY - size - i * size * 0.35 + (i ? size * 0.45 : 0);
        ctx.save();
        ctx.fillStyle = 'rgba(0,0,0,0.3)';
        ctx.beginPath();
        ctx.ellipse(x + size / 2, y + size * 0.95, size * 0.32, size * 0.08, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.imageSmoothingEnabled = false;
        if (f.down) {
            ctx.globalAlpha = 0.45;
        }
        ctx.translate(x, y);
        ctx.scale(size / tile, size / tile);
        const step = f.down ? 0 : frame;
        paintGear(ctx, 0, 0, tile, f.look, 'west', step, true);
        sheet.drawSprite(ctx, 0, 0, f.row % 8, 2 + step);
        paintGear(ctx, 0, 0, tile, f.look, 'west', step, false);
        ctx.restore();
    }
};

export interface GaugeSpec {
    /** 0-100. */
    value: number;
    color: string;
    label: string;
}

export interface PartyRow {
    name: string;
    hp: number;
    maxHp: number;
    /** Second line: MP, level, effects and the like, in small type. */
    detail: { text: string; color?: string }[];
    gauge: GaugeSpec;
    /** The member whose turn it is: name drawn highlighted. */
    active?: boolean;
}

/** "25/ 25" style, padded so the slashes line up. */
export const hpText = (hp: number, maxHp: number): string => {
    const max = String(Math.max(0, Math.round(maxHp)));
    return `${String(Math.max(0, Math.round(hp))).padStart(max.length, ' ')}/${max}`;
};

/** HP colour: white, yellow when low, red when nearly out, grey when down. */
export const hpColor = (hp: number, maxHp: number): string => {
    if (hp <= 0) {
        return '#8a8a8a';
    }
    const pct = hp / Math.max(1, maxHp);
    return pct <= 0.25 ? '#ff6b6b' : pct <= 0.5 ? '#ffe36b' : '#ffffff';
};

const smallFont = (scale: number) => `bold ${5 * scale}px monospace`;
const numberFont = (scale: number) => `bold ${7 * scale}px monospace`;

const textShadowed = (ctx: CanvasRenderingContext2D, text: string, x: number, y: number, color: string) => {
    ctx.fillStyle = '#000000';
    ctx.fillText(text, x + 1, y + 1);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
};

const gauge = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, g: GaugeSpec) => {
    ctx.fillStyle = '#000000';
    ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
    ctx.fillStyle = '#333338';
    ctx.fillRect(x, y, w, h);
    const fill = ctx.createLinearGradient(0, y, 0, y + h);
    fill.addColorStop(0, '#ffffff');
    fill.addColorStop(0.35, g.color);
    fill.addColorStop(1, g.color);
    ctx.fillStyle = fill;
    ctx.fillRect(x, y, w * Math.max(0, Math.min(100, g.value)) / 100, h);
};

/** The party window: one row per member, up to four. */
export const paintPartyWindow = (ctx: CanvasRenderingContext2D, game: DwGame, rows: PartyRow[], layout: BattleLayout, more = 0): void => {
    const sc = game.scale;
    drawFfWindow(ctx, layout.rightX, layout.panelY, layout.rightW, layout.panelH, sc);
    const x0 = layout.rightX + 8 * sc;
    const gaugeW = 30 * sc;
    const gaugeX = layout.rightX + layout.rightW - 8 * sc - gaugeW;
    const hpRight = gaugeX - 4 * sc;
    const top = layout.panelY + 7 * sc;
    const rowH = (layout.panelH - 12 * sc) / 4;
    ctx.save();
    ctx.textBaseline = 'top';
    ctx.font = smallFont(sc);
    ctx.textAlign = 'right';
    textShadowed(ctx, 'HP', hpRight, top - 4 * sc, '#b8b8c4');
    textShadowed(ctx, more ? `+${more} MORE` : rows[0]?.gauge.label ?? '', gaugeX + gaugeW, top - 4 * sc, '#b8b8c4');
    rows.slice(0, 4).forEach((r, i) => {
        const y = top + 3 * sc + i * rowH;
        ctx.textAlign = 'left';
        const name = r.name.toUpperCase().substring(0, 6);
        game.withClearText(() => {
            game.drawString(name, x0, y, r.active ? 'statIncrease' : r.hp > 0 ? undefined : 'r1');
        });
        ctx.font = numberFont(sc);
        ctx.textAlign = 'right';
        textShadowed(ctx, hpText(r.hp, r.maxHp), hpRight, y + sc, hpColor(r.hp, r.maxHp));
        gauge(ctx, gaugeX, y + 3 * sc, gaugeW, 3 * sc, r.gauge);
        ctx.font = smallFont(sc);
        ctx.textAlign = 'left';
        let dx = x0;
        for (const d of r.detail) {
            if (dx > layout.rightX + layout.rightW - 14 * sc) {
                break;
            }
            textShadowed(ctx, d.text, dx, y + 10 * sc, d.color ?? '#d0d0d8');
            dx += ctx.measureText(d.text).width + 4 * sc;
        }
    });
    ctx.restore();
};

/** A name split into at most two lines of `cols` characters, at word breaks where it can. */
export const wrapName = (name: string, cols: number): string[] => {
    if (name.length <= cols) {
        return [ name ];
    }
    const cut = name.lastIndexOf(' ', cols);
    const first = cut > 0 ? name.substring(0, cut) : name.substring(0, cols);
    const rest = name.substring(first.length).trim();
    return [ first, rest.substring(0, cols) ];
};

/** The foe window: the foe's name and its state, in the bottom left. */
export const paintFoeWindow = (ctx: CanvasRenderingContext2D, game: DwGame, lines: { text: string; color?: string }[], layout: BattleLayout): void => {
    const sc = game.scale;
    drawFfWindow(ctx, layout.margin, layout.panelY, layout.leftW, layout.panelH, sc);
    const x = layout.margin + 8 * sc;
    let y = layout.panelY + 7 * sc;
    ctx.save();
    ctx.textBaseline = 'top';
    lines.forEach((l, i) => {
        if (i === 0) {
            const cols = Math.floor((layout.leftW - 16 * sc) / game.stringWidth('M'));
            for (const part of wrapName(l.text.toUpperCase(), cols)) {
                game.withClearText(() => {
                    game.drawString(part, x, y);
                });
                y += game.stringHeight() + 2 * sc;
            }
            y += 2 * sc;
            return;
        }
        ctx.font = smallFont(sc);
        textShadowed(ctx, l.text, x, y, l.color ?? '#d0d0d8');
        y += 7 * sc;
    });
    ctx.restore();
};
