/**
 * Trading between players, PvE and PvP.
 *
 * - **Currencies:** PvE content (rifts, world bosses, instances, quests) pays **Valor**. The
 *   PvP arena pays **Honor**. Each has a vendor, and the exchange converts Valor, Honor and
 *   gold, with a spread.
 * - **Market:** an auction house stocked by other adventurers (simulated players), refreshed
 *   each in-game day. The hero can buy, and list their own goods. Listings sell over time:
 *   the closer to market value, the faster. Sales pay into the mailbox, less a 5% fee.
 * - **Trade codes:** real player-to-player trading with no server. Packing an item into a
 *   code removes it from the sender. Another player redeems the code once to receive it.
 * - **Arena:** PvP duels against rival adventurers whose stats match the hero's. Duels are
 *   ranked by rating (Bronze to Champion), and a lost duel is a yield, not a death.
 */
import { Rng, hashString, seededRng } from '../systems/rng';
import { GEM_FAMILIES, RUNE_FAMILIES } from '../systems/sockets';
import { BOONS } from './boonstones';

export type TradeKind = 'material' | 'gear' | 'boonstone' | 'gem' | 'rune';

export interface TradeItem {
    kind: TradeKind;
    /** Material id, gear key, boonstone id or socketable id. */
    ref: string;
    count: number;
}

export interface Listing extends TradeItem {
    id: string;
    price: number;
    seller: string;
}

export interface Rival {
    id: string;
    name: string;
    weapon: string;
    art: string;
    level: number;
    rating: number;
    /** Strength relative to the hero, 0.85-1.15. */
    edge: number;
}

export interface ArenaState {
    rating: number;
    best: number;
    wins: number;
    losses: number;
    day: number;
    rivals: Rival[];
    beaten: string[];
}

export interface TradeState {
    valor: number;
    honor: number;
    market: Listing[];
    marketDay: number;
    mine: Listing[];
    mailboxGold: number;
    mailbox: string[];
    /** Game clock of the last market tick. */
    lastTick: number;
    redeemed: string[];
    arena: ArenaState;
}

export const ARENA_START_RATING = 1000;

export const createTradeState = (): TradeState => ({
    valor: 0, honor: 0, market: [], marketDay: -1, mine: [], mailboxGold: 0, mailbox: [], lastTick: 0, redeemed: [],
    arena: { rating: ARENA_START_RATING, best: ARENA_START_RATING, wins: 0, losses: 0, day: -1, rivals: [], beaten: [] },
});

export const MARKET_FEE = 0.05;
export const MAX_LISTINGS = 10;

// ------------------------------------------------------------------------------ values

const SPECIAL_VALUE: Record<string, number> = { riftshard: 40, starsteel: 300, archember: 900 };

/** Market value of one unit; gear needs its item level. */
export const unitValue = (item: TradeItem, gearItemLevel = 0): number => {
    switch (item.kind) {
        case 'material': {
            if (SPECIAL_VALUE[item.ref]) {
                return SPECIAL_VALUE[item.ref];
            }
            const slot = parseInt(item.ref.split('_')[1] ?? '0', 10) || 0;
            return 6 * (slot + 1) * (slot + 1);
        }
        case 'boonstone': {
            const rank = parseInt(item.ref.split(':')[1] ?? '1', 10) || 1;
            return 150 * rank * rank;
        }
        case 'gem':
        case 'rune': {
            const tier = parseInt(item.ref.split('_t')[1] ?? '1', 10) || 1;
            return 30 * tier * tier;
        }
        case 'gear':
            return Math.max(20, Math.round(gearItemLevel * 8 + gearItemLevel * gearItemLevel * 0.05));
    }
};

/** Chance per in-game hour that a listing sells: faster when cheap, slow when greedy. */
export const sellChance = (price: number, value: number): number => {
    const r = value / Math.max(1, price);
    return Math.max(0.02, Math.min(0.9, 0.35 * r * r));
};

// ------------------------------------------------------------------------------ simulated players

