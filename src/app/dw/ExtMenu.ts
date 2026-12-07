import { tr } from './aelmoor/interfaceKit';
import { playSfx } from './AudioDirector';
import { cueFor } from './aelmoor/soundtrack';
import { ChoiceBubble } from './ChoiceBubble';
import { DwGame } from './DwGame';
import { guideForMenu } from './aelmoor/gameGuide';
import { guidePageMenu } from './GuideMenus';
import { InfoBubble } from './InfoBubble';
import { controllers } from './engine/systems/input/Controllers';
import { padFamily } from './engine/systems/input/controllerMaps';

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
}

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

        const game = this.game;
        const tileSize = game.getTileSize();
        const depth = this.stack.indexOf(entry);
        const y = tileSize / 2;
        const full = game.getWidth() - tileSize;
        // size every menu to its longest label (plus the cursor and borders), within the screen
        const widthFor = (labels: string[], title: string) => {
            const chars = Math.max(title.length + 2, ...labels.map((l) => l.length + 2));
            return Math.min(full, Math.max(tileSize * 5, chars * game.stringWidth('M') + 4 * tileSize / 2));
        };
        const railW = this.stack[0]?.bubble ? this.stack[0].bubble.w : widthFor(this.stack[0] ? this.stack[0].factory().items.map((i) => i.label) : [], 'ADVENTURER');
        const w = widthFor(items.map((i) => tr(i.label)), tr(node.title));
        let x: number;
        if (depth === 0) {
            x = tileSize / 2;
        } else {
            // beside the root menu when it fits, otherwise over it, using the whole screen
            const beside = tileSize / 2 + railW + tileSize / 3;
            x = beside + w <= game.getWidth() - tileSize / 2 ? beside : Math.max(tileSize / 2, game.getWidth() - tileSize / 2 - w);
        }
        const h = Math.min(game.getHeight() - y - tileSize / 2, (items.length + 2) * 18 * game.scale);
        const bubble = new ChoiceBubble<MenuItem>(game, x, y, w, h, items,
            (item) => item.color ? `\\c{${item.color}}${tr(item.label)}\\c` : tr(item.label), true, tr(node.title));
        bubble.setSelectedIndex(entry.selected); // Restore the previous selection
        entry.bubble = bubble;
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
        // Keep the root rail visible on every page, alongside the active submenu.
        const root = this.stack[0];
        const active = this.stack[this.stack.length - 1];
        const visible = active && active !== root ? [ root, active ] : root ? [ root ] : [];
        visible.forEach((entry) => entry.bubble?.paint(ctx));
        this.info?.paint(ctx);

        // Keep console navigation discoverable on every menu depth.
        const pad = controllers.connectedPad;
        const family = pad ? padFamily(pad.id) : 'playstation';
        const confirm = family === 'xbox' ? 'A SELECT' : 'CROSS SELECT';
        const back = family === 'xbox' ? 'B BACK' : 'CIRCLE BACK';
        const left = Math.max(4, this.game.getTileSize() / 2);
        const y = this.game.getHeight() - Math.max(5, this.game.scale * 5);
        ctx.save();
        ctx.font = `bold ${Math.max(7, this.game.scale * 5)}px monospace`;
        ctx.textBaseline = 'bottom';
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#080706';
        ctx.fillStyle = '#fff1c2';
        const hint = confirm + '   ' + back + '   D-PAD / LEFT STICK NAVIGATE';
        ctx.strokeText(hint, left, y);
        ctx.fillText(hint, left, y);
        ctx.restore();
    }
}
