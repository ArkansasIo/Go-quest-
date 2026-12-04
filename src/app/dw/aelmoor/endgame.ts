/**
 * Endgame and world systems from the backlog (docs/BACKLOG_SYSTEMS.md, part 2): timed
 * keystone dungeons, raid difficulties and lockouts, the weekly vault, the Bloodtide, the
 * Gauntlet (wave survival), shrines, strongholds, battlegrounds, weather in combat, holidays,
 * world quests, flight paths and shapeshift forms. Pure and testable.
 */
import { StatMods } from '../systems/stats';
import { hashString, pick, seededRng } from '../systems/rng';
import { Weather } from './features';

const DAY_MS = 86_400_000;
/** Weeks reset on Tuesday (the epoch was a Thursday; +2 days moves the boundary). */
export const weekOf = (ms: number): number => Math.floor((ms + 2 * DAY_MS) / (7 * DAY_MS));
export const dayOf = (ms: number): number => Math.floor(ms / DAY_MS);

// ------------------------------------------------------------------------------ keystone dungeons

export interface Affix {
    id: string;
    name: string;
    blurb: string;
    trash: number;
    boss: number;
    /** Extra seconds (negative = less time). */
    time: number;
}

export const AFFIXES: Affix[] = [
    { id: 'fortified', name: 'FORTIFIED', blurb: 'Lesser foes have 30% more health.', trash: 1.3, boss: 1, time: 0 },
    { id: 'tyrannical', name: 'TYRANNICAL', blurb: 'The final boss has 40% more health.', trash: 1, boss: 1.4, time: 0 },
    { id: 'bolstering', name: 'BOLSTERING', blurb: 'Every foe is a little tougher.', trash: 1.12, boss: 1.12, time: 0 },
    { id: 'hasty', name: 'HASTY', blurb: 'The timer is 30 seconds shorter.', trash: 1, boss: 1, time: -30 },
    { id: 'grievous', name: 'GRIEVOUS', blurb: 'Foes strike harder; more time is given.', trash: 1.15, boss: 1.15, time: 20 },
    { id: 'sanguine', name: 'SANGUINE', blurb: 'Foes and boss slightly tougher.', trash: 1.08, boss: 1.2, time: 0 },
];

/** This week's two affixes (one of the first two always, plus a rotating one from key 4). */
export const weeklyAffixes = (week: number, keyLevel: number): Affix[] => {
    const main = AFFIXES[week % 2];
    if (keyLevel < 4) {
        return [ main ];
    }
    return [ main, AFFIXES[2 + week % (AFFIXES.length - 2)] ];
};

export interface KeyDungeon {
    id: string;
    name: string;
    trash: string[];
    boss: string;
    bossName: string;
}

export const KEY_DUNGEONS: KeyDungeon[] = [
    { id: 'hollow', name: 'THE HOLLOW CRYPT', trash: [ 'Skeleton', 'Ghost', 'Wraith', 'Specter' ], boss: 'WraithKnight', bossName: 'Lord of the Hollow' },
    { id: 'emberforge', name: 'EMBERFORGE DEPTHS', trash: [ 'Drakee', 'Magidrakee', 'Drakeema', 'Wyvern' ], boss: 'RedDragon', bossName: 'Forgemother Vael' },
    { id: 'sunkenspire', name: 'SUNKEN SPIRE', trash: [ 'Slime', 'RedSlime', 'Scorpion', 'Metal Scorpion' ], boss: 'Golem', bossName: 'The Drowned Colossus' },
    { id: 'wolfden', name: 'WOLFMOOR DEN', trash: [ 'Wolf', 'Wolflord', 'Werewolf', 'Druin' ], boss: 'Werewolf', bossName: 'Fang of the Moor' },
    { id: 'starfall', name: 'STARFALL OBSERVATORY', trash: [ 'Magician', 'Warlock', 'Wizard', 'Poltergeist' ], boss: 'Starwyvern', bossName: 'The Star-Eater' },
    { id: 'knightsrest', name: 'KNIGHTS\' REST', trash: [ 'Knight', 'AxeKnight', 'ArmoredKnight', 'DemonKnight' ], boss: 'ArmoredKnight', bossName: 'The Oathless King' },
];