const HANDLE_A = [ 'Iron', 'Mist', 'Ember', 'Frost', 'Shadow', 'Storm', 'Gold', 'Ash', 'Thorn', 'Star', 'Moon', 'Wolf', 'Raven', 'Dusk', 'Sun', 'Stone' ];
const HANDLE_B = [ 'fox', 'walker', 'blade', 'heart', 'song', 'fang', 'weaver', 'born', 'mane', 'shield', 'wing', 'hand', 'claw', 'seer', 'forge', 'bloom' ];

export const playerHandle = (rng: Rng): string =>
    `${HANDLE_A[Math.floor(rng() * HANDLE_A.length)]}${HANDLE_B[Math.floor(rng() * HANDLE_B.length)]}${rng() < 0.5 ? Math.floor(rng() * 99) + 1 : ''}`;

/**
 * Today's market: listings from other adventurers, suited to the hero's level.
 * @param slot Material tier (0-9) the hero is gathering at.
 * @param gearKeys Gear keys (with item levels) suitable for the hero.
 */
export const generateMarket = (day: number, slot: number, gearKeys: { key: string; itemLevel: number }[]): Listing[] => {
    const rng = seededRng(hashString(`market:${day}:${slot}`));
    const out: Listing[] = [];
    const families = [ 'ore', 'herb', 'hide', 'fiber', 'wood', 'relic', 'beast' ];
    for (let i = 0; i < 14; i++) {
        const roll = rng();
        let item: TradeItem;
        let ilvl = 0;
        if (roll < 0.45) {
            const s = Math.max(0, Math.min(9, slot + Math.floor(rng() * 3) - 1));
            item = { kind: 'material', ref: `${families[Math.floor(rng() * families.length)]}_${s}`, count: 2 + Math.floor(rng() * 8) };
        } else if (roll < 0.55) {
            item = { kind: 'material', ref: [ 'riftshard', 'riftshard', 'starsteel', 'archember' ][Math.floor(rng() * 4)], count: 1 + Math.floor(rng() * 3) };
        } else if (roll < 0.7 && gearKeys.length) {
            const g = gearKeys[Math.floor(rng() * gearKeys.length)];
            item = { kind: 'gear', ref: g.key, count: 1 };
            ilvl = g.itemLevel;
        } else if (roll < 0.82) {
            item = { kind: 'boonstone', ref: `${BOONS[Math.floor(rng() * BOONS.length)].id}:${rng() < 0.75 ? 1 : 2}`, count: 1 };
        } else {
            const tier = Math.max(1, Math.min(9, 1 + Math.floor(slot / 1.2) + Math.floor(rng() * 2)));
            const kind = rng() < 0.5 ? 'gem' : 'rune';
            const fam = (kind === 'gem' ? GEM_FAMILIES : RUNE_FAMILIES).map((f) => f.id);
            item = { kind, ref: `${fam[Math.floor(rng() * fam.length)]}_t${tier}`, count: 1 };
        }
        const value = unitValue(item, ilvl) * item.count;
        out.push({ ...item, id: `m${day}_${i}`, price: Math.max(1, Math.round(value * (0.8 + rng() * 0.6))), seller: playerHandle(rng) });
    }
    return out;
};

/** Advances the hero's listings by whole in-game hours; returns sale lines. Mutates state. */
export const tickMarket = (state: TradeState, clock: number, rng: Rng, valueOf: (l: Listing) => number): string[] => {
    const hours = Math.floor((clock - state.lastTick) / 60);
    if (hours <= 0) {
        return [];
    }
    state.lastTick += hours * 60;
    const lines: string[] = [];
    for (let h = 0; h < Math.min(hours, 48); h++) {
        for (const l of [ ...state.mine ]) {
            if (rng() < sellChance(l.price, valueOf(l))) {
                state.mine = state.mine.filter((x) => x !== l);
                const net = Math.floor(l.price * (1 - MARKET_FEE));
                state.mailboxGold += net;
                const line = `${playerHandle(rng)} bought thy ${l.count > 1 ? `${l.count}x ` : ''}${l.ref} for ${l.price}G (${net}G after fee).`;
                state.mailbox.push(line);
                lines.push(line);
            }
        }
    }
    state.mailbox = state.mailbox.slice(-20);
    return lines;
};

