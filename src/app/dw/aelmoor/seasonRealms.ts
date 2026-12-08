/**
 * Season realms, in the style of an ARPG's seasonal and eternal realms.
 *
 * - The seasonal realm (STARFALL) runs one season at a time: a new one every quarter (seasons.ts),
 *   numbered from the first, Season 1 in January 2027. Before then the realm runs a PRESEASON.
 * - A character made on the seasonal realm belongs to that season. It starts fresh, with its own
 *   shared stash for the season, +25% XP and gold, and the season's **blessing**: bonuses that
 *   grow in three ranks as the hero claims chapters of the season journey (3, 6 and 9).
 * - When the season ends, its characters **move to the eternal realm** (EMBERFALL) with
 *   everything they carry, and their season stash is poured into the eternal stash (whatever
 *   does not fit waits in a season chest and is tried again later). Blessings stay behind.
 *
 * Pure rules; AdventureLog.migrateEndedSeasons does the moving.
 */
import { SEASONS, seasonFor, seasonKey } from '../systems/seasons';
import { StatMods } from '../systems/stats';
import { REALMS, getRealm } from './accounts';
import type { VaultEntry, VaultState } from './bank';

export const ETERNAL_REALM = REALMS[0].id;
export const FIRST_SEASON_YEAR = 2027;
/** Journey chapters claimed for each blessing rank. */
export const BLESSING_CHAPTERS = [ 3, 6, 9 ];

export const isSeasonalRealm = (realm: string | undefined): boolean => getRealm(realm).type === 'SEASONAL';

/** Season 1 is January-March 2027, one more each quarter; 0 is the preseason before it. */
export const seasonNumber = (date: Date): number =>
    Math.max(0, (date.getUTCFullYear() - FIRST_SEASON_YEAR) * 4 + Math.floor(date.getUTCMonth() / 3) + 1);

/** "SEASON 1", or "PRESEASON" before Season 1. */
export const seasonLabel = (date: Date): string => seasonNumber(date) ? `SEASON ${seasonNumber(date)}` : 'PRESEASON';

/** "S1" for the realm list, or "PRE" before Season 1. */
export const seasonTag = (date: Date): string => seasonNumber(date) ? `S${seasonNumber(date)}` : 'PRE';

/** When the current season ends: the first moment of the next quarter (UTC). */
export const seasonEnds = (date: Date): Date => {
    const quarter = Math.floor(date.getUTCMonth() / 3);
    return new Date(Date.UTC(date.getUTCFullYear() + (quarter === 3 ? 1 : 0), (quarter + 1) % 4 * 3, 1));
};

/** Whole days until the season ends (at least 0). */
export const seasonDaysLeft = (date: Date): number => Math.max(0, Math.ceil((seasonEnds(date).getTime() - date.getTime()) / 86_400_000));

export interface SeasonBlessing {
    name: string;
    blurb: string;
    /** Bonuses at ranks 1, 2 and 3 (each replaces the last). */
    ranks: [ StatMods, StatMods, StatMods ];
}

/** The blessing of each season, by season id (seasons.ts). */
export const BLESSINGS: Record<string, SeasonBlessing> = {
    emberfall: { name: 'BLESSING OF EMBERS', blurb: 'Thy blows burn hotter.', ranks: [ { fire: 10 }, { fire: 20, dmg: 5 }, { fire: 35, dmg: 10, critdmg: 15 } ] },
    frostwake: { name: 'BLESSING OF FROST', blurb: 'Winter hardens thee.', ranks: [ { cold: 10 }, { cold: 20, resist: 3 }, { cold: 35, resist: 6, fortify: 10 } ] },
    greentide: { name: 'BLESSING OF THE GROVE', blurb: 'Life wells up within.', ranks: [ { heal: 10 }, { heal: 20, regen: 1 }, { heal: 30, regen: 2, hp: 80 } ] },
    suncrown: { name: 'BLESSING OF THE SUN', blurb: 'The storm runs in thy veins.', ranks: [ { lightning: 10 }, { lightning: 20, haste: 3 }, { lightning: 35, haste: 6, cdr: 5 } ] },
};

export const blessingFor = (date: Date): SeasonBlessing => BLESSINGS[seasonFor(date).id] ?? BLESSINGS[SEASONS[0].id];

/** The blessing rank (0-3) for a number of claimed journey chapters. */
export const blessingRank = (chaptersClaimed: number): number => BLESSING_CHAPTERS.filter((n) => chaptersClaimed >= n).length;

/** The blessing's bonuses at a rank (none at rank 0). */
export const blessingMods = (blessing: SeasonBlessing, rank: number): StatMods => rank > 0 ? blessing.ranks[Math.min(3, rank) - 1] : {};

/** "STARFALL S4: SUNCROWN" for the realm list. */
export const seasonRealmTitle = (date: Date): string => `${seasonTag(date)} ${seasonFor(date).name}`;

/** A seasonal character still in its season. */
export const inCurrentSeason = (save: { realm?: string; season?: string }, date: Date): boolean =>
    isSeasonalRealm(save.realm) && save.season === seasonKey(date);

/** A seasonal character whose season has ended, and so moves to the eternal realm. */
export const seasonEnded = (save: { realm?: string; season?: string }, date: Date): boolean =>
    isSeasonalRealm(save.realm) && !!save.season && save.season !== seasonKey(date);

const sameStack = (a: VaultEntry, b: VaultEntry): boolean => a.kind !== 'gear' && a.kind === b.kind && a.ref === b.ref && a.rarity === b.rarity;

/**
 * Pours a season stash into the eternal one: stacks join their kind, the rest take free slots,
 * opening more tabs up to `maxTabs`. Returns the new eternal stash and whatever did not fit.
 */
export const mergeStash = (eternal: VaultState, seasonal: VaultState, maxTabs: number, slotsPerTab: number): { stash: VaultState; leftover: VaultEntry[] } => {
    const vault = eternal.vault.map((e) => ({ ...e }));
    let tabs = eternal.tabs;
    const leftover: VaultEntry[] = [];
    const used = (tab: number) => vault.filter((e) => (e.tab ?? 0) === tab).length;
    for (const entry of seasonal.vault) {
        const stack = vault.find((e) => sameStack(e, entry));
        if (stack) {
            stack.count += entry.count;
            continue;
        }
        let tab = Array.from({ length: tabs }, (u, i) => i).find((i) => used(i) < slotsPerTab);
        if (tab === undefined && tabs < maxTabs) {
            tab = tabs;
            tabs++;
        }
        if (tab === undefined) {
            leftover.push({ ...entry });
        } else {
            vault.push({ ...entry, tab });
        }
    }
    return { stash: { tabs, vault }, leftover };
};
