import { describe, expect, it } from 'vitest';
import { BOTTOM_BAR, SEGMENT, SEGMENT_GAP, TOP_BAR, fieldHudLayout, fraction, litSegments, segmentWidth } from './FieldHud';

describe('FieldHud layout', () => {
    const sc = 3;
    const width = 1200;
    const height = 800;

    it('puts a bar on top and an 8-bit window across the bottom', () => {
        const l = fieldHudLayout(width, height, sc, 0);
        expect(l.top).toEqual({ x: 0, y: 0, w: width, h: TOP_BAR * sc });
        expect(l.bottom).toEqual({ x: 0, y: height - BOTTOM_BAR * sc, w: width, h: BOTTOM_BAR * sc });
    });

    it('stacks HP over MP on the left, with EXP across the bottom', () => {
        const l = fieldHudLayout(width, height, sc, 0);
        expect(l.hpBar.x).toEqual(l.mpBar.x);
        expect(l.mpBar.y).toBeGreaterThan(l.hpBar.y + l.hpBar.h);
        expect(l.xpBar.y).toBeGreaterThan(l.mpBar.y + l.mpBar.h);
        expect(l.xpBar.w).toBeGreaterThan(l.hpBar.w);
        for (const bar of [ l.hpBar, l.mpBar, l.xpBar ]) {
            expect(bar.y).toBeGreaterThan(l.bottom.y);
            expect(bar.y + bar.h).toBeLessThan(height);
            // whole segments only
            expect((bar.w + SEGMENT_GAP * sc) % ((SEGMENT + SEGMENT_GAP) * sc)).toEqual(0);
        }
    });

    it('puts the eight skill keys on the right, clear of the bars and their numbers', () => {
        const l = fieldHudLayout(width, height, sc, 0);
        expect(l.slots).toHaveLength(8);
        expect(l.slots[0].x).toBeGreaterThan(l.hpBar.x + l.hpBar.w + 30 * sc);
        expect(l.slots[7].x + l.slots[7].w).toBeLessThanOrEqual(width);
        expect(l.slots.every((s) => s.y >= l.bottom.y && s.y + s.h <= height)).toBe(true);
    });

    it('lights whole segments, at least one while anything is left', () => {
        expect(litSegments(20, 0)).toEqual(0);
        expect(litSegments(20, 0.01)).toEqual(1);
        expect(litSegments(20, 0.5)).toEqual(10);
        expect(litSegments(20, 2)).toEqual(20);
        expect(segmentWidth(100, 1)).toEqual(99);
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