// ------------------------------------------------------------------------------ vendors and exchange

export type Currency = 'valor' | 'honor';

export type VendorReward =
    | { type: 'material'; id: string; count: number }
    | { type: 'keystone'; count: number }
    | { type: 'boonstone'; quality: number }
    | { type: 'gear'; setBias: number }
    | { type: 'title'; title: string; minRating?: number };

export interface VendorGood {
    id: string;
    name: string;
    cost: number;
    currency: Currency;
    reward: VendorReward;
}

export const VENDOR_GOODS: VendorGood[] = [
    { id: 'v_key', name: 'KEYSTONE', cost: 40, currency: 'valor', reward: { type: 'keystone', count: 1 } },
    { id: 'v_shards', name: 'RIFT SHARDS x10', cost: 15, currency: 'valor', reward: { type: 'material', id: 'riftshard', count: 10 } },
    { id: 'v_steel', name: 'STARSTEEL INGOT', cost: 30, currency: 'valor', reward: { type: 'material', id: 'starsteel', count: 1 } },
    { id: 'v_ember', name: 'ARCH EMBER', cost: 90, currency: 'valor', reward: { type: 'material', id: 'archember', count: 1 } },
    { id: 'v_boon', name: 'BOONSTONE CACHE', cost: 60, currency: 'valor', reward: { type: 'boonstone', quality: 0.2 } },
    { id: 'v_gear', name: 'VALOR GEAR CACHE', cost: 50, currency: 'valor', reward: { type: 'gear', setBias: 0.5 } },
    { id: 'h_gear', name: 'GLADIATOR GEAR CACHE', cost: 80, currency: 'honor', reward: { type: 'gear', setBias: 1 } },
    { id: 'h_boon', name: 'GLADIATOR BOONSTONE', cost: 140, currency: 'honor', reward: { type: 'boonstone', quality: 0.8 } },
    { id: 'h_ember', name: 'ARCH EMBER', cost: 70, currency: 'honor', reward: { type: 'material', id: 'archember', count: 1 } },
    { id: 'h_key', name: 'KEYSTONE', cost: 50, currency: 'honor', reward: { type: 'keystone', count: 1 } },
    { id: 'h_title', name: 'TITLE: GLADIATOR', cost: 250, currency: 'honor', reward: { type: 'title', title: 'Gladiator' } },
    { id: 'h_title2', name: 'TITLE: CHAMPION', cost: 600, currency: 'honor', reward: { type: 'title', title: 'Champion of the Arena', minRating: 2000 } },
];

export const vendorGoods = (currency: Currency): VendorGood[] => VENDOR_GOODS.filter((g) => g.currency === currency);

export type ExchangeId = 'valorToGold' | 'honorToGold' | 'valorToHonor' | 'honorToValor';

/** Exchange rates: what 10 units become. Gold value grows with hero level. */
export const exchangeRate = (id: ExchangeId, heroLevel: number): { pay: number; get: number } => {
    const goldPer = Math.round(20 * (1 + heroLevel / 40));
    switch (id) {
        case 'valorToGold':
            return { pay: 10, get: goldPer * 10 };
        case 'honorToGold':
            return { pay: 10, get: Math.round(goldPer * 1.5) * 10 };
        case 'valorToHonor':
            return { pay: 20, get: 10 };
        case 'honorToValor':
            return { pay: 10, get: 15 };
    }
};

// ------------------------------------------------------------------------------ trade codes

export interface TradePackage extends TradeItem {
    id: string;
    from: string;
    /** Gold sent along (or alone, with count 0). */
    gold: number;
}

const SALT = 'arklight-trade-v1';

