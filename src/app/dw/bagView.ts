/**
 * Drawing items in the bag grids: an item's picture and border, its name and its details. Shared
 * by the bag screen (BagsState) and the inventory screen (InventoryState).
 */
import { Image } from 'gtp';
import { drawNineSlice } from './ui/aelmoorTheme';
import type { DwGame } from './DwGame';
import { gearIcon, iconAsset, stackIcon } from './aelmoor/itemIcons';
import { RARITY_TINT, clampRarity, rarityColor, rarityName } from './aelmoor/rarity';
import { SLOT_LABEL, describeMods, gearTable } from './aelmoor/gearSystem';
import { GridLayout, Placement, moveItem } from './aelmoor/gridInventory';

/** One-letter glyph drawn on an item by its slot (B is boots, L belt, M amulet). */
const SLOT_GLYPH: Record<string, string> = {
    weapon: 'W', armor: 'A', shield: 'S', helm: 'H', gauntlets: 'G', greaves: 'B', cloak: 'C', belt: 'L', amulet: 'M', ring: 'R',
};

export interface GridItemInfo {
    kind: string;
    slot?: string;
    key: string;
    rarity: number;
}

/** slot, key and rarity from a gear id ("gear:helm:cap:4"); stacks have no slot. */
export const parseGridItem = (p: Placement): GridItemInfo => {
    const parts = p.id.split(':');
    return parts[0] === 'gear' ? { kind: 'gear', slot: parts[1], key: parts[2], rarity: Number(parts[3]) || 2 } : { kind: parts[0], key: parts.slice(1).join(':'), rarity: 2 };
};

/** The data of a gear piece (power, defense, mods), if the game has it. */
export const gridGearData = (game: DwGame, it: GridItemInfo): { power?: number; defense?: number; mods?: unknown; class?: string; armorClass?: string } | undefined => {
    if (it.kind !== 'gear') {
        return undefined;
    }
    try {
        return gearTable(game.getEquipment(), it.slot as never)[it.key];
    } catch {
        return undefined;
    }
};

export const gridItemName = (game: DwGame, p: Placement): string => {
    const it = parseGridItem(p);
    if (it.kind !== 'gear') {
        return typeof game.trading === 'object' ? game.trading.itemName({ kind: it.kind as never, ref: it.key, count: 1 }) : it.key;
    }
    try {
        return gearTable(game.getEquipment(), it.slot as never)[it.key]?.displayName ?? it.key;
    } catch {
        return it.key;
    }
};

/** The item's picture, if it loaded. */
export const gridItemIcon = (game: DwGame, p: Placement): Image | undefined => {
    const it = parseGridItem(p);
    const id = it.kind === 'gear' ? gearIcon(it.slot ?? '', gridGearData(game, it)) : stackIcon(it.kind);
    try {
        return game.assets.get(iconAsset(id));
    } catch {
        return undefined;
    }
};

/** Which painted frame each rarity wears (POOR .. DIVINE). */
const RARITY_FRAME = [ 'common', 'common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic', 'mythic', 'legendary' ];

/** Asset key of a painted rarity frame (public/res/aelmoor/ui/rarity_<tier>.png). */
export const rarityFrameAsset = (tier: string): string => `rarityFrame_${tier}`;

/** Every painted frame, for the loader. */
export const RARITY_FRAME_TIERS = [ ...new Set(RARITY_FRAME) ];

const rarityFrame = (game: DwGame, rarity: number): Image | undefined => {
    try {
        return game.assets.get(rarityFrameAsset(RARITY_FRAME[rarity - 1]));
    } catch {
        return undefined;
    }
};

/** An item on the grid: its painted rarity frame, and its picture scaled to its squares. */
export const paintGridItem = (game: DwGame, ctx: CanvasRenderingContext2D, p: Placement, x: number, y: number, cell: number, alpha: number) => {
    const sc = game.scale;
    const it = parseGridItem(p);
    const [ r, g, b ] = RARITY_TINT[clampRarity(it.rarity) - 1];
    const w = p.w * cell;
    const h = p.h * cell;
    ctx.save();
    ctx.globalAlpha = alpha;
    const frame = rarityFrame(game, clampRarity(it.rarity));
    if (frame) {
        // the painted rarity border (art_source/dark/items.jpg), stretched by its edges to the item's squares
        drawNineSlice(ctx, frame, x + sc, y + sc, w - 2 * sc, h - 2 * sc, Math.min(w, h) * 0.24);
    } else {
        ctx.fillStyle = '#000';
        ctx.fillRect(x + 2 * sc, y + 2 * sc, w - 4 * sc, h - 4 * sc);
        ctx.strokeStyle = `rgb(${r}, ${g}, ${b})`;
        ctx.lineWidth = sc;
        ctx.strokeRect(x + 2.5 * sc, y + 2.5 * sc, w - 5 * sc, h - 5 * sc);
    }
    const icon = gridItemIcon(game, p);
    if (icon) {
        // the picture is 16 pixels a square: scale it to fill the item's squares, inside the border;
        // painted pictures (wider than 16 px a square) are smoothed, pixel art keeps its hard pixels
        ctx.imageSmoothingEnabled = icon.width > p.w * 16 * game.scale;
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
};

export interface DetailLine {
    text: string;
    color?: string;
}

/** Name, grade, slot, stats and size of an item, as lines to draw. */
export const gridItemLines = (game: DwGame, p: Placement): DetailLine[] => {
    const it = parseGridItem(p);
    const lines: DetailLine[] = [ { text: gridItemName(game, p), color: rarityColor(it.rarity) } ];
    if (it.kind === 'gear') {
        lines.push({ text: rarityName(it.rarity), color: rarityColor(it.rarity) });
        lines.push({ text: (SLOT_LABEL as Record<string, string | undefined>)[it.slot ?? ''] ?? it.slot ?? '' });
        const data = gridGearData(game, it);
        if (data?.power) {
            lines.push({ text: `PWR ${data.power}` });
        }
        if (data?.defense) {
            lines.push({ text: `DEF ${data.defense}` });
        }
        const mods = data ? describeMods(data.mods as never) : '';
        if (mods) {
            lines.push({ text: mods, color: 'blue' });
        }
    } else {
        lines.push({ text: it.kind });
    }
    lines.push({ text: `SIZE ${p.w}X${p.h}` });
    return lines;
};

/** Splits text into lines of at most `cols` characters, at spaces where it can. */
export const wrapText = (text: string, cols: number): string[] => {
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
export const moveItemPreview = (layout: GridLayout, index: number, container: number, x: number, y: number): boolean => {
    const copy: GridLayout = { ...layout, placed: [ ...layout.placed ] };
    return moveItem(copy, index, container, x, y);
};
