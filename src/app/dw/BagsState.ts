import { Image } from 'gtp';
import { BaseState } from './BaseState';
import { gearIcon, iconAsset, stackIcon } from './aelmoor/itemIcons';
import { drawClassicFrame } from './Bubble';
import type { DwGame } from './DwGame';
import { Store, gearItemId } from './GridInventory';
import { RARITY_TINT, clampRarity, rarityColor, rarityName } from './aelmoor/rarity';
import { OwnedGear, SLOT_LABEL, describeMods, gearTable } from './aelmoor/gearSystem';
import { BACKPACK_SLOTS, BAG_SLOTS, GridLayout, Placement, containers, itemAt, moveItem, totalSquares, usedSquares } from './aelmoor/gridInventory';

/** One-letter glyph drawn on an item by its slot (B is boots, L belt, M amulet). */
const SLOT_GLYPH: Record<string, string> = {
    weapon: 'W', armor: 'A', shield: 'S', helm: 'H', gauntlets: 'G', greaves: 'B', cloak: 'C', belt: 'L', amulet: 'M', ring: 'R',
};

const KEY_Q = 81;
const KEY_E = 69;
const KEY_S = 83;
const KEY_W = 87;

/**
 * The Diablo-style bag screen: the equipped bags (5x8) and backpacks (10x8) as grids, the 6 bag
 * and 8 backpack slots along the top, and the item under the cursor on the right. Works for the
 * hero's bags and for the vault.
 *
 * Arrows move. Z picks an item up and puts it down where it fits. Q / E change bag. S sorts.
 * W wears the item (bags only). X puts a held item back, or closes.
 */
export class BagsState extends BaseState {

    private container = 0;
    private cx = 0;
    private cy = 0;
    /** Index into layout.placed of the item being moved. */
    private held?: number;
    private message = '';

    constructor(game: DwGame, private readonly returnTo: BaseState, private readonly store: Store = 'pack') {
        super(game);
    }

    private layout(): GridLayout {
        return this.game.bags.layout(this.store);
    }

    /** The armory piece behind a placement (pack only). */
    private ownedFor(p: Placement): OwnedGear | undefined {
        return this.game.armory.find((g) => gearItemId(g.slot, g.key, this.game.rarityOf(g)) === p.id);
    }

    /** slot, key and rarity from a gear id ("gear:helm:cap:4"); stacks have no slot. */
    private parse(p: Placement): { kind: string; slot?: string; key: string; rarity: number } {
        const parts = p.id.split(':');
        return parts[0] === 'gear' ? { kind: 'gear', slot: parts[1], key: parts[2], rarity: Number(parts[3]) || 2 } : { kind: parts[0], key: parts.slice(1).join(':'), rarity: 2 };
    }

    private itemName(p: Placement): string {
        const it = this.parse(p);
        if (it.kind !== 'gear') {
            return typeof this.game.trading === 'object' ? this.game.trading.itemName({ kind: it.kind as never, ref: it.key, count: 1 }) : it.key;
        }
        try {
            return gearTable(this.game.getEquipment(), it.slot as never)[it.key]?.displayName ?? it.key;
        } catch {
            return it.key;
        }
    }

    /** The item's picture, if it loaded. */
    private icon(p: Placement): Image | undefined {
        const it = this.parse(p);
        let id = stackIcon(it.kind);
        if (it.kind === 'gear') {
            let data: { class?: string; armorClass?: string } | undefined;
            try {
                data = gearTable(this.game.getEquipment(), it.slot as never)[it.key];
            } catch {
                data = undefined;
            }
            id = gearIcon(it.slot ?? '', data);
        }
        try {
            return this.game.assets.get(iconAsset(id));
        } catch {
            return undefined;
        }
    }