const toBase64 = (s: string): string => {
    const bytes = new TextEncoder().encode(s);
    let bin = '';
    bytes.forEach((b) => {
        bin += String.fromCharCode(b);
    });
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const fromBase64 = (s: string): string => {
    const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
    return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
};

export const encodeTrade = (pkg: TradePackage): string => {
    const json = JSON.stringify(pkg);
    return `AEL-${toBase64(json)}-${hashString(json + SALT).toString(36)}`;
};

export const decodeTrade = (code: string): TradePackage | string => {
    const m = /^AEL-([A-Za-z0-9_-]+)-([a-z0-9]+)$/.exec(code.trim());
    if (!m) {
        return 'That is not a trade code.';
    }
    let json: string;
    try {
        json = fromBase64(m[1]);
    } catch {
        return 'That trade code is damaged.';
    }
    if (hashString(json + SALT).toString(36) !== m[2]) {
        return 'That trade code has been tampered with.';
    }
    try {
        const pkg = JSON.parse(json) as TradePackage;
        return pkg.id && pkg.kind ? pkg : 'That trade code is empty.';
    } catch {
        return 'That trade code is damaged.';
    }
};

// ------------------------------------------------------------------------------ arena

const RIVAL_WEAPONS: [string, string][] = [
    [ 'Greatsword', 'ArmoredKnight' ], [ 'Katana', 'Knight' ], [ 'Staff', 'Wizard' ], [ 'Bow', 'Warlock' ], [ 'Spear', 'AxeKnight' ],
    [ 'Dagger', 'Magician' ], [ 'Hammer', 'DemonKnight' ], [ 'Sacred Seal', 'Courtier' ], [ 'Twinblade', 'NightKnight' ], [ 'Fist', 'Werewolf' ],
];

export const ARENA_RANKS: [number, string][] = [ [ 0, 'BRONZE' ], [ 1200, 'SILVER' ], [ 1400, 'GOLD' ], [ 1600, 'PLATINUM' ], [ 1800, 'DIAMOND' ], [ 2000, 'CHAMPION' ] ];

export const arenaRank = (rating: number): string => [ ...ARENA_RANKS ].reverse().find(([ min ]) => rating >= min)![1];

/** Today's rivals: eight adventurers near the hero's level and rating. */
export const generateRivals = (day: number, heroLevel: number, rating: number): Rival[] => {
    const rng = seededRng(hashString(`arena:${day}:${Math.floor(rating / 100)}`));
    return Array.from({ length: 8 }, (u, i) => {
        const [ weapon, art ] = RIVAL_WEAPONS[Math.floor(rng() * RIVAL_WEAPONS.length)];
        const r = Math.max(0, Math.round(rating - 250 + i * 70 + (rng() - 0.5) * 60));
        return {
            id: `r${day}_${i}`, name: playerHandle(rng), weapon, art,
            level: Math.max(1, heroLevel + Math.floor(rng() * 7) - 3), rating: r,
            edge: Math.round((0.85 + (r - rating + 250) / 500 * 0.3) * 100) / 100,
        };
    }).sort((a, b) => a.rating - b.rating);
};

/** Elo change for the hero after a duel. */
export const ratingChange = (mine: number, theirs: number, won: boolean): number => {
    const expected = 1 / (1 + Math.pow(10, (theirs - mine) / 400));
    return Math.round(32 * ((won ? 1 : 0) - expected));
};

export const honorFor = (won: boolean, rating: number): number => won ? 10 + Math.floor(rating / 200) : 2;

/** A rival's battle stats, built from the hero's own so duels are even. */
export const rivalStats = (rival: Rival, hero: { attack: number; defense: number; maxHp: number; agility: number }): { hp: number; str: number; agility: number; xp: number; gp: number } => ({
    hp: Math.round(hero.maxHp * 1.6 * rival.edge),
    str: Math.round(Math.max(hero.attack * 0.85, hero.defense * 1.1) * rival.edge),
    agility: Math.round(hero.agility * rival.edge),
    xp: 0,
    gp: 0,
});
