import type { CombatSettings } from '../systems/combat';
import type { CommunityState } from '../Community';
import type { HeroSystemsState } from '../HeroSystems';
import type { Spellbook } from './spellSchools';
import type { GroupState } from './groups';
import type { WorldState } from './worldEvents';
import type { Contract } from './features';
import type { ItemForge } from './forge';
import type { RiftRun } from './rifts';
import type { QuestLog } from './quests';
import type { WeaponTree } from './mastery';
import type { TradeState } from './trading';
import type { BankState } from './bank';
import { restoreWorldMechanicSave, type WorldMechanicSaveData } from './worldMechanicSystem';

/**
 * Campaign progress for Lanterns of Aelmoor: the twelve pages of the Ember Codex, story
 * flags (defeated guardians, cleared instances, tower checkpoints), lit lantern shrines and
 * the hero's "homeward" point. Stored on the adventure log as `story`.
 */

export interface CodexPage {
    number: number;
    title: string;
    /** Region the page's tyrant rules. */
    region: string;
    /** Enemy key of the tyrant holding the page. */
    boss: string;
}

export const CODEX_PAGES: CodexPage[] = [
    { number: 1, title: 'The Page of Kindling', region: 'elderwood', boss: 'KingGruk' },
    { number: 2, title: 'The Page of Still Water', region: 'hollowmere', boss: 'GrandmaSilt' },
    { number: 3, title: 'The Page of Thorns', region: 'thornwood', boss: 'Briarqueen' },
    { number: 4, title: 'The Page of Stone', region: 'greypeak', boss: 'Khalvorn' },
    { number: 5, title: 'The Page of Sand', region: 'sandspire', boss: 'DuneDevourer' },
    { number: 6, title: 'The Page of Salt', region: 'saltreach', boss: 'CaptainVerra' },
    { number: 7, title: 'The Page of Embers', region: 'emberwaste', boss: 'Pyrrhax' },
    { number: 8, title: 'The Page of Rime', region: 'frostmarch', boss: 'Isvara' },
    { number: 9, title: 'The Page of Roots', region: 'verdantdeep', boss: 'OldIdol' },
    { number: 10, title: 'The Page of Ashes', region: 'ashenbarrows', boss: 'VaelMorrow' },
    { number: 11, title: 'The Page of Mirrors', region: 'silverhaven', boss: 'Serrin' },
    { number: 12, title: 'The Page of Dawn', region: 'duskmoor', boss: 'DuskKing' },
];

/** Pages needed before the Dusk Bridge to Duskmoor opens. */
export const PAGES_TO_OPEN_DUSKMOOR = 11;

export interface MapPoint {
    map: string;
    row: number;
    col: number;
}

