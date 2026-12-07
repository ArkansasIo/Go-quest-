import { describe, expect, it } from 'vitest';
import { compareLines } from './InventoryState';

describe('InventoryState compareLines', () => {
    it('says nothing for an item with no gear data', () => {
        expect(compareLines(undefined, { power: 5 }, 'CLUB')).toEqual([]);
    });

    it('says the slot is empty when nothing is worn', () => {
        expect(compareLines({ power: 5 }, undefined, undefined)[0].text).toContain('NOTHING WORN');
    });

    it('shows gains in green and losses in red', () => {
        const lines = compareLines({ power: 12, defense: 2 }, { power: 8, defense: 5 }, 'CLUB');
        expect(lines[0].text).toEqual('VS CLUB');
        expect(lines[1]).toEqual({ text: 'PWR +4', color: 'statIncrease' });
        expect(lines[2]).toEqual({ text: 'DEF -3', color: 'statDecrease' });
    });

    it('says when nothing changes', () => {
        expect(compareLines({}, {}, 'CAP').at(-1)!.text).toContain('NO CHANGE');
    });
});
