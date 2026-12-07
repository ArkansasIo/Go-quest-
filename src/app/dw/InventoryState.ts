import { BaseState } from './BaseState';
import type { DwGame } from './DwGame';
import { drawClassicFrame } from './Bubble';
import { EquipmentState } from './EquipmentState';
import { gearItemId } from './GridInventory';
import { DetailLine, gridGearData, gridItemLines, gridItemName, moveItemPreview, paintGridItem, parseGridItem, wrapText } from './bagView';
import { drawAvatar, drawSlotBox, fitText, isGearSlot, slotAt, slotItemColor, slotItemName } from './paperDoll';
import { OwnedGear, SLOT_LABEL, describeMods, gearTable } from './aelmoor/gearSystem';
import { GridLayout, Placement, containers, itemAt, moveItem, totalSquares, usedSquares } from './aelmoor/gridInventory';
import { computeAttributes } from './systems/characters';
import { getJob, getRace } from './systems/jobs';
import { MAX_LEVEL, levelProgress, xpToNextLevel } from './systems/progression';

const KEY_Q = 81;
const KEY_E = 69;
const KEY_S = 83;
const KEY_W = 87;
const KEY_C = 67;

type Focus = 'doll' | 'grid';

/** How a candidate piece compares with what is worn in its slot. */
export const compareLines = (candidate: { power?: number; defense?: number } | undefined, worn: { power?: number; defense?: number } | undefined,
    wornName: string | undefined): DetailLine[] => {
    if (!candidate) {
        return [];
    }
    if (!worn) {
        return [ { text: 'NOTHING WORN THERE', color: 'statIncrease' } ];
    }
    const lines: DetailLine[] = [ { text: `VS ${wornName ?? 'WORN'}`, color: 'r1' } ];
    const diff = (label: string, a = 0, b = 0) => {
        if (a || b) {
            const d = a - b;
            lines.push({ text: `${label} ${d > 0 ? '+' : ''}${d}`, color: d > 0 ? 'statIncrease' : d < 0 ? 'statDecrease' : undefined });
        }
    };
    diff('PWR', candidate.power, worn.power);
    diff('DEF', candidate.defense, worn.defense);
    if (lines.length === 1) {
        lines.push({ text: 'NO CHANGE IN POWER OR DEFENSE' });
    }
    return lines;
};

/**
 * The inventory screen, laid out like an ARPG's: the hero's paper doll on the left (twelve
 * gear boxes around the hero, health and mana under), and on the right the bags as a grid with
 * the bag strip above and the item's tooltip below, compared with what is worn. C swaps the
 * grid for the full stats.
 *
 * Arrows move, crossing between the doll and the grid. Z on a doll box changes that gear; Z on
 * the grid picks an item up and puts it down. W wears it. Q / E change bag. S sorts. X backs out.
 */
export class InventoryState extends BaseState {

    private focus: Focus = 'grid';
    private doll = 0;
    private container = 0;
    private cx = 0;
    private cy = 0;
    private held?: number;
    private showStats = false;
    private message = '';
    private messageTime = 0;
    private time = 0;

    constructor(game: DwGame, private readonly returnTo: BaseState) {
        super(game);
    }

    private layout(): GridLayout {
        return this.game.bags.layout('pack');
    }

    private ownedFor(p: Placement): OwnedGear | undefined {
        return this.game.armory.find((g) => gearItemId(g.slot, g.key, this.game.rarityOf(g)) === p.id);
    }

    private say(text: string) {
        this.message = text;
        this.messageTime = 2500;
    }

    override update(delta: number) {
        this.handleDefaultKeys();
        this.time += delta;
        this.messageTime = Math.max(0, this.messageTime - delta);
        const game = this.game;
        const im = game.inputManager;
        if (im.isKeyDown(KEY_C, true)) {
            this.showStats = !this.showStats;
            this.held = undefined;
            if (this.showStats) {
                this.focus = 'doll';
            }
            game.audio.playSound('menu');
            return;
        }
        if (this.focus === 'doll') {
            this.updateDoll();
        } else {
            this.updateGrid();
        }
    }

