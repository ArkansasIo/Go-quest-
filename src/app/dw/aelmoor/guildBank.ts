/**
 * The guild hall and guild bank (docs/GUILD_HALL_AND_BANK.md):
 *
 * - **Rank permissions:** what each rank may do: gold it may take from the bank each day,
 *   which bank tabs it may use, and whether it may invite, remove and promote members. The
 *   guild master can change them.
 * - **Bank tabs:** gear stored in tabs; higher tabs are for higher ranks.
 * - **Audit log:** every deposit and withdrawal (gold or gear), by whom and on which day.
 * - **Guild hall:** five levels bought with bank gold. Each adds bank tabs and slots and a
 *   hall perk.
 * - **Online status:** simulated guildmates come and go through the day.
 */
import { hashString } from '../systems/rng';
import { StatMods } from '../systems/stats';
import type { OwnedGear } from './gearSystem';
import type { GuildMember, GuildRank, GuildState } from './guild';

export interface RankPermissions {
    /** Gold a member of this rank may withdraw per day (-1 = no limit). */
    goldPerDay: number;
    /** How many bank tabs, counting from the first, this rank may use. */
    tabs: number;
    invite: boolean;
    remove: boolean;
    promote: boolean;
}

export const DEFAULT_PERMISSIONS: Record<GuildRank, RankPermissions> = {
    'INITIATE': { goldPerDay: 0, tabs: 1, invite: false, remove: false, promote: false },
    'MEMBER': { goldPerDay: 200, tabs: 1, invite: false, remove: false, promote: false },
    'VETERAN': { goldPerDay: 500, tabs: 2, invite: true, remove: false, promote: false },
    'OFFICER': { goldPerDay: 2000, tabs: 3, invite: true, remove: true, promote: true },
    ['GUILD MASTER']: { goldPerDay: -1, tabs: 99, invite: true, remove: true, promote: true },
};

export interface HallLevel {
    level: number;
    name: string;
    cost: number;
    tabs: number;
    slotsPerTab: number;
    perk: string;
    mods: StatMods;
}

export const HALL_LEVELS: HallLevel[] = [
    { level: 0, name: 'RENTED ROOM', cost: 0, tabs: 1, slotsPerTab: 8, perk: 'A table and a lockbox.', mods: {} },
    { level: 1, name: 'MEETING HALL', cost: 2000, tabs: 2, slotsPerTab: 10, perk: '+2% XP for members.', mods: { xp: 2 } },
    { level: 2, name: 'GUILD HOUSE', cost: 6000, tabs: 3, slotsPerTab: 12, perk: '+3% gold find.', mods: { xp: 2, gf: 3 } },
    { level: 3, name: 'FORTIFIED HALL', cost: 15000, tabs: 4, slotsPerTab: 14, perk: '+25 max HP.', mods: { xp: 2, gf: 3, hp: 25 } },
    { level: 4, name: 'GREAT HALL', cost: 35000, tabs: 5, slotsPerTab: 16, perk: '+5% healing received.', mods: { xp: 2, gf: 3, hp: 25, heal: 5 } },
    { level: 5, name: 'LANTERN CITADEL', cost: 80000, tabs: 6, slotsPerTab: 20, perk: '+3% damage.', mods: { xp: 2, gf: 3, hp: 25, heal: 5, dmg: 3 } },
];

export interface BankLogEntry {
    day: number;
    who: string;
    action: 'deposit' | 'withdraw' | 'hall' | 'permissions';
    what: string;
}

export interface GuildBankState {
    tabs: OwnedGear[][];
    log: BankLogEntry[];
    /** Gold each member took today: { day, taken: { memberId: gold } }. */
    withdrawals: { day: number; taken: Record<string, number> };
    hall: number;
    permissions: Record<GuildRank, RankPermissions>;
}

export const createGuildBank = (): GuildBankState => ({
    tabs: [ [] ], log: [], withdrawals: { day: -1, taken: {} }, hall: 0,
    permissions: structuredCloneSafe(DEFAULT_PERMISSIONS),
});

function structuredCloneSafe<T>(v: T): T {
    return JSON.parse(JSON.stringify(v)) as T;
}

export const MAX_LOG = 100;

export const hallLevel = (b: GuildBankState): HallLevel => HALL_LEVELS[Math.max(0, Math.min(HALL_LEVELS.length - 1, b.hall))];

export const hallMods = (g: GuildState | undefined): StatMods => g?.bank ? hallLevel(g.bank).mods : {};

const log = (b: GuildBankState, entry: BankLogEntry) => {
    b.log.unshift(entry);
    b.log.length = Math.min(b.log.length, MAX_LOG);
};

/** Makes sure the bank has as many tabs as the hall allows. Mutates `b`. */
export const syncTabs = (b: GuildBankState) => {
    while (b.tabs.length < hallLevel(b).tabs) {
        b.tabs.push([]);
    }
};

export const canUseTab = (b: GuildBankState, rank: GuildRank, tab: number): boolean => tab < b.permissions[rank].tabs;

export type BankResult = { ok: true; message: string } | { ok: false; message: string };

