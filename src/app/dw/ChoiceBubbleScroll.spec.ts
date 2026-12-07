import { describe, expect, it } from 'vitest';
import { ChoiceBubble } from './ChoiceBubble';

describe('ChoiceBubble scrolling', () => {
    it('fits as many rows as the height allows, at least one', () => {
        expect(ChoiceBubble.visibleRows(200, 24, 54)).toEqual(4);
        expect(ChoiceBubble.visibleRows(10, 24, 54)).toEqual(1);
    });

    it('keeps the selected row in view', () => {
        expect(ChoiceBubble.scrollTop(0, 2, 5, 20)).toEqual(0);
        expect(ChoiceBubble.scrollTop(0, 7, 5, 20)).toEqual(3);
        expect(ChoiceBubble.scrollTop(10, 4, 5, 20)).toEqual(4);
        expect(ChoiceBubble.scrollTop(0, 19, 5, 20)).toEqual(15);
        expect(ChoiceBubble.scrollTop(3, 1, 5, 3)).toEqual(0);
    });
});
