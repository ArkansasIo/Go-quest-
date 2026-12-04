/**
 * Social, economy and companion systems from the backlog (docs/BACKLOG_SYSTEMS.md, part 3):
 * chat channels, the auction house, guild sieges, war mode, profession specializations and
 * crafting orders, pet expeditions, mercenaries with rapport, account-wide progress, pet
 * battles and follower missions. The player-to-player parts (trade window, co-op battles,
 * whispers, war-mode attacks, group finder listings and auction listings) ride the multiplayer
 * link (Multiplayer.ts). Pure and testable.
 */
import { StatMods } from '../systems/stats';
import { Rng, hashString, pick, seededRng } from '../systems/rng';
import { PETS, PetDef } from './pets';

// ------------------------------------------------------------------------------ chat

export const CHAT_CHANNELS = [ 'say', 'party', 'trade', 'lfg', 'guild' ] as const;
export type ChatChannel = typeof CHAT_CHANNELS[number];
export const CHANNEL_COLOR: Record<ChatChannel | 'whisper', string> = {
    say: '#ffffff', party: '#7db8ff', trade: '#ffb070', lfg: '#9dff9d', guild: '#5fe05f', whisper: '#ff8ff0',
};

// ------------------------------------------------------------------------------ trade window

export interface TradeItem {
    slot: string;
    key: string;
    rarity: number;
}

export interface TradeOffer {
    gold: number;
    items: TradeItem[];
    locked: boolean;
}

export const MAX_TRADE_ITEMS = 6;
export const emptyOffer = (): TradeOffer => ({ gold: 0, items: [], locked: false });

/** Changing either side unlocks both, so nobody is surprised by a swapped item. */
export const tradeChanged = (mine: TradeOffer, theirs: TradeOffer): void => {
    mine.locked = false;
    theirs.locked = false;
};

export const tradeReady = (mine: TradeOffer, theirs: TradeOffer): boolean => mine.locked && theirs.locked;

// ------------------------------------------------------------------------------ auction house

export interface AuctionListing {
    id: string;
    seller: string;
    slot: string;
    rarity: number;
    price: number;
    /** Set for a player's own (or a peer's) real item. */
    key?: string;
}

const AH_SELLERS = [ 'Goldmane', 'Fenwick', 'Mirabel', 'Old Harrow', 'Quillon', 'Sable', 'Tamsin', 'Vex' ];
const AH_SLOTS = [ 'weapon', 'armor', 'shield', 'helm', 'gauntlets', 'greaves', 'ring', 'amulet', 'cloak', 'belt' ];

export const fairPrice = (rarity: number, level: number): number => Math.round(40 * 1.9 ** rarity * (1 + level / 15));

/** Twelve NPC listings a day, priced around fair value. */
export const npcListings = (day: number, level: number): AuctionListing[] => {
    const rng = seededRng(hashString(`ah:${day}`));
    return Array.from({ length: 12 }, (u, i) => {
        const rarity = 2 + Math.floor(rng() * rng() * 6);
        return { id: `npc:${day}:${i}`, seller: pick(rng, AH_SELLERS), slot: pick(rng, AH_SLOTS), rarity, price: Math.round(fairPrice(rarity, level) * (0.8 + rng() * 0.6)) };
    });
};

/** Chance an own listing sells after a fight: cheap items go fast. */
export const sellChance = (price: number, rarity: number, level: number): number =>
    Math.max(0.02, Math.min(0.6, 0.25 * fairPrice(rarity, level) / Math.max(1, price)));

export const AH_CUT = 0.05;
export const MAX_OWN_LISTINGS = 8;

// ------------------------------------------------------------------------------ guild sieges

export interface SiegeCastle {
    id: string;
    name: string;
    rival: string;
    level: number;
    tax: number;
    mods: StatMods;
}

export const CASTLES: SiegeCastle[] = [
    { id: 'emberkeep', name: 'EMBERKEEP', rival: 'The Crimson Oath', level: 10, tax: 120, mods: { dmg: 4 } },
    { id: 'tidewall', name: 'TIDEWALL', rival: 'Salt & Iron', level: 20, tax: 240, mods: { gf: 15 } },
    { id: 'starhold', name: 'STARHOLD', rival: 'The Last Lanterns', level: 30, tax: 400, mods: { xp: 10, mf: 10 } },
];

