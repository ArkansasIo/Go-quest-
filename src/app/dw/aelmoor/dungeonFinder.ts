/**
 * The Dungeon Finder, in the style of an ARPG's activity browser: every dungeon, raid, trial,
 * tower and capstone in one place, with what thou hast done in each.
 *
 * - Tabs by kind, each with a completion count ("23/104 cleared").
 * - Filters: ALL, OPEN (in reach and not locked), NEW (never cleared), and by region.
 * - Each entry shows its region, level, boss, first-clear chest, clears, which of the five
 *   difficulties are cleared, and why it can't be entered (too strong, raid lockout,
 *   difficulty not open, capstone lock).
 * - RECOMMENDED: the weakest open place not yet cleared on the chosen difficulty.
 *
 * Entering (alone, walking the map, or with a group) goes through the same run code as the
 * menus, so lockouts, chests and loot work the same. The screen is DungeonFinderState.
 */
import { INSTANCES, InstanceDef, heroContentLevel, instanceBoss, instanceClearGold } from '../systems/instances';
import { CAPSTONES, capstoneLock } from '../systems/capstones';
import { DEFAULT_DIFFICULTY, bestDifficulty, difficultyLock, isLockedOutOn } from '../systems/difficulty';
import { getCountry } from '../systems/world';
import type { ExtSave } from '../systems/ExtSave';
import { MAPPED_KINDS } from './instanceMaps';

export type FinderTab = 'dungeon' | 'raid' | 'trial' | 'tower' | 'capstone';
export type FinderFilter = 'all' | 'open' | 'new' | 'region';

export const FINDER_TABS: { id: FinderTab; name: string }[] = [
    { id: 'dungeon', name: 'DUNGEONS' },
    { id: 'raid', name: 'RAIDS' },
    { id: 'trial', name: 'TRIALS' },
    { id: 'tower', name: 'TOWERS' },
    { id: 'capstone', name: 'CAPSTONES' },
];

export const FINDER_FILTERS: { id: FinderFilter; name: string }[] = [
    { id: 'all', name: 'ALL' },
    { id: 'open', name: 'OPEN' },
    { id: 'new', name: 'NEW' },
    { id: 'region', name: 'THIS REGION' },
];

export interface FinderEntry {
    id: string;
    name: string;
    tab: FinderTab;
    level: number;
    region: string;
    regionName: string;
    /** Fights before the boss (tower: floors). */
    stages: number;
    bossName: string;
    chest: number;
    clears: number;
    /** Hardest difficulty cleared (0: never). */
    best: number;
    /** Each difficulty 1-5 cleared at least once. */
    clearedOn: number[];
    /** Why it can't be entered on the chosen difficulty, or undefined. */
    block?: string;
    /** A walkable map exists (dungeons, raids, trials). */
    mapped: boolean;
    /** The game's own instance or capstone. */
    instance: InstanceDef;
}

export interface FinderContext {
    heroLevel: number;
    save: Pick<ExtSave, 'instances' | 'lockouts' | 'capstones' | 'worldTier'>;
    difficulty: number;
    date?: Date;
}

const entryFor = (inst: InstanceDef, tab: FinderTab, ctx: FinderContext): FinderEntry => {
    const record = ctx.save.instances[inst.id];
    const capstone = tab === 'capstone' ? CAPSTONES.find((c) => c.id === inst.id) : undefined;
    let block: string | undefined;
    if (capstone) {
        block = capstoneLock(capstone, ctx.heroLevel, ctx.save.worldTier);
    } else if (heroContentLevel(ctx.heroLevel) + 20 < inst.level) {
        block = `Too strong for thee yet (level ${inst.level}).`;
    } else if (isLockedOutOn(ctx.save.lockouts, inst, ctx.difficulty, ctx.date)) {
        block = 'Cleared this week on this difficulty. Resets next week.';
    } else {
        block = difficultyLock(inst, record, ctx.difficulty);
    }
    const clearedOn = record?.clearedOn ?? (record?.clears ? [ DEFAULT_DIFFICULTY ] : []);
    return {
        id: inst.id, name: inst.name, tab, level: inst.level, region: inst.country, regionName: (getCountry(inst.country)?.name ?? inst.country).toUpperCase(),
        stages: inst.stages, bossName: capstone ? capstone.bossName : instanceBoss(inst).name, chest: instanceClearGold(inst),
        clears: capstone ? ctx.save.capstones.includes(capstone.id) ? Math.max(1, record?.clears ?? 0) : 0 : record?.clears ?? 0,
        best: capstone ? 0 : bestDifficulty(record), clearedOn: capstone ? [] : clearedOn, block,
        mapped: !capstone && MAPPED_KINDS.includes(inst.kind), instance: inst,
    };
};

/** Every place on a tab, weakest first. */
export const tabEntries = (tab: FinderTab, ctx: FinderContext): FinderEntry[] => {
    const list: InstanceDef[] = tab === 'capstone' ? CAPSTONES : INSTANCES.filter((i) => i.kind === tab);
    return list.map((inst) => entryFor(inst, tab, ctx)).sort((a, b) => a.level - b.level);
};

/** The entries a filter keeps. `region` is the region the hero is in. */
export const filterEntries = (entries: FinderEntry[], filter: FinderFilter, region?: string): FinderEntry[] => {
    switch (filter) {
        case 'open':
            return entries.filter((e) => !e.block);
        case 'new':
            return entries.filter((e) => !e.clears && !e.block);
        case 'region':
            return entries.filter((e) => e.region === region);
        default:
            return entries;
    }
};

/** "23/104": places cleared at least once on a tab. */
export const completion = (entries: FinderEntry[]): { cleared: number; total: number } =>
    ({ cleared: entries.filter((e) => e.clears > 0).length, total: entries.length });

/**
 * The place to suggest: the weakest open one not yet cleared on the chosen difficulty, or the
 * strongest open one if all are, or undefined if none is open.
 */
export const recommended = (entries: FinderEntry[], difficulty: number): FinderEntry | undefined => {
    const open = entries.filter((e) => !e.block);
    return open.find((e) => e.tab === 'capstone' ? !e.clears : !e.clearedOn.includes(difficulty)) ?? open[open.length - 1];
};

/** A one-line status for the list: CLEARED, LOCKED, NEW... */
export const statusTag = (entry: FinderEntry): string => {
    if (entry.block) {
        return 'LOCKED';
    }
    return entry.clears ? 'CLEARED' : 'NEW';
};
