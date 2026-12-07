/**
 * Paints the menu stack as an 8-bit MMO interface: a unit frame, a MAIN MENU sidebar (the root
 * menu), the open window (the current submenu) with its title bar, close button and a tab for
 * each level of the path, a details window, and an action bar of control hints.
 *
 * The view only draws; ExtMenu owns the state. paint() returns the clickable regions it drew.
 */
import type { DwGame } from '../DwGame';
import type { MenuItem } from '../ExtMenu';
import { drawAvatar } from '../paperDoll';
import { getJob, getRace } from '../systems/jobs';
import { IconId, drawIcon, iconFor } from './pixelIcons';
import {
    Box, WOW, closeButtonBox, contains, drawButton, drawCheckbox, drawCloseButton, drawDivider, drawPanel, drawRowHighlight, drawSegBar,
    drawSlot, drawTab, drawTitleBar, listRows, tabBoxes, titleStrip, wowMenuLayout,
} from './wowTheme';
import { clip, drawUiText, parseToggle, plainLabel, uiCellH, uiCellW, uiPx, uiWidth, wrapText } from './uiText';

export interface ViewList {
    title: string;
    icon?: IconId;
    subtitle?: string;
    items: MenuItem[];
    selected: number;
    /** First visible row; the view scrolls it to keep the selection in view. */
    scroll: { top: number };
}

export interface DetailLine {
    text: string;
    color?: string;
}

export interface MenuView {
    /** Titles from the root to the open menu. */
    path: string[];
    sidebar: ViewList;
    /** The open submenu, when deeper than the root. */
    main?: ViewList;
    /** What the highlighted entry is. */
    details: { heading: string; color?: string; lines: DetailLine[] };
    hint: string;
    /** Canvas point under the mouse, for hover highlights. */
    pointer?: { x: number; y: number };
}

export type MenuHit =
    | { kind: 'row'; index: number; box: Box }
    | { kind: 'side'; index: number; box: Box }
    | { kind: 'close'; box: Box }
    | { kind: 'tab'; depth: number; box: Box }
    | { kind: 'back'; box: Box }
    | { kind: 'select'; box: Box };

/** Menu label colours mapped to the interface font's variants. */
export const uiColor = (color?: string): string | undefined => {
    switch (color) {
        case undefined:
        case 'white':
            return undefined;
        case 'yellow':
        case 'gold':
        case 'r8':
            return 'uiGold';
        case 'red':
            return 'statDecrease';
        case 'green':
            return 'statIncrease';
        case 'gray':
        case 'grey':
            return 'uiDim';
        default:
            return color;
    }
};

const scrollTop = (top: number, selected: number, rows: number, count: number): number => {
    let t = Math.min(top, Math.max(0, count - rows));
    if (selected < t) {
        t = selected;
    } else if (selected >= t + rows) {
        t = selected - rows + 1;
    }
    return Math.max(0, t);
};

export class WowMenuView {

    private hits: MenuHit[] = [];

    constructor(private readonly game: DwGame) {}

    private get px(): number {
        return this.game.scale;
    }

    /** Row height of the lists: an icon slot and a line of text. */
    rowH(): number {
        return Math.max(uiCellH(this.game), 14 * uiPx(this.game)) + 2 * this.px;
    }

    private titleH(): number {
        return uiCellH(this.game) + 6 * this.px;
    }

    paint(ctx: CanvasRenderingContext2D, view: MenuView): MenuHit[] {
        const g = this.game;
        this.hits = [];
        const L = wowMenuLayout(g.getWidth(), g.getHeight(), this.px);
        ctx.save();
        ctx.fillStyle = WOW.dim;
        ctx.fillRect(0, 0, g.getWidth(), g.getHeight());
        this.unitFrame(ctx, L.unit);
        this.listWindow(ctx, L.sidebar, { ...view.sidebar, title: 'MAIN MENU', icon: 'person' }, !view.main, 'side', view);
        if (view.main) {
            this.listWindow(ctx, L.main, view.main, true, 'row', view);
            this.tabs(ctx, L.main, view.path);
            this.detailsWindow(ctx, L.details, view.details);
        } else {
            this.detailsWindow(ctx, L.main, view.details, view.sidebar.items[view.sidebar.selected]);
            this.characterSheet(ctx, L.details);
        }
        this.actionBar(ctx, L.actionBar, view);
        ctx.restore();
        return this.hits;
    }

