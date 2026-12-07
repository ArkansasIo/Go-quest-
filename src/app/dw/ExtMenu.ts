import { tr } from './aelmoor/interfaceKit';
import { playSfx } from './AudioDirector';
import { cueFor } from './aelmoor/soundtrack';
import { ChoiceBubble } from './ChoiceBubble';
import { DwGame } from './DwGame';
import { drawClassicFrame } from './Bubble';
import { GuidePage, guideForMenu } from './aelmoor/gameGuide';
import { guidePageMenu } from './GuideMenus';
import { InfoBubble } from './InfoBubble';
import { controllers } from './engine/systems/input/Controllers';
import { padFamily } from './engine/systems/input/controllerMaps';
import { drawMenuBackdrop, drawMenuPanel } from './NesWowMenuTheme';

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
}

export interface MenuNode {
    title: string;
    items: MenuItem[];
    /** Leave out the ? GUIDE entry (the guide's own menus). */
    noGuide?: boolean;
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
}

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

    constructor(game: DwGame, root: MenuNodeFactory) {
        this.game = game;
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
        const entry: StackEntry = { factory, page: 0, selected: 0 };
        this.stack.push(entry);
        this.rebuild(entry);
    }

    private rebuild(entry: StackEntry) {
        const node = entry.factory();
        // Every menu with a guide page can explain itself, on every page of a long list.
        const guide = node.noGuide ? undefined : guideForMenu(node.title);
        const pageSize = guide ? PAGE_SIZE - 1 : PAGE_SIZE;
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
        bubble.setSelectedIndex(entry.selected); // Restore the previous selection
        entry.bubble = bubble;
        entry.title = tr(node.title);
        entry.guide = guide;
    }

    update(delta: number) {
        if (this.closed) {
            return;
        }

        if (this.info) {
            this.info.update(delta);
            if (this.info.handleInput()) {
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
            this.stack.pop();
            const parent = this.stack[this.stack.length - 1];
            if (parent) {
                // Rebuild so labels that show a setting (e.g. "COLOURS: OFF") reflect changes made below
                this.rebuild(parent);
            } else {
                this.closed = true;
            }
            return;
        }

        top.selected = top.bubble.getSelectedIndex();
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

    paint(ctx: CanvasRenderingContext2D) {
        if (this.closed) {
            return;
        }
        const game = this.game;
        const sc = game.scale;
        const L = menuPageLayout(game.getWidth(), game.getHeight(), sc, game.stringHeight());
        const active = this.stack[this.stack.length - 1] as StackEntry | undefined;
        const page = menuPageLayout(game.getWidth(), game.getHeight(), sc, game.stringHeight(), active?.listW);
        L.details = page.details;
        drawMenuBackdrop(ctx, game.getWidth(), game.getHeight());

        // title bar: where thou art, e.g. ADVENTURER HUB > CHARACTER & GEAR > GEAR
        drawMenuPanel(ctx, { x: L.title.x, y: L.title.y, width: L.title.w, height: L.title.h }, 'main');
        const cols = Math.floor((L.title.w - 20 * sc) / game.stringWidth('M'));
        let path = this.stack.map((e) => e.title ?? '').filter(Boolean).join(' > ');
        if (path.length > cols) {
            path = '...' + path.substring(path.length - cols + 3);
        }
        const textY = L.title.y + (L.title.h - game.stringHeight()) / 2;
        game.drawString(path, L.title.x + 10 * sc, textY);

        // the list, then what the highlighted entry is
        active?.bubble?.paint(ctx);
        drawMenuPanel(ctx, { x: L.details.x, y: L.details.y, width: L.details.w, height: L.details.h }, 'submenu');
        this.paintDetails(L.details, active);

        // controls bar, with the right button names for the pad in use
        drawMenuPanel(ctx, { x: L.hints.x, y: L.hints.y, width: L.hints.w, height: L.hints.h }, 'dialog');
        const pad = controllers.connectedPad;
        const family = pad ? padFamily(pad.id) : 'playstation';
        const hint = family === 'xbox' ? 'A SELECT  B BACK  D-PAD MOVE' : pad ? 'CROSS SELECT  CIRCLE BACK' : 'Z SELECT  X BACK  ARROWS MOVE';
        game.drawString(hint, L.hints.x + 10 * sc, L.hints.y + (L.hints.h - game.stringHeight()) / 2);

        this.info?.paint(ctx);
    }

    /**
     * The details box: the guide page of the highlighted entry when it has one, else this menu's
     * page, else just what choosing it does.
     */
    private paintDetails(box: { x: number; y: number; w: number; h: number }, entry: StackEntry | undefined) {
        const game = this.game;
        const sc = game.scale;
        const item = entry?.bubble?.getSelectedItem();
        const label = item ? item.label.replace(/\\c(\{[^}]*\})?/g, '') : '';
        const page = label === '? GUIDE' ? entry?.guide : label ? guideForMenu(label) ?? entry?.guide : entry?.guide;
        const cols = Math.max(6, Math.floor((box.w - 16 * sc) / game.stringWidth('M')));
        const lh = game.stringHeight() + 4 * sc;
        let y = box.y + 7 * sc;
        const put = (text: string, color?: string) => {
            for (const part of InfoBubble.wrap(text.toUpperCase(), cols)) {
                if (y + lh > box.y + box.h - 4 * sc) {
                    return;
                }
                game.drawString(part, box.x + 8 * sc, y, color);
                y += lh;
            }
        };
        if (label) {
            put(tr(label), item?.color ?? 'blue');
            y += 4 * sc;
        }
        if (page) {
            if (page !== guideForMenu(label)) {
                put(`IN ${page.title}:`, 'statIncrease');
            }
            put(page.summary);
            y += 4 * sc;
            for (const sec of page.sections.slice(0, 6)) {
                put(`- ${sec.heading}`, 'blue');
            }
        } else if (label) {
            put('Choose it to open or use it.');
        }
    }
}
