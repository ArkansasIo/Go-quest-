/**
 * Shop rules: who a vendor serves and at what price, daily purchase limits, and restocking.
 * See docs/VENDORS_AND_NPC_AI.md.
 *
 * - **Service by standing:** with the faction that holds the region, HATED or HOSTILE heroes are
 *   refused, UNFRIENDLY heroes pay 15% more, NEUTRAL pays list price, and FRIENDLY and better get
 *   the existing discount (5-20%).
 * - **Daily limits:** supplies can be bought a few times a day per shop; gear stock is one of
 *   each. What was bought is saved, so reloading does not restock a shop.
 * - **Restock:** everything resets at the start of the next in-game day.
 */
import type { FactionStanding } from './factions';

export type VendorAccess = 'refused' | 'surcharge' | 'normal';

export const SURCHARGE_PCT = 15;

/** Supplies a hero may buy from one shop per in-game day. */
export const DAILY_SUPPLY_LIMIT = 5;

export const vendorAccess = (standing: FactionStanding | undefined): VendorAccess => {
    switch (standing) {
        case 'HATED':
        case 'HOSTILE':
            return 'refused';
        case 'UNFRIENDLY':
            return 'surcharge';
        default:
            return 'normal';
    }
};

/** A price with the standing surcharge (the discount for good standing is applied elsewhere). */
export const surchargedPrice = (price: number, access: VendorAccess): number =>
    access === 'surcharge' ? Math.ceil(price * (1 + SURCHARGE_PCT / 100)) : price;

export const REFUSAL_LINE = 'The shopkeeper will not deal with thee. Mend thy standing with the local faction first.';

/** What has been bought today, saved with the character. */
export interface VendorLedger {
    day: number;
    /** Gear stock ids bought today. */
    sold: string[];
    /** Purchases today by "shop:item" key. */
    bought: Record<string, number>;
}

export const createVendorLedger = (day: number): VendorLedger => ({ day, sold: [], bought: {} });

/** The ledger for today: a new day restocks every shop. */
export const ledgerFor = (ledger: VendorLedger | undefined, day: number): VendorLedger =>
    ledger?.day === day ? ledger : createVendorLedger(day);

export const purchaseKey = (shopId: string, itemId: string): string => `${shopId}:${itemId}`;

/** How many more of an item a shop will sell today. */
export const remainingToday = (ledger: VendorLedger, shopId: string, itemId: string, limit = DAILY_SUPPLY_LIMIT): number =>
    Math.max(0, limit - (ledger.bought[purchaseKey(shopId, itemId)] ?? 0));

/** Records a purchase. Mutates the ledger. */
export const recordPurchase = (ledger: VendorLedger, shopId: string, itemId: string) => {
    const key = purchaseKey(shopId, itemId);
    ledger.bought[key] = (ledger.bought[key] ?? 0) + 1;
};

/** "5H 20M" until the next in-game day (the clock counts minutes; a day is 1440). */
export const restockLabel = (clockMinutes: number, minutesPerDay = 1440): string => {
    const inDay = (clockMinutes % minutesPerDay + minutesPerDay) % minutesPerDay;
    const left = minutesPerDay - inDay;
    const h = Math.floor(left / 60);
    const m = Math.floor(left % 60);
    return h > 0 ? `${h}H ${m}M` : `${m}M`;
};
