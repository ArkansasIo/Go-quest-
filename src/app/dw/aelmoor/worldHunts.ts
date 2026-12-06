/**
 * More of the living world (docs/WORLD_CONTENT.md), on top of world events and the daily
 * WANTED board:
 *
 * - World bosses on a schedule: twice a day (12:00 and 20:00, for two hours) an arch-boss
 *   rises in one region. Fights there often meet it; it pays once per appearance.
 * - The weekly WANTED target: one big elite a week, tougher and richer than the dailies.
 * - Rare elites: each region has one named rare. It turns up now and then; once slain it
 *   is gone for six in-game hours. The hunt log records every rare thou hast felled.
 *
 * Pure and seeded from the clock, so every save sees the same schedule.
 */
import { REGIONS, RegionDef } from '../systems/world';
import { hashString, pick, seededRng } from '../systems/rng';
import { ARCH_BOSSES } from './worldBosses';

// ------------------------------------------------------------------------------ world bosses

/** Hours of the day a world boss rises, and how long it stays (in-game minutes). */
export const WORLD_BOSS_HOURS = [ 12, 20 ];
export const WORLD_BOSS_MINUTES = 120;
/** Chance a fight in the boss's region meets it while it is up. */
export const WORLD_BOSS_FIND_CHANCE = 0.25;
export const WORLD_BOSS_SCALE = 3.5;

export interface WorldBossSpawn {
    /** Unique per appearance: day:hour. */
    key: string;
    name: string;
    title: string;
    region: string;
    start: number;
    end: number;
}

const spawnAt = (day: number, hour: number): WorldBossSpawn => {
    const rng = seededRng(hashString(`worldboss:${day}:${hour}`));
    const boss = pick(rng, ARCH_BOSSES);
    const region = pick(rng, REGIONS).id;
    const start = day * 1440 + hour * 60;
    return { key: `${day}:${hour}`, name: boss.name.toUpperCase(), title: boss.title, region, start, end: start + WORLD_BOSS_MINUTES };
};

/** The world boss up at an in-game minute, if any. */
export const worldBossAt = (clock: number): WorldBossSpawn | undefined => {
    const day = Math.floor(clock / 1440);
    return WORLD_BOSS_HOURS.map((h) => spawnAt(day, h)).find((s) => clock >= s.start && clock < s.end);
};

/** The next world boss appearances from now (the current one first, if any). */
export const upcomingWorldBosses = (clock: number, count = 3): WorldBossSpawn[] => {
    const out: WorldBossSpawn[] = [];
    for (let day = Math.floor(clock / 1440); out.length < count; day++) {
        for (const h of WORLD_BOSS_HOURS) {
            const s = spawnAt(day, h);
            if (s.end > clock && out.length < count) {
                out.push(s);
            }
        }
    }
    return out;
};

export const worldBossFlag = (s: WorldBossSpawn): string => `worldboss:${s.key}`;

export const worldBossReward = (heroLevel: number): { gold: number; xp: number; valor: number } => ({
    gold: 400 + heroLevel * 90,
    xp: 600 + heroLevel * 140,
    valor: 25,
});

// ------------------------------------------------------------------------------ weekly WANTED

export const WEEKLY_FIND_CHANCE = 0.06;
export const WEEKLY_SCALE = 2.8;

export interface WeeklyBounty {
    week: number;
    name: string;
    title: string;
    region: string;
    enemy: string;
    gold: number;
    xp: number;
    found: boolean;
    claimed: boolean;
}

const WEEKLY_NAMES = [ 'KARGOTH', 'THE PALE STAG', 'MOTHER BRISTLE', 'GORRASH', 'IRONHIDE', 'THE WIDOW QUEEN', 'SKULLWARDEN', 'ASHTUSK' ];
const WEEKLY_TITLES = [ 'BANE OF CARAVANS', 'THE UNBROKEN', 'EATER OF KNIGHTS', 'THE LAST OF ITS KIND' ];