export const KEY_TRASH_FIGHTS = 4;
export const KEY_MAX = 30;

/** Seconds allowed for a run. */
export const keyTimeLimit = (keyLevel: number, affixes: Affix[]): number =>
    300 + affixes.reduce((n, a) => n + a.time, 0) - Math.min(60, keyLevel * 2);

/** Foe strength multiplier for a key level. */
export const keyScale = (keyLevel: number): number => 1 + keyLevel * 0.1;

/** Key change after a run: +2 well within time (80%), +1 in time, -1 over time. */
export const keyUpgrade = (seconds: number, limit: number): number => seconds <= limit * 0.8 ? 2 : seconds <= limit ? 1 : -1;

export interface KeyRun {
    dungeon: string;
    level: number;
    started: number;
    fight: number;
    affixes: string[];
}

// ------------------------------------------------------------------------------ raid

export interface RaidDifficulty {
    id: string;
    name: string;
    scale: number;
    /** Rarity of the guaranteed drop. */
    rarity: number;
    unlockLevel: number;
}

export const RAID_DIFFICULTIES: RaidDifficulty[] = [
    { id: 'finder', name: 'STORY', scale: 0.8, rarity: 3, unlockLevel: 15 },
    { id: 'normal', name: 'NORMAL', scale: 1.2, rarity: 4, unlockLevel: 25 },
    { id: 'heroic', name: 'HEROIC', scale: 1.8, rarity: 5, unlockLevel: 40 },
    { id: 'mythic', name: 'MYTHIC', scale: 2.8, rarity: 6, unlockLevel: 60 },
];

export interface RaidBoss {
    id: string;
    name: string;
    art: string;
}

export const RAID_NAME = 'THE SUNDERED CITADEL';

export const RAID_BOSSES: RaidBoss[] = [
    { id: 'gatewarden', name: 'Gatewarden Orrun', art: 'Stoneman' },
    { id: 'twins', name: 'The Ashen Twins', art: 'Wizard' },
    { id: 'broodmother', name: 'Broodmother Skarra', art: 'BlueDragon' },
    { id: 'hollowking', name: 'The Hollow King', art: 'DemonKnight' },
    { id: 'sundered', name: 'Sundered Avatar', art: 'Dragonlord' },
];

export const lockoutKey = (week: number, diff: string, boss: string) => `${week}:${diff}:${boss}`;

/** A boss is open when it is not locked this week and the one before it is beaten (on any difficulty, this week). */
export const raidBossOpen = (lockouts: string[], week: number, diff: string, index: number): boolean => {
    if (lockouts.includes(lockoutKey(week, diff, RAID_BOSSES[index].id))) {
        return false;
    }
    return index === 0 || lockouts.includes(lockoutKey(week, diff, RAID_BOSSES[index - 1].id));
};

// ------------------------------------------------------------------------------ weekly vault

export type VaultRow = 'dungeons' | 'raid' | 'world';

export const VAULT_THRESHOLDS: Record<VaultRow, number[]> = {
    dungeons: [ 1, 4, 8 ],
    raid: [ 2, 4, 6 ],
    world: [ 3, 6, 10 ],
};

export interface VaultState {
    week: number;
    progress: Record<VaultRow, number>;
    /** Best key level this week (sets the dungeon row's reward). */
    bestKey: number;
    /** Week whose vault was claimed. */
    claimedWeek: number;
    /** Unclaimed slots from last week (count of unlocked slots). */
    pending: number;
}

export const createVault = (): VaultState => ({ week: -1, progress: { dungeons: 0, raid: 0, world: 0 }, bestKey: 0, claimedWeek: -1, pending: 0 });

