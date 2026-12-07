import { describe, expect, it } from 'vitest';
import {
    BACKPACK_SLOTS, BAG_SLOTS, addContainer, bagsToFit, canRemove, containers, createLayout, findSpot, fitsAt, itemAt, moveItem,
    removeContainer, shapeFor, sortLayout, syncLayout, totalSquares, usedSquares,
} from './gridInventory';

const armor = (n: number) => ({ id: `gear:armor:plate:${n}`, w: 2, h: 3 });
const ring = { id: 'gear:ring:band:2', w: 1, h: 1 };
const sword = { id: 'gear:weapon:sword:3', w: 1, h: 3 };

describe('grid inventory', () => {
    it('makes bags 5x8 and backpacks 10x8, with 6 and 8 slots', () => {
        const l = createLayout(BAG_SLOTS, BACKPACK_SLOTS);
        expect(containers(l).map((c) => `${c.kind} ${c.cols}x${c.rows}`)).toEqual([
            ...Array.from({ length: 6 }, () => 'bag 5x8'), ...Array.from({ length: 8 }, () => 'backpack 10x8'),
        ]);
        expect(totalSquares(l)).toEqual(6 * 40 + 8 * 80);
        expect(createLayout(99, 99).bags).toEqual(6);
    });

    it('gives gear Diablo-style shapes', () => {
        expect(shapeFor('weapon')).toEqual({ w: 1, h: 3 });
        expect(shapeFor('armor')).toEqual({ w: 2, h: 3 });
        expect(shapeFor('ring')).toEqual({ w: 1, h: 1 });
        expect(shapeFor(undefined)).toEqual({ w: 1, h: 1 });
    });

    it('places items in the first free spot and reports overflow', () => {
        const { layout, overflow } = syncLayout(createLayout(1), [ armor(1), armor(2), sword, ring ]);
        expect(layout.placed.map((p) => [ p.x, p.y ])).toEqual([ [ 0, 0 ], [ 2, 0 ], [ 4, 0 ], [ 0, 3 ] ]);
        expect(overflow).toEqual([]);
        expect(usedSquares(layout)).toEqual(6 + 6 + 3 + 1);
        // a 5x8 bag holds 4 armours: two across, two down (the last two rows are too short)
        const many = syncLayout(createLayout(1), Array.from({ length: 9 }, (unused, i) => armor(i)));
        expect(many.layout.placed).toHaveLength(4);
        expect(many.overflow).toHaveLength(5);
    });

    it('keeps spots of items still held and drops the rest', () => {
        const first = syncLayout(createLayout(1), [ armor(1), ring ]).layout;
        moveItem(first, 1, 0, 4, 7);
        const again = syncLayout(first, [ ring, sword ]).layout;
        expect(again.placed.find((p) => p.id === ring.id)).toMatchObject({ x: 4, y: 7 });
        expect(again.placed.some((p) => p.id === armor(1).id)).toBe(false);
        expect(again.placed.find((p) => p.id === sword.id)).toMatchObject({ x: 0, y: 0 });
    });

    it('matches identical items as a multiset', () => {
        const two = syncLayout(createLayout(1), [ ring, ring ]).layout;
        expect(two.placed).toHaveLength(2);
        const one = syncLayout(two, [ ring ]).layout;
        expect(one.placed).toHaveLength(1);
    });

    it('only moves an item where it fits', () => {
        const l = syncLayout(createLayout(1), [ armor(1), armor(2) ]).layout;
        expect(moveItem(l, 0, 0, 1, 0)).toBe(false); // would overlap the other armour
        expect(moveItem(l, 0, 0, 4, 0)).toBe(false); // off the edge
        expect(moveItem(l, 0, 0, 0, 5)).toBe(true);
        expect(itemAt(l, 0, 1, 6)).toEqual(0);
        expect(fitsAt(l, 0, 0, 0, 2, 3)).toBe(true);
    });

    it('sorts biggest first to gather the free space', () => {
        const l = syncLayout(createLayout(1), [ ring, sword, armor(1) ]).layout;
        const sorted = sortLayout(l).layout;
        expect(sorted.placed[0]).toMatchObject({ id: armor(1).id, x: 0, y: 0 });
    });

    it('adds enough bags for an old save to hold everything', () => {
        const items = Array.from({ length: 12 }, (unused, i) => armor(i));
        const l = bagsToFit(createLayout(1), items);
        expect(syncLayout(l, items).overflow).toEqual([]);
        expect(l.bags).toBeGreaterThan(1);
    });

    it('equips and removes containers, keeping backpack items in place', () => {
        const l = createLayout(1, 1);
        const placed = syncLayout(l, [ armor(1) ]).layout;
        moveItem(placed, 0, 1, 0, 0); // into the backpack
        expect(addContainer(placed, 'bag')).toBe(true);
        expect(placed.placed[0].container).toEqual(2); // the backpack moved after the new bag
        expect(canRemove(placed, 'backpack')).toBe(false); // it holds the armour
        expect(removeContainer(placed, 'bag')).toBe(true);
        expect(placed.placed[0].container).toEqual(1);
        expect(findSpot(createLayout(0, 0), 1, 1)).toBeUndefined();
    });
});