    // ------------------------------------------------------------------------------ windows

    private window(ctx: CanvasRenderingContext2D, b: Box, title: string, icon: IconId | undefined, closable: boolean, hover?: { x: number; y: number }): Box {
        const px = this.px;
        drawPanel(ctx, b, px);
        const bar = titleStrip(b, px, this.titleH());
        drawTitleBar(ctx, bar, px);
        let x = bar.x + 3 * px;
        const ip = uiPx(this.game);
        if (icon) {
            drawIcon(ctx, icon, x, bar.y + (bar.h - 12 * ip) / 2, ip);
            x += 12 * ip + 3 * px;
        }
        const close = closeButtonBox(bar, px);
        const cols = Math.floor((close.x - x - 2 * px) / uiCellW(this.game));
        drawUiText(this.game, ctx, clip(title, cols), x, bar.y + (bar.h - uiCellH(this.game)) / 2, 'uiGold');
        if (closable) {
            drawCloseButton(ctx, close, px, !!hover && contains(close, hover.x, hover.y));
            this.hits.push({ kind: 'close', box: close });
        }
        // the body under the title bar
        return { x: b.x + 6 * px, y: bar.y + bar.h + 4 * px, w: b.w - 12 * px, h: b.y + b.h - (bar.y + bar.h) - 10 * px };
    }

    private listWindow(ctx: CanvasRenderingContext2D, b: Box, list: ViewList, active: boolean, kind: 'row' | 'side', view: MenuView) {
        const g = this.game;
        const px = this.px;
        let body = this.window(ctx, b, list.title, list.icon, kind === 'row' || !view.main, view.pointer);
        if (list.subtitle) {
            drawUiText(g, ctx, clip(list.subtitle, Math.floor(body.w / uiCellW(g))), body.x + 2 * px, body.y, 'uiDim');
            body = { ...body, y: body.y + uiCellH(g) + 3 * px, h: body.h - uiCellH(g) - 3 * px };
        }
        if (kind === 'row') {
            body = { ...body, h: body.h - this.tabH() - 3 * px }; // room for the path tabs
        }
        const rowH = this.rowH();
        const visible = Math.max(1, Math.floor(body.h / rowH));
        list.scroll.top = scrollTop(list.scroll.top, Math.max(0, list.selected), visible, list.items.length);
        const ip = uiPx(g);
        const cw = uiCellW(g);
        for (const { index, box } of listRows(body, rowH, list.items.length, list.scroll.top)) {
            const item = list.items[index];
            const row = { ...box, h: rowH - px };
            const hovered = !!view.pointer && contains(row, view.pointer.x, view.pointer.y);
            if (index === list.selected) {
                if (active) {
                    drawRowHighlight(ctx, row, px);
                } else {
                    ctx.fillStyle = WOW.navyRow;
                    ctx.fillRect(row.x, row.y, row.w, row.h);
                    ctx.fillStyle = WOW.gold;
                    ctx.fillRect(row.x, row.y, 2 * px, row.h);
                }
            } else if (hovered) {
                ctx.fillStyle = 'rgba(127, 168, 255, 0.18)';
                ctx.fillRect(row.x, row.y, row.w, row.h);
            }
            const plain = plainLabel(item.label);
            const icon = item.icon ?? iconFor(plain.text);
            const slot = { x: row.x + px, y: row.y + (row.h - 14 * ip) / 2, w: 14 * ip, h: 14 * ip };
            drawSlot(ctx, slot, ip, index === list.selected && active);
            drawIcon(ctx, icon, slot.x + ip, slot.y + ip, ip);
            const textX = slot.x + slot.w + 3 * px;
            const textY = row.y + (row.h - uiCellH(g)) / 2;
            const color = uiColor(item.color ?? plain.color);
            const toggle = item.checked !== undefined ? { text: plain.text, on: item.checked } : parseToggle(plain.text);
            const right = row.x + row.w - 3 * px;
            if (toggle) {
                const size = uiCellH(g);
                drawCheckbox(ctx, right - size, row.y + (row.h - size) / 2, size, ip, toggle.on);
                drawUiText(g, ctx, clip(toggle.text, Math.floor((right - size - textX - 2 * px) / cw)), textX, textY, color);
            } else if (item.value) {
                const vw = uiWidth(g, item.value);
                drawUiText(g, ctx, item.value, right - vw, textY, 'uiGold');
                drawUiText(g, ctx, clip(plain.text, Math.floor((right - vw - textX - 2 * px) / cw)), textX, textY, color);
            } else {
                drawUiText(g, ctx, clip(plain.text, Math.floor((right - textX) / cw)), textX, textY, color);
            }
            this.hits.push({ kind, index, box: row });
        }
        // scroll marks
        if (list.scroll.top > 0) {
            this.scrollMark(ctx, body.x + body.w - 6 * px, body.y - 3 * px, true);
        }
        if (list.scroll.top + visible < list.items.length) {
            this.scrollMark(ctx, body.x + body.w - 6 * px, body.y + visible * rowH - 2 * px, false);
        }
    }

