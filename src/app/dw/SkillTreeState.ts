import { BaseState } from './BaseState';
import { DwGame } from './DwGame';
import { drawClassicFrame } from './Bubble';
import { InfoBubble } from './InfoBubble';
import { playSfx } from './AudioDirector';
import {
    PartRef, RowDef, SkillNode, TabDef, TreeContext, abilityText, classTree, freePoints, getNode, learnBlock, learnNode, modsText, partLearned, rowBlock,
    rowParts, skillPoints, spentInTab, spentPoints, treeAbility,
} from './aelmoor/skillTree';

const MUTED = '#929da5';
const LOCKED = '#444';
const GOLD = '#f8d878';
/** Font colours (drawString takes a font variant, not a CSS colour). */
const TEXT_GOLD = 'r8';
const TEXT_GREY = 'r1';
const KEY_Q = 81;
const TRIANGLE = '#f8d878';
const KEY_E = 69;

type Shape = 'square' | 'circle' | 'diamond' | 'big';

interface Spot {
    ref: PartRef;
    x: number;
    y: number;
    /** Width and height. */
    size: number;
    shape: Shape;
}

/**
 * The class skill tree screen, laid out like an ARPG's. Tabs across the top for the class's
 * three main categories and its SUBCLASS category; in each, a trunk down the left with a hub
 * for every sub-category (BASIC, CORE, MASTERY, or each subclass), and its skills branching to
 * the right. An active skill box leads to its enhancement and then forks into its two upgrades;
 * passives are circles; ultimates are the large double boxes. The selection's details are on
 * the right. Points are the hero's talent points; respec is in the TALENTS menu.
 */
export class SkillTreeState extends BaseState {

    private tab = 0;
    private row = 0;
    private scroll = 0;
    private col = 0;
    private message = '';
    private messageTime = 0;
    private time = 0;

    constructor(game: DwGame, private readonly returnTo: BaseState) {
        super(game);
    }

    private get ctx(): TreeContext {
        const game = this.game;
        const job = game.ext.save.job;
        return { tree: classTree(job), ranks: game.heroSystems.state.talents, level: game.hero.level, subclass: game.ext.save.subclasses[job] };
    }

    private get tabDef(): TabDef {
        const tabs = this.ctx.tree.tabs;
        return tabs[Math.min(this.tab, tabs.length - 1)];
    }

    private get rowDef(): RowDef {
        const rows = this.tabDef.rows;
        return rows[Math.min(this.row, rows.length - 1)];
    }

    private get selected(): PartRef {
        const parts = rowParts(this.ctx.tree, this.rowDef.id);
        return parts[Math.min(this.col, parts.length - 1)];
    }

    private say(text: string) {
        this.message = text;
        this.messageTime = 2500;
    }

    private switchTab(by: number) {
        const count = this.ctx.tree.tabs.length;
        this.tab = (this.tab + by + count) % count;
        this.row = Math.min(this.row, this.tabDef.rows.length - 1);
        this.col = 0;
        this.game.audio.playSound('menu');
    }

    override update(delta: number) {
        this.handleDefaultKeys();
        this.time += delta;
        this.messageTime = Math.max(0, this.messageTime - delta);
        const game = this.game;
        const im = game.inputManager;
        const rows = this.tabDef.rows.length;
        const rowLength = () => rowParts(this.ctx.tree, this.rowDef.id).length;
        if (im.isKeyDown(KEY_Q, true)) {
            this.switchTab(-1);
        } else if (im.isKeyDown(KEY_E, true)) {
            this.switchTab(1);
        } else if (im.up(true)) {
            this.row = (this.row + rows - 1) % rows;
            this.col = Math.min(this.col, rowLength() - 1);
        } else if (im.down(true)) {
            this.row = (this.row + 1) % rows;
            this.col = Math.min(this.col, rowLength() - 1);
        } else if (im.left(true)) {
            this.col = (this.col + rowLength() - 1) % rowLength();
        } else if (im.right(true)) {
            this.col = (this.col + 1) % rowLength();
        } else if (game.actionKeyPressed() || im.enter(true)) {
            const ref = this.selected;
            const res = learnNode(this.ctx, ref.id, ref.part);
            if (res.ok) {
                playSfx(game, 'buff');
                game.audio.playSound('confirmation');
            } else {
                game.audio.playSound('bump');
            }
            this.say(res.message);
        } else if (game.cancelKeyPressed()) {
            game.audio.playSound('menu');
            game.setState(this.returnTo);
        }
    }

