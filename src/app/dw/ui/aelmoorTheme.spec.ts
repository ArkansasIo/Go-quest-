import { describe, expect, it } from 'vitest';
import { boxAt, titlePlateBoxes } from '@/app/dw/ui/aelmoorTheme';
import { TITLE_MENU, titleButtonBoxes, titleStartBox } from '@/app/dw/TitleScreenState';
import { setTitleIntent, takeTitleIntent } from '@/app/dw/titleIntent';

describe('aelmoorTheme', () => {

    it('stacks title plates centred on a column', () => {
        const boxes = titlePlateBoxes(3, 500, 100, 200, 40, 50);
        expect(boxes).toEqual([
            { x: 400, y: 100, w: 200, h: 40 },
            { x: 400, y: 150, w: 200, h: 40 },
            { x: 400, y: 200, w: 200, h: 40 },
        ]);
    });

    it('finds the box under a point', () => {
        const boxes = titlePlateBoxes(2, 100, 0, 100, 20, 30);
        expect(boxAt(boxes, 100, 10)).toEqual(0);
        expect(boxAt(boxes, 60, 35)).toEqual(1);
        expect(boxAt(boxes, 100, 25)).toEqual(-1);
        expect(boxAt(boxes, 10, 10)).toEqual(-1);
    });
});

describe('title screen layout', () => {

    it('has one button per menu entry, over the painted buttons', () => {
        const boxes = titleButtonBoxes(1200, 800);
        expect(boxes).toHaveLength(TITLE_MENU.length);
        boxes.forEach((b) => {
            expect(b.x + b.w / 2).toBeCloseTo(905);
            expect(b.x).toBeGreaterThan(0);
            expect(b.y + b.h).toBeLessThan(800);
        });
    });

    it('offers new game, continue, load game, options and credits once START is pressed', () => {
        expect([ ...TITLE_MENU ]).toEqual([ 'New Game', 'Continue', 'Load Game', 'Options', 'Credits' ]);
        expect(titleButtonBoxes(1200, 800)[0].y).toBeCloseTo(503);
    });

    it('puts the START button among the painted buttons', () => {
        const start = titleStartBox(1200, 800);
        const boxes = titleButtonBoxes(1200, 800);
        expect(start.x + start.w / 2).toBeCloseTo(905);
        expect(start.y).toBeGreaterThan(boxes[0].y);
        expect(start.y + start.h).toBeLessThan(boxes[boxes.length - 1].y + boxes[boxes.length - 1].h);
    });

    it('scales with the screen', () => {
        const big = titleButtonBoxes(2400, 1600)[1];
        const normal = titleButtonBoxes(1200, 800)[1];
        expect(big.x).toBeCloseTo(normal.x * 2);
        expect(big.h).toBeCloseTo(normal.h * 2);
    });
});

describe('titleIntent', () => {

    it('is handed over once', () => {
        setTitleIntent('new');
        expect(takeTitleIntent()).toEqual('new');
        expect(takeTitleIntent()).toBeUndefined();
    });
});