export const SIEGE_PHASES = [ 'OUTER GATE', 'THE WALLS', 'THE KEEP' ];
export const SIEGE_ART = [ 'Stoneman', 'ArmoredKnight', 'DemonKnight' ];

/** Guildmates' share of the siege: a 0-100 score from guild size and level. */
export const guildSiegeScore = (members: number, guildLevel: number, seed: string): number => {
    const rng = seededRng(hashString(`siege:${seed}`));
    return Math.min(100, Math.round(members * 4 + guildLevel * 6 + rng() * 25));
};

/** The siege is won if the hero takes the keep and the guild holds its ground (score 40+). */
export const siegeWon = (phasesWon: number, guildScore: number): boolean => phasesWon >= SIEGE_PHASES.length && guildScore >= 40;

// ------------------------------------------------------------------------------ war mode

export const WAR_MODE_MODS: StatMods = { xp: 10, gf: 10 };

// ------------------------------------------------------------------------------ professions

export interface Specialization {
    id: string;
    profession: string;
    name: string;
    mods: StatMods;
    blurb: string;
}

const S = (profession: string, id: string, name: string, mods: StatMods, blurb: string): Specialization => ({ id: `${profession}:${id}`, profession, name, mods, blurb });

export const SPECIALIZATIONS: Specialization[] = [
    S('alchemy', 'potions', 'POTION MASTER', { heal: 15 }, 'Potions heal more.'), S('alchemy', 'transmute', 'TRANSMUTER', { gf: 15 }, 'Turn base matter into gold.'),
    S('cooking', 'feast', 'FEASTMAKER', { hp: 60 }, 'Hearty meals.'), S('cooking', 'spice', 'SPICE SAGE', { haste: 4 }, 'Fiery spices quicken thee.'),
    S('blacksmithing', 'temper', 'TEMPERER', { block: 3 }, 'Better tempers.'), S('blacksmithing', 'edge', 'EDGEWRIGHT', { dmg: 5 }, 'Sharper edges.'),
    S('armorsmithing', 'plate', 'PLATEWRIGHT', { resist: 4 }, 'Thicker plate.'), S('armorsmithing', 'ward', 'WARDSMITH', { saves: 6 }, 'Warded armor.'),
    S('weaponsmithing', 'blades', 'BLADEMASTER SMITH', { crit: 3 }, 'Keen blades.'), S('weaponsmithing', 'hafts', 'HAFTWRIGHT', { critdmg: 12 }, 'Heavy hafts.'),
    S('tailoring', 'spellcloth', 'SPELLWEAVER', { mp: 30 }, 'Spellcloth robes.'), S('tailoring', 'shadow', 'SHADOWWEAVER', { dodge: 4 }, 'Cloth of shadow.'),
    S('leatherwork', 'hunter', 'HUNTSMAN', { hit: 3 }, 'Hunter\'s leathers.'), S('leatherwork', 'drake', 'DRAKEHIDE', { fire: 12, cold: 12 }, 'Drakehide wards.'),
    S('jewelcrafting', 'gems', 'GEMCUTTER', { mf: 15 }, 'Lucky gems.'), S('jewelcrafting', 'settings', 'SETTER', { xp: 8 }, 'Masterful settings.'),
    S('enchanting', 'weapon', 'WEAPON ENCHANTER', { lightning: 15 }, 'Charged blades.'), S('enchanting', 'armor', 'ARMOR ENCHANTER', { thorns: 15 }, 'Barbed wards.'),
    S('runecarving', 'war', 'WAR RUNES', { dmg: 4, hit: 1 }, 'Runes of war.'), S('runecarving', 'warding', 'WARDING RUNES', { resist: 3, hp: 30 }, 'Runes of warding.'),
];

const GATHER_SPECS = (profession: string): Specialization[] => [
    S(profession, 'bounty', 'BOUNTIFUL', { gf: 8 }, 'More from every node.'), S(profession, 'rare', 'RARE FINDER', { mf: 8 }, 'Rarer finds.'),
];