    private updateDoll() {
        const game = this.game;
        const im = game.inputManager;
        const col = Math.floor(this.doll / 6);
        const row = this.doll % 6;
        if (im.up(true)) {
            this.doll = col * 6 + (row + 5) % 6;
        } else if (im.down(true)) {
            this.doll = col * 6 + (row + 1) % 6;
        } else if (im.left(true)) {
            this.doll = col ? row : this.doll;
        } else if (im.right(true)) {
            if (col === 0) {
                this.doll = 6 + row;
            } else if (!this.showStats && containers(this.layout()).length) {
                this.focus = 'grid';
                this.cx = 0;
                this.cy = Math.min(row, (containers(this.layout())[this.container]?.rows ?? 1) - 1);
            }
        } else if (game.actionKeyPressed() || im.enter(true)) {
            game.audio.playSound('confirmation');
            game.setState(new EquipmentState(game, this));
        } else if (game.cancelKeyPressed()) {
            game.audio.playSound('menu');
            game.setState(this.returnTo);
        }
    }

    private updateGrid() {
        const game = this.game;
        const im = game.inputManager;
        const layout = this.layout();
        const list = containers(layout);
        this.container = Math.min(this.container, Math.max(0, list.length - 1));
        const c = list[this.container] as typeof list[number] | undefined;
        if (!c) {
            this.focus = 'doll';
            return;
        }
        const hold = this.held !== undefined ? layout.placed[this.held] as Placement | undefined : undefined;
        const maxX = c.cols - (hold?.w ?? 1);
        const maxY = c.rows - (hold?.h ?? 1);
        if (im.left(true)) {
            if (this.cx === 0 && !hold) {
                this.focus = 'doll';
                this.doll = 6 + Math.min(5, this.cy);
            } else {
                this.cx = Math.max(0, this.cx - 1);
            }
        } else if (im.right(true)) {
            this.cx = Math.min(maxX, this.cx + 1);
        } else if (im.up(true)) {
            this.cy = Math.max(0, this.cy - 1);
        } else if (im.down(true)) {
            this.cy = Math.min(maxY, this.cy + 1);
        } else if (im.isKeyDown(KEY_Q, true) || im.isKeyDown(KEY_E, true)) {
            const step = im.isKeyDown(KEY_E) ? 1 : -1;
            this.container = (this.container + step + list.length) % list.length;
            const next = list[this.container];
            this.cx = Math.min(this.cx, next.cols - (hold?.w ?? 1));
            this.cy = Math.min(this.cy, next.rows - (hold?.h ?? 1));
        } else if (im.isKeyDown(KEY_S, true)) {
            this.held = undefined;
            game.bags.sort('pack');
            this.say('Sorted, biggest first.');
            game.audio.playSound('menu');
        } else if (im.isKeyDown(KEY_W, true)) {
            const i = itemAt(layout, this.container, this.cx, this.cy);
            const owned = i >= 0 ? this.ownedFor(layout.placed[i]) : undefined;
            if (owned) {
                const name = gridItemName(game, layout.placed[i]);
                game.equipGear(owned);
                this.held = undefined;
                this.say(`Wearing ${name}.`);
                game.audio.playSound('confirmation');
            } else {
                game.audio.playSound('bump');
            }
        } else if (game.actionKeyPressed() || im.enter(true)) {
            if (this.held === undefined) {
                const i = itemAt(layout, this.container, this.cx, this.cy);
                if (i >= 0) {
                    this.held = i;
                    const p = layout.placed[i];
                    this.cx = p.container === this.container ? p.x : Math.min(this.cx, c.cols - p.w);
                    this.cy = p.container === this.container ? p.y : Math.min(this.cy, c.rows - p.h);
                    game.audio.playSound('menu');
                }
            } else if (moveItem(layout, this.held, this.container, this.cx, this.cy)) {
                this.held = undefined;
                game.audio.playSound('menu');
            } else {
                this.say('It will not fit there.');
                game.audio.playSound('bump');
            }
        } else if (game.cancelKeyPressed()) {
            if (this.held !== undefined) {
                this.held = undefined;
            } else {
                game.audio.playSound('menu');
                game.setState(this.returnTo);
            }
        }
    }

    // ------------------------------------------------------------------------------ drawing

    private drawBar(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, fraction: number, color: string, label: string) {
        const game = this.game;
        const sc = game.scale;
        ctx.fillStyle = '#111';
        ctx.fillRect(x, y, w, h);
        ctx.fillStyle = color;
        ctx.fillRect(x, y, w * Math.max(0, Math.min(1, fraction)), h);
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = sc;
        ctx.strokeRect(x + sc / 2, y + sc / 2, w - sc, h - sc);
        const text = fitText(game, label, w - 4 * sc);
        game.drawString(text, x + (w - game.stringWidth(text)) / 2, y + (h - game.stringHeight()) / 2);
    }