    private scrollMark(ctx: CanvasRenderingContext2D, x: number, y: number, up: boolean) {
        const px = this.px;
        ctx.fillStyle = WOW.goldLight;
        for (let i = 0; i < 3; i++) {
            const w = (up ? i : 2 - i) * 2 + 1;
            ctx.fillRect(x + (5 - w) * px / 2, y + i * px, w * px, px);
        }
    }

    private tabH(): number {
        return uiCellH(this.game) + 6 * this.px;
    }

    /** A tab for each level of the path; the open one is lit, the others go back to that level. */
    private tabs(ctx: CanvasRenderingContext2D, b: Box, path: string[]) {
        const g = this.game;
        const px = this.px;
        const h = this.tabH();
        const area = { x: b.x + 6 * px, y: b.y + b.h - h - 6 * px, w: b.w - 12 * px, h };
        // the root is the MAIN MENU sidebar, so the tabs start one level down
        const levels = path.map((t, depth) => ({ depth, label: clip(t, depth === path.length - 1 ? 14 : 9) })).slice(1);
        const boxes = tabBoxes(area, levels.map((l) => uiWidth(g, l.label) + 8 * px), 2 * px);
        levels.forEach(({ depth, label }, i) => {
            const box = boxes[i];
            if (box.w <= 0) {
                return;
            }
            const active = depth === path.length - 1;
            drawTab(ctx, box, px, active);
            const cols = Math.floor((box.w - 8 * px) / uiCellW(g));
            drawUiText(g, ctx, clip(label, cols), box.x + 4 * px, box.y + (box.h - uiCellH(g)) / 2, active ? 'uiGold' : 'uiDim');
            if (!active) {
                this.hits.push({ kind: 'tab', depth, box });
            }
        });
    }

