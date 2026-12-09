import { BaseState } from './BaseState';
import { drawClassicFrame } from './Bubble';
import type { DwGame } from './DwGame';
import { Store, gearItemId } from './GridInventory';
import { OwnedGear } from './aelmoor/gearSystem';
import { gridItemLines, gridItemName, moveItemPreview, paintGridItem, wrapText } from './bagView';
import { BACKPACK_SLOTS, BAG_SLOTS, GridLayout, Placement, containers, itemAt, moveItem, totalSquares, usedSquares } from './aelmoor/gridInventory';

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
                this.message = `Wearing ${gridItemName(game, layout.placed[i])}.`;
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
        // Deep midnight-blue canvas with restrained fantasy-metal accents.
        ctx.fillStyle = '#080d19';
        ctx.fillRect(0, 0, W, H);

        // title box: what this is, and squares used
        drawClassicFrame(ctx, f.title.x, f.title.y, f.title.w, f.title.h, sc);
        const textY = f.title.y + (f.title.h - f.lh) / 2;
        game.drawString(this.store === 'vault' ? 'VAULT' : 'BAGS & BACKPACKS', f.title.x + 10 * sc, textY, 'yellow');
        // A slim teal/gold rule makes the inventory header easier to scan.
        ctx.fillStyle = this.store === 'vault' ? '#b58a42' : '#3e9caa';
        ctx.fillRect(f.title.x + 7 * sc, f.title.y + f.title.h - 3 * sc, f.title.w - 14 * sc, 2 * sc);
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
            const accent = selected ? '#f2c45c' : isBag ? '#3c9eb0' : '#9874c8';
            ctx.fillStyle = selected ? 'rgba(242, 196, 92, 0.22)' : equipped ? (isBag ? 'rgba(60, 158, 176, 0.16)' : 'rgba(152, 116, 200, 0.16)') : 'rgba(30, 39, 57, 0.72)';
            ctx.fillRect(bx, by, box, box);
            ctx.strokeStyle = equipped ? accent : '#46536a';
            ctx.lineWidth = selected ? 2 * sc : sc;
            ctx.strokeRect(bx + sc / 2, by + sc / 2, box - sc, box - sc);
            if (equipped) {
                this.paintBagIcon(ctx, bx, by, box, isBag, accent);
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
        const currentUsed = layout.placed.filter((p) => p.container === this.container).reduce((sum, p) => sum + p.w * p.h, 0);
        const capacity = c.cols * c.rows;
        game.drawString(`${c.kind === 'bag' ? 'BAG' : 'BACKPACK'} ${this.container + 1}/${list.length}`, gx + 2 * sc, f.grid.y + 5 * sc, c.kind === 'bag' ? 'blue' : 'r1');
        const capacityLabel = `${currentUsed}/${capacity} SQ`;
        const labelX = f.grid.x + f.grid.w - f.pad - game.stringWidth(capacityLabel);
        game.drawString(capacityLabel, labelX, f.grid.y + 5 * sc, 'yellow');
        const gy = f.grid.y + 5 * sc + f.lh + 3 * sc;
        const cell = f.cell;
        ctx.strokeStyle = c.kind === 'bag' ? 'rgba(65, 157, 177, 0.55)' : 'rgba(151, 116, 196, 0.55)';
        ctx.lineWidth = Math.max(1, sc * 0.55);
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
                paintGridItem(game, ctx, p, gx + p.x * cell, gy + p.y * cell, cell, 1);
            }
        });

        // white cursor; a held item follows it, outlined red where it will not fit
        const held = this.held !== undefined ? layout.placed[this.held] as Placement | undefined : undefined;
        ctx.lineWidth = 2 * sc;
        if (held) {
            const ok = moveItemPreview(layout, this.held!, this.container, this.cx, this.cy);
            paintGridItem(game, ctx, held, gx + this.cx * cell, gy + this.cy * cell, cell, 0.9);
            ctx.strokeStyle = ok ? '#f2c45c' : '#ff6060';
            ctx.strokeRect(gx + this.cx * cell + sc, gy + this.cy * cell + sc, held.w * cell - 2 * sc, held.h * cell - 2 * sc);
        } else {
            const i = itemAt(layout, this.container, this.cx, this.cy);
            const p = i >= 0 ? layout.placed[i] : undefined;
            ctx.strokeStyle = '#f2c45c';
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

    /** Name, grade, stats and size of the item under the cursor (or held), in the pixel font. */
    private paintDetails(box: { x: number; y: number; w: number; h: number }) {
        const game = this.game;
        const sc = game.scale;
        const layout = this.layout();
        const list = containers(layout);
        const container = list[this.container];
        const index = this.held ?? itemAt(layout, this.container, this.cx, this.cy);
        const p = index >= 0 ? layout.placed[index] as Placement | undefined : undefined;
        const pad = 8 * sc;
        const cols = Math.max(4, Math.floor((box.w - 2 * pad) / game.stringWidth('M')));
        const lh = game.stringHeight() + 4 * sc;
        const maxY = box.y + box.h - 5 * sc;
        let y = box.y + 7 * sc;
        const line = (value: string, color?: string) => {
            for (const part of wrapText(value.toUpperCase(), cols)) {
                if (y + lh > maxY) return false;
                game.drawString(part, box.x + pad, y, color);
                y += lh;
            }
            return true;
        };
        const rule = (color: string) => {
            if (y + 3 * sc > maxY) return false;
            ctxLine(box.x + pad, y + sc, box.w - 2 * pad, color);
            y += 5 * sc;
            return true;
        };
        const used = container ? layout.placed.filter((item) => item.container === this.container)
            .reduce((sum, item) => sum + item.w * item.h, 0) : 0;
        const capacity = container ? container.cols * container.rows : 0;
        line(this.store === 'vault' ? 'STORAGE DETAILS' : 'PACK DETAILS', 'yellow');
        if (capacity > 0) {
            line(`${container?.kind === 'bag' ? 'BAG' : 'BACKPACK'} CAPACITY  ${used}/${capacity} SQUARES`, 'blue');
            if (y + 7 * sc <= maxY) {
                ctx.fillStyle = '#202b40';
                ctx.fillRect(box.x + pad, y, box.w - 2 * pad, 4 * sc);
                ctx.fillStyle = used / capacity >= 0.9 ? '#d66a55' : '#45a6a7';
                ctx.fillRect(box.x + pad, y, (box.w - 2 * pad) * Math.min(1, used / capacity), 4 * sc);
                y += 9 * sc;
            }
            line(`FREE SPACE  ${capacity - used} SQ`, capacity - used <= 5 ? 'statDecrease' : 'statIncrease');
        }
        rule('#46536a');
        if (!p) {
            line('NO ITEM SELECTED', 'blue');
            line('MOVE THE CURSOR OVER AN ITEM TO INSPECT IT.');
            line('Z PICK UP / PLACE');
            line('Q / E CHANGE CONTAINER');
            line('S SORT ITEMS');
            return;
        }
        const details = gridItemLines(game, p);
        const name = details[0]?.text ?? gridItemName(game, p);
        line(name, details[0]?.color ?? 'yellow');
        line(`ITEM TYPE  ${p.id.split(':')[0]}`, 'blue');
        line(`FOOTPRINT  ${p.w} X ${p.h}  (${p.w * p.h} SQ)`);
        for (const detail of details.slice(1)) {
            if (!line(detail.text, detail.color)) return;
        }
        rule('#46536a');
        line(this.held === index ? 'ITEM IN HAND' : 'ITEM READY', this.held === index ? 'yellow' : 'statIncrease');
        line('Z MOVE   W EQUIP GEAR');
        line('Q/E SWITCH BAG   S SORT');
    }

    /** Draw a thin separator in the item-inspection panel. */
    private ctxLine(x: number, y: number, width: number, color: string) {
        const ctx = this.game.ctx;
        ctx.strokeStyle = color;
        ctx.lineWidth = Math.max(1, this.game.scale);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + width, y);
        ctx.stroke();
    }
}
