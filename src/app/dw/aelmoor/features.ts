/**
 * Living-world and progression systems inspired by modern MMORPGs and ARPGs:
 *
 * - Weapon mastery: every weapon class levels up as you fight with it (1-200), with passive
 *   bonuses and a perk every 5 levels.
 * - Day and night: a 24-minute day. Nights are dark, monsters are fiercer, rewards are richer,
 *   and field bosses walk the land.
 * - Weather: each biome rolls its own weather every few in-game hours.
 * - Contracts: three daily contracts (slay, explore, guardian) from any Lantern Keeper.
 * - Monster collection: every kind of monster defeated adds to a permanent bonus.
 * - Field bosses: one per kingdom, abroad at night, once per in-game day.
 *
 * Everything here is pure logic so it can be unit-tested; DwGame and the states wire it in.
 */
import { StatMods, addMods } from '../systems/stats';
import { hashString, pick, seededRng } from '../systems/rng';
import { LEGACY_ZONE_COUNT, REGIONS, ZONES, getRegion } from '../systems/world';

// ------------------------------------------------------------------ weapon mastery

export const MASTERY_MAX = 200;

/** Mastery experience needed to reach a level. */
export const masteryXpFor = (level: number): number => Math.round(30 * level * level);

export const masteryLevel = (xp: number): number => {
    let level = 0;
    while (level < MASTERY_MAX && xp >= masteryXpFor(level + 1)) {
        level++;
    }
    return level;
};

/** Perks earned every 5 mastery levels. */
export const MASTERY_PERKS: { level: number; name: string; mods: StatMods }[] = [
    { level: 5, name: 'FAMILIAR GRIP', mods: { crit: 2 } },
    { level: 10, name: 'PRACTISED FORM', mods: { haste: 4 } },
    { level: 15, name: 'KEEN EDGE', mods: { critdmg: 15 } },
    { level: 20, name: 'BLOODED', mods: { leech: 2 } },
    { level: 25, name: 'MASTERFUL', mods: { dmg: 8 } },
    { level: 30, name: 'GRANDMASTER', mods: { crit: 4, critdmg: 25 } },
];

/**
 * Bonuses for a mastery level: +1% damage per level to 30 and +0.5% per level after, +1
 * attack every 3 levels, plus the perks earned. Mastery points for the weapon's tree come on
 * top (mastery.ts).
 */
export const masteryMods = (level: number): StatMods =>
    addMods({ dmg: Math.min(level, 30) + Math.max(0, level - 30) * 0.5, hit: Math.floor(level / 3) },
        ...MASTERY_PERKS.filter((p) => p.level <= level).map((p) => p.mods));

// ------------------------------------------------------------------ day and night

/** Real milliseconds per in-game minute: a full day lasts 24 real minutes. */
export const MS_PER_GAME_MINUTE = 1000;
export const MINUTES_PER_DAY = 24 * 60;

export type DayPhase = 'dawn' | 'day' | 'dusk' | 'night';

export interface TimeOfDay {
    day: number;
    hour: number;
    minute: number;
    phase: DayPhase;
}

export const timeOfDay = (gameMinutes: number): TimeOfDay => {
    const day = Math.floor(gameMinutes / MINUTES_PER_DAY) + 1;
    const inDay = (gameMinutes % MINUTES_PER_DAY + MINUTES_PER_DAY) % MINUTES_PER_DAY;
    const hour = Math.floor(inDay / 60);
    const minute = Math.floor(inDay % 60);
    const phase: DayPhase = hour >= 5 && hour < 7 ? 'dawn' : hour >= 7 && hour < 18 ? 'day' : hour >= 18 && hour < 20 ? 'dusk' : 'night';
    return { day, hour, minute, phase };
};

export const isNight = (gameMinutes: number): boolean => timeOfDay(gameMinutes).phase === 'night';

/** How dark the overworld is (0 = full day, ~0.55 = deep night). */
export const darkness = (gameMinutes: number): number => {
    const inDay = (gameMinutes % MINUTES_PER_DAY + MINUTES_PER_DAY) % MINUTES_PER_DAY;
    const h = inDay / 60;
    if (h >= 7 && h < 18) {
        return 0;
    }
    if (h >= 18 && h < 20) {
        return (h - 18) / 2 * 0.55;
    }
    if (h >= 5 && h < 7) {
        return (7 - h) / 2 * 0.55;
    }
    return 0.55;
};