export const vaultSlots = (v: VaultState): number =>
    (Object.keys(VAULT_THRESHOLDS) as VaultRow[]).reduce((n, row) => n + VAULT_THRESHOLDS[row].filter((t) => v.progress[row] >= t).length, 0);

/** Rolls the vault into a new week; last week's unlocked slots become claimable. */
export const rollVault = (v: VaultState, week: number): void => {
    if (v.week === week) {
        return;
    }
    v.pending = v.week >= 0 && v.week === week - 1 ? vaultSlots(v) : 0;
    v.week = week;
    v.progress = { dungeons: 0, raid: 0, world: 0 };
    v.bestKey = 0;
};

export const vaultAdd = (v: VaultState, week: number, row: VaultRow, n = 1): void => {
    rollVault(v, week);
    v.progress[row] += n;
};

// ------------------------------------------------------------------------------ the Bloodtide

/** The Bloodtide rises for the first 45 minutes of every real hour on alternate hours. */
export const bloodtideActive = (ms: number): boolean => {
    const hour = Math.floor(ms / 3_600_000);
    const minute = Math.floor(ms / 60_000) % 60;
    return hour % 2 === 0 && minute < 45;
};

export const bloodtideMinutesLeft = (ms: number): number => bloodtideActive(ms) ? 45 - Math.floor(ms / 60_000) % 60 : 0;

/** Cinders from a victory during the Bloodtide (more for bosses). */
export const cindersFor = (boss: boolean, rng: () => number): number => boss ? 25 : 3 + Math.floor(rng() * 4);

export interface TideChest {
    id: string;
    name: string;
    cost: number;
    slot?: string;
    rarityBonus: number;
}

export const TIDE_CHESTS: TideChest[] = [
    { id: 'weapon', name: 'WEAPON COFFER', cost: 75, slot: 'weapon', rarityBonus: 1 },
    { id: 'armor', name: 'ARMOR COFFER', cost: 75, slot: 'armor', rarityBonus: 1 },
    { id: 'jewel', name: 'JEWEL COFFER', cost: 100, slot: 'ring', rarityBonus: 1 },
    { id: 'tortured', name: 'TORTURED GIFT', cost: 175, rarityBonus: 2 },
];

// ------------------------------------------------------------------------------ the Gauntlet

export const GAUNTLET_FOES = [ 'Slime', 'Drakee', 'Ghost', 'Scorpion', 'Skeleton', 'Wolf', 'Wraith', 'Wolflord', 'Wyvern', 'Knight',
    'Werewolf', 'Wizard', 'DemonKnight', 'BlueDragon', 'ArmoredKnight', 'RedDragon' ];

/** The foe of a wave, and its strength: waves grow 12% each, every 5th is a champion. */
export const gauntletWave = (wave: number): { enemy: string; scale: number; champion: boolean } => {
    const champion = wave % 5 === 0;
    return {
        enemy: GAUNTLET_FOES[Math.min(GAUNTLET_FOES.length - 1, Math.floor((wave - 1) / 2))],
        scale: (0.6 + wave * 0.12) * (champion ? 1.6 : 1),
        champion,
    };
};

export const gauntletGold = (wave: number): number => 20 * wave + (wave % 5 === 0 ? 100 * wave : 0);

// ------------------------------------------------------------------------------ shrines

export interface ShrineDef {
    id: string;
    name: string;
    mods: StatMods;
    fights: number;
}

export const SHRINES: ShrineDef[] = [
    { id: 'power', name: 'SHRINE OF POWER', mods: { dmg: 25 }, fights: 8 },
    { id: 'haste', name: 'SHRINE OF HASTE', mods: { haste: 15, dodge: 5 }, fights: 8 },
    { id: 'fortune', name: 'SHRINE OF FORTUNE', mods: { gf: 60, mf: 40 }, fights: 10 },
    { id: 'lethal', name: 'SHRINE OF LETHALITY', mods: { crit: 15, critdmg: 30 }, fights: 8 },
    { id: 'wisdom', name: 'SHRINE OF WISDOM', mods: { xp: 50 }, fights: 10 },
    { id: 'warding', name: 'SHRINE OF WARDING', mods: { resist: 15, hp: 100 }, fights: 8 },
];

