/**
 * Diablo-style grid inventory: items take up a shape of squares, and live in bags and backpacks
 * that the hero (or the vault) has equipped, like WoW bag slots.
 *
 * - A **bag** is a 5 x 8 grid (40 squares); a **backpack** is twice that, 10 x 8 (80 squares).
 * - The hero has 6 bag slots and 8 backpack slots. The vault has the same.
 * - Items keep their own list elsewhere (the armory, the vault); this module only lays them out.
 *   Each item has an id that names what it is (`gear:helm:cap:4`); identical items share an id,
 *   and layouts match them up as a multiset, so the item list can change freely underneath.
 *
 * Pure and deterministic: no game state, no randomness.
 */

export const BAG = { cols: 5, rows: 8 } as const;
export const BACKPACK = { cols: 10, rows: 8 } as const;
export const BAG_SLOTS = 6;
export const BACKPACK_SLOTS = 8;

export type ContainerKind = 'bag' | 'backpack';

export interface Container {
    kind: ContainerKind;
    cols: number;
    rows: number;
}

export interface Placement {
    /** Which item: identical items share an id. */
    id: string;
    /** Index into containers(layout). */
    container: number;
    x: number;
    y: number;
    w: number;
    h: number;
}

export interface GridLayout {
    /** Bags and backpacks equipped. */
    bags: number;
    backpacks: number;
    placed: Placement[];
}

export interface GridItem {
    id: string;
    w: number;
    h: number;
}

/** Item shapes by gear slot (width x height in squares); anything else is 1 x 1. */
export const ITEM_SHAPES: Record<string, { w: number; h: number }> = {
    weapon: { w: 1, h: 3 },
    armor: { w: 2, h: 3 },
    cloak: { w: 2, h: 3 },
    shield: { w: 2, h: 2 },
    helm: { w: 2, h: 2 },
    gauntlets: { w: 2, h: 2 },
    greaves: { w: 2, h: 2 },
    belt: { w: 2, h: 1 },
    amulet: { w: 1, h: 1 },
    ring: { w: 1, h: 1 },
};

export const shapeFor = (slot: string | undefined): { w: number; h: number } => {
    const shape: { w: number; h: number } | undefined = slot === undefined ? undefined : ITEM_SHAPES[slot];
    return shape ?? { w: 1, h: 1 };
};

export const createLayout = (bags = 1, backpacks = 0): GridLayout => ({
    bags: clampCount(bags, BAG_SLOTS),
    backpacks: clampCount(backpacks, BACKPACK_SLOTS),
    placed: [],
});

const clampCount = (n: number, max: number) => Math.max(0, Math.min(max, Math.floor(n)));

/** The equipped containers: bags first, then backpacks. */
export const containers = (layout: GridLayout): Container[] => [
    ...Array.from({ length: layout.bags }, () => ({ kind: 'bag' as const, ...BAG })),
    ...Array.from({ length: layout.backpacks }, () => ({ kind: 'backpack' as const, ...BACKPACK })),
];

export const totalSquares = (layout: GridLayout): number => containers(layout).reduce((sum, c) => sum + c.cols * c.rows, 0);

export const usedSquares = (layout: GridLayout): number => layout.placed.reduce((sum, p) => sum + p.w * p.h, 0);

const overlaps = (a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }) =>
    a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** Whether a w x h item fits at (x, y) in a container, ignoring one placement (the item being moved). */
export const fitsAt = (layout: GridLayout, container: number, x: number, y: number, w: number, h: number, ignore = -1): boolean => {
    const c = containers(layout)[container] as Container | undefined;
    if (!c || x < 0 || y < 0 || x + w > c.cols || y + h > c.rows) {
        return false;
    }
    return !layout.placed.some((p, i) => i !== ignore && p.container === container && overlaps(p, { x, y, w, h }));
};

/** The first free spot for a w x h item: containers in order, then rows top to bottom, then columns. */
export const findSpot = (layout: GridLayout, w: number, h: number): { container: number; x: number; y: number } | undefined => {
    const list = containers(layout);
    for (let container = 0; container < list.length; container++) {
        const c = list[container];
        for (let y = 0; y + h <= c.rows; y++) {
            for (let x = 0; x + w <= c.cols; x++) {
                if (fitsAt(layout, container, x, y, w, h)) {
                    return { container, x, y };
                }
            }
        }
    }
    return undefined;
};

/** Whether an item of this shape would fit anywhere. */
export const hasRoom = (layout: GridLayout, w: number, h: number): boolean => !!findSpot(layout, w, h);

