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
    /** The hero's tag, NAME#1234, unique across this browser's saves. */
    tag?: string;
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
    tag?: string;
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
const BACKUP_SUFFIX = ':backup';
/** Where an earlier version kept the recovery copy; still read so those backups are not lost. */
const LEGACY_BACKUP_PREFIX = 'dw:adventureLogBackup:';
const INDEX_KEY = 'dw:adventureLogIndex';

export class SaveLoadError extends Error {
    constructor(message: string, readonly code: 'not-found' | 'corrupt' | 'storage') {
        super(message);
        this.name = 'SaveLoadError';
    }
}

const storage = (): Storage => {
    try {
        if (typeof localStorage !== 'undefined') return localStorage;
    } catch {
        // Access can throw in private or restricted browser contexts.
    }
    throw new SaveLoadError('Browser storage is unavailable. Enable site storage to save or load characters.', 'storage');
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null && !Array.isArray(value);

const numberOr = (value: unknown, fallback: number): number =>
    typeof value === 'number' && Number.isFinite(value) ? value : fallback;

const stringOr = (value: unknown, fallback: string): string =>
    typeof value === 'string' && value.length > 0 ? value : fallback;

/** Validates and fills fields introduced after older saves were created. */
const normalizeAdventureLog = (value: unknown, requestedId?: string): AdventureLog | undefined => {
    if (!isRecord(value) || !isRecord(value.hero) || !isRecord(value.party) || typeof value.id !== 'string') {
        return undefined;
    }
    if (requestedId && value.id !== requestedId) return undefined;
    const fresh = createNewAdventureLog();
    const hero = value.hero;
    const party = value.party;
    const rawMapStates = isRecord(value.mapStates) ? value.mapStates : {};
    const mapStates: MapStateMap = {};
    for (const [ name, state ] of Object.entries(rawMapStates)) {
        if (!isRecord(state)) continue;
        mapStates[name] = {
            obtainedHiddenItems: Array.isArray(state.obtainedHiddenItems) ? state.obtainedHiddenItems.filter((x): x is string => typeof x === 'string') : [],
            openedChests: Array.isArray(state.openedChests) ? state.openedChests.filter((x): x is string => typeof x === 'string') : [],
            unlockedDoors: Array.isArray(state.unlockedDoors) ? state.unlockedDoors.filter((x): x is string => typeof x === 'string') : [],
        };
    }
    for (const [ name, state ] of Object.entries(fresh.mapStates)) mapStates[name] ??= state;
    const normalized: AdventureLog = {
        ...fresh,
        ...value,
        id: value.id,
        version: numberOr(value.version, 1),
        slot: numberOr(value.slot, 0) || undefined,
        account: typeof value.account === 'string' ? value.account : undefined,
        realm: typeof value.realm === 'string' ? value.realm : undefined,
        tag: typeof value.tag === 'string' ? value.tag : undefined,
        story: isRecord(value.story) ? value.story as unknown as StoryState : undefined,
        ext: isRecord(value.ext) ? value.ext as unknown as ExtSave : undefined,
        createdAt: stringOr(value.createdAt, fresh.createdAt),
        modifiedAt: stringOr(value.modifiedAt, stringOr(value.createdAt, fresh.modifiedAt)),
        hero: {
            ...fresh.hero,
            ...hero,
            name: stringOr(hero.name, fresh.hero.name),
            hp: numberOr(hero.hp, fresh.hero.hp),
            mp: numberOr(hero.mp, fresh.hero.mp),
            maxHp: Math.max(1, numberOr(hero.maxHp, fresh.hero.maxHp)),
            maxMp: Math.max(0, numberOr(hero.maxMp, fresh.hero.maxMp)),
            level: Math.max(1, numberOr(hero.level, fresh.hero.level)),
            exp: Math.max(0, numberOr(hero.exp, fresh.hero.exp)),
            strength: numberOr(hero.strength, fresh.hero.strength),
            agility: numberOr(hero.agility, fresh.hero.agility),
            sword: stringOr(hero.sword, fresh.hero.sword),
            armor: stringOr(hero.armor, fresh.hero.armor),
            shield: stringOr(hero.shield, fresh.hero.shield),
            map: stringOr(hero.map, fresh.hero.map),
            row: numberOr(hero.row, fresh.hero.row),
            col: numberOr(hero.col, fresh.hero.col),
            direction: numberOr(hero.direction, fresh.hero.direction),
            look: numberOr(hero.look, 0),
            gear: isRecord(hero.gear) ? Object.fromEntries(Object.entries(hero.gear).filter((entry): entry is [ string, string ] => typeof entry[1] === 'string')) : undefined,
        },
        party: {
            ...fresh.party,
            ...party,
            gold: Math.max(0, numberOr(party.gold, fresh.party.gold)),
            inventory: Array.isArray(party.inventory) ? party.inventory.filter((x): x is string => typeof x === 'string') : [ ...fresh.party.inventory ],
            armory: Array.isArray(party.armory) ? party.armory as OwnedGear[] : undefined,
        },
        mapStates,
        savedGwaelin: typeof value.savedGwaelin === 'boolean' ? value.savedGwaelin : false,
    };
    if (!Array.isArray(normalized.party.armory)) delete normalized.party.armory;
    return normalized;
};

const parseStoredLog = (json: string | null, id: string): AdventureLog | undefined => {
    if (!json) return undefined;
    try {
        return normalizeAdventureLog(JSON.parse(json) as unknown, id);
    } catch {
        return undefined;
    }
};

const summaryFor = (log: AdventureLog): AdventureLogSummary => ({
    id: log.id,
    heroName: log.hero.name,
    level: log.hero.level,
    createdAt: log.createdAt,
    modifiedAt: log.modifiedAt,
    slot: log.slot,
    account: log.account,
    realm: log.realm,
    tag: log.tag,
    job: log.ext?.job,
    map: log.hero.map,
});

/** Loads a save, recovering from its last known-good copy when the main record is damaged. */
export const loadAdventureLog = (id?: string): AdventureLog => {
    if (!id) return createNewAdventureLog();
    const store = storage();
    const key = KEY_PREFIX + id;
    let primaryRaw: string | null;
    let backupRaw: string | null;
    try {
        primaryRaw = store.getItem(key);
        backupRaw = store.getItem(key + BACKUP_SUFFIX) ?? store.getItem(LEGACY_BACKUP_PREFIX + id);
    } catch {
        throw new SaveLoadError('Browser storage could not be read. Check site storage permissions and try again.', 'storage');
    }
    const primary = parseStoredLog(primaryRaw, id);
    if (primary) {
        // Persist safe defaults for fields added by later game versions.
        const normalized = JSON.stringify(primary);
        if (normalized !== primaryRaw) {
            try {
                store.setItem(key, normalized);
            } catch { /* Loading remains possible even when storage is read-only. */ }
        }
        return primary;
    }
    const backup = parseStoredLog(backupRaw, id);
    if (backup) {
        try {
            store.setItem(key, JSON.stringify(backup));
        } catch { /* Keep the in-memory recovery usable. */ }
        return backup;
    }
    if (primaryRaw === null && backupRaw === null) {
        throw new SaveLoadError('This save could not be found. It may have been moved or deleted.', 'not-found');
    }
    throw new SaveLoadError('This save is damaged and no valid recovery copy was found. Import a backup save code if available.', 'corrupt');
};

/** Persist the character first; the summary index is rebuildable and never blocks a valid save. */
export const saveAdventureLog = (log: AdventureLog): void => {
    const store = storage();
    const key = KEY_PREFIX + log.id;
    let previous: string | null;
    const modifiedAt = new Date().toISOString();
    const snapshot = { ...log, modifiedAt };
    const serialized = JSON.stringify(snapshot);
    try {
        previous = store.getItem(key);
        store.setItem(key, serialized);
    } catch {
        throw new SaveLoadError('The game could not save. Browser storage may be full or disabled; export a save code and free storage space.', 'storage');
    }
    log.modifiedAt = modifiedAt;
    if (previous && parseStoredLog(previous, log.id)) {
        try {
            store.setItem(key + BACKUP_SUFFIX, previous);
        } catch { /* Primary save is already safely committed. */ }
    }
    try {
        store.setItem(INDEX_KEY, JSON.stringify(scanSaveSummaries(store)));
    } catch {
        // The index is only a cache. It is reconstructed from character records on next load.
    }
};

/** Rebuild the slot index from the actual character records, not from a potentially stale cache. */
const scanSaveSummaries = (store: Storage): AdventureLogSummary[] => {
    const summaries: AdventureLogSummary[] = [];
    const seen = new Set<string>();
    for (let i = 0; i < store.length; i++) {
        const key = store.key(i);
        if (!key?.startsWith(KEY_PREFIX)) continue;
        const storedId = key.slice(KEY_PREFIX.length);
        const id = storedId.endsWith(BACKUP_SUFFIX) ? storedId.slice(0, -BACKUP_SUFFIX.length) : storedId;
        if (!id || seen.has(id)) continue;
        seen.add(id);
        const primaryKey = KEY_PREFIX + id;
        const log = parseStoredLog(store.getItem(primaryKey), id) ?? parseStoredLog(store.getItem(primaryKey + BACKUP_SUFFIX), id);
        if (log) summaries.push(summaryFor(log));
    }
    return summaries.sort((a, b) => b.modifiedAt.localeCompare(a.modifiedAt));
};

/** Returns summary metadata for every valid saved character, rebuilding a stale index automatically. */
export const getAdventureLogSummaries = (): AdventureLogSummary[] => {
    try {
        const store = storage();
        const summaries = scanSaveSummaries(store);
        try {
            store.setItem(INDEX_KEY, JSON.stringify(summaries));
        } catch { /* Read-only storage can still list saves. */ }
        return summaries;
    } catch {
        return [];
    }
};

/** Deletes a saved adventure log and its recovery copy. */
export const deleteAdventureLog = (id: string): void => {
    const store = storage();
    store.removeItem(KEY_PREFIX + id);
    store.removeItem(KEY_PREFIX + id + BACKUP_SUFFIX);
    store.removeItem(LEGACY_BACKUP_PREFIX + id);
    try {
        store.setItem(INDEX_KEY, JSON.stringify(scanSaveSummaries(store)));
    } catch { /* Index is rebuildable. */ }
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
        let log: AdventureLog;
        try {
            log = loadAdventureLog(id);
        } catch {
            continue;
        }
        if ((log.account ?? GUEST) !== GUEST) continue;
        log.account = account;
        log.realm ??= REALMS[0].id;
        saveAdventureLog(log);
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