export const specsFor = (profession: string): Specialization[] => {
    const own = SPECIALIZATIONS.filter((s) => s.profession === profession);
    return own.length ? own : GATHER_SPECS(profession);
};

export const getSpec = (id: string): Specialization | undefined => {
    const [ profession ] = id.split(':');
    return specsFor(profession).find((s) => s.id === id);
};

export interface CraftOrder {
    id: string;
    patron: string;
    material: string;
    count: number;
    gold: number;
    renown: number;
}

const PATRONS = [ 'Captain Hale', 'Lady Vessa', 'Brother Amis', 'Quartermaster Dunn', 'Mistress Orla', 'Old Tobin' ];

/** Three crafting orders a day: deliver materials (from the families thy level gathers) for gold and renown. */
export const dailyOrders = (day: number, slot: number, families: string[]): CraftOrder[] => {
    const rng = seededRng(hashString(`orders:${day}`));
    return Array.from({ length: 3 }, (u, i) => {
        const family = pick(rng, families);
        const s = Math.max(0, slot - Math.floor(rng() * 2));
        const count = 3 + Math.floor(rng() * 5);
        return { id: `${day}:${i}`, patron: pick(rng, PATRONS), material: `${family.toLowerCase()}_${s}`, count, gold: Math.round(count * (30 + s * 25)), renown: 10 + s * 2 };
    });
};

/** Renown needed for each specialization point (the first at 50, then 200, 500). */
export const SPEC_RENOWN = [ 50, 200, 500 ];
export const specPoints = (renown: number): number => SPEC_RENOWN.filter((r) => renown >= r).length;

// ------------------------------------------------------------------------------ pet expeditions

export interface Expedition {
    id: string;
    name: string;
    minutes: number;
    minLevel: number;
    gold: number;
    materials: string;
}

export const EXPEDITIONS: Expedition[] = [
    { id: 'meadow', name: 'SUNNY MEADOW', minutes: 15, minLevel: 1, gold: 60, materials: 'HERB' },
    { id: 'woods', name: 'WHISPERING WOODS', minutes: 30, minLevel: 5, gold: 140, materials: 'WOOD' },
    { id: 'caves', name: 'GLITTER CAVES', minutes: 60, minLevel: 10, gold: 320, materials: 'ORE' },
    { id: 'shore', name: 'SHIPWRECK SHORE', minutes: 120, minLevel: 15, gold: 700, materials: 'SALVAGE' },
    { id: 'ruins', name: 'SKY RUINS', minutes: 240, minLevel: 20, gold: 1600, materials: 'RELIC' },
];

export interface ActiveExpedition {
    pet: string;
    expedition: string;
    ends: number;
}

/** Rewards scale with the pet's level and rarity. */
export const expeditionReward = (e: Expedition, pet: PetDef, petLevel: number): { gold: number; count: number; xp: number } => ({
    gold: Math.round(e.gold * (1 + petLevel / 25) * (1 + (pet.rarity - 1) * 0.25)),
    count: 1 + Math.floor(e.minutes / 30) + pet.rarity - 1,
    xp: Math.round(e.minutes * 2),
});

// ------------------------------------------------------------------------------ mercenaries

export interface MercDef {
    id: string;
    name: string;
    job: string;
    cost: number;
    blurb: string;
}

export const MERCS: MercDef[] = [
    { id: 'brakka', name: 'BRAKKA', job: 'warden', cost: 500, blurb: 'A scarred shield-wall veteran who never yields ground.' },
    { id: 'lirien', name: 'LIRIEN', job: 'cantor', cost: 500, blurb: 'A wandering cantor whose hymns knit flesh.' },
    { id: 'kestrel', name: 'KESTREL', job: 'strider', cost: 500, blurb: 'A sharp-eyed archer with a dry wit.' },
    { id: 'morwen', name: 'MORWEN', job: 'arcanist', cost: 700, blurb: 'A tower-exile who burns too bright.' },
];

export const RAPPORT_LEVELS = [ 0, 25, 75, 150, 300, 500 ];
export const rapportLevel = (r: number): number => RAPPORT_LEVELS.filter((x) => r >= x).length - 1;

