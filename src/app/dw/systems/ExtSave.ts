/**
 * Saved state of every extended system. Stored on the adventure log as <code>ext</code>,
 * so older saves without it load fine (see {@link migrateExtSave}).
 */
import type { CasketItem } from '../aelmoor/casket';
import { grandfatheredCapstones } from './capstones';
import { DEFAULT_DIFFICULTY, clampDifficulty } from './difficulty';
import { Counters } from './achievements';
import { BossProgress, createBossProgress } from './bosses';
import { CompanionState } from './companions';
import { GearEnhancement, GearInstance, SocketSlot } from './gear';
import { JobProgress } from './jobs';
import { MaterialBag, ProfessionState, SupplyId } from './professions';
import { MasteryStat } from './progression';
import { SeasonState, createSeasonState } from './seasons';
import { SocketableBag } from './sockets';
import { InstanceRecord, InstanceRun } from './instances';
import { TalismanState, createTalismanState } from './talismans';

export const EXT_SAVE_VERSION = 1;
export const BAG_MAX_SIZE = 30;

export interface SlotEnhancement extends GearEnhancement {
    /** Name of the Dragon Warrior item this enhancement belongs to. */
    baseName: string;
}

export interface ExtSave {
    version: number;
    race: string;
    job: string;
    supportJob?: string;
    jobs: Record<string, JobProgress>;
    masterySpent: Partial<Record<MasteryStat, number>>;
    /** Max HP / MP bonus currently folded into the hero's stats. */
    appliedHpBonus: number;
    appliedMpBonus: number;
    enhancements: Partial<Record<SocketSlot, SlotEnhancement>>;
    artifact?: GearInstance;
    relic?: GearInstance;
    bag: GearInstance[];
    gems: SocketableBag;
    runes: SocketableBag;
    /** Boss kills without a rune, by boss (a full counter guarantees one). */
    runePity?: Record<string, number>;
    /** The week each raid boss's weekly chest was last opened. */
    raidChests?: Record<string, string>;
    bossProgress: BossProgress;
    eggs: string[];
    discoveries: string[];
    achievements: string[];
    counters: Counters;
    title?: string;
    extraTitles: string[];
    professions: Record<string, ProfessionState>;
    materials: MaterialBag;
    /** What sits in the Aether Casket. */
    casket?: CasketItem[];
    /** Whether the Transmuter has given the Aether Casket. */
    casketOwned?: boolean;
    supplies: Partial<Record<SupplyId, number>>;
    /** Buffs from supplies applied at the start of the next battle. */
    pendingBuffs: string[];
    companions: Record<string, CompanionState>;
    activeCompanion?: string;
    mounts: string[];
    activeMount?: string;
    riding: boolean;
    season: SeasonState;
    stepsSinceGather: number;
    /** Chosen subclass per class id. */
    subclasses: Record<string, string>;
    /** Skill cores owned (ids, may repeat) and slotted. */
    cores: string[];
    equippedCores: string[];
    /** Zone, sub-zone, settlement and underground ids visited. */
    zonesVisited: string[];
    /** World tier 1-9. */
    worldTier: number;
    /** Capstone dungeons cleared (each unlocks the next world tier). */
    capstones: string[];
    /** The difficulty 1-5 chosen for dungeons, raids, trials and towers (difficulty.ts). */
    difficulty: number;
    /**
     * Highest level whose paragon stat growth is already in the hero's base stats. Saves
     * from before paragon growth existed stopped growing at 30 and catch up on load.
     */
    paragonStatsLevel?: number;
    instances: Record<string, InstanceRecord>;
    /** Raid id -> week key of the last clear. */
    lockouts: Record<string, string>;
    /** Local faction reputation by faction id; online authority is not implemented here. */
    factionReputation: Record<string, number>;
    /** Nine independent charm slots and the owned talisman collection. */
    talismans: TalismanState;
    activeRun?: InstanceRun;
}

export const createExtSave = (now = new Date()): ExtSave => ({
    version: EXT_SAVE_VERSION,
    race: 'hearthkin',
    job: 'hero',
    jobs: { hero: { level: 1, xp: 0 } },
    masterySpent: {},
    appliedHpBonus: 0,
    appliedMpBonus: 0,
    enhancements: {},
    bag: [],
    gems: {},
    runes: {},
    bossProgress: createBossProgress(),
    eggs: [],
    discoveries: [],
    achievements: [],
    counters: {},
    extraTitles: [],
    professions: {},
    materials: {},
    supplies: {},
    pendingBuffs: [],
    companions: {},
    mounts: [],
    riding: false,
    season: createSeasonState(now),
    stepsSinceGather: 0,
    subclasses: {},
    cores: [],
    equippedCores: [],
    zonesVisited: [],
    worldTier: 1,
    capstones: [],
    difficulty: DEFAULT_DIFFICULTY,
    instances: {},
    lockouts: {},
    factionReputation: {},
    talismans: createTalismanState(),
});

/**
 * Fills in any fields missing from an older or partial save.
 */
export const migrateExtSave = (raw: Partial<ExtSave> | undefined, now = new Date()): ExtSave => {
    const fresh = createExtSave(now);
    if (!raw || typeof raw !== 'object') {
        return fresh;
    }
    const merged: ExtSave = { ...fresh, ...raw, version: EXT_SAVE_VERSION };
    merged.bossProgress = { ...fresh.bossProgress, ...raw.bossProgress ?? {} };
    merged.season = { ...fresh.season, ...raw.season ?? {} };
    merged.jobs = { ...fresh.jobs, ...raw.jobs ?? {} };
    merged.factionReputation = { ...fresh.factionReputation, ...raw.factionReputation ?? {} };
    merged.talismans = raw.talismans && typeof raw.talismans === 'object'
        ? { ...createTalismanState(), ...raw.talismans, inventory: Array.isArray(raw.talismans.inventory) ? raw.talismans.inventory : [], equipped: raw.talismans.equipped && typeof raw.talismans.equipped === 'object' ? raw.talismans.equipped : {}, presets: Array.isArray(raw.talismans.presets) ? raw.talismans.presets.filter((preset) => preset && typeof preset.name === 'string' && preset.equipped && typeof preset.equipped === 'object').slice(-8) : [] }
        : createTalismanState();
    if (!merged.jobs[merged.job]) {
        merged.jobs[merged.job] = { level: 1, xp: 0 };
    }
    // saves from before capstones keep their world tier: the capstones below it count as cleared
    if (!Array.isArray(raw.capstones)) {
        merged.capstones = grandfatheredCapstones(merged.worldTier);
    }
    merged.difficulty = clampDifficulty(merged.difficulty);
    return merged;
};
