import { describe, expect, it } from 'vitest';
import { ICONS, IconId, iconFor } from './pixelIcons';
import { clip, parseToggle, plainLabel, wrapText } from './uiText';
import { Box, contains, listRows, tabBoxes, wowMenuLayout } from './wowTheme';
import { uiColor } from './WowMenuView';

const overlaps = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

describe('pixel icons', () => {
    it('are all 12x12 grids of known palette letters', () => {
        for (const [ id, rows ] of Object.entries(ICONS)) {
            expect({ id, rows: rows.length }).toEqual({ id, rows: 12 });
            for (const row of rows) {
                expect(row).toMatch(/^[.kwsgyYonlrRbcGLpPf]{12}$/);
            }
        }
    });

    it('picks icons for menu labels by keyword', () => {
        const cases: [string, IconId][] = [
            [ 'CHARACTER', 'person' ], [ 'INVENTORY', 'bag' ], [ 'TALENTS', 'star' ], [ 'QUESTS', 'scroll' ], [ 'MAP', 'map' ],
            [ 'DUNGEON FINDER', 'gate' ], [ 'RAID FINDER', 'skull' ], [ 'GUILD', 'banner' ], [ 'ACHIEVEMENTS', 'trophy' ],
            [ 'COLLECTIONS', 'chest' ], [ 'SETTINGS & SYSTEM', 'cog' ], [ 'NEXT (1/3)', 'arrow' ], [ '? GUIDE', 'question' ],
            [ 'AETHER CASKET', 'cauldron' ], [ 'GEM FORGE', 'gem' ], [ '\\c{blue}MAILBOX (2 NEW)\\c', 'mail' ], [ 'XYZZY', 'bullet' ],
        ];
        for (const [ label, icon ] of cases) {
            expect({ label, icon: iconFor(label) }).toEqual({ label, icon });
        }
    });
});

describe('interface text', () => {
    it('reads on/off settings as checkboxes, keeping a key hint', () => {
        expect(parseToggle('MINIMAP: ON')).toEqual({ text: 'MINIMAP', on: true });
        expect(parseToggle('MODERN HUD: OFF')).toEqual({ text: 'MODERN HUD', on: false });
        expect(parseToggle('QUEST TRACKER: ON (V)')).toEqual({ text: 'QUEST TRACKER (V)', on: true });
        expect(parseToggle('CHAT BOX: HIDDEN (/)')).toEqual({ text: 'CHAT BOX (/)', on: false });
        expect(parseToggle('SHOW HELMET [X]')).toEqual({ text: 'SHOW HELMET', on: true });
        expect(parseToggle('MINIMAP ZOOM: 40 TILES')).toBeUndefined();
        expect(parseToggle('INVENTORY')).toBeUndefined();
    });

    it('strips colour escapes, clips and wraps', () => {
        expect(plainLabel('\\c{blue}NEXT\\c')).toEqual({ text: 'NEXT', color: 'blue' });
        expect(clip('GEAR & EQUIPMENT', 8)).toBe('GEAR &..');
        expect(clip('MAP', 8)).toBe('MAP');
        expect(wrapText('A RECORD OF EVERY PLACE THOU HAST BEEN', 12)).toEqual([ 'A RECORD OF', 'EVERY PLACE', 'THOU HAST', 'BEEN' ]);
    });

    it('maps menu colours to the interface font', () => {
        expect(uiColor('yellow')).toBe('uiGold');
        expect(uiColor(undefined)).toBeUndefined();
        expect(uiColor('blue')).toBe('blue');
    });
});

describe('menu layout', () => {
    it('places the windows on screen without overlapping', () => {
        const L = wowMenuLayout(1200, 800, 3);
        const boxes = [ L.unit, L.sidebar, L.main, L.details, L.actionBar ];
        for (const b of boxes) {
            expect(b.x).toBeGreaterThanOrEqual(0);
            expect(b.y).toBeGreaterThanOrEqual(0);
            expect(b.x + b.w).toBeLessThanOrEqual(1200);
            expect(b.y + b.h).toBeLessThanOrEqual(800);
        }
        for (let i = 0; i < boxes.length; i++) {
            for (let j = i + 1; j < boxes.length; j++) {
                expect({ i, j, overlap: overlaps(boxes[i], boxes[j]) }).toEqual({ i, j, overlap: false });
            }
        }
    });

    it('lays out visible rows from the scroll position', () => {
        const rows = listRows({ x: 0, y: 10, w: 100, h: 95 }, 30, 10, 4);
        expect(rows.map((r) => r.index)).toEqual([ 4, 5, 6 ]);
        expect(rows[1].box).toEqual({ x: 0, y: 40, w: 100, h: 30 });
        expect(contains(rows[0].box, 50, 20)).toBe(true);
    });

    it('drops the first tabs when they do not all fit', () => {
        const boxes = tabBoxes({ x: 0, y: 0, w: 100, h: 10 }, [ 40, 40, 40 ], 5);
        expect(boxes[0].w).toBe(0);
        expect(boxes[1]).toMatchObject({ x: 0, w: 40 });
        expect(boxes[2]).toMatchObject({ x: 45, w: 40 });
    });
});
