import { GUEST, REALMS, inScope } from './aelmoor/accounts';
import { Direction } from './Direction';
import { ExtSave } from './systems/ExtSave';
import { StoryState, createStoryState } from './aelmoor/story';
import { OwnedGear } from './aelmoor/gearSystem';

/**
 * Part of an adventure log that logs the status of a specific map.
 */
export interface MapState {
    obtainedHiddenItems: string[];
    openedChests: string[];
    unlockedDoors: string[];
}

export type MapStateMap = Record<string, MapState>;

const createEmptyMapState = (): MapState => {
    return {
        obtainedHiddenItems: [],
        openedChests: [],
        unlockedDoors: [],
    };
};

/**
 * A lightweight summary of an adventure log, used to populate the save-select
 * screen without loading the full log.
 */
export interface AdventureLogSummary {
    id: string;
    heroName: string;
    level: number;
    createdAt: string;
    modifiedAt: string;
    /** Save slot 1-5 (older saves may not have one). */
    slot?: number;
    /** Account and realm the character belongs to (older saves: guest on the first realm). */
    account?: string;
    realm?: string;
    /** Class and where the hero was, for the load screen. */
    job?: string;
    map?: string;
}

/**
 * A saved game's progress. This is also used to track live,
 * unsaved changes as the user plays.
 */
export interface AdventureLog {
    id: string;
    version: number;
    /** Save slot 1-5. */
    slot?: number;
    account?: string;
    realm?: string;
    createdAt: string;
    modifiedAt: string;
    hero: {
        name: string;
        hp: number;
        mp: number;
        maxHp: number;
        maxMp: number;
        level: number;
        exp: number;
        strength: number;
        agility: number;
        sword: string;
        shield: string;
        armor: string;
        /** Keys of the gear in the helm, gauntlets, greaves, cloak, belt, amulet and ring slots. */
        gear?: Partial<Record<string, string>>;
        map: string;
        row: number;
        col: number;
        direction: number;
        /** Appearance (row of hero.png). */
        look?: number;
    };
    party: {
        gold: number;
        inventory: string[];
        /** Gear owned but not worn. Absent in older saves. */
        armory?: OwnedGear[];
    };
    mapStates: MapStateMap;
    savedGwaelin: boolean;
    /** Lanterns of Aelmoor campaign progress. Absent in older saves. */
    story?: StoryState;
    /** State of the extended systems (jobs, gear, gems, bosses, etc.). Absent in older saves. */
    ext?: ExtSave;
}

/**
 * Creates a fresh adventure log for a new game.
 */
export const createNewAdventureLog = (): AdventureLog => {
    const now = new Date().toISOString();
    return {
        id: crypto.randomUUID(),
        version: 1,
        createdAt: now,
        modifiedAt: now,
        hero: {
            name: 'Erdrick',
            hp: 15,
            mp: 15,
            maxHp: 15,
            maxMp: 15,
            level: 1,
            exp: 0,
            strength: 4,
            agility: 4,
            sword: 'club',
            armor: 'clothes',
            shield: 'smallShield',
            map: 'brecconary',
            row: 7,
            col: 6,
            direction: Direction.SOUTH,
        },
        party: {
            gold: 120,
            inventory: [
                'Magic Key',
                'Torch',
                'Magic Key',
                'Torch',
                'Herb',
                'Herb',
            ],
        },
        mapStates: {
            brecconary: createEmptyMapState(),
            garinham: createEmptyMapState(),
            overworld: createEmptyMapState(),
            tantegelCastle: createEmptyMapState(),
        },
        savedGwaelin: false,
        story: createStoryState(),
    };
};

/** Returns a map's state record, creating it for maps added after the save was made. */
export const getMapState = (log: AdventureLog, mapName: string): MapState => {
    log.mapStates[mapName] ??= createEmptyMapState();
    return log.mapStates[mapName];
};

const KEY_PREFIX = 'dw:adventureLog:';
const INDEX_KEY = 'dw:adventureLogIndex';

/**
 * Loads an adventure log from localStorage by ID, or creates a new one if no
 * ID is given or the ID is not found in storage.
 */
export const loadAdventureLog = (id?: string): AdventureLog => {
    if (id) {
        const json = localStorage.getItem(KEY_PREFIX + id);
        if (json) {
            return JSON.parse(json) as AdventureLog;
        }
    }
    return createNewAdventureLog();
};

/**
 * Persists an adventure log to localStorage and updates the summary index.
 * Mutates {@link AdventureLog.modifiedAt} to the current time.
 */
