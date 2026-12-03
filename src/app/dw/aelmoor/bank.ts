/**
 * The bank, the vault and the pack.
 *
 * - **Pack:** the hero carries up to PACK_BASE gear pieces. Pack upgrades from item vendors add
 *   10 slots each, up to PACK_MAX.
 * - **Bank:** a Banker stands in every town, city and village. They keep gold and pay 1%
 *   interest per in-game day, at most 5,000 a day.
 * - **Vault:** one shared vault holds gear (with its rarity), materials, gems, runes and
 *   boonstones, reachable from any Banker. It starts with one tab of 30 slots; more tabs can
 *   be bought, up to 6.
 */
import { TradeItem } from './trading';

export interface VaultEntry extends TradeItem {
    /** Gear rarity (1-9). */
    rarity?: number;
}

export interface BankState {
    gold: number;
    /** In-game day interest was last paid. */
    interestDay: number;
    vault: VaultEntry[];
    tabs: number;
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

export const vaultCapacity = (b: BankState): number => b.tabs * VAULT_TAB_SLOTS;

export const vaultTabCost = (b: BankState): number => 1000 * Math.pow(4, b.tabs - 1);

/** Slots used: each gear piece takes one; stacks of the same thing share one. */
export const vaultUsed = (b: BankState): number => b.vault.length;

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
export const vaultAdd = (b: BankState, item: VaultEntry): boolean => {
    if (item.kind !== 'gear') {
        const stack = b.vault.find((v) => v.kind === item.kind && v.ref === item.ref);
        if (stack) {
            stack.count += item.count;
            return true;
        }
    }
    if (vaultUsed(b) >= vaultCapacity(b)) {
        return false;
    }
    b.vault.push({ ...item });
    return true;
};

/** Takes `count` from a vault entry (removing it when empty). */
export const vaultTake = (b: BankState, index: number, count: number): VaultEntry | undefined => {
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
