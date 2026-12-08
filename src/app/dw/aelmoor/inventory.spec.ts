import { describe, expect, it } from 'vitest';
import { seededRng } from '../systems/rng';
import { MAX_RARITY, RARITY_NAMES, RARITY_PRICE, RARITY_STAT, defaultRarity, rarityFloor, rarityItemLevel, rollRarity } from './rarity';
import {
    INTEREST_CAP, PACK_BASE, VAULT_TAB_SLOTS, VaultState, createBank, packCapacity, payInterest, stashAdd, stashUsed, vaultAdd, vaultCapacity, vaultTake,
} from './bank';
import { gearPrice, sellPrice } from './vendors';

describe('rarity 1-9', () => {
    it('has nine grades with rising stats and prices', () => {
        expect(RARITY_NAMES).toHaveLength(MAX_RARITY);
        for (let i = 1; i < 9; i++) {
            expect(RARITY_STAT[i]).toBeGreaterThan(RARITY_STAT[i - 1]);
            expect(RARITY_PRICE[i]).toBeGreaterThan(RARITY_PRICE[i - 1]);
        }
        expect(rarityItemLevel(1)).toBeLessThan(0);
        expect(rarityItemLevel(9)).toBe(105);
    });

    it('floors set and legendary pieces and favours higher grades with a bonus', () => {
        expect(rarityFloor({ legendary: true })).toBe(6);
        expect(rarityFloor({ set: 'x' })).toBe(4);
        expect(defaultRarity({})).toBe(2);
        const rng = seededRng(5);
        const plain = Array.from({ length: 2000 }, () => rollRarity(rng));
        const boosted = Array.from({ length: 2000 }, () => rollRarity(rng, 3));
        const avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
        expect(avg(boosted)).toBeGreaterThan(avg(plain));
        expect(Math.min(...Array.from({ length: 200 }, () => rollRarity(rng, 0, 4)))).toBe(4);
    });

    it('prices gear by rarity and buys at a quarter', () => {
        expect(gearPrice({ baseCost: 100 }, 2)).toBe(100);
        expect(gearPrice({ baseCost: 100 }, 6)).toBe(700);
        expect(sellPrice({ baseCost: 100 }, 2)).toBe(25);
    });
});

describe('bank and vault', () => {
    it('stacks items, holds gear with rarity and respects capacity', () => {
        const b = createBank();
        expect(packCapacity(b)).toBe(PACK_BASE);
        expect(vaultCapacity(b)).toBe(VAULT_TAB_SLOTS);
        expect(vaultAdd(b, { kind: 'material', ref: 'ore_1', count: 3 })).toBe(true);
        expect(vaultAdd(b, { kind: 'material', ref: 'ore_1', count: 2 })).toBe(true);
        expect(b.vault).toHaveLength(1);
        expect(b.vault[0].count).toBe(5);
        for (let i = 0; i < VAULT_TAB_SLOTS - 1; i++) {
            expect(vaultAdd(b, { kind: 'gear', ref: `g${i}`, count: 1, rarity: 5 })).toBe(true);
        }
        expect(vaultAdd(b, { kind: 'gear', ref: 'extra', count: 1 })).toBe(false);
        expect(vaultTake(b, 1, 1)?.rarity).toBe(5);
        expect(vaultTake(b, 0, 2)?.count).toBe(2);
        expect(b.vault[0].count).toBe(3);
    });

    it('pays daily interest with a cap', () => {
        const b = createBank();
        b.gold = 1000;
        expect(payInterest(b, 1)).toBe(10);
        expect(payInterest(b, 1)).toBe(0);
        b.gold = 10_000_000;
        expect(payInterest(b, 2)).toBe(INTEREST_CAP);
    });

    it('keeps stash tabs independent and allows stacking on a full tab', () => {
        const stash: VaultState = { tabs: 2, vault: [] };
        expect(stashAdd(stash, { kind: 'material', ref: 'ore', count: 2 }, 0)).toBe(true);
        for (let i = 1; i < VAULT_TAB_SLOTS; i++) {
            expect(stashAdd(stash, { kind: 'gear', ref: `g${i}`, count: 1 }, 0)).toBe(true);
        }
        expect(stashAdd(stash, { kind: 'material', ref: 'ore', count: 1 }, 0)).toBe(true);
        expect(stashAdd(stash, { kind: 'gear', ref: 'extra', count: 1 }, 0)).toBe(false);
        expect(stashAdd(stash, { kind: 'material', ref: 'ore', count: 4 }, 1)).toBe(true);
        expect(stashUsed(stash, 0)).toBe(VAULT_TAB_SLOTS);
        expect(stashUsed(stash, 1)).toBe(1);
        expect(stash.vault.filter((entry) => entry.ref === 'ore').map((entry) => entry.count)).toEqual([ 3, 4 ]);
        expect(stashAdd(stash, { kind: 'gear', ref: 'bad', count: 1 }, 2)).toBe(false);
    });
});