export interface StoryState {
    /** Codex page numbers recovered. */
    pages: number[];
    /** Free-form progress flags ("boss:KingGruk", "inst:dungeon_3", "tower:20", ...). */
    flags: string[];
    /** Lantern shrines lit (region ids). */
    shrines: string[];
    /** Where HOMEWARD and the Homeward Feather return the hero. */
    homeward?: MapPoint;
    /** Highest Tower of Trials floor reached on the current ascension. */
    towerFloor: number;
    /** Current Tower ascension (0 = first climb, up to 7; each adds 90 content levels). */
    ascension?: number;
    /** Set once the Dusk King has fallen. */
    complete: boolean;
    /** Weapon mastery experience by weapon class. */
    mastery: Record<string, number>;
    /** Monsters defeated by kind (enemy key). */
    kills: Record<string, number>;
    /** Today's contracts. */
    contracts?: { day: string; list: Contract[] };
    /** In-game clock in minutes since the adventure began. */
    clock: number;
    /** Professions known, the forge, boonstones and rifts (created on first use). */
    workshop?: WorkshopState;
    /** The campaign quest log (created on first use). */
    quests?: QuestLog;
    /** Battle rules: the classic Dragon Warrior math, or D20 mode. */
    rules?: 'classic' | 'd20';
    /** Weapon mastery trees by weapon class. */
    weaponTrees?: Record<string, WeaponTree>;
    /** Valor, Honor, the market, trade codes and the arena. */
    trade?: TradeState;
    /** Rarity (1-9) of each worn gear piece, by slot. */
    wornRarity?: Partial<Record<string, number>>;
    /** Gold in the bank, the shared vault, and pack upgrades. */
    bank?: BankState;
    /** Grid layout of the carried bags and backpacks (aelmoor/gridInventory.ts). */
    inventory?: import('./gridInventory').GridLayout;
    /** Grid layout of the personal vault's bags and backpacks. */
    vaultGrid?: import('./gridInventory').GridLayout;
    /** Battle mode (turn-based / real-time), speed, auto-battle and stance. */
    combat?: CombatSettings;
    /** The open-world party, friends and the group for the active instance run. */
    groups?: GroupState;
    /** World events and the WANTED board. */
    world?: WorldState;
    /** Guild, house, mailbox and faction tabards. */
    community?: CommunityState;
    /** Attuned spell schools and school experience. */
    spellbook?: Spellbook;
    /** Talents, pets, wardrobe, gear loadouts and the login calendar. */
    heroSystems?: HeroSystemsState;
    /** Skill bar, weapon swap, paragon board, aspects, traits, world tier, loadouts, elixirs, hardcore. */
    combatPlus?: import('../CombatPlus').CombatPlusState;
    /** Keystones, raid lockouts, vault, Bloodtide, gauntlet, strongholds, PvP, holidays, world quests, flights, forms. */
    endgame?: import('../Endgame').EndgameState;
    /** War mode, auctions, sieges, specs and orders, expeditions, mercs, pet battles, followers. */
    social?: import('../Social').SocialState;
    /** Quest tracker, minimap, loot filter, tutorial, stories and choices, cutscenes, aura, lore kills. */
    ui?: import('../UiSystems').UiState;
    /** Yggdrasil world items: hunts, owned, attuned and the battle power. */
    worldItems?: import('../WorldItems').WorldItemsState;
    /** Combat arts loadout, specialization and rank stars per worn slot. */
    gearProgress?: import('../GearProgress').GearProgressState;
    /** Angling and cooking: skills, tackle, the fishing journal, meals and Well Fed. */
    angling?: import('./angling').AnglingState;
    /** Appearance collection, transmog per slot, outfits and milestones. */
    appearance?: import('./appearance').AppearanceState;
    /** Group boss drops waiting for a Need/Greed/Pass roll, and the roll history. */
    groupLoot?: import('./lootRolls').GroupLootState;
    /** Reforges on gear, by "slot:key". */
    reforging?: import('./reforging').ReforgeState;
    /** Ignore list, emotes used and the friends feed. */
    socialTools?: import('./socialTools').SocialToolsState;
    /** Slot enhancement +0-100, legendary gear powers and enhancement stones. */
    gearMastery?: import('../GearMastery').GearMasteryState;
    /** Persisted overworld puzzle and dungeon hazard state, keyed by map ID. */
    worldMechanics?: WorldMechanicSaveData;
    /** Vendor purchases today (daily limits, bought gear stock). */
    vendorLedger?: import('../systems/vendorRules').VendorLedger;
}

export interface WorkshopState {
    /** Primary professions known (up to two). */
    primaries: string[];
    /** Tempers, masterwork ranks and enchants by gear key. */
    items: Record<string, ItemForge>;
    /** Boonstones carried ("boonId:rank") and slotted. */
    boonstones: string[];
    boonSlots: (string | null)[];
    keystones: number;
    /** Highest greater rift tier the hero can open (0 before the first keystone). */
    greaterTier: number;
    greaterBest: number;
    riftsCleared: number;
    rift?: RiftRun;
}