export const SHRINE_CHANCE = 0.06;

// ------------------------------------------------------------------------------ strongholds

export interface StrongholdDef {
    id: string;
    name: string;
    region: string;
    foes: [string, string];
    boss: string;
    bossName: string;
    level: number;
    /** The settlement it frees for flight. */
    reward: StatMods;
}

export const STRONGHOLDS: StrongholdDef[] = [
    { id: 'blackmire', name: 'BLACKMIRE KEEP', region: 'hollowmere', foes: [ 'BogOoze', 'FenHag' ], boss: 'Golem', bossName: 'The Bog Tyrant', level: 6, reward: { hp: 40 } },
    { id: 'thornhold', name: 'THORNHOLD', region: 'thornwood', foes: [ 'BriarHound', 'ThornSprite' ], boss: 'Werewolf', bossName: 'Thornlord Kaas', level: 10, reward: { dmg: 3 } },
    { id: 'saltwatch', name: 'SALTWATCH', region: 'saltreach', foes: [ 'Wrecker', 'Deckhand' ], boss: 'CoralSerpent', bossName: 'Captain Brine', level: 14, reward: { gf: 10 } },
    { id: 'cinderfort', name: 'CINDERFORT', region: 'emberwaste', foes: [ 'AshHound', 'Salamander' ], boss: 'ForgeGolem', bossName: 'Slagwarden', level: 18, reward: { resist: 3 } },
    { id: 'gravecourt', name: 'GRAVECOURT', region: 'ashenbarrows', foes: [ 'Mummy', 'Wraith' ], boss: 'WraithKnight', bossName: 'The Barrow Regent', level: 22, reward: { crit: 2 } },
    { id: 'frostgate', name: 'FROSTGATE', region: 'frostmarch', foes: [ 'SnowSerpent', 'CragGoblin' ], boss: 'BlueDragon', bossName: 'Rimefang', level: 26, reward: { mp: 20 } },
];

export const STRONGHOLD_STAGES = 3;

// ------------------------------------------------------------------------------ battlegrounds

export interface Battleground {
    id: string;
    name: string;
    blurb: string;
    /** Rounds (fights) and points per round won. */
    rounds: number;
    points: number;
    goal: number;
}

export const BATTLEGROUNDS: Battleground[] = [
    { id: 'vale', name: 'VALE OF EMBERS', blurb: 'Capture the flag: first to 3 captures.', rounds: 3, points: 1, goal: 3 },
    { id: 'basin', name: 'LANTERN BASIN', blurb: 'Hold five shrines: first to 1600.', rounds: 4, points: 400, goal: 1600 },
    { id: 'pass', name: 'IRONPASS ASSAULT', blurb: 'Storm the gate and slay the warlord.', rounds: 3, points: 1, goal: 3 },
];

export const RIVAL_NAMES = [ 'Vorrak', 'Seline', 'Draeg', 'Ilsa', 'Korvath', 'Myrel', 'Thane Ulric', 'Brannoc', 'Zhara', 'Odric' ];
export const RIVAL_ART = [ 'Knight', 'AxeKnight', 'Wizard', 'Warlock', 'DemonKnight', 'ArmoredKnight' ];

/**
 * The score of a battleground: the hero's own rounds count fully; the nine allies and ten
 * foes add points of their own (seeded so a match can be replayed in tests).
 */
export const bgScore = (bg: Battleground, heroWins: number, seed: string): { ours: number; theirs: number; won: boolean } => {
    const rng = seededRng(hashString(`bg:${seed}`));
    const allies = Math.floor(rng() * (bg.rounds + 1));
    const foes = Math.floor(rng() * (bg.rounds + 1)) + (bg.rounds - heroWins);
    const ours = Math.min(bg.goal, (heroWins + allies) * bg.points);
    const theirs = Math.min(bg.goal, foes * bg.points);
    const won = ours > theirs || ours === theirs && heroWins * 2 > bg.rounds;
    return { ours, theirs, won };
};