/** Night makes monsters fiercer and rewards richer. */
export const NIGHT_SCALE = { hp: 1.2, str: 1.15, rewards: 1.3 };

export const clockLabel = (gameMinutes: number): string => {
    const t = timeOfDay(gameMinutes);
    return `DAY ${t.day} ${String(t.hour).padStart(2, '0')}:${String(t.minute).padStart(2, '0')}`;
};

// ------------------------------------------------------------------ weather

export type Weather = 'clear' | 'rain' | 'storm' | 'snow' | 'blizzard' | 'sandstorm' | 'ashfall' | 'mist';

const WEATHER_BY_BIOME: Record<string, Weather[]> = {
    grassland: [ 'clear', 'clear', 'rain', 'storm' ], forest: [ 'clear', 'rain', 'mist', 'clear' ], hills: [ 'clear', 'rain', 'clear' ],
    mountain: [ 'clear', 'snow', 'mist' ], desert: [ 'clear', 'clear', 'sandstorm' ], badlands: [ 'clear', 'sandstorm' ],
    swamp: [ 'mist', 'rain', 'mist', 'clear' ], coast: [ 'clear', 'rain', 'storm' ], volcanic: [ 'ashfall', 'clear', 'ashfall' ],
    tundra: [ 'snow', 'clear', 'blizzard', 'snow' ], jungle: [ 'rain', 'clear', 'storm', 'mist' ], blight: [ 'mist', 'clear', 'mist' ],
    crystal: [ 'clear', 'clear', 'mist' ], dusk: [ 'mist', 'mist', 'storm' ],
    lanternwood: [ 'mist', 'clear', 'rain', 'mist' ], siltsong: [ 'mist', 'rain', 'storm', 'mist' ],
    mirrorglass: [ 'clear', 'mist', 'storm', 'clear' ],
};

/** Weather for a biome: changes every 3 in-game hours, the same for everyone at that time. */
export const weatherFor = (biome: string | undefined, gameMinutes: number): Weather => {
    const options = WEATHER_BY_BIOME[biome ?? ''] ?? [ 'clear' ];
    const block = Math.floor(gameMinutes / 180);
    return pick(seededRng(hashString(`${biome}:${block}`)), options);
};

export const WEATHER_LABEL: Record<Weather, string> = {
    clear: 'CLEAR', rain: 'RAIN', storm: 'STORM', snow: 'SNOW', blizzard: 'BLIZZARD', sandstorm: 'SANDSTORM', ashfall: 'ASHFALL', mist: 'MIST',
};

// ------------------------------------------------------------------ contracts

export type ContractKind = 'slay' | 'explore' | 'guardian';

export interface Contract {
    id: string;
    kind: ContractKind;
    title: string;
    /** Region for slay contracts, zone index for explore contracts. */
    target: string;
    goal: number;
    progress: number;
    rewardGold: number;
    rewardXp: number;
    claimed: boolean;
}