    /** Where each part of a row is drawn. */
    private layoutRow(rowId: string, startX: number, cy: number): Spot[] {
        const sc = this.game.scale;
        const box = 18 * sc;
        const gap = 8 * sc;
        const spots: Spot[] = [];
        let x = startX;
        for (const n of this.ctx.tree.nodes.filter((node) => node.row === rowId)) {
            const big = n.kind === 'ultimate';
            const size = big ? box + 6 * sc : n.kind === 'passive' ? box - 2 * sc : box;
            spots.push({ ref: { id: n.id, part: 'rank' }, x, y: cy - size / 2, size, shape: big ? 'big' : n.kind === 'passive' ? 'circle' : 'square' });
            x += size;
            if (n.enhancement) {
                const e = 9 * sc;
                const u = 8 * sc;
                const ex = x + gap;
                spots.push({ ref: { id: n.id, part: 'e' }, x: ex, y: cy - e / 2, size: e, shape: 'diamond' });
                const ux = ex + e + gap;
                spots.push({ ref: { id: n.id, part: 'a' }, x: ux, y: cy - 7 * sc - u / 2, size: u, shape: 'diamond' });
                spots.push({ ref: { id: n.id, part: 'b' }, x: ux, y: cy + 7 * sc - u / 2, size: u, shape: 'diamond' });
                x = ux + u;
            }
            x += 3 * gap;
        }
        return spots;
    }