    override update(delta: number) {
        super.update(delta);
        const game = this.game;
        const im = game.inputManager;
        const layout = this.layout();
        const list = containers(layout);
        this.container = Math.min(this.container, Math.max(0, list.length - 1));
        const c = list[this.container] as typeof list[number] | undefined;
        if (!c) {
            if (game.cancelKeyPressed()) {
                game.setState(this.returnTo);
            }
            return;
        }
        const hold = this.held !== undefined ? layout.placed[this.held] as Placement | undefined : undefined;
        const maxX = c.cols - (hold?.w ?? 1);
        const maxY = c.rows - (hold?.h ?? 1);
        if (im.left(true)) {
            this.cx = Math.max(0, this.cx - 1);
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
            this.message = '';
        } else if (im.isKeyDown(KEY_S, true)) {
            this.held = undefined;
            game.bags.sort(this.store);
            this.message = 'Sorted, biggest first.';
            game.audio.playSound('menu');
        } else if (this.store === 'pack' && im.isKeyDown(KEY_W, true)) {
            const i = itemAt(layout, this.container, this.cx, this.cy);
            const owned = i >= 0 ? this.ownedFor(layout.placed[i]) : undefined;
            if (owned) {
                game.equipGear(owned);
                this.held = undefined;
                this.message = `Wearing ${this.itemName(layout.placed[i])}.`;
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
                this.message = '';
                game.audio.playSound('menu');
            } else {
                this.message = 'It will not fit there.';
                game.audio.playSound('bump');
            }
        } else if (game.cancelKeyPressed()) {
            if (this.held !== undefined) {
                this.held = undefined;
            } else {
                game.setState(this.returnTo);
            }
        }
    }

    /** Where each box sits: title, bag slots, grid, details and controls, in the game's style. */
    private frames() {
        const game = this.game;
        const sc = game.scale;
        const W = game.getWidth();
        const H = game.getHeight();
        const m = 4 * sc;
        const lh = game.stringHeight();
        const titleH = lh + 14 * sc;
        const barH = 22 * sc;
        const hintH = 2 * lh + 18 * sc;
        const barY = m + titleH + m;
        const gridTop = barY + barH + m;
        const gridBottom = H - m - hintH - m;
        const pad = 6 * sc;
        const cell = Math.floor(Math.min((W * 0.62 - 2 * pad) / 10, (gridBottom - gridTop - 2 * pad - lh - 2 * sc) / 8));
        const gridW = 10 * cell + 2 * pad;
        return {
            m, lh, pad, cell,
            title: { x: m, y: m, w: W - 2 * m, h: titleH },
            bar: { x: m, y: barY, w: W - 2 * m, h: barH },
            grid: { x: m, y: gridTop, w: gridW, h: gridBottom - gridTop },
            details: { x: m + gridW + m, y: gridTop, w: W - gridW - 3 * m, h: gridBottom - gridTop },
            hints: { x: m, y: H - m - hintH, w: W - 2 * m, h: hintH },
        };
    }

    override render(ctx: CanvasRenderingContext2D) {
        const game = this.game;
        const sc = game.scale;
        const W = game.getWidth();
        const H = game.getHeight();
        const layout = this.layout();
        const list = containers(layout);
        const f = this.frames();
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, W, H);

        // title box: what this is, and squares used
        drawClassicFrame(ctx, f.title.x, f.title.y, f.title.w, f.title.h, sc);
        const textY = f.title.y + (f.title.h - f.lh) / 2;
        game.drawString(this.store === 'vault' ? 'VAULT' : 'BAGS & BACKPACKS', f.title.x + 10 * sc, textY);
        const sq = `${usedSquares(layout)}/${totalSquares(layout)}`;
        game.drawString(sq, f.title.x + f.title.w - 10 * sc - game.stringWidth(sq), textY);

        // bag slot box: 6 bags, a gap, 8 backpacks
        drawClassicFrame(ctx, f.bar.x, f.bar.y, f.bar.w, f.bar.h, sc);
        const inner = f.bar.w - 16 * sc;
        const slot = Math.floor(inner / (BAG_SLOTS + BACKPACK_SLOTS + 0.6));
        const box = slot - 3 * sc;
        const by = f.bar.y + (f.bar.h - box) / 2;
        for (let i = 0; i < BAG_SLOTS + BACKPACK_SLOTS; i++) {
            const isBag = i < BAG_SLOTS;
            const equipped = isBag ? i < layout.bags : i - BAG_SLOTS < layout.backpacks;
            const index = isBag ? i : layout.bags + (i - BAG_SLOTS);
            const bx = f.bar.x + 8 * sc + i * slot + (isBag ? 0 : slot * 0.6);
            const selected = equipped && index === this.container;
            ctx.fillStyle = selected ? '#fff' : '#000';
            ctx.fillRect(bx, by, box, box);
            ctx.strokeStyle = equipped ? '#fff' : '#555';
            ctx.lineWidth = sc;
            ctx.strokeRect(bx + sc / 2, by + sc / 2, box - sc, box - sc);
            if (equipped) {
                this.paintBagIcon(ctx, bx, by, box, isBag, selected ? '#000' : '#fff');
            }
        }