/** What a mercenary's bond grants thee at each rapport level. */
export const RAPPORT_BONUS: StatMods[] = [ {}, { hp: 30 }, { hp: 30, dmg: 3 }, { hp: 60, dmg: 3, resist: 2 }, { hp: 60, dmg: 6, resist: 3 }, { hp: 100, dmg: 8, resist: 4, crit: 2 } ];

// ------------------------------------------------------------------------------ account-wide

export interface AccountData {
    heroes: Record<string, { name: string; level: number; job: string } | undefined>;
    titles: string[];
    pets: string[];
    forms: string[];
    gold: number;
}

export const ACCOUNT_KEY = 'aelmoor.account';

export const emptyAccount = (): AccountData => ({ heroes: {}, titles: [], pets: [], forms: [], gold: 0 });

const union = (a: string[], b: string[]) => [ ...new Set([ ...a, ...b ]) ];

export const mergeAccount = (acc: AccountData, id: string, hero: { name: string; level: number; job: string }, titles: string[], pets: string[], forms: string[]): AccountData => ({
    ...acc,
    heroes: { ...acc.heroes, [id]: hero },
    titles: union(acc.titles, titles),
    pets: union(acc.pets, pets),
    forms: union(acc.forms, forms),
});

/** Account bonus: +2% xp and gold per hero of level 20+ (max +20%), plus 1% per 10 account titles. */
export const accountMods = (acc: AccountData): StatMods => {
    const veterans = Object.values(acc.heroes).filter((h) => (h?.level ?? 0) >= 20).length;
    const bonus = Math.min(20, veterans * 2);
    const titles = Math.floor(acc.titles.length / 10);
    return bonus + titles ? { xp: bonus + titles, gf: bonus } : {};
};

export const parseAccount = (raw: string | null): AccountData => {
    if (!raw) {
        return emptyAccount();
    }
    try {
        const x = JSON.parse(raw) as Partial<AccountData>;
        return { ...emptyAccount(), ...x };
    } catch {
        return emptyAccount();
    }
};

// ------------------------------------------------------------------------------ pet battles

export type PetMove = 'attack' | 'special' | 'guard';
export const PET_MOVES: PetMove[] = [ 'attack', 'special', 'guard' ];

export interface BattlePet {
    id: string;
    name: string;
    level: number;
    hp: number;
    maxHp: number;
    power: number;
    speed: number;
    /** Special charge: usable every 3 rounds. */
    cooldown: number;
}

export const battlePet = (def: PetDef, level: number): BattlePet => {
    const maxHp = Math.round((40 + level * 8) * (1 + (def.rarity - 1) * 0.15));
    return { id: def.id, name: def.name, level, hp: maxHp, maxHp, power: Math.round((8 + level * 2) * (1 + (def.rarity - 1) * 0.15)), speed: hashString(def.id) % 10 + level, cooldown: 0 };
};

/** One exchange between two pets. Returns log lines. */
export const petRound = (a: BattlePet, am: PetMove, b: BattlePet, bm: PetMove, rng: Rng): string[] => {
    const lines: string[] = [];
    const hit = (x: BattlePet, xm: PetMove, y: BattlePet, ym: PetMove) => {
        if (x.hp <= 0 || xm === 'guard') {
            if (xm === 'guard') {
                lines.push(`${x.name} guards.`);
            }
            return;
        }
        let dmg = Math.round(x.power * (0.85 + rng() * 0.3));
        if (xm === 'special') {
            if (x.cooldown > 0) {
                dmg = Math.round(dmg * 0.6);
            } else {
                dmg *= 2;
                x.cooldown = 3;
            }
        }
        if (ym === 'guard') {
            dmg = Math.round(dmg / 3);
        }
        y.hp = Math.max(0, y.hp - dmg);
        lines.push(`${x.name} ${xm === 'special' ? 'unleashes a special' : 'attacks'}: ${dmg}.`);
    };
    const first = a.speed >= b.speed;
    if (first) {
        hit(a, am, b, bm);
        hit(b, bm, a, am);
    } else {
        hit(b, bm, a, am);
        hit(a, am, b, bm);
    }
    a.cooldown = Math.max(0, a.cooldown - 1);
    b.cooldown = Math.max(0, b.cooldown - 1);
    return lines;
};