    private detailsWindow(ctx: CanvasRenderingContext2D, b: Box, details: MenuView['details'], previewOf?: MenuItem) {
        const g = this.game;
        const px = this.px;
        const icon = previewOf ? previewOf.icon ?? iconFor(plainLabel(previewOf.label).text) : 'scroll';
        const body = this.window(ctx, b, previewOf ? plainLabel(previewOf.label).text : 'DETAILS', icon, false);
        const cw = uiCellW(g);
        const lh = uiCellH(g) + 3 * px;
        let y = body.y;
        let x = body.x + 2 * px;
        if (previewOf) {
            // a big icon in a slot, the way a spellbook shows the chosen spell
            const big = 3 * uiPx(g);
            const slot = { x, y, w: 14 * big, h: 14 * big };
            drawSlot(ctx, slot, uiPx(g), true);
            drawIcon(ctx, icon, slot.x + big, slot.y + big, big);
            const tx = slot.x + slot.w + 4 * px;
            const cols = Math.floor((body.x + body.w - tx) / cw);
            let ty = y + 2 * px;
            for (const line of wrapText(details.heading, cols).slice(0, 2)) {
                drawUiText(g, ctx, line, tx, ty, uiColor(details.color) ?? 'uiGold');
                ty += lh;
            }
            drawUiText(g, ctx, 'PRESS SELECT TO OPEN', tx, ty, 'uiDim');
            y += slot.h + 5 * px;
            drawDivider(ctx, body.x, y, body.w, px);
            y += 4 * px;
        } else {
            for (const line of wrapText(details.heading, Math.floor((body.w - 4 * px) / cw))) {
                drawUiText(g, ctx, line, x, y, uiColor(details.color) ?? 'uiGold');
                y += lh;
            }
            drawDivider(ctx, body.x, y + px, body.w, px);
            y += 5 * px;
        }
        x = body.x + 2 * px;
        const cols = Math.floor((body.w - 4 * px) / cw);
        for (const d of details.lines) {
            for (const line of wrapText(d.text, cols)) {
                if (y + lh > body.y + body.h) {
                    return;
                }
                drawUiText(g, ctx, line, x, y, uiColor(d.color));
                y += lh;
            }
        }
    }

    // ------------------------------------------------------------------------------ hero panels

    private unitFrame(ctx: CanvasRenderingContext2D, b: Box) {
        const g = this.game;
        const px = this.px;
        drawPanel(ctx, b, px);
        const hero = g.hero as Partial<typeof g.hero> | undefined;
        const portrait = { x: b.x + 5 * px, y: b.y + 5 * px, w: b.h - 10 * px, h: b.h - 10 * px };
        drawSlot(ctx, portrait, px, true);
        try {
            drawAvatar(g, ctx, portrait.x + 2 * px, portrait.y + px, portrait.w - 4 * px, performance.now());
        } catch {
            drawIcon(ctx, 'person', portrait.x + 3 * px, portrait.y + 3 * px, (portrait.w - 6 * px) / 12);
        }
        const x = portrait.x + portrait.w + 4 * px;
        const w = b.x + b.w - x - 6 * px;
        const lh = uiCellH(g);
        // the level in a gold badge on the portrait's corner, like a unit frame
        const level = String(hero?.level ?? 1);
        const badge = { x: portrait.x - 2 * px, y: portrait.y + portrait.h - lh - 2 * px, w: uiWidth(g, level) + 6 * px, h: lh + 4 * px };
        ctx.fillStyle = WOW.goldLight;
        ctx.fillRect(badge.x, badge.y, badge.w, badge.h);
        ctx.fillStyle = WOW.shadow;
        ctx.fillRect(badge.x + px, badge.y + px, badge.w - 2 * px, badge.h - 2 * px);
        drawUiText(g, ctx, level, badge.x + 3 * px, badge.y + 2 * px, 'uiGold');
        drawUiText(g, ctx, clip((hero?.name ?? 'HERO').toUpperCase(), Math.floor(w / uiCellW(g))), x, b.y + 6 * px, 'uiGold');
        const barH = 4 * px;
        const bars: [number, number, string, string][] = [
            [ hero?.hp ?? 0, hero?.maxHp ?? 1, '#d82800', '#ff7860' ],
            [ hero?.mp ?? 0, hero?.maxMp ?? 1, '#0058f8', '#3cbcfc' ],
        ];
        bars.forEach(([ v, max, c, l ], i) => {
            const y = b.y + 7 * px + lh + i * (barH + 4 * px);
            drawSegBar(ctx, { x: x + px, y, w: w - 2 * px, h: barH }, px, max > 0 ? v / max : 0, c, l);
        });
    }

