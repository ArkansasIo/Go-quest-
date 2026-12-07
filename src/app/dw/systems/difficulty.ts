/**
 * Difficulty 1-5 for dungeons, raids, trials and towers.
 *
 * - 1 STORY and 2 NORMAL are always open. Each harder difficulty opens for an instance once it
 *   has been cleared on the one below (HEROIC after NORMAL, and so on).
 * - Harder difficulties make every foe stronger (the battle scale), pay more gold, and from
 *   HEROIC up every clear drops a piece of gear of a set rarity.
 * - The first clear on each difficulty pays its own chest.
 * - Raids lock for the week per difficulty: a NORMAL clear does not lock HEROIC.
 */
import type { InstanceDef, InstanceRecord } from './instances';
import { weekKey } from './seasons';

export interface DifficultyDef {
    level: number;
    name: string;
    /** Enemy strength multiplier (the battle scale). */
    scale: number;
    /** The boss gets this on top. */
    bossScale: number;
    /** Gold multiplier for the clear chest. */
    reward: number;
    /** Rarity of the gear dropped on every clear (0: none). */
    dropRarity: number;
    blurb: string;
}

export const DIFFICULTIES: DifficultyDef[] = [
    { level: 1, name: 'STORY', scale: 0.75, bossScale: 1, reward: 0.5, dropRarity: 0, blurb: 'Weaker foes, for the tale alone.' },
    { level: 2, name: 'NORMAL', scale: 1, bossScale: 1, reward: 1, dropRarity: 0, blurb: 'As the place was meant to be.' },
    { level: 3, name: 'HEROIC', scale: 1.4, bossScale: 1.1, reward: 1.75, dropRarity: 4, blurb: 'Tougher foes. Rare gear on every clear.' },
    { level: 4, name: 'MYTHIC', scale: 1.9, bossScale: 1.15, reward: 2.75, dropRarity: 5, blurb: 'Deadly foes. Epic gear on every clear.' },
    { level: 5, name: 'LEGENDARY', scale: 2.6, bossScale: 1.2, reward: 4, dropRarity: 6, blurb: 'Only the mightiest return. Legendary gear.' },
];

export const MIN_DIFFICULTY = 1;
export const MAX_DIFFICULTY = 5;
export const DEFAULT_DIFFICULTY = 2;

export const clampDifficulty = (d: number | undefined): number =>
    Math.max(MIN_DIFFICULTY, Math.min(MAX_DIFFICULTY, Math.round(d ?? DEFAULT_DIFFICULTY)));

export const getDifficulty = (d: number | undefined): DifficultyDef => DIFFICULTIES[clampDifficulty(d) - 1];

/** The hardest difficulty cleared; older saves with clears count as NORMAL. */
export const bestDifficulty = (record: InstanceRecord | undefined): number =>
    record?.bestDifficulty ?? (record?.clears ? DEFAULT_DIFFICULTY : 0);

/** Why a difficulty is closed for an instance, or undefined if it is open. */
export const difficultyLock = (instance: InstanceDef, record: InstanceRecord | undefined, d: number): string | undefined => {
    const level = clampDifficulty(d);
    if (level <= DEFAULT_DIFFICULTY || bestDifficulty(record) >= level - 1) {
        return undefined;
    }
    return `Clear ${instance.name} on ${getDifficulty(level - 1).name} to open ${getDifficulty(level).name}.`;
};

/** The battle scale of a fight on a difficulty. */
export const difficultyScale = (d: number | undefined, boss: boolean): number => {
    const def = getDifficulty(d);
    return Math.round(def.scale * (boss ? def.bossScale : 1) * 100) / 100;
};

/** The weekly lockout key of a raid on a difficulty (NORMAL keeps the old key). */
export const lockoutKey = (instance: InstanceDef, d: number | undefined): string =>
    clampDifficulty(d) === DEFAULT_DIFFICULTY ? instance.id : `${instance.id}@${clampDifficulty(d)}`;

/** A raid cleared this week on this difficulty is locked until next week. */
export const isLockedOutOn = (lockouts: Record<string, string>, instance: InstanceDef, d: number | undefined, date = new Date()): boolean =>
    instance.kind === 'raid' && lockouts[lockoutKey(instance, d)] === weekKey(date);

/** Whether this is the first clear of an instance on a difficulty. */
export const firstClearOn = (record: InstanceRecord | undefined, d: number): boolean =>
    (record?.clearedOn ?? (record?.clears ? [ DEFAULT_DIFFICULTY ] : [])).every((c) => c !== clampDifficulty(d));
