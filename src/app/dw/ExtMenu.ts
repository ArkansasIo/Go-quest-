import { tr } from './aelmoor/interfaceKit';
import { playSfx } from './AudioDirector';
import { cueFor } from './aelmoor/soundtrack';
import { ChoiceBubble } from './ChoiceBubble';
import { DwGame } from './DwGame';
import { GuidePage, guideForMenu } from './aelmoor/gameGuide';
import { guidePageMenu } from './GuideMenus';
import { InfoBubble } from './InfoBubble';
import { controllers } from './engine/systems/input/Controllers';
import { padFamily } from './engine/systems/input/controllerMaps';
import type { IconId } from './ui/pixelIcons';
import { DetailLine, MenuHit, MenuView, ViewList, WowMenuView } from './ui/WowMenuView';
import { Box, WOW, closeButtonBox, contains, drawButton, drawCloseButton, drawPanel, drawTitleBar, titleStrip } from './ui/wowTheme';
import { clip, drawUiText, uiCellH, uiCellW, uiWidth, wrapText } from './ui/uiText';

/** Text shown after a menu action, optionally titled. */
export interface MenuInfo {
    title?: string;
    lines: string[];
}

/** What choosing an item does: open a submenu, show text, or close everything. */
export type MenuResult = MenuNodeFactory | MenuInfo | 'close' | undefined;

export interface MenuItem {
    label: string;
    /** Optional color for the label (e.g. 'blue' for item quality). */
    color?: string;
    run: () => MenuResult;
    /** The row's icon (by default one is picked from the label's words). */
    icon?: IconId;
    /** A value shown right-aligned in gold, e.g. a count or a price. */
    value?: string;
    /** Draws a checkbox for an on/off setting (labels like "MINIMAP: ON" get one automatically). */
    checked?: boolean;
}

export interface MenuNode {
    title: string;
    items: MenuItem[];
    /** Leave out the ? GUIDE entry (the guide's own menus). */
    noGuide?: boolean;
    /** The window's title-bar icon. */
    icon?: IconId;
    /** A dim line under the title bar. */
    subtitle?: string;
    /** Entries per page before a NEXT entry (default 9; the list scrolls within a page). */
    pageSize?: number;
}

/** Menus are rebuilt from their factory after each action so labels stay current. */
export type MenuNodeFactory = () => MenuNode;

const PAGE_SIZE = 9;

interface StackEntry {
    factory: MenuNodeFactory;
    page: number;
    selected: number;
    bubble?: ChoiceBubble<MenuItem>;
    /** The menu's title, for the path in the title bar. */
    title?: string;
    /** The guide page for this menu, if it has one. */
    guide?: GuidePage;
    /** Width of the list box, fitted to the longest label on the page. */
    listW?: number;
    /** The entries on the page being shown (with NEXT and ? GUIDE). */
    items: MenuItem[];
    icon?: IconId;
    subtitle?: string;
    scroll: { top: number };
}

/** A click on the canvas, in canvas pixels (the wheel and right button arrive as keys, see Controllers). */
interface PointerEventLite {
    kind: 'down';
    x: number;
    y: number;
}

/** Mouse input for the open menu: one set of listeners, read by whichever menu is open. */
const pointer = {
    installed: false,
    at: undefined as { x: number; y: number } | undefined,
    queue: [] as PointerEventLite[],
};

const installPointer = (game: DwGame) => {
    if (pointer.installed || typeof window === 'undefined') {
        return;
    }
    pointer.installed = true;
    const toCanvas = (e: MouseEvent): { x: number; y: number } | undefined => {
        const canvas = (game as Partial<DwGame>).canvas;
        if (!canvas || e.target !== canvas) {
            return undefined;
        }
        const r = canvas.getBoundingClientRect();
        if (!r.width || !r.height) {
            return undefined;
        }
        return { x: (e.clientX - r.left) * canvas.width / r.width, y: (e.clientY - r.top) * canvas.height / r.height };
    };
    window.addEventListener('pointermove', (e) => {
        pointer.at = toCanvas(e) ?? pointer.at;
    });
    window.addEventListener('pointerdown', (e) => {
        const at = toCanvas(e);
        if (at && e.button === 0) {
            pointer.at = at;
            pointer.queue.push({ kind: 'down', ...at });
        }
    });
};