    /** A small arrow pointing up (-1) or down (1), its tip at x, y. */
    private triangle(ctx: CanvasRenderingContext2D, x: number, y: number, dir: 1 | -1) {
        const sc = this.game.scale;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - 4 * sc, y - dir * 4 * sc);
        ctx.lineTo(x + 4 * sc, y - dir * 4 * sc);
        ctx.closePath();
        ctx.fill();
    }

    private line(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, lit: boolean) {
        ctx.strokeStyle = lit ? '#fff' : '#555';
        ctx.lineWidth = this.game.scale;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
    }

    private shapePath(ctx: CanvasRenderingContext2D, shape: Shape, x: number, y: number, size: number) {
        ctx.beginPath();
        if (shape === 'circle') {
            ctx.arc(x + size / 2, y + size / 2, size / 2, 0, Math.PI * 2);
        } else if (shape === 'diamond') {
            ctx.moveTo(x + size / 2, y);
            ctx.lineTo(x + size, y + size / 2);
            ctx.lineTo(x + size / 2, y + size);
            ctx.lineTo(x, y + size / 2);
            ctx.closePath();
        } else {
            ctx.rect(x, y, size, size);
        }
    }

    private drawSpot(ctx: CanvasRenderingContext2D, spot: Spot, open: boolean, selected: boolean) {
        const game = this.game;
        const sc = game.scale;
        const tc = this.ctx;
        const node = getNode(tc.tree, spot.ref.id)!;
        const learned = partLearned(tc.ranks, spot.ref);
        const ult = node.kind === 'ultimate';
        const { x, y, size, shape } = spot;
        this.shapePath(ctx, shape, x, y, size);
        ctx.fillStyle = learned ? ult ? '#3a3212' : '#2a2a2a' : '#000';
        ctx.fill();
        const canLearn = open && !learnBlock(tc, spot.ref.id, spot.ref.part);
        ctx.strokeStyle = !open ? LOCKED : learned ? ult ? GOLD : '#fff' : canLearn ? MUTED : '#666';
        ctx.lineWidth = learned ? 2 * sc : sc;
        this.shapePath(ctx, shape, x + sc / 2, y + sc / 2, size - sc);
        ctx.stroke();
        if (shape === 'big') {
            ctx.lineWidth = sc;
            ctx.strokeRect(x + 4 * sc, y + 4 * sc, size - 8 * sc, size - 8 * sc);
        }
        if (spot.ref.part === 'rank') {
            const letter = node.name[0];
            game.drawString(letter, x + (size - game.stringWidth(letter)) / 2, y + (size - game.stringHeight()) / 2,
                open ? learned ? undefined : 'blue' : 'r1');
            this.drawPips(ctx, node, x, y + size + 2 * sc, size, open);
        } else if (learned) {
            ctx.fillStyle = '#fff';
            ctx.fillRect(x + size / 2 - sc, y + size / 2 - sc, 2 * sc, 2 * sc);
        }
        if (selected && Math.floor(this.time / 400) % 2 === 0) {
            const p = 3 * sc;
            ctx.strokeStyle = GOLD;
            ctx.lineWidth = sc;
            ctx.strokeRect(x - p, y - p, size + 2 * p, size + 2 * p);
        }
    }

    /** One small square per rank under a node, lit for each learned rank. */
    private drawPips(ctx: CanvasRenderingContext2D, node: SkillNode, x: number, y: number, width: number, open: boolean) {
        const sc = this.game.scale;
        const pip = 2 * sc;
        const gap = sc;
        const total = node.maxRank * pip + (node.maxRank - 1) * gap;
        const rank = this.ctx.ranks[node.id] ?? 0;
        let px = x + (width - total) / 2;
        for (let i = 0; i < node.maxRank; i++) {
            ctx.fillStyle = i < rank ? '#fff' : open ? '#555' : '#2a2a2a';
            ctx.fillRect(px, y, pip, pip);
            px += pip + gap;
        }
    }

    /** The category tabs along the top of the tree panel. Returns their height. */
    private drawTabs(ctx: CanvasRenderingContext2D, x: number, y: number, w: number): number {
        const game = this.game;
        const sc = game.scale;
        const lh = game.stringHeight();
        const tc = this.ctx;
        const tabs = tc.tree.tabs;
        const tabH = lh * 2 + 10 * sc;
        const tabW = (w - (tabs.length - 1) * 2 * sc) / tabs.length;
        tabs.forEach((tab, i) => {
            const tx = x + i * (tabW + 2 * sc);
            const active = i === this.tab;
            ctx.fillStyle = active ? '#1c1c1c' : '#000';
            ctx.fillRect(tx, y, tabW, tabH);
            ctx.strokeStyle = active ? '#fff' : '#555';
            ctx.lineWidth = active ? 2 * sc : sc;
            ctx.strokeRect(tx + sc / 2, y + sc / 2, tabW - sc, tabH - sc);
            const max = Math.floor((tabW - 6 * sc) / game.stringWidth('M'));
            const name = (tab.id === 'sub' ? 'SUB' : tab.style.substring(0, 3)).substring(0, max);
            game.drawString(name, tx + (tabW - game.stringWidth(name)) / 2, y + 4 * sc, active ? TEXT_GOLD : undefined);
            const pts = `${spentInTab(tc.tree, tc.ranks, tab.id)}`.substring(0, max);
            game.drawString(pts, tx + (tabW - game.stringWidth(pts)) / 2, y + 6 * sc + lh, TEXT_GREY);
        });
        return tabH;
    }

    private drawTree(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
        const game = this.game;
        const sc = game.scale;
        const lh = game.stringHeight();
        const tc = this.ctx;
        drawClassicFrame(ctx, x, y, w, h, sc);
        const pad = 8 * sc;
        const tabH = this.drawTabs(ctx, x + pad, y + pad, w - 2 * pad);
        // the whole name of the category shown
        const tab = this.tabDef;
        const heading = tab.id === 'sub' ? 'SUBCLASS SKILLS' : `${tab.name} (${tab.style})`;
        game.drawString(heading, x + (w - game.stringWidth(heading)) / 2, y + pad + tabH + 6 * sc, TEXT_GOLD);
        const top = y + pad + tabH + lh + 14 * sc;
        // only as many rows as fit are shown, scrolled to keep the selected one in view
        const allRows = this.tabDef.rows;
        const visible = Math.max(1, Math.min(allRows.length, Math.floor((y + h - pad - top) / (lh + 32 * sc))));
        if (this.row < this.scroll) {
            this.scroll = this.row;
        } else if (this.row >= this.scroll + visible) {
            this.scroll = this.row - visible + 1;
        }
        this.scroll = Math.max(0, Math.min(this.scroll, allRows.length - visible));
        const first = this.scroll;
        const rows = allRows.slice(first, first + visible);
        const rowH = (y + h - pad - top) / visible;
        const hubX = x + pad + 6 * sc;
        const hub = 10 * sc;
        const startX = hubX + hub + 16 * sc;
        const centre = (i: number) => top + i * rowH + lh + 4 * sc + (rowH - lh - 4 * sc) / 2;
        const open = (row: RowDef) => !rowBlock(tc, row.id);
        const subTab = this.tabDef.id === 'sub';

        // the trunk, lit up to the last open sub-category (the two subclass rows are a choice, so never lit between)
        for (let i = 0; i < rows.length - 1; i++) {
            this.line(ctx, hubX + hub / 2, centre(i), hubX + hub / 2, centre(i + 1), !subTab && open(rows[i + 1]));
        }
        const sel = this.selected;
        // arrows when there are rows above or below
        ctx.fillStyle = TRIANGLE;
        if (first > 0) {
            this.triangle(ctx, x + w - pad - 4 * sc, top - 2 * sc, -1);
        }
        if (first + visible < allRows.length) {
            this.triangle(ctx, x + w - pad - 4 * sc, y + h - pad, 1);
        }
        rows.forEach((row, i) => {
            const index = first + i;
            const cy = centre(i);
            const isOpen = open(row);
            const rowTop = top + i * rowH;
            const levelGate = row.level && tc.level < row.level ? `  LV ${row.level}` : '';
            const label = row.subclass ? `${row.name}${isOpen ? '  (CHOSEN)' : ''}`
                : isOpen ? row.name : levelGate ? `${row.name}${levelGate}` : `${row.name}  ${spentInTab(tc.tree, tc.ranks, this.tabDef.id)}/${row.unlock} PTS`;
            game.drawString(label, startX, rowTop, index === this.row ? TEXT_GOLD : isOpen ? 'blue' : TEXT_GREY);
            const spots = this.layoutRow(row.id, startX, cy);
            const rank = spots.filter((s) => s.ref.part === 'rank');
            const last = rank[rank.length - 1];
            this.line(ctx, hubX + hub, cy, last.x, cy, isOpen && rank.some((s) => partLearned(tc.ranks, s.ref)));
            for (const s of spots) {
                if (s.ref.part === 'rank') {
                    continue;
                }
                const from = spots.find((o) => o.ref.id === s.ref.id && o.ref.part === (s.ref.part === 'e' ? 'rank' : 'e'))!;
                this.line(ctx, from.x + from.size / 2, from.y + from.size / 2, s.x + s.size / 2, s.y + s.size / 2, partLearned(tc.ranks, s.ref));
            }
            this.shapePath(ctx, 'diamond', hubX, cy - hub / 2, hub);
            ctx.fillStyle = isOpen ? '#fff' : '#000';
            ctx.fill();
            ctx.strokeStyle = isOpen ? '#fff' : LOCKED;
            ctx.lineWidth = sc;
            ctx.stroke();
            for (const s of spots) {
                this.drawSpot(ctx, s, isOpen, index === this.row && s.ref.id === sel.id && s.ref.part === sel.part);
            }
        });
    }

    private drawDetails(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
        const game = this.game;
        const sc = game.scale;
        const lh = game.stringHeight();
        const tc = this.ctx;
        drawClassicFrame(ctx, x, y, w, h, sc);
        const cols = Math.max(8, Math.floor((w - 16 * sc) / game.stringWidth('M')));
        const ref = this.selected;
        const block = learnBlock(tc, ref.id, ref.part);
        const done = ref.part !== 'rank' && partLearned(tc.ranks, ref);
        const verdict = InfoBubble.wrap(done ? 'LEARNED' : block ? block.toUpperCase() : 'Z: SPEND A POINT', cols).slice(0, 3);
        const bottom = y + h - 6 * sc - verdict.length * (lh + 3 * sc) - 4 * sc;
        let cy = y + 7 * sc;
        const put = (text: string, color?: string) => {
            for (const part of InfoBubble.wrap(text, cols)) {
                if (cy + lh > bottom) {
                    return;
                }
                game.drawString(part, x + 8 * sc, cy, color);
                cy += lh + 3 * sc;
            }
        };
        const gap = () => {
            cy += 2 * sc;
        };
        const node = getNode(tc.tree, ref.id)!;
        const rank = tc.ranks[node.id] ?? 0;
        const kind = { skill: 'ACTIVE', passive: 'PASSIVE', ultimate: 'ULTIMATE (ONE ONLY)' }[node.kind];
        put(`${this.tabDef.name} > ${this.rowDef.name}`, 'blue');
        put(node.name, node.kind === 'ultimate' ? TEXT_GOLD : undefined);
        put(`${kind}  RANK ${rank}/${node.maxRank}`, TEXT_GREY);
        if (node.kind !== 'passive') {
            // what it does in battle now, or at rank 1 if not learned yet
            const preview = treeAbility(node, rank ? tc.ranks : { ...tc.ranks, [node.id]: 1 });
            if (preview) {
                put(`${rank ? 'IN BATTLE' : 'AT RANK 1'}: ${abilityText(preview)}`, 'statIncrease');
            }
        }
        gap();
        put(ref.part === 'rank' ? '> PER RANK' : 'PER RANK', 'blue');
        put(modsText(node.perRank));
        if (rank) {
            put(`NOW ${modsText(node.perRank, rank)}`, 'statIncrease');
        }
        if (node.enhancement && node.upgrades) {
            gap();
            const has = (p: string) => !!tc.ranks[`${node.id}:${p}`];
            put(`${ref.part === 'e' ? '> ' : ''}${has('e') ? '* ' : ''}${node.enhancement.name}`, 'blue');
            put(modsText(node.enhancement.mods));
            gap();
            put('UPGRADES (PICK ONE)', TEXT_GREY);
            node.upgrades.forEach((upgrade, i) => {
                const p = i ? 'b' : 'a';
                put(`${ref.part === p ? '> ' : ''}${has(p) ? '* ' : ''}${upgrade.name}`, 'blue');
                put(modsText(upgrade.mods));
            });
        }
        let vy = bottom + 4 * sc;
        for (const line of verdict) {
            game.drawString(line, x + 8 * sc, vy, done || !block ? 'statIncrease' : 'statDecrease');
            vy += lh + 3 * sc;
        }
    }

    override render(ctx: CanvasRenderingContext2D) {
        const game = this.game;
        const sc = game.scale;
        const w = game.getWidth();
        const h = game.getHeight();
        const lh = game.stringHeight();
        const m = 4 * sc;
        const barH = lh + 10 * sc;
        const tc = this.ctx;
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, w, h);

        drawClassicFrame(ctx, m, m, w - 2 * m, barH, sc);
        const ty = m + (barH - lh) / 2;
        game.drawString(`${tc.tree.name} SKILL TREE`, m + 10 * sc, ty, 'blue');
        const free = freePoints(tc);
        const points = `${free} FREE  ${spentPoints(tc.tree, tc.ranks)}/${skillPoints(tc.level)} SPENT`;
        game.drawString(points, w - m - 10 * sc - game.stringWidth(points), ty, free > 0 ? 'statIncrease' : undefined);

        const top = m + barH + m;
        const bottom = h - m - barH - m;
        const treeW = Math.round((w - 3 * m) * 0.5);
        this.drawTree(ctx, m, top, treeW, bottom - top);
        this.drawDetails(ctx, 2 * m + treeW, top, w - 3 * m - treeW, bottom - top);

        drawClassicFrame(ctx, m, h - m - barH, w - 2 * m, barH, sc);
        const by = h - m - barH + (barH - lh) / 2;
        const text = this.messageTime > 0 ? this.message.toUpperCase() : 'Q/E CATEGORY  ARROWS MOVE  Z LEARN  X BACK';
        game.drawString(text.substring(0, Math.floor((w - 2 * m - 20 * sc) / game.stringWidth('M'))), m + 10 * sc, by,
            this.messageTime > 0 ? TEXT_GOLD : undefined);
    }
}