    private drawDoll(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
        const game = this.game;
        const sc = game.scale;
        const lh = game.stringHeight();
        const hero = game.hero;
        drawClassicFrame(ctx, x, y, w, h, sc);
        const pad = 8 * sc;
        const gap = 3 * sc;
        const box = Math.floor(Math.min((h - 2 * pad - 5 * gap) / 6, w * 0.2));
        for (let i = 0; i < 12; i++) {
            const right = i >= 6;
            const bx = right ? x + w - pad - box : x + pad;
            const by = y + pad + i % 6 * (box + gap);
            drawSlotBox(game, ctx, slotAt(i), bx, by, box, this.focus === 'doll' && i === this.doll);
        }
        const innerX = x + pad + box + pad;
        const innerW = w - 2 * (pad + box + pad);
        const barH = lh + 6 * sc;
        const size = Math.min(innerW, h - 2 * pad - 3 * barH - 6 * lh - 20 * sc);
        const ay = y + pad + lh;
        const save = game.ext.save;
        const head = fitText(game, getJob(save.job).name.toUpperCase(), innerW);
        game.drawString(head, innerX + (innerW - game.stringWidth(head)) / 2, y + pad, 'blue');
        drawAvatar(game, ctx, innerX + (innerW - size) / 2, ay, size, this.time);
        let by = ay + size + 4 * sc;
        this.drawBar(ctx, innerX, by, innerW, barH, hero.hp / Math.max(1, hero.maxHp), '#a01818', `${hero.hp}/${hero.maxHp}`);
        by += barH + 3 * sc;
        this.drawBar(ctx, innerX, by, innerW, barH, hero.mp / Math.max(1, hero.maxMp), '#1838a0', `${hero.mp}/${hero.maxMp}`);
        by += barH + 3 * sc;
        const xp = hero.level >= MAX_LEVEL ? 1 : levelProgress(hero.level, hero.exp);
        this.drawBar(ctx, innerX, by, innerW, barH, xp, '#6a5a10', hero.level >= MAX_LEVEL ? 'MAX LEVEL' : `XP ${Math.floor(xp * 100)}%`);
        by += barH + 5 * sc;
        for (const line of [ `ATK ${hero.getStrength()}`, `DEF ${hero.getDefense()}`, fitText(game, getRace(save.race).name.toUpperCase(), innerW) ]) {
            game.drawString(line, innerX + (innerW - game.stringWidth(line)) / 2, by, line.startsWith('ATK') || line.startsWith('DEF') ? undefined : 'r1');
            by += lh + 3 * sc;
        }
    }

    /** The six bags and eight backpacks in a strip above the grid. Returns its height. */
    private drawBagStrip(ctx: CanvasRenderingContext2D, x: number, y: number, w: number): number {
        const game = this.game;
        const sc = game.scale;
        const lh = game.stringHeight();
        const layout = this.layout();
        const list = containers(layout);
        const h = lh + 6 * sc;
        const slot = Math.min(h, Math.floor((w - game.stringWidth('M') * 12) / Math.max(1, list.length)));
        list.forEach((c, i) => {
            const bx = x + i * slot;
            const selected = i === this.container;
            ctx.fillStyle = selected ? '#fff' : '#000';
            ctx.fillRect(bx, y, slot - 2 * sc, h);
            ctx.strokeStyle = '#fff';
            ctx.lineWidth = sc;
            ctx.strokeRect(bx + sc / 2, y + sc / 2, slot - 3 * sc, h - sc);
            ctx.fillStyle = selected ? '#000' : c.kind === 'bag' ? '#fff' : '#929da5';
            const px = Math.max(1, Math.floor((slot - 2 * sc) / 8));
            ctx.fillRect(bx + 2 * px, y + h / 2 - px, slot - 2 * sc - 4 * px, 3 * px);
        });
        const used = `${usedSquares(layout)}/${totalSquares(layout)}`;
        game.drawString(used, x + w - game.stringWidth(used), y + (h - lh) / 2, 'r1');
        return h;
    }