/** Where the boxes of a menu page sit: title bar, list, details and controls. */
export const menuPageLayout = (width: number, height: number, scale: number, lineHeight: number, wantListW?: number) => {
    const m = 4 * scale;
    const barH = lineHeight + 10 * scale;
    const top = m + barH + m;
    const bottom = height - m - barH - m;
    const inner = width - 3 * m;
    // the list takes what its labels need, between 40% and 65%; the details box gets the rest
    const listW = Math.round(Math.max(inner * 0.4, Math.min(inner * 0.65, wantListW ?? inner * 0.5)));
    return {
        title: { x: m, y: m, w: width - 2 * m, h: barH },
        list: { x: m, y: top, w: listW, h: bottom - top },
        details: { x: 2 * m + listW, y: top, w: width - 3 * m - listW, h: bottom - top },
        hints: { x: m, y: height - m - barH, w: width - 2 * m, h: barH },
    };
};

export const isMenuInfo = (result: MenuResult): result is MenuInfo =>
    typeof result === 'object';

/**
 * A stack of nested choice menus with paging for long lists, plus an info bubble for
 * showing results. Cancel goes up one level; closing the root ends the menu.
 */
export class ExtMenu {

    private readonly game: DwGame;
    private readonly stack: StackEntry[] = [];
    private info?: InfoBubble;
    private closeAfterInfo = false;
    private closed = false;
    private readonly view: WowMenuView;
    /** What the last paint drew that can be clicked. */
    private hits: MenuHit[] = [];
    private infoHits: { ok?: Box; close?: Box } = {};
    private lastPointer?: { x: number; y: number };

    constructor(game: DwGame, root: MenuNodeFactory) {
        this.game = game;
        this.view = new WowMenuView(game);
        installPointer(game);
        pointer.queue.length = 0;
        this.lastPointer = pointer.at;
        this.push(root);
    }

    isClosed(): boolean {
        return this.closed;
    }

    /** Shows text immediately (e.g. from outside the menu tree), closing when dismissed. */
    showInfo(info: MenuInfo, closeAfter = false) {
        this.info = new InfoBubble(this.game, info.title, info.lines);
        this.closeAfterInfo = closeAfter;
    }

    private push(factory: MenuNodeFactory) {
        const entry: StackEntry = { factory, page: 0, selected: 0, items: [], scroll: { top: 0 } };
        this.stack.push(entry);
        this.rebuild(entry);
    }

    private rebuild(entry: StackEntry) {
        const node = entry.factory();
        // Every menu with a guide page can explain itself, on every page of a long list.
        const guide = node.noGuide ? undefined : guideForMenu(node.title);
        const size = node.pageSize ?? PAGE_SIZE;
        const pageSize = guide ? size - 1 : size;
        const pageCount = Math.max(1, Math.ceil(node.items.length / pageSize));
        entry.page = Math.min(entry.page, pageCount - 1);
        let items = node.items.slice(entry.page * pageSize, (entry.page + 1) * pageSize);
        if (pageCount > 1) {
            items = items.concat([
                { label: `NEXT (${entry.page + 1}/${pageCount})`, color: 'blue', run: () => {
                    entry.page = (entry.page + 1) % pageCount;
                    entry.selected = 0;
                    return undefined;
                } },
            ]);
        }
        if (!items.length) {
            items = [ { label: '(nothing)', run: () => undefined } ];
        }
        if (guide) {
            items = items.concat([ { label: '? GUIDE', color: 'blue', run: () => guidePageMenu(guide) } ]);
        }

        // a full-screen page: the list fills the left box (see paint() for the rest)
        const game = this.game;
        // cursor + longest label + the box's margins
        const longest = Math.max(...items.map((i) => tr(i.label).length));
        entry.listW = longest * game.stringWidth('M') + 2 * (3 + 13) * game.scale + game.stringWidth('>') + 4 * game.scale;
        const box = menuPageLayout(game.getWidth(), game.getHeight(), game.scale, game.stringHeight(), entry.listW).list;
        const bubble = new ChoiceBubble<MenuItem>(game, box.x, box.y, box.w, box.h, items,
            (item) => item.color ? `\\c{${item.color}}${tr(item.label)}\\c` : tr(item.label), true);
        bubble.setSelectedIndex(Math.min(entry.selected, items.length - 1)); // Restore the previous selection
        entry.bubble = bubble;
        entry.items = items;
        entry.title = tr(node.title);
        entry.guide = guide;
        entry.icon = node.icon;
        entry.subtitle = node.subtitle;
    }

    update(delta: number) {
        if (this.closed) {
            return;
        }
        this.handlePointer();
        if (this.closed) {
            return;
        }

        if (this.info) {
            this.info.update(delta);
            if (this.info.handleInput()) {
                this.dismissInfo();
            }
            return;
        }

        const top = this.stack[this.stack.length - 1];
        if (!top?.bubble) {
            this.closed = true;
            return;
        }
        top.bubble.update(delta);
        if (!top.bubble.handleInput()) {
            return;
        }

        const item = top.bubble.getSelectedItem();
        if (!item) { // Cancelled
            this.back();
            return;
        }
        this.activate(top, item);
    }

