import { describe, expect, it } from 'vitest';
import { BOTTOM_BAR, ORB_RADIUS, TOP_BAR, fieldHudLayout, fraction } from './FieldHud';

describe('FieldHud layout', () => {
    const sc = 3;
    const width = 1200;
    const height = 800;

    it('puts a bar on top, one at the bottom and an orb in each bottom corner', () => {
        const l = fieldHudLayout(width, height, sc, 0);
        expect(l.top).toEqual({ x: 0, y: 0, w: width, h: TOP_BAR * sc });
        expect(l.bottom.y + l.bottom.h).toEqual(height);
        expect(l.bottom.h).toEqual(BOTTOM_BAR * sc);
        expect(l.hpOrb.r).toEqual(ORB_RADIUS * sc);
        expect(l.hpOrb.x).toBeLessThan(l.bottom.x);
        expect(l.mpOrb.x).toBeGreaterThan(l.bottom.x + l.bottom.w);
    });

    it('centres eight skill keys inside the bottom bar', () => {
        const l = fieldHudLayout(width, height, sc, 0);
        expect(l.slots).toHaveLength(8);
        const left = l.slots[0].x - l.bottom.x;
        const right = l.bottom.x + l.bottom.w - (l.slots[7].x + l.slots[7].w);
        expect(Math.abs(left - right)).toBeLessThan(1);
        expect(l.slots.every((s) => s.y >= l.bottom.y && s.y + s.h <= height)).toBe(true);
    });

    it('stacks party frames down the left, and raid frames in two columns', () => {
        const party = fieldHudLayout(width, height, sc, 3);
        expect(party.frames).toHaveLength(3);
        expect(new Set(party.frames.map((f) => f.x)).size).toEqual(1);
        expect(party.frames[0].y).toBeGreaterThan(party.top.h);
        const raid = fieldHudLayout(width, height, sc, 11);
        expect(new Set(raid.frames.map((f) => f.x)).size).toEqual(2);
        expect(raid.leftBelow).toBeGreaterThan(raid.frames[10].y);
        expect(raid.leftBelow).toBeLessThan(raid.bottom.y);
    });

    it('starts the left text right under the top bar with no party', () => {
        expect(fieldHudLayout(width, height, sc, 0).leftBelow).toBeLessThan(30 * sc);
    });

    it('keeps bar fractions between 0 and 1', () => {
        expect(fraction(5, 10)).toEqual(0.5);
        expect(fraction(15, 10)).toEqual(1);
        expect(fraction(-2, 10)).toEqual(0);
        expect(fraction(3, 0)).toEqual(0);
    });
});