/**
 * Brings a layout in line with the items actually held: keeps the spots of items still there,
 * drops spots of items that are gone, and places new items in the first free spot. Items that
 * do not fit are returned as overflow (they are still held; they just have no square).
 */
export const syncLayout = (layout: GridLayout, items: GridItem[]): { layout: GridLayout; overflow: GridItem[] } => {
    const count = containers(layout).length;
    const wanted = new Map<string, GridItem[]>();
    for (const item of items) {
        wanted.set(item.id, [ ...wanted.get(item.id) ?? [], item ]);
    }
    const next: GridLayout = { ...layout, placed: [] };
    for (const p of layout.placed) {
        const left = wanted.get(p.id);
        const item = left?.[0];
        // keep a spot only if the item is still held, its container is still equipped and it still fits
        if (item && p.container < count && item.w === p.w && item.h === p.h && fitsAt(next, p.container, p.x, p.y, p.w, p.h)) {
            left.shift();
            next.placed.push(p);
        }
    }
    const overflow: GridItem[] = [];
    for (const left of wanted.values()) {
        for (const item of left) {
            const spot = findSpot(next, item.w, item.h);
            if (spot) {
                next.placed.push({ id: item.id, ...spot, w: item.w, h: item.h });
            } else {
                overflow.push(item);
            }
        }
    }
    return { layout: next, overflow };
};

/** Moves one placed item to a new spot if it fits there. Returns whether it moved. */
export const moveItem = (layout: GridLayout, index: number, container: number, x: number, y: number): boolean => {
    const p = layout.placed[index] as Placement | undefined;
    if (!p || !fitsAt(layout, container, x, y, p.w, p.h, index)) {
        return false;
    }
    layout.placed[index] = { ...p, container, x, y };
    return true;
};

/** The placed item covering a square, if any. */
export const itemAt = (layout: GridLayout, container: number, x: number, y: number): number =>
    layout.placed.findIndex((p) => p.container === container && overlaps(p, { x, y, w: 1, h: 1 }));

/** Packs everything again, biggest first, so the free space is in one place. */
export const sortLayout = (layout: GridLayout): { layout: GridLayout; overflow: GridItem[] } => {
    const items = [ ...layout.placed ]
        .sort((a, b) => b.w * b.h - a.w * a.h || b.h - a.h || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
        .map((p) => ({ id: p.id, w: p.w, h: p.h }));
    return syncLayout({ ...layout, placed: [] }, items);
};

/** Fewest extra bags, then backpacks, that make every item fit (for old saves). */
export const bagsToFit = (layout: GridLayout, items: GridItem[]): GridLayout => {
    let l = { ...layout };
    while (syncLayout(l, items).overflow.length && (l.bags < BAG_SLOTS || l.backpacks < BACKPACK_SLOTS)) {
        l = l.bags < BAG_SLOTS ? { ...l, bags: l.bags + 1 } : { ...l, backpacks: l.backpacks + 1 };
    }
    return syncLayout(l, items).layout;
};

/** Whether a container can be taken off: it must be the last of its kind and empty. */
export const canRemove = (layout: GridLayout, kind: ContainerKind): boolean => {
    const index = kind === 'bag' ? layout.bags - 1 : layout.bags + layout.backpacks - 1;
    if (index < 0 || (kind === 'bag' ? layout.bags : layout.backpacks) === 0) {
        return false;
    }
    if (kind === 'bag' && layout.bags === 1 && layout.backpacks === 0) {
        return false; // always keep one container
    }
    return !layout.placed.some((p) => p.container === index);
};

/** Equips one more bag or backpack (if a slot is free). Backpack indices shift when a bag is added. */
export const addContainer = (layout: GridLayout, kind: ContainerKind): boolean => {
    if (kind === 'bag') {
        if (layout.bags >= BAG_SLOTS) {
            return false;
        }
        // backpacks come after bags, so their items move up one index
        layout.placed = layout.placed.map((p) => p.container >= layout.bags ? { ...p, container: p.container + 1 } : p);
        layout.bags++;
        return true;
    }
    if (layout.backpacks >= BACKPACK_SLOTS) {
        return false;
    }
    layout.backpacks++;
    return true;
};

/** Takes off the last bag or backpack if it is empty. */
export const removeContainer = (layout: GridLayout, kind: ContainerKind): boolean => {
    if (!canRemove(layout, kind)) {
        return false;
    }
    if (kind === 'bag') {
        layout.placed = layout.placed.map((p) => p.container >= layout.bags ? { ...p, container: p.container - 1 } : p);
        layout.bags--;
    } else {
        layout.backpacks--;
    }
    return true;
};