    private dismissInfo() {
        delete this.info;
        if (this.closeAfterInfo) {
            this.closed = true;
            return;
        }
        const top = this.stack[this.stack.length - 1];
        if (top) {
            this.rebuild(top);
        } else {
            this.closed = true;
        }
    }

    /** Goes up one level, closing the menu from the root. */
    private back() {
        this.stack.pop();
        const parent = this.stack[this.stack.length - 1];
        if (parent) {
            // Rebuild so labels that show a setting (e.g. "COLOURS: OFF") reflect changes made below
            this.rebuild(parent);
        } else {
            this.closed = true;
        }
    }

    /** Does what choosing an entry does. */
    private activate(top: StackEntry, item: MenuItem) {
        top.selected = top.bubble?.getSelectedIndex() ?? top.selected;
        const result = item.run();
        if (result === 'close') {
            this.closed = true;
        } else if (typeof result === 'function') {
            this.push(result);
        } else if (isMenuInfo(result)) {
            this.info = new InfoBubble(this.game, result.title, result.lines);
            const cue = cueFor(result.lines);
            if (cue) {
                playSfx(this.game, cue);
            }
            this.closeAfterInfo = false;
        } else {
            this.rebuild(top);
        }
    }

    /** Selects an entry of the open menu. */
    private select(entry: StackEntry, index: number) {
        if (index >= 0 && index < entry.items.length && entry.bubble) {
            entry.bubble.setSelectedIndex(index);
            entry.selected = index;
        }
    }

    /** Mouse: hovering selects, clicking chooses, the wheel moves, right click goes back. */
    private handlePointer() {
        const at = pointer.at;
        const moved = !!at && (at.x !== this.lastPointer?.x || at.y !== this.lastPointer.y);
        this.lastPointer = at;
        const top = this.stack[this.stack.length - 1] as StackEntry | undefined;
        if (moved && at && top && !this.info) {
            const kind = this.stack.length > 1 ? 'row' : 'side';
            const hit = this.hits.find((h) => h.kind === kind && contains(h.box, at.x, at.y));
            if (hit && (hit.kind === 'row' || hit.kind === 'side')) {
                this.select(top, hit.index);
            }
        }
        const events = pointer.queue.splice(0);
        for (const e of events) {
            if (this.closed) {
                return;
            }
            this.pointerEvent(e);
        }
    }

    private pointerEvent(e: PointerEventLite) {
        if (this.info) {
            const close = !!this.infoHits.close && contains(this.infoHits.close, e.x, e.y);
            if (close) {
                this.dismissInfo();
            } else if (this.info.nextPage()) {
                this.dismissInfo();
            }
            return;
        }
        const top = this.stack[this.stack.length - 1] as StackEntry | undefined;
        if (!top) {
            return;
        }
        const hit = this.hits.find((h) => contains(h.box, e.x, e.y));
        if (!hit) {
            return;
        }
        this.game.audio.playSound('menu');
        switch (hit.kind) {
            case 'row':
            case 'side': {
                if (hit.kind === 'side' && this.stack.length > 1) {
                    // a Main Menu entry from deeper in: back to the root, then open it
                    this.stack.splice(1);
                    this.rebuild(this.stack[0]);
                }
                const entry = this.stack[this.stack.length - 1];
                this.select(entry, hit.index);
                const item = entry.items[hit.index] as MenuItem | undefined;
                if (item) {
                    this.activate(entry, item);
                }
                break;
            }
            case 'close':
                if (this.stack.length > 1) {
                    this.back();
                } else {
                    this.closed = true;
                }
                break;
            case 'tab':
                this.stack.splice(hit.depth + 1);
                this.rebuild(this.stack[this.stack.length - 1]);
                break;
            case 'back':
                this.back();
                break;
            case 'select': {
                const item = top.items[top.selected] as MenuItem | undefined;
                if (item) {
                    this.activate(top, item);
                }
                break;
            }
        }
    }

