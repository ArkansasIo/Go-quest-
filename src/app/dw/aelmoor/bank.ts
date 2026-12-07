/**
 * The bank, the vault and the pack.
 *
 * - **Pack:** the hero carries up to PACK_BASE gear pieces. Pack upgrades from item vendors add
 *   10 slots each, up to PACK_MAX.
 * - **Bank:** a Banker stands in every town, city and village. They keep gold and pay 1%
 *   interest per in-game day, at most 5,000 a day.
 * - **Vault:** each hero has a personal vault reachable from any Banker.
 * - **Stash:** heroes on the same account and realm share a tabbed stash.
 *   Both hold gear, materials, gems, runes and boonstones and can be expanded to six tabs.
 */
import { TradeItem } from './trading';

export interface VaultEntry extends TradeItem {
    /** Gear rarity (1-9). */
    rarity?: number;
    /** Zero-based shared stash tab; absent for personal vault entries. */
    tab?: number;
}

export interface VaultState {
    vault: VaultEntry[];
    tabs: number;
}

export interface BankState extends VaultState {
    gold: number;
    /** In-game day interest was last paid. */
    interestDay: number;
    /** Extra pack slots bought. */
    packBonus: number;
}

export const PACK_BASE = 40;
export const PACK_STEP = 10;
export const PACK_MAX = 100;
export const VAULT_TAB_SLOTS = 30;
export const MAX_VAULT_TABS = 6;
export const INTEREST_RATE = 0.01;
export const INTEREST_CAP = 5000;

export const createBank = (): BankState => ({ gold: 0, interestDay: 0, vault: [], tabs: 1, packBonus: 0 });

export const packCapacity = (b: BankState | undefined): number => Math.min(PACK_MAX, PACK_BASE + (b?.packBonus ?? 0));

export const packUpgradeCost = (b: BankState): number => 500 * Math.pow(2, b.packBonus / PACK_STEP);

export const vaultCapacity = (b: VaultState): number => b.tabs * VAULT_TAB_SLOTS;

export const vaultTabCost = (b: VaultState): number => 1000 * Math.pow(4, b.tabs - 1);

/** Slots used: each gear piece takes one; stacks of the same thing share one. */
export const vaultUsed = (b: VaultState): number => b.vault.length;

export const stashUsed = (b: VaultState, tab: number): number =>
    b.vault.filter((entry) => (entry.tab ?? 0) === tab).length;

/** Adds to a particular stash tab without moving or stacking items in other tabs. */
export const stashAdd = (b: VaultState, item: VaultEntry, tab: number): boolean => {
    if (!Number.isInteger(tab) || tab < 0 || tab >= b.tabs) return false;
    if (item.kind !== 'gear') {
        const stack = b.vault.find((entry) => (entry.tab ?? 0) === tab && entry.kind === item.kind && entry.ref === item.ref);
        if (stack) {
            stack.count += item.count;
            return true;
        }
    }
    if (stashUsed(b, tab) >= VAULT_TAB_SLOTS) return false;
    b.vault.push({ ...item, tab });
    return true;
};

/** Pays interest for whole in-game days since it was last paid. Returns the interest paid. */
export const payInterest = (b: BankState, day: number): number => {
    if (day <= b.interestDay) {
        return 0;
    }
    const days = Math.min(30, day - b.interestDay);
    let paid = 0;
    for (let i = 0; i < days; i++) {
        const gain = Math.min(INTEREST_CAP, Math.floor(b.gold * INTEREST_RATE));
        b.gold += gain;
        paid += gain;
    }
    b.interestDay = day;
    return paid;
};

/** Adds to the vault, stacking non-gear items. Returns false when the vault is full. */
export const vaultAdd = (b: VaultState, item: VaultEntry, fits?: (item: VaultEntry) => boolean): boolean => {
    if (item.kind !== 'gear') {
        const stack = b.vault.find((v) => v.kind === item.kind && v.ref === item.ref);
        if (stack) {
            stack.count += item.count;
            return true;
        }
    }
    // the personal vault passes its grid check; the shared stash counts slots
    if (fits ? !fits(item) : vaultUsed(b) >= vaultCapacity(b)) {
        return false;
    }
    b.vault.push({ ...item });
    return true;
};

/** Takes `count` from a vault entry (removing it when empty). */
export const vaultTake = (b: VaultState, index: number, count: number): VaultEntry | undefined => {
    const entry = b.vault[index];
    if (!entry) {
        return undefined;
    }
    const n = Math.min(count, entry.count);
    entry.count -= n;
    if (entry.count <= 0) {
        b.vault.splice(index, 1);
    }
    return { ...entry, count: n };
};