        const c = list[this.container] as typeof list[number] | undefined;
        drawClassicFrame(ctx, f.grid.x, f.grid.y, f.grid.w, f.grid.h, sc);
        drawClassicFrame(ctx, f.details.x, f.details.y, f.details.w, f.details.h, sc);
        drawClassicFrame(ctx, f.hints.x, f.hints.y, f.hints.w, f.hints.h, sc);
        if (!c) {
            game.drawString('NO BAGS', f.grid.x + f.pad, f.grid.y + f.pad);
            return;
        }

        // grid box: the bag's name, then its squares
        const gx = f.grid.x + f.pad;
        game.drawString(`${c.kind === 'bag' ? 'BAG' : 'PACK'} ${this.container + 1}/${list.length}`, gx + 2 * sc, f.grid.y + 5 * sc);
        const gy = f.grid.y + 5 * sc + f.lh + 3 * sc;
        const cell = f.cell;
        ctx.strokeStyle = '#333';
        ctx.lineWidth = 1;
        for (let x = 0; x <= c.cols; x++) {
            ctx.beginPath();
            ctx.moveTo(gx + x * cell + 0.5, gy);
            ctx.lineTo(gx + x * cell + 0.5, gy + c.rows * cell);
            ctx.stroke();
        }
        for (let y = 0; y <= c.rows; y++) {
            ctx.beginPath();
            ctx.moveTo(gx, gy + y * cell + 0.5);
            ctx.lineTo(gx + c.cols * cell, gy + y * cell + 0.5);
            ctx.stroke();
        }

        layout.placed.forEach((p, i) => {
            if (p.container === this.container && i !== this.held) {
                this.paintItem(ctx, p, gx + p.x * cell, gy + p.y * cell, cell, 1);
            }
        });

        // white cursor; a held item follows it, outlined red where it will not fit
        const held = this.held !== undefined ? layout.placed[this.held] as Placement | undefined : undefined;
        ctx.lineWidth = 2 * sc;
        if (held) {
            const ok = moveItemPreview(layout, this.held!, this.container, this.cx, this.cy);
            this.paintItem(ctx, held, gx + this.cx * cell, gy + this.cy * cell, cell, 0.9);
            ctx.strokeStyle = ok ? '#fff' : '#ff6060';
            ctx.strokeRect(gx + this.cx * cell + sc, gy + this.cy * cell + sc, held.w * cell - 2 * sc, held.h * cell - 2 * sc);
        } else {
            const i = itemAt(layout, this.container, this.cx, this.cy);
            const p = i >= 0 ? layout.placed[i] : undefined;
            ctx.strokeStyle = '#fff';
            ctx.strokeRect(gx + (p?.x ?? this.cx) * cell + sc, gy + (p?.y ?? this.cy) * cell + sc, (p?.w ?? 1) * cell - 2 * sc, (p?.h ?? 1) * cell - 2 * sc);
        }

        this.paintDetails(f.details);