export const depositItem = (b: GuildBankState, tab: number, item: OwnedGear, who: string, rank: GuildRank, day: number, name: string): BankResult => {
    syncTabs(b);
    if (!b.tabs[tab]) {
        return { ok: false, message: 'No such bank tab.' };
    }
    if (!canUseTab(b, rank, tab)) {
        return { ok: false, message: `The ${rank} rank may not use tab ${tab + 1}.` };
    }
    if (b.tabs[tab].length >= hallLevel(b).slotsPerTab) {
        return { ok: false, message: 'That tab is full. Upgrade the guild hall for more room.' };
    }
    b.tabs[tab].push(item);
    log(b, { day, who, action: 'deposit', what: name });
    return { ok: true, message: `Deposited ${name} in tab ${tab + 1}.` };
};

export const withdrawItem = (b: GuildBankState, tab: number, index: number, who: string, rank: GuildRank, day: number, name: string): BankResult & { item?: OwnedGear } => {
    if (!canUseTab(b, rank, tab)) {
        return { ok: false, message: `The ${rank} rank may not use tab ${tab + 1}.` };
    }
    const item = b.tabs[tab]?.[index];
    if (!item) {
        return { ok: false, message: 'Nothing there.' };
    }
    b.tabs[tab].splice(index, 1);
    log(b, { day, who, action: 'withdraw', what: name });
    return { ok: true, message: `Took ${name} from tab ${tab + 1}.`, item };
};

/** Gold a member may still take today. */
export const goldAllowance = (b: GuildBankState, memberId: string, rank: GuildRank, day: number): number => {
    const limit = b.permissions[rank].goldPerDay;
    if (limit < 0) {
        return Infinity;
    }
    const taken = b.withdrawals.day === day ? b.withdrawals.taken[memberId] ?? 0 : 0;
    return Math.max(0, limit - taken);
};

/** Records gold moving in or out (positive = deposit). Mutates `b`. */
export const recordGold = (b: GuildBankState, memberId: string, who: string, amount: number, day: number) => {
    if (amount < 0) {
        if (b.withdrawals.day !== day) {
            b.withdrawals = { day, taken: {} };
        }
        b.withdrawals.taken[memberId] = (b.withdrawals.taken[memberId] ?? 0) - amount;
    }
    log(b, { day, who, action: amount >= 0 ? 'deposit' : 'withdraw', what: `${Math.abs(amount)} gold` });
};

/** Buys the next hall level with bank gold. Mutates the guild. */
export const upgradeHall = (g: GuildState, who: string, day: number): BankResult => {
    const b = g.bank ??= createGuildBank();
    const next = HALL_LEVELS[b.hall + 1] as HallLevel | undefined;
    if (!next) {
        return { ok: false, message: 'The guild hall is already a LANTERN CITADEL.' };
    }
    if (g.bankGold < next.cost) {
        return { ok: false, message: `The ${next.name} costs ${next.cost} gold from the guild bank (it holds ${g.bankGold}).` };
    }
    g.bankGold -= next.cost;
    b.hall = next.level;
    syncTabs(b);
    log(b, { day, who, action: 'hall', what: `built the ${next.name}` });
    return { ok: true, message: `The guild now gathers in the ${next.name}! ${next.perk}` };
};

/** Changes one permission of a rank (the guild master's own rank cannot be limited). Mutates `b`. */
export const setPermission = <K extends keyof RankPermissions>(b: GuildBankState, rank: GuildRank, key: K, value: RankPermissions[K], who: string, day: number): BankResult => {
    if (rank === 'GUILD MASTER') {
        return { ok: false, message: 'The guild master can always do everything.' };
    }
    b.permissions[rank] = { ...b.permissions[rank], [key]: value };
    log(b, { day, who, action: 'permissions', what: `${rank} ${key} = ${String(value)}` });
    return { ok: true, message: `${rank}: ${key} is now ${String(value)}.` };
};

/** Whether a simulated guildmate is online now: they keep a few hours a day, the same each day. */
export const isOnline = (m: GuildMember, hour: number): boolean => {
    const start = hashString(m.id) % 24;
    const span = 3 + hashString(`${m.id}:span`) % 6;
    return (hour - start + 24) % 24 < span;
};

/**
 * A day of guildmates using the bank, within their rank's limits: most deposit a little,
 * some officers and veterans take gold out. Mutates the guild; returns how many entries.
 */
export const simulateBankDay = (g: GuildState, day: number): number => {
    const b = g.bank ??= createGuildBank();
    let n = 0;
    for (const m of g.members) {
        const roll = hashString(`${m.id}:${day}`) % 100;
        if (roll < 12) {
            const amount = 10 + roll * 5;
            g.bankGold += amount;
            recordGold(b, m.id, m.name, amount, day);
            n++;
        } else if (roll > 95) {
            const want = Math.min(g.bankGold, 50 + (roll - 95) * 40, goldAllowance(b, m.id, m.rank, day));
            if (want > 0) {
                g.bankGold -= want;
                recordGold(b, m.id, m.name, -want, day);
                n++;
            }
        }
    }
    return n;
};
