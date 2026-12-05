import { describe, expect, it } from 'vitest';
import { memoryStore } from './accounts';
import {
    MAX_ATTUNED, SIGNS_NEEDED, WORLDS, WORLD_ITEMS, advanceHunt, claimItem, guardianScale, heldCount, holderOf, releaseItems, worldItemMods,
    worldPower, worldUnlockLevel,
} from './worldItems';

const alive = () => true;

describe('world items of Yggdrasil', () => {
    it('has 78 items on 13 worlds, six each', () => {
        expect(WORLD_ITEMS).toHaveLength(78);
        expect(WORLDS).toHaveLength(13);
        expect(WORLDS.every((w) => WORLD_ITEMS.filter((i) => i.world === w).length === 6)).toBe(true);
        expect(new Set(WORLD_ITEMS.map((i) => i.id)).size).toBe(78);
    });

    it('opens worlds by level and grows stronger along the tree', () => {
        expect(worldUnlockLevel(WORLDS[0])).toBe(10);
        expect(worldUnlockLevel(WORLDS[12])).toBe(58);
        const first = WORLD_ITEMS.find((i) => i.world === WORLDS[0] && i.category === 'weapon');
        const last = WORLD_ITEMS.find((i) => i.world === WORLDS[12] && i.category === 'weapon');
        expect(worldItemMods(last ?? WORLD_ITEMS[0]).dmg ?? 0).toBeGreaterThan(worldItemMods(first ?? WORLD_ITEMS[0]).dmg ?? 0);
        expect(guardianScale(last ?? WORLD_ITEMS[0])).toBeGreaterThan(guardianScale(first ?? WORLD_ITEMS[0]));
        expect(WORLD_ITEMS.every((i) => (worldItemMods(i).saves ?? 0) > 0)).toBe(true);
        expect(MAX_ATTUNED).toBe(3);
    });

    it('gives each category its world power, and only consumables are spent', () => {
        const kinds = new Set(WORLD_ITEMS.map((i) => worldPower(i).kind));
        expect([ ...kinds ].sort()).toEqual([ 'barrier', 'erase', 'renew', 'strike', 'stun', 'transmute' ]);
        expect(WORLD_ITEMS.filter((i) => worldPower(i).consumed).every((i) => i.category === 'consumable')).toBe(true);
    });

    it('runs the hunt: signs, guardian, return', () => {
        let p = { stage: 'investigate' as const, signs: 0 } as Parameters<typeof advanceHunt>[0];
        p = advanceHunt(p, 'guardian');
        expect(p.stage).toBe('investigate');
        for (let i = 0; i < SIGNS_NEEDED; i++) {
            p = advanceHunt(p, 'victory');
        }
        expect(p.stage).toBe('challenge');
        p = advanceHunt(p, 'victory');
        expect(p.stage).toBe('challenge');
        p = advanceHunt(p, 'guardian');
        expect(p.stage).toBe('return');
        expect(advanceHunt(p, 'return').stage).toBe('done');
    });

    it('allows one holder per realm, freed when released or the save is gone', () => {
        const store = memoryStore();
        const id = WORLD_ITEMS[0].id;
        expect(claimItem(store, 'emberfall', id, 'save-a', 'Ash', alive).ok).toBe(true);
        const taken = claimItem(store, 'emberfall', id, 'save-b', 'Bram', alive);
        expect(taken.ok).toBe(false);
        expect(!taken.ok && taken.holder.hero).toBe('Ash');
        expect(claimItem(store, 'duskmoor', id, 'save-b', 'Bram', alive).ok).toBe(true);
        expect(claimItem(store, 'emberfall', id, 'save-b', 'Bram', (s) => s !== 'save-a').ok).toBe(true);
        expect(holderOf(store, 'emberfall', id, alive)?.hero).toBe('Bram');
        expect(heldCount(store, 'emberfall', alive)).toBe(1);
        expect(releaseItems(store, 'emberfall', 'save-b')).toBe(1);
        expect(holderOf(store, 'emberfall', id, alive)).toBeUndefined();
    });
});