        // controls box (a message or a warning takes the second line)
        const hx = f.hints.x + 10 * sc;
        const hy = f.hints.y + 7 * sc;
        game.drawString('Z MOVE  Q/E BAG  S SORT', hx, hy);
        const unplaced = this.game.bags.overflow(this.store).length;
        const second = this.message ? this.message.toUpperCase() : unplaced ? `${unplaced} NEED ROOM: BUY A BAG` :
            this.store === 'pack' ? 'W WEAR  X BACK' : 'X BACK';
        game.drawString(second.substring(0, Math.floor((f.hints.w - 20 * sc) / game.stringWidth('M'))), hx, hy + f.lh + 4 * sc,
            this.message || unplaced ? 'statDecrease' : undefined);
    }

    /** A bag (or a backpack, with a strap) drawn in pixels. */
    private paintBagIcon(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, isBag: boolean, color: string) {
        const px = Math.max(1, Math.floor(size / 10));
        ctx.fillStyle = color;
        const body = (cx: number, cy: number, w: number, h: number) => {
            ctx.fillRect(x + cx * px, y + cy * px, w * px, h * px);
        };
        body(4, 1, 2, 1); // handle
        body(3, 2, 1, 1);
        body(6, 2, 1, 1);
        body(2, 3, 6, 5); // body
        if (!isBag) {
            body(1, 4, 1, 3); // straps
            body(8, 4, 1, 3);
        }
        ctx.fillStyle = color === '#000' ? '#fff' : '#000';
        body(4, 5, 2, 1); // buckle
    }

    private paintItem(ctx: CanvasRenderingContext2D, p: Placement, x: number, y: number, cell: number, alpha: number) {
        const game = this.game;
        const sc = game.scale;
        const it = this.parse(p);
        const [ r, g, b ] = RARITY_TINT[clampRarity(it.rarity) - 1];
        const w = p.w * cell;
        const h = p.h * cell;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = '#000';
        ctx.fillRect(x + 2 * sc, y + 2 * sc, w - 4 * sc, h - 4 * sc);
        ctx.strokeStyle = `rgb(${r}, ${g}, ${b})`;
        ctx.lineWidth = sc;
        ctx.strokeRect(x + 2.5 * sc, y + 2.5 * sc, w - 5 * sc, h - 5 * sc);
        const icon = this.icon(p);
        if (icon) {
            // the picture is 16 pixels a square: scale it to fill the item's squares, inside the border
            ctx.imageSmoothingEnabled = false;
            const inset = 4 * sc;
            const s = Math.min((w - 2 * inset) / icon.width, (h - 2 * inset) / icon.height);
            const iw = icon.width * s;
            const ih = icon.height * s;
            icon.drawScaled(ctx, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih);
        }
        ctx.restore();
        if (!icon) {
            const glyph = it.kind === 'gear' ? SLOT_GLYPH[it.slot ?? ''] ?? '?' : it.kind.charAt(0).toUpperCase();
            game.drawString(glyph, x + (w - game.stringWidth(glyph)) / 2, y + (h - game.stringHeight()) / 2, rarityColor(it.rarity));
        }
    }

    /** Name, grade, stats and size of the item under the cursor (or held), in the pixel font. */
    private paintDetails(box: { x: number; y: number; w: number; h: number }) {
        const game = this.game;
        const sc = game.scale;
        const layout = this.layout();
        const i = this.held ?? itemAt(layout, this.container, this.cx, this.cy);
        const p = i >= 0 ? layout.placed[i] as Placement | undefined : undefined;
        const cols = Math.max(4, Math.floor((box.w - 16 * sc) / game.stringWidth('M')));
        const lh = game.stringHeight() + 4 * sc;
        let y = box.y + 7 * sc;
        const put = (text: string, color?: string) => {
            for (const part of wrap(text.toUpperCase(), cols)) {
                if (y + lh > box.y + box.h - 4 * sc) {
                    return;
                }
                game.drawString(part, box.x + 8 * sc, y, color);
                y += lh;
            }
        };
        if (!p) {
            put('EMPTY');
            return;
        }
        const it = this.parse(p);
        put(this.itemName(p), rarityColor(it.rarity));
        if (it.kind === 'gear') {
            put(rarityName(it.rarity), rarityColor(it.rarity));
            const slotLabel: string = (SLOT_LABEL as Record<string, string | undefined>)[it.slot ?? ''] ?? it.slot ?? '';
            put(slotLabel);
            try {
                const data = gearTable(game.getEquipment(), it.slot as never)[it.key];
                if (data.power) {
                    put(`PWR ${data.power}`);
                }
                if (data.defense) {
                    put(`DEF ${data.defense}`);
                }
                const mods = describeMods(data.mods);
                if (mods) {
                    put(mods, 'blue');
                }
            } catch {
                // no data for this piece; the name and grade are enough
            }
        } else {
            put(it.kind);
        }
        put(`SIZE ${p.w}X${p.h}`);
    }
}

/** Splits text into lines of at most `cols` characters, at spaces where it can. */
const wrap = (text: string, cols: number): string[] => {
    const out: string[] = [];
    let line = '';
    for (const word of text.split(' ')) {
        if (!line) {
            line = word;
        } else if (line.length + 1 + word.length <= cols) {
            line += ' ' + word;
        } else {
            out.push(line);
            line = word;
        }
        while (line.length > cols) {
            out.push(line.substring(0, cols));
            line = line.substring(cols);
        }
    }
    if (line) {
        out.push(line);
    }
    return out;
};

/** Whether the held item would fit at a spot, without moving it. */
const moveItemPreview = (layout: GridLayout, index: number, container: number, x: number, y: number): boolean => {
    const copy: GridLayout = { ...layout, placed: [ ...layout.placed ] };
    return moveItem(copy, index, container, x, y);
};
