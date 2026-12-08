import { existsSync } from 'fs';
import { resolve } from 'path';
import { describe, expect, it } from 'vitest';
import equipment from '../../../../public/res/equipment.json';
import { ITEM_ICON_IDS, gearIcon, stackIcon } from './itemIcons';

describe('item pictures', () => {
    it('has a file for every picture', () => {
        for (const id of ITEM_ICON_IDS) {
            expect(existsSync(resolve(__dirname, '../../../../public/res/items', `${id}.png`))).toBe(true);
        }
    });

    it('gives every weapon class its own picture', () => {
        const classes = new Set(Object.values(equipment.weapons).map((w) => (w as { class?: string }).class));
        const pictures = [ ...classes ].map((c) => gearIcon('weapon', { class: c }));
        expect(new Set(pictures).size).toEqual(classes.size);
    });

    it('picks armour by weight and falls back sensibly', () => {
        expect(gearIcon('helm', { armorClass: 'plate' })).toEqual('helm_plate');
        expect(gearIcon('armor', { armorClass: 'chain' })).toEqual('armor_chain');
        expect(gearIcon('greaves')).toEqual('greaves_leather');
        expect(gearIcon('weapon', { class: 'Laser Sword' })).toEqual('weapon_straight_sword');
        expect(gearIcon('ring')).toEqual('ring');
        expect(stackIcon('gem')).toEqual('gem');
        expect(stackIcon('mystery')).toEqual('material');
    });
});