export const weekOf = (clock: number): number => Math.floor(clock / 1440 / 7);

/** Region levels to a base monster from the candidates (weakest first). */
export const enemyFor = (region: RegionDef, enemies: string[], offset: number): string => {
    const idx = Math.floor(region.levels[1] / 30 * (enemies.length - 1)) + offset;
    return enemies[Math.min(enemies.length - 1, Math.max(0, idx))] ?? enemies[0];
};

/** This week's big target, in a region the hero can reach. */
export const weeklyBounty = (week: number, heroLevel: number, enemies: string[]): WeeklyBounty => {
    const rng = seededRng(hashString(`weekly:${week}`));
    const reachable = REGIONS.filter((r) => r.levels[0] <= Math.max(3, heroLevel + 3));
    const region = pick(rng, reachable.length ? reachable : REGIONS);
    return {
        week,
        name: pick(rng, WEEKLY_NAMES),
        title: pick(rng, WEEKLY_TITLES),
        region: region.id,
        enemy: enemyFor(region, enemies, 1),
        gold: Math.round((500 + heroLevel * 110) * 1.5),
        xp: Math.round((800 + heroLevel * 160) * 1.5),
        found: false,
        claimed: false,
    };
};

export const weeklyFlag = (b: WeeklyBounty): string => `weekly:${b.week}`;

// ------------------------------------------------------------------------------ rare elites

export const RARE_FIND_CHANCE = 0.04;
/** In-game minutes a rare stays gone after a kill. */
export const RARE_RESPAWN_MINUTES = 360;
export const RARE_SCALE = 2.2;

export interface RareElite {
    region: string;
    name: string;
    enemy: string;
}

const RARE_FIRST = [ 'GLOOMHIDE', 'RAZORBACK', 'SILVERPELT', 'HOLLOWEYE', 'KINGSBANE', 'DREADMAW', 'BLACKSPUR', 'MOONFANG', 'EMBERHORN',
    'FROSTMANE', 'VENOMCOIL', 'GRAVEJAW' ];

/** The named rare of each region. */
export const rareElites = (enemies: string[]): RareElite[] => REGIONS.map((r, i) => ({
    region: r.id,
    // 5 shares no factor with 12, so every region gets its own name.
    name: RARE_FIRST[(i * 5 + 3) % RARE_FIRST.length],
    enemy: enemyFor(r, enemies, 2),
}));

export const rareFlag = (region: string): string => `rare:${region}`;

/** Minutes until a region's rare is back (0 when it is up). */
export const rareRespawnIn = (lastKill: number | undefined, clock: number): number =>
    lastKill === undefined ? 0 : Math.max(0, lastKill + RARE_RESPAWN_MINUTES - clock);

export const rareReward = (heroLevel: number, firstKill: boolean): { gold: number; xp: number } => {
    const f = firstKill ? 2 : 1;
    return { gold: (150 + heroLevel * 40) * f, xp: (250 + heroLevel * 60) * f };
};

// ------------------------------------------------------------------------------ state

export interface HuntState {
    weekly?: WeeklyBounty;
    /** Region -> in-game minute its rare was last slain. */
    rareKills: Record<string, number>;
    /** World boss appearances already paid. Keeps the last few. */
    bossesClaimed: string[];
    worldBossKills: number;
    weekliesClaimed: number;
}

export const createHuntState = (): HuntState => ({ rareKills: {}, bossesClaimed: [], worldBossKills: 0, weekliesClaimed: 0 });

/** Note a world boss as paid; returns false if it already was. */
export const claimWorldBoss = (state: HuntState, s: WorldBossSpawn): boolean => {
    if (state.bossesClaimed.includes(s.key)) {
        return false;
    }
    state.bossesClaimed = [ ...state.bossesClaimed, s.key ].slice(-8);
    state.worldBossKills++;
    return true;
};

/** "3h 20m" from minutes. */
export const hoursMinutes = (minutes: number): string => `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