export const saveAdventureLog = (log: AdventureLog): void => {
    log.modifiedAt = new Date().toISOString();
    localStorage.setItem(KEY_PREFIX + log.id, JSON.stringify(log));
    updateIndex(log);
};

const updateIndex = (log: AdventureLog): void => {
    const json = localStorage.getItem(INDEX_KEY);
    const summaries: AdventureLogSummary[] = json ? JSON.parse(json) as AdventureLogSummary[] : [];
    const summary: AdventureLogSummary = {
        id: log.id,
        heroName: log.hero.name,
        level: log.hero.level,
        createdAt: log.createdAt,
        modifiedAt: log.modifiedAt,
        slot: log.slot,
        account: log.account,
        realm: log.realm,
        job: log.ext?.job,
        map: log.hero.map,
    };
    const existingIndex = summaries.findIndex((s) => s.id === log.id);
    if (existingIndex >= 0) {
        summaries[existingIndex] = summary;
    } else {
        summaries.push(summary);
    }
    localStorage.setItem(INDEX_KEY, JSON.stringify(summaries));
};

/**
 * Returns summary metadata for all saved adventure logs, suitable for
 * populating a save-select screen.
 */
export const getAdventureLogSummaries = (): AdventureLogSummary[] => {
    const json = localStorage.getItem(INDEX_KEY);
    return json ? JSON.parse(json) as AdventureLogSummary[] : [];
};

/**
 * Deletes a saved adventure log and its summary.
 */
export const deleteAdventureLog = (id: string): void => {
    localStorage.removeItem(KEY_PREFIX + id);
    const summaries = getAdventureLogSummaries().filter((s) => s.id !== id);
    localStorage.setItem(INDEX_KEY, JSON.stringify(summaries));
};

/**
 * The five save slots: the saved quest in each, or undefined. Older saves without a slot fill
 * the free slots in order.
 */
export const getSaveSlots = (count = 5, scope?: { account: string; realm: string }): (AdventureLogSummary | undefined)[] => {
    const slots: (AdventureLogSummary | undefined)[] = new Array<AdventureLogSummary | undefined>(count).fill(undefined);
    const summaries = getAdventureLogSummaries().filter((s) => !scope || inScope(s, scope.account, scope.realm));
    const loose: AdventureLogSummary[] = [];
    for (const s of summaries) {
        if (s.slot && s.slot >= 1 && s.slot <= count && !slots[s.slot - 1]) {
            slots[s.slot - 1] = s;
        } else {
            loose.push(s);
        }
    }
    for (const s of loose.sort((a, b) => b.modifiedAt.localeCompare(a.modifiedAt))) {
        const free = slots.findIndex((x) => !x);
        if (free < 0) {
            break;
        }
        slots[free] = { ...s, slot: free + 1 };
    }
    return slots;
};

/** The most recently saved quest, for CONTINUE. */
export const getLatestSave = (scope?: { account: string; realm: string }): AdventureLogSummary | undefined =>
    getAdventureLogSummaries().filter((s) => !scope || inScope(s, scope.account, scope.realm))
        .sort((a, b) => b.modifiedAt.localeCompare(a.modifiedAt))[0];

/** Characters an account has on each realm. */
export const charactersByRealm = (account: string): Record<string, number | undefined> => {
    const out: Record<string, number | undefined> = {};
    for (const s of getAdventureLogSummaries()) {
        if ((s.account ?? GUEST) === account) {
            const realm = s.realm ?? REALMS[0].id;
            out[realm] = (out[realm] ?? 0) + 1;
        }
    }
    return out;
};

/** Saves made before accounts existed (or as a guest), which an account may claim. */
export const unclaimedSaves = (): AdventureLogSummary[] => getAdventureLogSummaries().filter((s) => (s.account ?? GUEST) === GUEST);

/** Moves guest saves onto an account (keeping their realm). Returns how many moved. */
export const claimSaves = (account: string, ids: string[]): number => {
    let n = 0;
    for (const id of ids) {
        const json = localStorage.getItem(KEY_PREFIX + id);
        if (!json) {
            continue;
        }
        const log = JSON.parse(json) as AdventureLog;
        if ((log.account ?? GUEST) !== GUEST) {
            continue;
        }
        log.account = account;
        log.realm ??= REALMS[0].id;
        localStorage.setItem(KEY_PREFIX + log.id, JSON.stringify(log));
        updateIndex(log);
        n++;
    }
    return n;
};

/** Deletes every save of an account. */
export const deleteAccountSaves = (account: string): number => {
    const mine = getAdventureLogSummaries().filter((s) => s.account === account);
    mine.forEach((s) => {
        deleteAdventureLog(s.id);
    });
    return mine.length;
};