    private drawGrid(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
        const game = this.game;
        const sc = game.scale;
        const lh = game.stringHeight();
        drawClassicFrame(ctx, x, y, w, h, sc);
        const pad = 8 * sc;
        const layout = this.layout();
        const list = containers(layout);
        const c = list[this.container] as typeof list[number] | undefined;
        game.drawString(c ? `${c.kind === 'bag' ? 'BAG' : 'BACKPACK'} ${this.container + 1}/${list.length}` : 'NO BAGS', x + pad, y + pad, 'blue');
        if (!c) {
            return;
        }
        const stripH = this.drawBagStrip(ctx, x + pad, y + pad + lh + 4 * sc, w - 2 * pad);
        const gy = y + pad + lh + 4 * sc + stripH + 6 * sc;
        const cell = Math.floor(Math.min((w - 2 * pad) / c.cols, (y + h - pad - gy) / c.rows));
        const gx = x + pad + Math.floor((w - 2 * pad - c.cols * cell) / 2);
        ctx.strokeStyle = '#333';
        ctx.lineWidth = 1;
        for (let i = 0; i <= c.cols; i++) {
            ctx.beginPath();
            ctx.moveTo(gx + i * cell + 0.5, gy);
            ctx.lineTo(gx + i * cell + 0.5, gy + c.rows * cell);
            ctx.stroke();
        }
        for (let i = 0; i <= c.rows; i++) {
            ctx.beginPath();
            ctx.moveTo(gx, gy + i * cell + 0.5);
            ctx.lineTo(gx + c.cols * cell, gy + i * cell + 0.5);
            ctx.stroke();
        }
        layout.placed.forEach((p, i) => {
            if (p.container === this.container && i !== this.held) {
                paintGridItem(game, ctx, p, gx + p.x * cell, gy + p.y * cell, cell, 1);
            }
        });
        if (this.focus !== 'grid') {
            return;
        }
        const held = this.held !== undefined ? layout.placed[this.held] as Placement | undefined : undefined;
        ctx.lineWidth = 2 * sc;
        if (held) {
            const ok = moveItemPreview(layout, this.held!, this.container, this.cx, this.cy);
            paintGridItem(game, ctx, held, gx + this.cx * cell, gy + this.cy * cell, cell, 0.9);
            ctx.strokeStyle = ok ? '#fff' : '#ff6060';
            ctx.strokeRect(gx + this.cx * cell + sc, gy + this.cy * cell + sc, held.w * cell - 2 * sc, held.h * cell - 2 * sc);
        } else {
            const i = itemAt(layout, this.container, this.cx, this.cy);
            const p = i >= 0 ? layout.placed[i] : undefined;
            ctx.strokeStyle = '#fff';
            ctx.strokeRect(gx + (p?.x ?? this.cx) * cell + sc, gy + (p?.y ?? this.cy) * cell + sc, (p?.w ?? 1) * cell - 2 * sc, (p?.h ?? 1) * cell - 2 * sc);
        }
    }

    private drawStats(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
        const game = this.game;
        const sc = game.scale;
        const lh = game.stringHeight();
        const hero = game.hero;
        drawClassicFrame(ctx, x, y, w, h, sc);
        const save = game.ext.save;
        const attributes = computeAttributes(save.race, save.job);
        const cols = Math.floor((w - 16 * sc) / game.stringWidth('M'));
        let cy = y + 8 * sc;
        const put = (text: string, color?: string) => {
            if (cy + lh <= y + h - 6 * sc) {
                game.drawString(text.substring(0, cols), x + 8 * sc, cy, color);
                cy += lh + 4 * sc;
            }
        };
        put('CHARACTER STATS', 'blue');
        put(`LEVEL ${hero.level}`);
        put(hero.level >= MAX_LEVEL ? 'MAX LEVEL' : `NEXT ${xpToNextLevel(hero.level, hero.exp)} XP`);
        put(`ITEM LEVEL ${game.workshop.heroItemLevel()}`);
        put(`POWER ${game.workshop.power().total}`);
        put(`HP ${hero.hp}/${hero.maxHp}`, 'statIncrease');
        put(`MP ${hero.mp}/${hero.maxMp}`, 'blue');
        put(`ATTACK ${hero.getStrength()}`);
        put(`DEFENSE ${hero.getDefense()}`);
        cy += 4 * sc;
        put('ATTRIBUTES', 'blue');
        const attrs = [ 'STR', 'DEX', 'CON', 'INT', 'WIS', 'CHA', 'LCK', 'WIL', 'SPD' ] as const;
        for (let i = 0; i < attrs.length; i += 2) {
            put(attrs.slice(i, i + 2).map((k) => `${k} ${String(attributes[k]).padStart(2, ' ')}`).join('  '));
        }
        cy += 4 * sc;
        put('C: BAGS', 'r1');
    }