    paint(ctx: CanvasRenderingContext2D) {
        if (this.closed || !this.stack.length) {
            return;
        }
        const root = this.stack[0];
        const active = this.stack[this.stack.length - 1];
        const list = (e: StackEntry): ViewList => ({
            title: e.title ?? '',
            icon: e.icon,
            subtitle: e.subtitle,
            items: e.items,
            selected: e.bubble?.getSelectedIndex() ?? e.selected,
            scroll: e.scroll,
        });
        const view: MenuView = {
            path: this.stack.map((e) => e.title ?? ''),
            sidebar: list(root),
            main: this.stack.length > 1 ? list(active) : undefined,
            details: this.details(active),
            hint: this.hint(),
            pointer: this.info ? undefined : pointer.at,
        };
        this.hits = this.view.paint(ctx, view);
        // clicks on the canvas are this menu's while it is shown (they would otherwise confirm)
        controllers.clickClaimUntil = (typeof performance !== 'undefined' ? performance.now() : 0) + 250;
        if (this.info) {
            this.paintInfo(ctx, this.info);
        } else {
            this.infoHits = {};
        }
    }

    private hint(): string {
        const pad = controllers.connectedPad;
        const family = pad ? padFamily(pad.id) : 'playstation';
        return family === 'xbox' ? 'A SELECT  B BACK  D-PAD MOVE' : pad ? 'CROSS SELECT  CIRCLE BACK  D-PAD MOVE' : 'Z SELECT  X BACK  ARROWS MOVE  MOUSE CLICK';
    }

    /** A message window over the menu: title bar, close button, the page's lines and an OK button. */
    private paintInfo(ctx: CanvasRenderingContext2D, info: InfoBubble) {
        const game = this.game;
        const px = game.scale;
        const lines = info.getPageLines().flatMap((l) => wrapText(l, 60));
        const w = Math.min(game.getWidth() - 40 * px, 64 * uiCellW(game) + 24 * px);
        const lh = uiCellH(game) + 3 * px;
        const h = Math.min(game.getHeight() - 30 * px, (lines.length + 1) * lh + uiCellH(game) * 3 + 40 * px);
        const box = { x: (game.getWidth() - w) / 2, y: (game.getHeight() - h) / 2, w, h };
        ctx.save();
        ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
        ctx.fillRect(0, 0, game.getWidth(), game.getHeight());
        drawPanel(ctx, box, px, { fill: WOW.navy });
        const bar = titleStrip(box, px, uiCellH(game) + 6 * px);
        drawTitleBar(ctx, bar, px);
        const title = (info.title ?? 'NOTICE').toUpperCase();
        drawUiText(game, ctx, clip(title, Math.floor((bar.w - 30 * px) / uiCellW(game))), bar.x + 4 * px, bar.y + 3 * px, 'uiGold');
        const close = closeButtonBox(bar, px);
        drawCloseButton(ctx, close, px);
        let y = bar.y + bar.h + 6 * px;
        const cols = Math.floor((box.w - 20 * px) / uiCellW(game));
        for (const line of lines) {
            if (y + lh > box.y + box.h - uiCellH(game) - 16 * px) {
                break;
            }
            drawUiText(game, ctx, clip(line, cols), box.x + 10 * px, y);
            y += lh;
        }
        const more = info.getPage() < info.getPageCount() - 1;
        const label = more ? `NEXT ${info.getPage() + 1}/${info.getPageCount()}` : 'OK';
        const bw = uiWidth(game, label) + 16 * px;
        const ok = { x: box.x + (box.w - bw) / 2, y: box.y + box.h - uiCellH(game) - 14 * px, w: bw, h: uiCellH(game) + 8 * px };
        drawButton(ctx, ok, px);
        drawUiText(game, ctx, label, ok.x + 8 * px, ok.y + 4 * px, 'uiGold');
        this.infoHits = { ok, close };
        ctx.restore();
    }

    /**
     * What the highlighted entry is: its guide page when it has one, else this menu's page, else
     * just what choosing it does.
     */
    private details(entry: StackEntry | undefined): MenuView['details'] {
        const item = entry?.bubble?.getSelectedItem();
        const label = item ? item.label.replace(/\\c(\{[^}]*\})?/g, '') : '';
        const page = label === '? GUIDE' ? entry?.guide : label ? guideForMenu(label) ?? entry?.guide : entry?.guide;
        const lines: DetailLine[] = [];
        if (page) {
            if (page !== guideForMenu(label)) {
                lines.push({ text: `IN ${page.title}:`, color: 'statIncrease' });
            }
            lines.push({ text: page.summary.toUpperCase() });
            lines.push({ text: '' });
            for (const sec of page.sections.slice(0, 6)) {
                lines.push({ text: `- ${sec.heading}`, color: 'blue' });
            }
        } else if (label) {
            lines.push({ text: 'CHOOSE IT TO OPEN OR USE IT.' });
        }
        return { heading: tr(label || (entry?.title ?? '')).toUpperCase(), color: item?.color ?? 'yellow', lines };
    }
}