/** The trainer AI: special when ready, guard when low, otherwise attack. */
export const trainerMove = (p: BattlePet, rng: Rng): PetMove => p.cooldown === 0 ? 'special' : p.hp < p.maxHp * 0.3 && rng() < 0.5 ? 'guard' : 'attack';

export interface Trainer {
    id: string;
    name: string;
    team: string[];
    level: number;
    gold: number;
}

export const TRAINERS: Trainer[] = [
    { id: 'tilly', name: 'LITTLE TILLY', team: [ 'jelly', 'flapper' ], level: 2, gold: 40 },
    { id: 'gorm', name: 'FARMER GORM', team: [ 'tiny', 'rusty', 'nibbles' ], level: 6, gold: 90 },
    { id: 'seraphine', name: 'SERAPHINE', team: [ 'ember', 'frosty', 'sparky' ], level: 12, gold: 200 },
    { id: 'old_marrow', name: 'OLD MARROW', team: [ 'gloom', 'howler', 'dozer' ], level: 18, gold: 400 },
    { id: 'grandmaster', name: 'GRANDMASTER ILO', team: [ 'blaze', 'stormy', 'phoenix' ], level: 25, gold: 1000 },
];

export const trainerTeam = (t: Trainer): BattlePet[] =>
    t.team.map((id) => PETS.find((p) => p.id === id)).filter((p): p is PetDef => !!p).map((p) => battlePet(p, t.level));

// ------------------------------------------------------------------------------ follower missions

export interface Follower {
    id: string;
    name: string;
    level: number;
    trait: string;
    busyUntil: number;
}

export const FOLLOWER_TRAITS = [ 'BRAWLER', 'SCOUT', 'SCHOLAR', 'HEALER', 'TREASURE HUNTER' ];
const FOLLOWER_NAMES = [ 'Aldo', 'Brin', 'Cassia', 'Dorn', 'Edda', 'Faro', 'Gwen', 'Hob', 'Isolde', 'Jory', 'Kael', 'Lysa' ];

export const recruitFollower = (seed: string): Follower => {
    const rng = seededRng(hashString(`follower:${seed}`));
    return { id: seed, name: pick(rng, FOLLOWER_NAMES), level: 1, trait: pick(rng, FOLLOWER_TRAITS), busyUntil: 0 };
};

export const FOLLOWER_COST = 400;
export const MAX_FOLLOWERS = 6;

export interface Mission {
    id: string;
    name: string;
    minutes: number;
    level: number;
    /** The trait that counters the mission's threat (+25% success). */
    counter: string;
    gold: number;
    rarity: number;
}

const MISSION_NAMES = [ 'ESCORT THE CARAVAN', 'SCOUT THE PASS', 'RECOVER THE TOME', 'CLEAR THE MINE', 'NIGHT WATCH', 'HUNT THE BEAST', 'MAP THE RUINS', 'TEND THE WOUNDED' ];

export const dailyMissions = (day: number): Mission[] => {
    const rng = seededRng(hashString(`missions:${day}`));
    return Array.from({ length: 4 }, (u, i) => {
        const level = 1 + Math.floor(rng() * 10);
        const minutes = [ 10, 30, 60, 120 ][i];
        return { id: `${day}:${i}`, name: pick(rng, MISSION_NAMES), minutes, level, counter: pick(rng, FOLLOWER_TRAITS), gold: Math.round(minutes * 4 * (1 + level / 5)), rarity: 2 + Math.floor(i / 2) + (level > 7 ? 1 : 0) };
    });
};

/** Success chance for a team on a mission. */
export const missionChance = (m: Mission, team: Follower[]): number => {
    if (!team.length) {
        return 0;
    }
    const lvl = team.reduce((n, f) => n + f.level, 0) / team.length;
    const base = 0.35 + (lvl - m.level) * 0.08 + (team.length - 1) * 0.15;
    return Math.max(0.05, Math.min(1, base + (team.some((f) => f.trait === m.counter) ? 0.25 : 0)));
};