    /** The tooltip of what the cursor is on: a bag item compared with what is worn, or a worn piece. */
    private tooltipLines(): DetailLine[] {
        const game = this.game;
        if (this.focus === 'doll') {
            const slot = slotAt(this.doll);
            const lines: DetailLine[] = [
                { text: SLOT_LABEL[slot], color: 'blue' },
                { text: slotItemName(game, slot), color: slotItemColor(game, slot) },
            ];
            if (isGearSlot(slot)) {
                const key = game.getWorn(slot);
                const data = key ? gearTable(game.getEquipment(), slot)[key] : undefined;
                if (data?.power) {
                    lines.push({ text: `PWR ${data.power}` });
                }
                if (data?.defense) {
                    lines.push({ text: `DEF ${data.defense}` });
                }
                const mods = data ? describeMods(data.mods) : '';
                if (mods) {
                    lines.push({ text: mods, color: 'blue' });
                }
            }
            lines.push({ text: 'Z: CHANGE', color: 'statIncrease' });
            return lines;
        }
        const layout = this.layout();
        const i = this.held ?? itemAt(layout, this.container, this.cx, this.cy);
        const p = i >= 0 ? layout.placed[i] as Placement | undefined : undefined;
        if (!p) {
            return [ { text: 'EMPTY', color: 'r1' } ];
        }
        const lines = gridItemLines(game, p);
        const it = parseGridItem(p);
        if (it.kind === 'gear' && it.slot) {
            const slot = it.slot as never;
            const key = game.getWorn(slot);
            let worn: { power?: number; defense?: number } | undefined;
            try {
                worn = key ? gearTable(game.getEquipment(), slot)[key] : undefined;
            } catch {
                worn = undefined;
            }
            lines.push(...compareLines(gridGearData(game, it), worn, key ? slotItemName(game, slot) : undefined));
            if (this.ownedFor(p)) {
                lines.push({ text: 'W: WEAR', color: 'statIncrease' });
            }
        }
        return lines;
    }

    private drawTooltip(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
        const game = this.game;
        const sc = game.scale;
        const lh = game.stringHeight() + 3 * sc;
        drawClassicFrame(ctx, x, y, w, h, sc);
        const cols = Math.max(6, Math.floor((w - 16 * sc) / game.stringWidth('M')));
        let cy = y + 7 * sc;
        for (const line of this.tooltipLines()) {
            for (const part of wrapText(line.text.toUpperCase(), cols)) {
                if (cy + lh > y + h - 4 * sc) {
                    return;
                }
                game.drawString(part, x + 8 * sc, cy, line.color);
                cy += lh;
            }
        }
    }

    override render(ctx: CanvasRenderingContext2D) {
        const game = this.game;
        const sc = game.scale;
        const w = game.getWidth();
        const h = game.getHeight();
        const lh = game.stringHeight();
        const hero = game.hero;
        const m = 4 * sc;
        const barH = lh + 10 * sc;
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, w, h);

        drawClassicFrame(ctx, m, m, w - 2 * m, barH, sc);
        const ty = m + (barH - lh) / 2;
        game.drawString(fitText(game, `INVENTORY  ${hero.name.toUpperCase()} LV ${hero.level}`, w * 0.5), m + 10 * sc, ty, 'blue');
        const right = `ILV ${game.workshop.heroItemLevel()}  GOLD ${game.party.gold}`;
        game.drawString(right, w - m - 10 * sc - game.stringWidth(right), ty, 'r8');

        const top = m + barH + m;
        const bottom = h - m - barH - m;
        const dollW = Math.round((w - 4 * m) * 0.38);
        this.drawDoll(ctx, m, top, dollW, bottom - top);
        const gx = 2 * m + dollW;
        const gridW = Math.round((w - 4 * m) * 0.35);
        if (this.showStats) {
            this.drawStats(ctx, gx, top, gridW, bottom - top);
        } else {
            this.drawGrid(ctx, gx, top, gridW, bottom - top);
        }
        const tx = gx + gridW + m;
        this.drawTooltip(ctx, tx, top, w - m - tx, bottom - top);

        drawClassicFrame(ctx, m, h - m - barH, w - 2 * m, barH, sc);
        const by = h - m - barH + (barH - lh) / 2;
        const help = this.focus === 'doll' ? 'ARROWS MOVE  Z CHANGE  C STATS  X BACK' : 'Z MOVE W WEAR Q/E BAG S SORT C STATS X BACK';
        const overflow = game.bags.overflow('pack').length;
        const text = this.messageTime > 0 ? this.message.toUpperCase() : overflow ? `${overflow} ITEMS NEED ROOM: BUY A BAG` : help;
        game.drawString(text.substring(0, Math.floor((w - 2 * m - 20 * sc) / game.stringWidth('M'))), m + 10 * sc, by,
            this.messageTime > 0 ? 'r8' : overflow ? 'statDecrease' : undefined);
    }
}