/** Calendar day key (contracts reset each real day). */
export const dayKey = (date = new Date()): string => `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;

/** Three contracts for a day, suited to the hero's level. */
export const generateContracts = (key: string, heroLevel: number): Contract[] => {
    const rng = seededRng(hashString(`contracts:${key}`));
    const capped = Math.min(30, heroLevel);
    const suitable = REGIONS.filter((r) => r.levels[0] <= capped + 2);
    const region = suitable[Math.floor(rng() * suitable.length)] ?? REGIONS[0];
    const zones = ZONES.filter((z) => z.minLevel <= capped + 3);
    const zone = zones[Math.floor(rng() * zones.length)] ?? ZONES[0];
    const scale = Math.max(1, heroLevel);
    return [
        { id: `${key}:slay`, kind: 'slay', title: `Thin the monsters of ${region.name}`, target: region.id, goal: 8 + Math.floor(rng() * 5),
            progress: 0, rewardGold: 40 * scale, rewardXp: 30 * scale, claimed: false },
        { id: `${key}:explore`, kind: 'explore', title: `Scout ${zone.name}`, target: String(zone.index), goal: 1,
            progress: 0, rewardGold: 30 * scale, rewardXp: 25 * scale, claimed: false },
        { id: `${key}:guardian`, kind: 'guardian', title: 'Defeat a guardian, tyrant or field boss', target: '', goal: 1,
            progress: 0, rewardGold: 80 * scale, rewardXp: 60 * scale, claimed: false },
    ];
};

/** Advances matching contracts; returns those that just completed. */
export const advanceContracts = (contracts: Contract[], event: { kind: ContractKind; target?: string }): Contract[] => {
    const done: Contract[] = [];
    for (const c of contracts) {
        if (c.kind !== event.kind || c.progress >= c.goal || c.target && event.target !== c.target) {
            continue;
        }
        c.progress++;
        if (c.progress >= c.goal) {
            done.push(c);
        }
    }
    return done;
};

export const contractLine = (c: Contract): string =>
    `${c.claimed ? '*' : c.progress >= c.goal ? '!' : ''}${c.kind.toUpperCase()} ${c.progress}/${c.goal}`;

// ------------------------------------------------------------------ monster collection

export interface CollectionTier {
    count: number;
    name: string;
    mods: StatMods;
}

/** Bonuses for registering kinds of monsters in the collection (cumulative). */
export const COLLECTION_TIERS: CollectionTier[] = [
    { count: 10, name: 'NOVICE HUNTER', mods: { hp: 10 } },
    { count: 25, name: 'TRACKER', mods: { dmg: 3 } },
    { count: 40, name: 'MONSTER SCHOLAR', mods: { crit: 2, xp: 5 } },
    { count: 60, name: 'BESTIARIST', mods: { resist: 3, gf: 10 } },
    { count: 80, name: 'WARDEN OF THE WILD', mods: { dmg: 5, hp: 30 } },
    { count: 100, name: 'LORD OF THE HUNT', mods: { crit: 3, critdmg: 20, mf: 15 } },
];

export const collectionMods = (uniqueKinds: number): StatMods =>
    addMods(...COLLECTION_TIERS.filter((t) => uniqueKinds >= t.count).map((t) => t.mods));

// ------------------------------------------------------------------ field bosses

export interface FieldBoss {
    id: string;
    name: string;
    kingdom: string;
    region: string;
    /** Enemy key for art and base stats. */
    base: string;
    scale: number;
    level: number;
}

/** One field boss per kingdom. They roam at night and return each in-game day. */
export const FIELD_BOSSES: FieldBoss[] = [
    { id: 'fb_lanternhold', name: 'Old Thornback', kingdom: 'lanternhold', region: 'elderwood', base: 'Druinlord', scale: 2.4, level: 8 },
    { id: 'fb_stonekin', name: 'The Cairn Colossus', kingdom: 'stonekin', region: 'greypeak', base: 'Stoneman', scale: 2.2, level: 14 },
    { id: 'fb_fenmarch', name: 'Mother of Eels', kingdom: 'fenmarch', region: 'hollowmere', base: 'Magiwyvern', scale: 2.4, level: 12 },
    { id: 'fb_saltreach', name: 'The Tidecaller', kingdom: 'saltreach', region: 'saltreach', base: 'CoralSerpent', scale: 2.4, level: 18 },
    { id: 'fb_concord', name: 'Cinderjaw', kingdom: 'concord', region: 'emberwaste', base: 'RedDragon', scale: 2.0, level: 22 },
    { id: 'fb_crystal', name: 'The Prism Behemoth', kingdom: 'crystal', region: 'silverhaven', base: 'PrismWyrm', scale: 2.4, level: 27 },
];

/** Flag set when a field boss falls; it returns the next in-game day. */
export const fieldBossFlag = (boss: FieldBoss, gameMinutes: number): string => `fieldboss:${boss.id}:${timeOfDay(gameMinutes).day}`;

/** Where a field boss stands: the centre of its region's farthest zone from town. */
export const fieldBossZone = (boss: FieldBoss) => {
    const zones = ZONES.filter((z) => z.index < LEGACY_ZONE_COUNT && z.country === boss.region && z.row !== undefined);
    return zones.sort((a, b) => b.minLevel - a.minLevel)[0];
};

export const regionLabel = (id: string): string => getRegion(id)?.name ?? id;
