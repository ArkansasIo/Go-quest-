import { describe, expect, it } from 'vitest';
import {
    DAILY_SUPPLY_LIMIT, createVendorLedger, ledgerFor, recordPurchase, remainingToday, restockLabel, surchargedPrice, vendorAccess,
} from './vendorRules';

describe('vendor rules', () => {
    it('refuses hated and hostile heroes and charges unfriendly ones more', () => {
        expect(vendorAccess('HATED')).toBe('refused');
        expect(vendorAccess('HOSTILE')).toBe('refused');
        expect(vendorAccess('UNFRIENDLY')).toBe('surcharge');
        expect(vendorAccess('NEUTRAL')).toBe('normal');
        expect(vendorAccess('EXALTED')).toBe('normal');
        expect(vendorAccess(undefined)).toBe('normal');
        expect(surchargedPrice(100, 'surcharge')).toBe(115);
        expect(surchargedPrice(100, 'normal')).toBe(100);
    });

    it('limits supplies per shop per day', () => {
        const ledger = createVendorLedger(3);
        for (let i = 0; i < DAILY_SUPPLY_LIMIT; i++) {
            expect(remainingToday(ledger, 'brecconary', 'elixir')).toBe(DAILY_SUPPLY_LIMIT - i);
            recordPurchase(ledger, 'brecconary', 'elixir');
        }
        expect(remainingToday(ledger, 'brecconary', 'elixir')).toBe(0);
        expect(remainingToday(ledger, 'garinham', 'elixir')).toBe(DAILY_SUPPLY_LIMIT);
        expect(remainingToday(ledger, 'brecconary', 'bandage')).toBe(DAILY_SUPPLY_LIMIT);
    });

    it('keeps today\'s ledger and starts a fresh one on a new day', () => {
        const ledger = createVendorLedger(3);
        ledger.sold.push('shop:3:1');
        expect(ledgerFor(ledger, 3)).toBe(ledger);
        expect(ledgerFor(ledger, 4)).toEqual({ day: 4, sold: [], bought: {} });
        expect(ledgerFor(undefined, 1).day).toBe(1);
    });

    it('says how long until restock', () => {
        expect(restockLabel(0)).toBe('24H 0M');
        expect(restockLabel(1440 + 23 * 60 + 30)).toBe('30M');
        expect(restockLabel(10 * 60)).toBe('14H 0M');
    });
});