    private characterSheet(ctx: CanvasRenderingContext2D, b: Box) {
        const g = this.game;
        const px = this.px;
        const body = this.window(ctx, b, 'CHARACTER', 'person', false);
        const hero = g.hero as Partial<typeof g.hero> | undefined;
        const ext = (g as Partial<DwGame>).ext;
        const save = ext?.save;
        const lh = uiCellH(g) + 3 * px;
        const cw = uiCellW(g);
        const cols = Math.floor(body.w / cw);
        let y = body.y;
        const head = (text: string, color = 'uiGold') => {
            drawUiText(g, ctx, clip(text, cols), body.x + 2 * px, y, color);
            y += lh;
        };
        head((hero?.name ?? 'HERO').toUpperCase());
        if (save) {
            head(`LEVEL ${hero?.level ?? 1} ${getRace(save.race).name} ${getJob(save.job).name}`.toUpperCase(), 'blue');
        }
        drawDivider(ctx, body.x, y, body.w, px);
        y += 4 * px;
        const stat = (name: string, value: string | number, color?: string) => {
            if (y + lh > body.y + body.h) {
                return;
            }
            const v = String(value);
            drawUiText(g, ctx, name, body.x + 2 * px, y, 'uiGold');
            drawUiText(g, ctx, v, body.x + body.w - 2 * px - uiWidth(g, v), y, color);
            y += lh;
        };
        stat('HEALTH', `${hero?.hp ?? 0}/${hero?.maxHp ?? 0}`, 'statDecrease');
        stat('MANA', `${hero?.mp ?? 0}/${hero?.maxMp ?? 0}`, 'blue');
        stat('STRENGTH', hero?.strength ?? 0);
        stat('AGILITY', hero?.agility ?? 0);
        if (typeof hero?.getDefense === 'function') {
            try {
                stat('DEFENSE', hero.getDefense());
            } catch {
                // stats not ready yet
            }
        }
        stat('GOLD', (g.party as Partial<typeof g.party> | undefined)?.gold?.toLocaleString() ?? 0, 'uiGold');
        if (save) {
            stat('WORLD TIER', save.worldTier);
        }
    }

    private actionBar(ctx: CanvasRenderingContext2D, b: Box, view: MenuView) {
        const g = this.game;
        const px = this.px;
        drawPanel(ctx, b, px, { rivets: true });
        const parts = view.hint.split(/\s{2,}/).filter(Boolean);
        let x = b.x + 7 * px;
        const h = b.h - 12 * px;
        parts.forEach((part, i) => {
            const w = uiWidth(g, part) + 10 * px;
            const box = { x, y: b.y + 6 * px, w, h };
            const hot = !!view.pointer && contains(box, view.pointer.x, view.pointer.y);
            drawButton(ctx, box, px, hot);
            drawUiText(g, ctx, part, x + 5 * px, box.y + (h - uiCellH(g)) / 2, i === 0 ? 'uiGold' : undefined);
            if (i === 0) {
                this.hits.push({ kind: 'select', box });
            } else if (i === 1) {
                this.hits.push({ kind: 'back', box });
            }
            x += w + 3 * px;
        });
        const gold = (g.party as Partial<typeof g.party> | undefined)?.gold;
        if (gold !== undefined) {
            const text = `${gold.toLocaleString()} G`;
            const ip = uiPx(g);
            const tx = b.x + b.w - 8 * px - uiWidth(g, text);
            drawUiText(g, ctx, text, tx, b.y + (b.h - uiCellH(g)) / 2, 'uiGold');
            drawIcon(ctx, 'coin', tx - 14 * ip, b.y + (b.h - 12 * ip) / 2, ip);
        }
    }
}