/** Honor and rating change from a match. */
export const bgRewards = (won: boolean, rating: number): { honor: number; rating: number } => ({
    honor: won ? 150 : 50,
    rating: won ? Math.max(8, 30 - Math.floor(rating / 100)) : -Math.max(5, Math.floor(rating / 100)),
});

export const PVP_RANKS = [ 'UNRANKED', 'COMBATANT', 'CHALLENGER', 'RIVAL', 'DUELIST', 'GLADIATOR' ];
export const pvpRank = (rating: number): string => PVP_RANKS[Math.max(0, Math.min(PVP_RANKS.length - 1, Math.floor((rating - 1000) / 200) + 1))];

// ------------------------------------------------------------------------------ weather in combat

export const WEATHER_COMBAT: Record<Weather, { mods: StatMods; blurb: string }> = {
    clear: { mods: {}, blurb: 'No effect.' },
    rain: { mods: { lightning: 15, fire: -10 }, blurb: 'Lightning +15%, fire -10%.' },
    storm: { mods: { lightning: 30, hit: -2 }, blurb: 'Lightning +30%, accuracy -2.' },
    snow: { mods: { cold: 15, haste: -3 }, blurb: 'Cold +15%, haste -3.' },
    blizzard: { mods: { cold: 30, dodge: -4 }, blurb: 'Cold +30%, dodge -4.' },
    sandstorm: { mods: { hit: -4, dodge: 4 }, blurb: 'Accuracy -4, dodge +4.' },
    ashfall: { mods: { fire: 25, resist: -3 }, blurb: 'Fire +25%, resistance -3.' },
    mist: { mods: { dodge: 6, crit: -2, necrotic: 10 }, blurb: 'Dodge +6, crit -2, necrotic +10%.' },
};

// ------------------------------------------------------------------------------ holidays

export interface Holiday {
    id: string;
    name: string;
    /** Month (1-12) and day range, inclusive; may wrap the year end. */
    from: [number, number];
    to: [number, number];
    mods: StatMods;
    foe: string;
    token: string;
    title: string;
    blurb: string;
}

export const HOLIDAYS: Holiday[] = [
    { id: 'lunar', name: 'LANTERN FESTIVAL', from: [ 1, 20 ], to: [ 2, 10 ], mods: { xp: 10 }, foe: 'Ghost', token: 'LANTERN COIN', title: 'Elder', blurb: 'Honour the elders of every town.' },
    { id: 'hearts', name: 'HEARTSWAY', from: [ 2, 7 ], to: [ 2, 20 ], mods: { heal: 10 }, foe: 'Poltergeist', token: 'ROSE PETAL', title: 'the Beloved', blurb: 'Love is in the air (and so is perfume).' },
    { id: 'bloom', name: 'NOBLEBLOOM', from: [ 3, 25 ], to: [ 4, 10 ], mods: { gf: 15 }, foe: 'Slime', token: 'PAINTED EGG', title: 'the Noble', blurb: 'Hunt painted eggs across the land.' },
    { id: 'midsummer', name: 'MIDSUMMER FIRES', from: [ 6, 21 ], to: [ 7, 5 ], mods: { fire: 15 }, foe: 'Salamander', token: 'SUMMER EMBER', title: 'Flame Warden', blurb: 'Light the bonfires of every zone.' },
    { id: 'brew', name: 'BREWFEAST', from: [ 9, 20 ], to: [ 10, 6 ], mods: { hp: 50 }, foe: 'Droll', token: 'BREW TOKEN', title: 'Brewmaster', blurb: 'Ram racing and very questionable ale.' },
    { id: 'hallow', name: 'HALLOWS\' EVE', from: [ 10, 18 ], to: [ 11, 1 ], mods: { necrotic: 15 }, foe: 'Specter', token: 'TRICKY TREAT', title: 'the Hallowed', blurb: 'Tricks, treats and a Headless Horror.' },
    { id: 'winter', name: 'WINTERVEIL', from: [ 12, 1 ], to: [ 1, 2 ], mods: { cold: 15, mf: 10 }, foe: 'SnowSerpent', token: 'FROST GIFT', title: 'Merrymaker', blurb: 'Gifts under the great tree in every capital.' },
];