export const createWorkshop = (): WorkshopState => ({
    primaries: [], items: {}, boonstones: [], boonSlots: [ null, null, null ], keystones: 0, greaterTier: 0, greaterBest: 0, riftsCleared: 0,
});

/** The story's workshop, created on first use. */
export const workshopOf = (s: StoryState): WorkshopState => {
    s.workshop ??= createWorkshop();
    return s.workshop;
};

export const createStoryState = (): StoryState => ({
    pages: [],
    flags: [],
    shrines: [],
    towerFloor: 0,
    complete: false,
    mastery: {},
    kills: {},
    clock: 8 * 60,
});

/** Fills in fields missing from older saves. */
export const migrateStoryState = (s?: Partial<StoryState>): StoryState => ({
    ...createStoryState(),
    ...s ?? {},
    pages: [ ...s?.pages ?? [] ],
    flags: [ ...s?.flags ?? [] ],
    shrines: [ ...s?.shrines ?? [] ],
    worldMechanics: s?.worldMechanics ? restoreWorldMechanicSave(s.worldMechanics) : undefined,
});

export const hasFlag = (s: StoryState, flag: string): boolean => s.flags.includes(flag);

export const setFlag = (s: StoryState, flag: string): boolean => {
    if (s.flags.includes(flag)) {
        return false;
    }
    s.flags.push(flag);
    return true;
};

export const hasPage = (s: StoryState, page: number): boolean => s.pages.includes(page);

/** Adds a page; returns false if it was already held. */
export const addPage = (s: StoryState, page: number): boolean => {
    if (s.pages.includes(page)) {
        return false;
    }
    s.pages.push(page);
    s.pages.sort((a, b) => a - b);
    return true;
};

export const getPage = (n: number): CodexPage | undefined => CODEX_PAGES.find((p) => p.number === n);

export const pageForBoss = (enemyKey: string): CodexPage | undefined => CODEX_PAGES.find((p) => p.boss === enemyKey);

export const duskmoorOpen = (s: StoryState): boolean => s.pages.length >= PAGES_TO_OPEN_DUSKMOOR;

/** Roman numerals for page titles. */
export const roman = (n: number): string => {
    const table: [number, string][] = [ [ 10, 'X' ], [ 9, 'IX' ], [ 5, 'V' ], [ 4, 'IV' ], [ 1, 'I' ] ];
    let out = '';
    let v = n;
    for (const [ value, sym ] of table) {
        while (v >= value) {
            out += sym;
            v -= value;
        }
    }
    return out;
};

/** The next objective, for the journal and the Elder's hints. */
export const nextObjective = (s: StoryState): string => {
    if (s.complete) {
        return 'The long night is over. Dawn has come to Aelmoor.';
    }
    const missing = CODEX_PAGES.filter((p) => !s.pages.includes(p.number));
    const next = missing.find((p) => p.number < 12) ?? missing[0];
    if (!next) {
        return 'Return to the Elder.';
    }
    if (next.number === 12) {
        return duskmoorOpen(s) ? 'Cross the Dusk Bridge and storm the Dusk Citadel.' :
            `Recover ${PAGES_TO_OPEN_DUSKMOOR - s.pages.length} more pages to open the Dusk Bridge.`;
    }
    return `Seek ${next.title} in ${regionDisplayName(next.region)}.`;
};

const REGION_NAMES: Record<string, string> = {
    elderwood: 'Elderwood', hollowmere: 'Hollowmere', thornwood: 'Thornwood', greypeak: 'Greypeak Pass',
    sandspire: 'Sandspire', saltreach: 'the Saltreach Coast', emberwaste: 'the Emberwaste', frostmarch: 'Frostmarch',
    verdantdeep: 'the Verdant Deep', ashenbarrows: 'the Ashen Barrows', silverhaven: 'Silverhaven', duskmoor: 'Duskmoor',
};

export const regionDisplayName = (id: string): string => REGION_NAMES[id] ?? id;