const md = (m: number, d: number) => m * 100 + d;

export const activeHolidays = (date: Date): Holiday[] => {
    const now = md(date.getMonth() + 1, date.getDate());
    return HOLIDAYS.filter((h) => {
        const a = md(...h.from);
        const b = md(...h.to);
        return a <= b ? now >= a && now <= b : now >= a || now <= b;
    });
};

export const HOLIDAY_DAILY = 5;
export const HOLIDAY_TITLE_COST = 30;

// ------------------------------------------------------------------------------ world quests

export interface WorldQuest {
    id: string;
    name: string;
    kind: 'slay' | 'elite';
    enemy: string;
    count: number;
    gold: number;
    rarity: number;
}

const WQ_FOES = [ 'Slime', 'Drakee', 'Ghost', 'Scorpion', 'Skeleton', 'Wolf', 'Wraith', 'Druin', 'Magician', 'Droll', 'Knight', 'Wyvern' ];
const WQ_NAMES = [ 'CULL THE', 'THINNING THE', 'BOUNTY:', 'PEST CONTROL:', 'THREAT:', 'CLEARING THE' ];

/** Four world quests a day: three slay quests (any region) and one elite to challenge. */
export const dailyWorldQuests = (day: number, heroLevel: number): WorldQuest[] => {
    const rng = seededRng(hashString(`wq:${day}`));
    const out: WorldQuest[] = [];
    for (let i = 0; i < 4; i++) {
        const enemy = pick(rng, WQ_FOES);
        const elite = i === 3;
        out.push({
            id: `${day}:${i}`,
            name: elite ? `ELITE: ${enemy.toUpperCase()} ALPHA` : `${pick(rng, WQ_NAMES)} ${enemy.toUpperCase()}`,
            kind: elite ? 'elite' : 'slay',
            enemy,
            count: elite ? 1 : 3 + Math.floor(rng() * 4),
            gold: Math.round((elite ? 200 : 80) * (1 + heroLevel / 20)),
            rarity: elite ? 5 : 3 + Math.floor(rng() * 2),
        });
    }
    return out;
};

// ------------------------------------------------------------------------------ flight paths

export const FLIGHT_COST_PER_HOP = 15;

// ------------------------------------------------------------------------------ shapeshift forms

export interface FormDef {
    id: string;
    name: string;
    mods: StatMods;
    blurb: string;
    /** Price of the tome for heroes of other classes (shifting classes know all forms). */
    tome: number;
}

export const FORMS: FormDef[] = [
    { id: 'bear', name: 'BEAR FORM', mods: { hp: 120, block: 6, resist: 6, dodge: -4 }, blurb: 'A great bear: tough and sturdy, but slow.', tome: 800 },
    { id: 'cat', name: 'CAT FORM', mods: { crit: 8, haste: 8, dmg: 6, hp: -40 }, blurb: 'A prowling cat: quick, vicious, fragile.', tome: 800 },
    { id: 'moonkin', name: 'MOONKIN FORM', mods: { radiant: 25, mp: 40, resist: 3 }, blurb: 'Starlit owlbear: spells hit harder.', tome: 1200 },
    { id: 'wolf', name: 'WOLF FORM', mods: { haste: 5, dodge: 5, gf: 10 }, blurb: 'A swift wolf: run and hunt.', tome: 600 },
    { id: 'wyrm', name: 'WYRM FORM', mods: { fire: 20, hp: 60, critdmg: 15 }, blurb: 'Scaled drake: fire and fury.', tome: 1500 },
];

export const SHIFTER_JOBS = [ 'wildblood', 'verdant', 'beastcaller', 'scalesage', 'wyrmlancer' ];
