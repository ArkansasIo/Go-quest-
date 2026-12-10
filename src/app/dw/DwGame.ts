import {
    BitmapFont,
    FadeOutInState,
    Game,
    GameArgs,
    getProperty,
    InputManager,
    Keys,
    State,
    SpriteSheet,
    TiledImagePathModifier,
    TiledLayer,
    TiledMapData,
    TiledObject,
    Utils,
} from 'gtp';
import { seasonKey } from './systems/seasons';
import { isSeasonalRealm } from './aelmoor/seasonRealms';
import { Hero } from './Hero';
import { Shield } from './Shield';
import { Npc } from './Npc';
import type { NpcBehavior } from './systems/npcTactics';
import { Armor } from './Armor';
import { Weapon } from './Weapon';
import { Direction } from './Direction';
import { NpcType, getNpcType, getNpcSpriteRow } from './NpcType';
import type { WorldEntity } from './multiplayer/protocol';
import { Door } from './Door';
import { Party } from './Party';
import { MapChangeState } from './MapChangeState';
import { RoamingState } from './RoamingState';
import { GearMastery } from './GearMastery';
import { DwMap } from './DwMap';
import { BattleState } from './BattleState';
import { BattleTransitionState } from './BattleTransitionState';

import { Brecconary } from './mapLogic/brecconary';
import { ErdricksCave1 } from './mapLogic/erdricksCave1';
import { ErdricksCave2 } from './mapLogic/erdricksCave2';
import { Garinham } from './mapLogic/garinham';
import { Overworld } from './mapLogic/overworld';
import { TantegelCastle } from './mapLogic/tantegelCastle';
import { MapLogic } from './engine/systems/scripting/MapLogic';
import { EquipmentMap } from './dw';
import {
    AdventureLog,
    createNewAdventureLog,
    loadAdventureLog,
    saveAdventureLog,
    getAdventureLogSummaries,
} from './AdventureLog';
import { Chest, ChestContentType } from './Chest';
import { toLocationString, LocationString } from './LocationString';
import { BaseState } from './BaseState';
import { EnemyData } from './Enemy';
import { RoamingEntityRange } from './RoamingEntity';
import { Groups } from './Groups';
import { WorldEvents } from './WorldEvents';
import { Community } from './Community';
import { Skyreach } from './Skyreach';
import { MaterialCodex } from './MaterialCodex';
import { SpellSchools } from './SpellSchools';
import { CombatPlus } from './CombatPlus';
import { Endgame } from './Endgame';
import { Social } from './Social';
import { UiSystems } from './UiSystems';
import { Realms } from './Realms';
import { WorldItems } from './WorldItems';
import { GearProgress } from './GearProgress';
import { Angling } from './Angling';
import { Appearance } from './Appearance';
import { GroupLoot } from './GroupLoot';
import { Reforging } from './Reforging';
import { SocialTools } from './SocialTools';
import { GuildOps } from './GuildOps';
import { ChatBox } from './ChatBox';
import { ModernHud } from './ModernHud';
import { overworldServiceNpcs, serviceTalk, servicesFor } from './WorldServices';
import type { MenuNodeFactory } from './ExtMenu';
import { getSession, makeHeroTag } from './aelmoor/accounts';
import { HeroSystems } from './HeroSystems';
import { Multiplayer } from './Multiplayer';
import { AudioDirector, playSfx } from './AudioDirector';
import { VoiceOverDirector } from './VoiceOverDirector';
import { fieldTrack } from './aelmoor/soundtrack';
import { SkillTreeState } from './SkillTreeState';
import { DungeonFinderState } from './DungeonFinderState';
import { InventoryState } from './InventoryState';
import { HERB, Item, getItemByName } from '@/app/dw/Item';
import { HiddenItem, HiddenItemType } from '@/app/dw/HiddenItem';
import { Kol } from '@/app/dw/mapLogic/kol';
import { ColoredTextSpan } from '@/app/dw/Bubble';
import { BattleOptions } from '@/app/dw/BattleState';
import { Extended } from '@/app/dw/systems/Extended';
import { createExtSave, migrateExtSave } from '@/app/dw/systems/ExtSave';
import { StatMods , addMods } from '@/app/dw/systems/stats';
import { pickRareBoss } from '@/app/dw/systems/bosses';
import { TileLocation, placeDiscoveries } from '@/app/dw/systems/discoveries';
import { defaultRng } from '@/app/dw/systems/rng';
import { ZoneActivityDef, ZoneInstanceRun, defeatZoneEncounter, getZoneInstances, startZoneActivity } from '@/app/dw/systems/zoneInstances';
import { AbstractMapLogic, NpcTextGenerator } from '@/app/dw/engine/systems/scripting/AbstractMapLogic';
import { deleteAdventureLog, getMapState } from '@/app/dw/AdventureLog';
import { StoryState, createStoryState, duskmoorOpen, migrateStoryState, MapPoint } from '@/app/dw/aelmoor/story';
import { ExtraNpc, GeneratedMap, buildGeneratedMap, extraNpcsFor, isGeneratedMap } from '@/app/dw/aelmoor/maps';
import { ascensionCheck, parseGateMap, parseTowerMap, towerLevel } from '@/app/dw/aelmoor/gates';
import { parseRiftMap } from '@/app/dw/aelmoor/rifts';
import { Workshop } from '@/app/dw/Workshop';
import { Casket } from '@/app/dw/Casket';
import { Occultist } from '@/app/dw/Occultist';
import { TOWN_MAPS } from '@/app/dw/systems/jobs';
import { defaultRarity, rarityFloor, rarityName } from '@/app/dw/aelmoor/rarity';
import { createBank, vaultAdd } from '@/app/dw/aelmoor/bank';
import { GridInventory, Store } from '@/app/dw/GridInventory';
import { BagsState } from '@/app/dw/BagsState';
import { treeMods } from '@/app/dw/aelmoor/mastery';
import { QuestTracker } from '@/app/dw/QuestTracker';
import { Trading } from '@/app/dw/Trading';
import {
    EXTRA_SLOTS, EquipmentTables, ExtraSlot, GearSlot, OwnedGear, equippedMods, extraDefense, findGear, gearTable,
} from '@/app/dw/aelmoor/gearSystem';
import { armorClassMods } from '@/app/dw/systems/characters';
import { FRONTIER_ENCOUNTERS, REGIONS, ZONES, biomeForLocation, getWorldData, regionForMap } from '@/app/dw/systems/world';
import { Bindings, loadBindings } from '@/app/dw/aelmoor/keybinds';
import {
    Contract, FIELD_BOSSES, MS_PER_GAME_MINUTE, advanceContracts, collectionMods, dayKey, fieldBossFlag, fieldBossZone,
    generateContracts, isNight, masteryLevel, masteryMods,
} from '@/app/dw/aelmoor/features';

/** Logic for a generated map: its NPC conversations come with the map. */
class GeneratedMapLogic extends AbstractMapLogic {
    static of(talks: Record<string, NpcTextGenerator>): GeneratedMapLogic {
        return new GeneratedMapLogic(talks);
    }
}

/** Tiles that hurt to walk on (0-based tile index -> damage). */
const HAZARD_TILES = new Map<number, number>([ [ 80, 3 ], [ 20, 2 ], [ 33, 1 ], [ 45, 1 ], [ 109, 1 ] ]);

/** Chance that a random encounter is a rare roaming boss instead. */
export const RARE_BOSS_CHANCE = 1 / 40;


export type TiledMapMap = Record<string, DwMap>;

export class DwGame extends Game {

    private map?: DwMap;
    readonly maps: TiledMapMap = {};
    hero: Hero;
    party: Party;
    npcs: Npc[] = [];
    /** Nearby NPCs and monsters supplied by the authenticated world server. */
    worldEntities: WorldEntity[] = [];
    private worldEntityMap?: string;
    private adventureLog = createNewAdventureLog();
    private bumpSoundDelay = 0;
    private readonly mapLogics = new Map<string, MapLogic>();
    private randomEncounters = true;
    private torch = false;
    inside = false;
    npcsPaused = false;
    private cameraDx = 0;
    private cameraDy = 0;
    /** Extended systems (jobs, gear, gems, runes, bosses, professions, ...). */
    ext: Extended;
    private readonly discoveryPlacements = new Map<string, Map<string, TileLocation>>();
    /** Lanterns of Aelmoor campaign progress. */
    story: StoryState = createStoryState();
    /** Gear owned but not worn. */
    armory: OwnedGear[] = [];
    /** Professions, forge, boonstones, rifts and world bosses. */
    readonly workshop: Workshop;
    /** The Aether Casket: transmutation recipes. */
    readonly casket: Casket;
    /** The Occultist: enchanting, gem and rune crafting. */
    readonly occultist: Occultist;
    /** The campaign: acts, main quests and side quests. */
    readonly quests: QuestTracker;
    /** Valor, Honor, the market, trade codes and the arena. */
    readonly trading: Trading;
    readonly groups: Groups;
    /** Volumes, streamed music and the Music Room. */
    readonly director: AudioDirector;
    /** Narration and character dialogue, using installed browser voices when available. */
    readonly voiceOver: VoiceOverDirector;
    /** World events and the WANTED board. */
    readonly worldEvents: WorldEvents;
    /** Guild, housing, mailbox and faction services. */
    readonly community: Community;
    /** SKYREACH, the floating fortress, and the 18 world towers. */
    readonly skyreach: Skyreach;
    /** The 125 classed crafting materials. */
    readonly materials: MaterialCodex;
    /** The 90 spell schools. */
    readonly spellSchools: SpellSchools;
    /** Talents, pets, wardrobe, loadouts, daily rewards and leaderboards. */
    readonly heroSystems: HeroSystems;
    readonly combatPlus: CombatPlus;
    /** Stat sheet, slot enhancement +0-100 and legendary gear powers. */
    readonly gearMastery: GearMastery;
    readonly endgame: Endgame;
    readonly social: Social;
    readonly ui: UiSystems;
    readonly realms: Realms;
    readonly worldItems: WorldItems;
    /** Bags, backpacks and the vault as Diablo-style grids. */
    readonly bags: GridInventory;
    readonly gearProgress: GearProgress;
    readonly angling: Angling;
    readonly appearance: Appearance;
    readonly groupLoot: GroupLoot;
    readonly reforging: Reforging;
    readonly socialTools: SocialTools;
    readonly guildOps: GuildOps;
    readonly chatBox: ChatBox;
    readonly hud: ModernHud;
    /** Real multiplayer over direct links (no server). */
    readonly multiplayer: Multiplayer;
    /** Keys of the gear in the helm, gauntlets, greaves, cloak, belt, amulet and ring slots. */
    gear: Partial<Record<ExtraSlot, string>> = {};
    private wardSteps = 0;
    private glowSteps = 0;
    /** Steps after a resurrection during which no random monster attacks (so a weak hero is not killed again at once). */
    private graceSteps = 0;
    private afterTalk?: () => void;
    private readonly generated = new Map<string, GeneratedMap>();
    private readonly extraTalks = new Map<string, Record<string, NpcTextGenerator>>();
    private readonly npcConditions = new Map<string, Record<string, (game: DwGame) => boolean>>();
    private readonly allNpcs = new Map<string, Npc[]>();
    /** Current zone-owned dungeon/raid run, if one is active. */
    private zoneInstanceRun?: ZoneInstanceRun;
    /** Wall-clock throttle for background and periodic autosaves. */
    private lastAutoSaveAt = Date.now();
    /** Hero appearance (row of hero.png). */
    heroLook = 0;
    /** Field hotkeys (remappable from the CONTROLS screen). */
    keybinds: Bindings = loadBindings();

    constructor(args?: GameArgs) {
        super(args);

        // Create and initialize party
        this.hero = new Hero(this, { name: 'Erdrick' });
        this.party = new Party(this);
        this.party.addMember(this.hero);
        this.ext = new Extended(createExtSave());
        this.workshop = new Workshop(this);
        this.casket = new Casket(this);
        this.occultist = new Occultist(this);
        this.quests = new QuestTracker(this);
        this.trading = new Trading(this);
        this.groups = new Groups(this);
        this.director = new AudioDirector(this.audio);
        this.voiceOver = new VoiceOverDirector();
        this.worldEvents = new WorldEvents(this);
        this.community = new Community(this);
        this.skyreach = new Skyreach(this);
        this.materials = new MaterialCodex(this);
        this.spellSchools = new SpellSchools(this);
        this.heroSystems = new HeroSystems(this);
        this.multiplayer = new Multiplayer(this);
        this.combatPlus = new CombatPlus(this);
        this.gearMastery = new GearMastery(this);
        this.endgame = new Endgame(this);
        this.social = new Social(this);
        this.ui = new UiSystems(this);
        this.realms = new Realms(this);
        this.worldItems = new WorldItems(this);
        this.bags = new GridInventory(this);
        this.gearProgress = new GearProgress(this);
        this.angling = new Angling(this);
        this.appearance = new Appearance(this);
        this.groupLoot = new GroupLoot(this);
        this.reforging = new Reforging(this);
        this.socialTools = new SocialTools(this);
        this.guildOps = new GuildOps(this);
        this.chatBox = new ChatBox(this);
        this.hud = new ModernHud(this);
        this.ext.externalMods = () => this.externalMods();
        if (typeof window !== 'undefined') {
            window.addEventListener('pagehide', () => {
                if (this.map) this.saveAdventureLog();
            });
            if (typeof document !== 'undefined') {
                document.addEventListener('visibilitychange', () => {
                    if (document.visibilityState === 'hidden' && this.map) this.saveAdventureLog();
                });
            }
        }
        this.quietKeyRelease();
    }

    /**
     * A key held across a map change or the start of a battle loses its repeat timer (the game
     * clears key states then), and gtp logs an error when it is released. Treat that release as
     * an ordinary one.
     */
    private quietKeyRelease() {
        const im = this.inputManager as unknown as {
            refireMillis: number; repeatTimers: Record<number, unknown>; keys: boolean[]; keyUp: (e: { keyCode: number }) => void;
        };
        if (typeof im.keyUp !== 'function') {
            return;
        }
        const keyUp = im.keyUp.bind(im);
        im.keyUp = (e: { keyCode: number }) => {
            if (im.refireMillis && !im.repeatTimers[e.keyCode]) {
                im.keys[e.keyCode] = false;
                return;
            }
            keyUp(e);
        };
    }

    /**
     * Returns every passive modifier from the extended systems for the hero.
     */
    getExtMods(): StatMods {
        return this.ext.derivedMods(this.hero);
    }

    /**
     * Gear, armour class, weapon mastery and the forge.
     * Part of the hero's derived stats (so gear HP and STAMINA raise max HP too).
     */
    private gearAndProgressMods(): StatMods {
        return addMods(this.gearMods(), armorClassMods(this.bodyArmorClass()), this.progressionMods(), this.workshop.mods());
    }


    // ------------------------------------------------------------------------------ living world

    private clockCarry = 0;

    /** Advances the in-game clock (24 real minutes per day). */
    advanceClock(deltaMs: number) {
        this.clockCarry += deltaMs;
        if (this.clockCarry >= MS_PER_GAME_MINUTE) {
            const minutes = Math.floor(this.clockCarry / MS_PER_GAME_MINUTE);
            this.clockCarry -= minutes * MS_PER_GAME_MINUTE;
            const wasNight = isNight(this.story.clock);
            this.story.clock += minutes;
            if (wasNight !== isNight(this.story.clock) && this.map) {
                this.refreshMapState(this.map); // field bosses come and go
                this.setStatusMessage(wasNight ? 'Dawn breaks over Aelmoor.' : 'Night falls. Monsters grow bolder.');
            }
        }
    }

    isNight(): boolean {
        return isNight(this.story.clock);
    }

    /** Weapon class of the current weapon (for mastery). */
    weaponClass(): string {
        return this.hero.weapon?.weaponClass ?? 'Straight Sword';
    }

    masteryLevelOf(weaponClass: string): number {
        return masteryLevel(this.story.mastery[weaponClass] ?? 0);
    }

    /** Weapon mastery of the current weapon plus the monster collection. */
    progressionMods(): StatMods {
        const story = this.story;
        if (!story?.mastery) {
            return {};
        }
        const unique = Object.keys(story.kills ?? {}).length;
        const cls = this.weaponClass();
        const level = this.masteryLevelOf(cls);
        return addMods(masteryMods(level), treeMods(story.weaponTrees?.[cls], cls, level), collectionMods(unique));
    }

    /** Today's contracts (regenerated each real day). */
    contracts(): Contract[] {
        const key = dayKey();
        if (this.story.contracts?.day !== key) {
            this.story.contracts = { day: key, list: generateContracts(key, this.hero.level) };
        }
        return this.story.contracts.list;
    }

    /** Records progress on contracts; returns completion lines. */
    advanceContracts(event: { kind: 'slay' | 'explore' | 'guardian'; target?: string }): string[] {
        return advanceContracts(this.contracts(), event).map((c) => `Contract complete: ${c.title}! Claim it in the CODEX.`);
    }

    /** Region id the hero is in now (for slay contracts). */
    currentRegion(): string | undefined {
        const map = this.map;
        if (!map) {
            return undefined;
        }
        if (map.name === 'overworld') {
            const z = map.getLayerIfExists('zoneLayer')?.getData(this.hero.mapRow, this.hero.mapCol) ?? 0;
            const regionIds = [ 'elderwood', 'hollowmere', 'thornwood', 'greypeak', 'sandspire', 'saltreach', 'emberwaste',
                'frostmarch', 'verdantdeep', 'ashenbarrows', 'silverhaven', 'duskmoor' ];
            return z > 0 ? regionIds[z - 434] : undefined;
        }
        return regionForMap(map.name);
    }

    /** Dungeon and raid entrances belonging to the region the hero currently occupies. */
    zoneActivities(): { dungeon: ZoneActivityDef; raid: ZoneActivityDef } | undefined {
        const zone = this.currentRegion();
        if (!zone) {
            return undefined;
        }
        const instances = getZoneInstances(zone);
        return instances ? { dungeon: instances.dungeon, raid: instances.raid } : undefined;
    }

    /** Starts a local zone activity after validating its party-size requirement. */
    startZoneInstance(activityId: string, playerCount: number, now = Date.now()): ZoneInstanceRun {
        const run = startZoneActivity(activityId, playerCount, now, this.zoneInstanceRun);
        this.zoneInstanceRun = run;
        return run;
    }

    /** Active local party size used to configure room encounters. */
    get zoneInstancePartySize(): number {
        return this.zoneInstanceRun?.partySize ?? 1;
    }

    /** Run timestamp scopes one-time patrol rewards to the current attempt. */
    get zoneInstanceStartedAt(): number {
        return this.zoneInstanceRun?.startedAt ?? 0;
    }

    /** Current encounter to hand to the battle-state launcher. */
    currentZoneEncounter(): ZoneActivityDef['encounters'][number] | undefined {
        const run = this.zoneInstanceRun;
        if (!run || run.completed) {
            return undefined;
        }
        return getZoneInstances(run.zoneId)?.[run.kind].encounters[run.encounterIndex];
    }

    /** Called by the battle victory handler to unlock the next room or complete the activity. */
    completeZoneEncounter(encounterId: string): ZoneInstanceRun {
        if (!this.zoneInstanceRun) {
            throw new Error('No zone dungeon or raid is active.');
        }
        this.zoneInstanceRun = defeatZoneEncounter(this.zoneInstanceRun, encounterId);
        return this.zoneInstanceRun;
    }

    /** Abandons the current run without awarding a completion. */
    leaveZoneInstance(): void {
        this.zoneInstanceRun = undefined;
    }

    /** Notes a map as visited (for quests) and checks quest progress. */
    private recordMapVisit(name: string) {
        const story = this.story as Partial<StoryState> | undefined;
        if (!story?.flags) {
            return;
        }
        if (!story.flags.includes(`map:${name}`)) {
            story.flags.push(`map:${name}`);
        }
        this.quests.sync();
    }

    /** Where the hero stands, for quest kill objectives: zone index, region and biome. */
    questLocation(): { zone?: number; region?: string; biome?: string } {
        const map = this.map;
        const rift = this.story.workshop?.rift;
        if (map && rift && parseRiftMap(map.name) !== undefined) {
            return { biome: rift.biome };
        }
        const region = this.currentRegion();
        if (map?.name === 'overworld') {
            const v = map.getLayerIfExists('areaLayer')?.getData(this.hero.mapRow, this.hero.mapCol) ?? 0;
            const zone = v > 0 ? ZONES.find((z) => z.index === Math.floor((v - 446) / 3)) : undefined;
            return { zone: zone?.index, region: zone?.country ?? region, biome: zone?.biome };
        }
        return { region, biome: REGIONS.find((r) => r.id === region)?.biome };
    }

    /** The terrain or area-defined biome under the hero on the overworld. */
    currentOverworldBiome(): string | undefined {
        const map = this.map;
        if (map?.name !== 'overworld') {
            return undefined;
        }
        const row = this.hero.mapRow;
        const col = this.hero.mapCol;
        const area = map.getLayerIfExists('areaLayer')?.getData(row, col) ?? 0;
        const tile = map.getLayer('tileLayer').getData(row, col) - 1;
        return biomeForLocation(tile, area > 0 ? area - 446 : -1);
    }

    /** Content level where the hero stands: zone, rift, tower floor, instance or region. */
    currentZoneLevel(): number {
        const map = this.map;
        if (!map) {
            return this.hero.level;
        }
        if (map.name === 'overworld') {
            const v = map.getLayerIfExists('areaLayer')?.getData(this.hero.mapRow, this.hero.mapCol) ?? 0;
            const zone = v > 0 ? ZONES.find((z) => z.index === Math.floor((v - 446) / 3)) : undefined;
            if (zone) {
                return zone.maxLevel;
            }
        }
        const rift = this.story.workshop?.rift;
        if (rift && parseRiftMap(map.name) !== undefined) {
            return rift.level;
        }
        const floor = parseTowerMap(map.name);
        if (floor !== undefined) {
            return towerLevel(floor, this.story.ascension ?? 0);
        }
        const gate = parseGateMap(map.name);
        if (gate) {
            return gate.gate.level + (gate.floor - 1) * 2;
        }
        const region = this.currentRegion();
        return REGIONS.find((r) => r.id === region)?.levels[1] ?? this.hero.level;
    }

    /** Music for where the hero is: the map's own, or the region's theme on the overworld. */
    musicForHere(): string {
        const map = this.map;
        const base: string = map?.getProperty('music', 'MUSIC_OVERWORLD') ?? 'MUSIC_OVERWORLD';
        if (map?.name !== 'overworld') {
            return base;
        }
        return fieldTrack({
            region: this.currentRegion(),
            night: typeof this.isNight === 'function' && this.isNight(),
            riding: this.ext.save.riding,
        });
    }

    /** Re-checks which NPCs are present (field bosses at night). */
    refreshCurrentMap() {
        if (this.map) {
            this.refreshMapState(this.map);
        }
    }

    // ------------------------------------------------------------------------------ gear

    getEquipment(): EquipmentTables {
        return this.assets.get('equipment');
    }

    /** Every worn piece from equipment.json (weapon, armor, shield and the extra slots). */
    equippedGear(): OwnedGear[] {
        const out: OwnedGear[] = [];
        if (this.hero?.weapon) {
            out.push({ slot: 'weapon', key: this.hero.weapon.name });
        }
        if (this.hero?.armor) {
            out.push({ slot: 'armor', key: this.hero.armor.name });
        }
        if (this.hero?.shield) {
            out.push({ slot: 'shield', key: this.hero.shield.name });
        }
        for (const slot of EXTRA_SLOTS) {
            const key = this.gear[slot];
            if (key) {
                out.push({ slot, key });
            }
        }
        return out;
    }

    /** Set bonuses and accessory stats. */
    gearMods(): StatMods {
        try {
            return equippedMods(this.getEquipment(), this.equippedGear());
        } catch {
            return {}; // equipment not loaded (tests)
        }
    }

    /** Armour class ('cloth', 'leather', 'chain', 'plate') of the worn body armour, if any. */
    bodyArmorClass(): string | undefined {
        try {
            return this.hero.armor ? gearTable(this.getEquipment(), 'armor')[this.hero.armor.name]?.armorClass : undefined;
        } catch {
            return undefined; // equipment not loaded (tests)
        }
    }

    getExtraGearDefense(): number {
        try {
            return extraDefense(this.getEquipment(), this.gear);
        } catch {
            return 0;
        }
    }

    /** Key of what is worn in a slot. */
    getWorn(slot: GearSlot): string | undefined {
        switch (slot) {
            case 'weapon':
                return this.hero.weapon?.name;
            case 'armor':
                return this.hero.armor?.name;
            case 'shield':
                return this.hero.shield?.name;
            default:
                return this.gear[slot];
        }
    }

    /** Opens the inventory: the paper doll beside the bag grid. */
    openInventory() {
        this.setState(new InventoryState(this, this.state as never));
    }

    /** Opens the Dungeon Finder: every dungeon, raid, trial, tower and capstone in one screen. */
    openDungeonFinder() {
        this.setState(new DungeonFinderState(this, this.state as never));
    }

    /** Opens the class skill tree screen. */
    openSkillTree() {
        this.setState(new SkillTreeState(this, this.state as never));
    }

    /** Opens the Diablo-style grid of the hero's bags, or of the vault. */
    openBagsScreen(store: Store = 'pack') {
        this.setState(new BagsState(this, this.state as never, store));
    }

    /** Puts a piece into the armory (gear found or replaced). */
    addToArmory(owned: OwnedGear) {
        this.armory.push(owned);
    }

    /** Rarity of a worn piece (its default grade if never rolled). */
    wornRarityOf(slot: GearSlot): number {
        const r = (this.story as Partial<StoryState> | undefined)?.wornRarity?.[slot];
        if (r) {
            return r;
        }
        const key = this.getWorn(slot);
        try {
            return key ? defaultRarity(gearTable(this.getEquipment(), slot)[key]) : 2;
        } catch {
            return 2;
        }
    }

    /** Rarity of an armory piece (its default grade if never rolled). */
    rarityOf(owned: OwnedGear): number {
        if (owned.rarity) {
            return owned.rarity;
        }
        try {
            return defaultRarity(gearTable(this.getEquipment(), owned.slot)[owned.key]);
        } catch {
            return 2;
        }
    }

    /**
     * Gives the hero a piece by key: it goes to the armory, or to the vault if the pack is
     * full. `rarity` defaults to the piece's own grade. Returns its display name.
     */
    grantGear(key: string, rarity?: number): string | undefined {
        const owned = findGear(this.getEquipment(), key);
        if (!owned) {
            return undefined;
        }
        const piece = gearTable(this.getEquipment(), owned.slot)[key];
        const grade = Math.max(rarityFloor(piece), rarity ?? defaultRarity(piece));
        const item: OwnedGear = { ...owned, rarity: grade };
        const name = piece?.displayName ?? key;
        if (!this.bags.packHasRoomFor(item)) {
            this.story.bank ??= createBank();
            if (vaultAdd(this.story.bank, { kind: 'gear', ref: key, count: 1, rarity: grade }, (e) => this.bags.vaultHasRoomFor(e))) {
                this.setStatusMessage(`Thy pack is full: ${name} was sent to the vault.`);
                return `${rarityName(grade)} ${name}`;
            }
            this.setStatusMessage('Thy pack and vault are full! Sell or store something.');
        }
        this.addToArmory(item);
        return `${rarityName(grade)} ${name}`;
    }

    /** Wears a piece; whatever was in its slot goes to the armory (rarity travels with it). */
    equipGear(owned: OwnedGear) {
        playSfx(this, 'equip');
        let idx = this.armory.findIndex((g) => g.slot === owned.slot && g.key === owned.key && (owned.rarity === undefined || g.rarity === owned.rarity));
        if (idx < 0) {
            idx = this.armory.findIndex((g) => g.slot === owned.slot && g.key === owned.key);
        }
        const taken = idx >= 0 ? this.armory.splice(idx, 1)[0] : owned;
        const previous = this.getWorn(owned.slot);
        if (previous) {
            this.armory.push({ slot: owned.slot, key: previous, rarity: this.wornRarityOf(owned.slot) });
        }
        const story = this.story as Partial<StoryState> | undefined;
        if (story) {
            story.wornRarity = { ...story.wornRarity ?? {}, [owned.slot]: this.rarityOf(taken) };
        }
        switch (owned.slot) {
            case 'weapon':
                this.hero.weapon = this.getWeapon(owned.key);
                break;
            case 'armor':
                this.hero.armor = this.getArmor(owned.key);
                break;
            case 'shield':
                this.hero.shield = this.getShield(owned.key);
                break;
            default:
                this.gear[owned.slot] = owned.key;
                break;
        }
    }

    /** Takes off an extra-slot piece (weapon/armor/shield can only be swapped). */
    unequipGear(slot: GearSlot): boolean {
        if (slot === 'weapon' || slot === 'armor' || slot === 'shield') {
            return false;
        }
        const key = this.gear[slot];
        if (!key) {
            return false;
        }
        const rarity = this.wornRarityOf(slot);
        this.gear = Object.fromEntries(Object.entries(this.gear).filter(([ k ]) => k !== slot));
        this.armory.push({ slot, key, rarity });
        if (this.story.wornRarity) {
            this.story.wornRarity = Object.fromEntries(Object.entries(this.story.wornRarity).filter(([ k ]) => k !== slot));
        }
        return true;
    }

    // ------------------------------------------------------------------------------ story hooks

    setHomeward(point: MapPoint) {
        this.story.homeward = point;
    }

    /** Runs a callback once the current conversation closes (battles, menus). */
    queueAfterTalk(fn: () => void) {
        this.afterTalk = fn;
    }

    /** Called by RoamingState when a conversation closes. Returns whether a callback ran. */
    runAfterTalk(): boolean {
        const fn = this.afterTalk;
        delete this.afterTalk;
        if (fn) {
            fn();
            return true;
        }
        return false;
    }

    openGateMenu(kind: 'dungeon' | 'raid' | 'trial' | 'tower') {
        (this.state as unknown as { openGateMenu?: (k: string) => void }).openGateMenu?.(kind);
    }

    /** The Riftkeeper's and Forgemaster's menus. */
    openWorkshopMenu(kind: 'rift' | 'forge' | 'arena' | 'market' | 'bank' | 'sky') {
        (this.state as unknown as { openWorkshopMenu?: (k: string) => void }).openWorkshopMenu?.(kind);
    }

    /** A shopkeeper's vendor menu. */
    openVendor(kind: 'weapons' | 'armor' | 'items', tier: number, shopId: string, items: string[]) {
        (this.state as unknown as { openVendor?: (k: string, t: number, id: string, i: string[]) => void }).openVendor?.(kind, tier, shopId, items);
    }

    enterShrine(region: string, name: string) {
        (this.state as unknown as { onShrine?: (r: string, n: string) => void }).onShrine?.(region, name);
    }

    setWardSteps(steps: number) {
        this.wardSteps = steps;
    }

    getWardSteps(): number {
        return this.wardSteps;
    }

    setGlowSteps(steps: number) {
        this.glowSteps = steps;
    }

    getGlowSteps(): number {
        return this.glowSteps;
    }

    /** Steps left in which a resurrected hero is safe from random monsters. */
    getGraceSteps(): number {
        return this.graceSteps;
    }

    /** Uses up one step of resurrection grace. Returns whether a random encounter must be skipped. */
    consumeGraceStep(): boolean {
        if (this.graceSteps <= 0) {
            return false;
        }
        this.graceSteps--;
        if (this.graceSteps === 0) {
            this.setStatusMessage('The spirit\'s protection fades.');
        }
        return true;
    }

    getEncounterRate(): number {
        // world events (invasions, blood moons) bring more fights to their region
        const mult = typeof this.worldEvents === 'object' && this.map ? this.worldEvents.encounterMult(this.currentRegion()) : 1;
        return Math.max(4, Math.round(20 / mult));
    }

    /** Called after every step: lantern effects wear off, hazards hurt. */
    onHeroStep() {
        this.workshop.onStep();
        this.quests.onStep();
        this.trading.onStep();
        if (this.wardSteps > 0) {
            this.wardSteps--;
            if (this.wardSteps === 0) {
                this.setStatusMessage('The ward has faded.');
            }
        }
        if (this.glowSteps > 0) {
            this.glowSteps--;
        }
        const map = this.map;
        if (!map) {
            return;
        }
        const tile = map.getLayer('tileLayer').getData(this.hero.mapRow, this.hero.mapCol) - 1;
        const damage = HAZARD_TILES.get(tile);
        if (damage && this.hero.hp > 1) {
            this.hero.hp = Math.max(1, this.hero.hp - damage);
            this.audio.playSound('receiveDamage');
        }
    }

    // ------------------------------------------------------------------------------ generated maps

    isGeneratedMap(name: string): boolean {
        return isGeneratedMap(name);
    }

    /** Makes sure a map exists, building generated maps on first use. */
    ensureMap(name: string): boolean {
        if (this.maps[`${name}.json`]) {
            return true;
        }
        if (!isGeneratedMap(name)) {
            return false;
        }
        const gen = buildGeneratedMap(this, name);
        if (!gen) {
            return false;
        }
        this.generated.set(name, gen);
        this.npcConditions.set(name, gen.npcConditions);
        this.assets.set(`${name}.json`, gen.data);
        this.initLoadedMap(`${name}.json`);
        return true;
    }

    /** Goes to a generated map's entry point (overworld entrances, gates, the tower guide). */
    loadMapAtEntry(name: string) {
        if (!this.ensureMap(name)) {
            this.setStatusMessage(`Unknown map: ${name}`);
            return;
        }
        const gen = this.generated.get(name);
        const entry = gen?.entry ?? { row: 1, col: 1 };
        this.loadMap(name, entry.row, entry.col, Direction.SOUTH);
    }

    /** Drops cached generated maps so they are rebuilt (e.g. Tower floors after an ascension). */
    forgetGeneratedMaps(matches: (name: string) => boolean) {
        for (const name of [ ...this.generated.keys() ]) {
            if (matches(name)) {
                this.generated.delete(name);
                this.npcConditions.delete(name);
                // eslint-disable-next-line @typescript-eslint/no-dynamic-delete
                delete this.maps[`${name}.json`];
            }
        }
    }

    /** Begins the next Tower ascension and returns to its first floor. */
    ascendTower(): string {
        const asc = this.story.ascension ?? 0;
        const check = ascensionCheck(this.story.flags, asc, this.hero.level);
        if (!check.ok) {
            return check.reason;
        }
        this.story.ascension = asc + 1;
        this.story.towerFloor = 0;
        // every floor is rebuilt at the new level (the current map object stays alive until the fade ends)
        this.forgetGeneratedMaps((name) => parseTowerMap(name) !== undefined);
        this.loadMapAtEntry('tower1');
        return check.reason;
    }

    getGeneratedMap(name: string): GeneratedMap | undefined {
        return this.generated.get(name);
    }

    /** Free walkable tile nearest to a point (for placing NPCs on hand-made maps), never one that would cut off part of the map. */
    private findFreeTile(map: DwMap, row: number, col: number): { row: number; col: number } | undefined {
        const coll = map.getLayer('collisionLayer');
        const warps = map.getLayer('warpLayer');
        const ts = this.getTileSize();
        const isWarp = (r: number, c: number) => !!warps.getObjectIntersecting(c * ts, r * ts, ts, ts);
        for (let r = 0; r < 12; r++) {
            for (let dr = -r; dr <= r; dr++) {
                for (let dc = -r; dc <= r; dc++) {
                    const rr = row + dr;
                    const cc = col + dc;
                    if (Math.max(Math.abs(dr), Math.abs(dc)) !== r || rr < 1 || cc < 1 || rr >= map.height - 1 || cc >= map.width - 1) {
                        continue;
                    }
                    if (coll.getData(rr, cc) === 0 && !map.npcs.some((n) => n.isAt(rr, cc)) && !isWarp(rr, cc) && !this.isHeroSpot(rr, cc) &&
                        !this.wouldBlockPath(map, rr, cc)) {
                        return { row: rr, col: cc };
                    }
                }
            }
        }
        return undefined;
    }

    private isHeroSpot(row: number, col: number): boolean {
        const h = this.hero as Partial<typeof this.hero> | undefined;
        return h?.mapRow === row && h.mapCol === col;
    }

    /**
     * True if standing an NPC on a tile would split the map's walkable area: the tile's open
     * neighbours must still reach each other without it. NPCs that stand still count as walls.
     */
    private wouldBlockPath(map: DwMap, row: number, col: number): boolean {
        const coll = map.getLayer('collisionLayer');
        const open = (r: number, c: number) => r >= 0 && c >= 0 && r < map.height && c < map.width && coll.getData(r, c) === 0 &&
            !(r === row && c === col) && !map.npcs.some((n) => !n.wanders && n.isAt(r, c));
        const dirs = [ [ 1, 0 ], [ -1, 0 ], [ 0, 1 ], [ 0, -1 ] ];
        const neighbours = dirs.map(([ dr, dc ]) => ({ row: row + dr, col: col + dc })).filter((p) => open(p.row, p.col));
        if (neighbours.length <= 1) {
            return false; // a dead end: standing there cuts nothing off
        }
        // walk from one neighbour (within a bounded area) and check every other neighbour is reached
        const limit = 4000;
        const seen = new Set<string>([ `${neighbours[0].row},${neighbours[0].col}` ]);
        const queue = [ neighbours[0] ];
        while (queue.length && seen.size < limit) {
            const cur = queue.shift()!;
            for (const [ dr, dc ] of dirs) {
                const r = cur.row + dr;
                const c = cur.col + dc;
                const k = `${r},${c}`;
                if (!seen.has(k) && open(r, c)) {
                    seen.add(k);
                    queue.push({ row: r, col: c });
                }
            }
        }
        return seen.size < limit && neighbours.some((p) => !seen.has(`${p.row},${p.col}`));
    }

    /** Walkable tile farthest (by walking) from the map's first warp. */
    private findFarTile(map: DwMap): { row: number; col: number } | undefined {
        const coll = map.getLayer('collisionLayer');
        const warp = map.getLayer('warpLayer').objects[0];
        const ts = this.getTileSize();
        const start = warp ? { row: Math.floor(warp.y / ts), col: Math.floor(warp.x / ts) } : { row: 1, col: 1 };
        const seen = new Set<string>([ `${start.row},${start.col}` ]);
        const queue = [ start ];
        let last = start;
        while (queue.length) {
            const cur = queue.shift()!;
            last = cur;
            for (const [ dr, dc ] of [ [ 1, 0 ], [ -1, 0 ], [ 0, 1 ], [ 0, -1 ] ]) {
                const r = cur.row + dr;
                const c = cur.col + dc;
                const k = `${r},${c}`;
                if (r < 0 || c < 0 || r >= map.height || c >= map.width || seen.has(k) || coll.getData(r, c) !== 0) {
                    continue;
                }
                seen.add(k);
                queue.push({ row: r, col: c });
            }
        }
        return last;
    }

    /**
     * Persistent visible field monsters. Their spawn tiles are selected from the overworld's
     * region layer, so each region owns its own enemy pool and roaming patrol locations.
     */
    private worldMonsterNpcs(map: DwMap): ExtraNpc[] {
        if (map.name !== 'overworld') return [];
        const zones = map.getLayerIfExists('zoneLayer');
        const collision = map.getLayerIfExists('collisionLayer');
        const warps = map.getLayerIfExists('warpLayer');
        if (!zones || !collision) return [];
        const territories = this.assets.get<string[][]>('enemyTerritories');
        const out: ExtraNpc[] = [];
        const regionNames = [ 'elderwood', 'hollowmere', 'thornwood', 'greypeak', 'sandspire', 'saltreach',
            'emberwaste', 'frostmarch', 'verdantdeep', 'ashenbarrows', 'silverhaven', 'duskmoor' ];
        const tileSize = this.getTileSize();
        for (let index = 0; index < regionNames.length; index++) {
            const regionId = regionNames[index];
            const region = REGIONS.find((r) => r.id === regionId);
            const pool = [ ...territories[index * 2] ?? [], ...territories[index * 2 + 1] ?? [] ]
                .filter((enemy) => !!this.getEnemy(enemy));
            if (!region || !pool.length) continue;
            const candidates: { row: number; col: number }[] = [];
            for (let row = 3; row < map.height - 3; row += 2) {
                for (let col = 3; col < map.width - 3; col += 2) {
                    if (zones.getData(row, col) !== 434 + index || collision.getData(row, col) !== 0) continue;
                    if (warps?.getObjectIntersecting(col * tileSize, row * tileSize, tileSize, tileSize)) continue;
                    candidates.push({ row, col });
                }
            }
            if (!candidates.length) continue;
            // Two patrols per region, spread across the region's walkable territory.
            for (let patrol = 0; patrol < 2; patrol++) {
                const point = candidates[Math.floor((patrol + 1) * candidates.length / 3)];
                if (!point) continue;
                const enemy = pool[(index * 7 + patrol * 11) % pool.length];
                const data = this.getEnemy(enemy);
                const name = data?.name ?? enemy;
                out.push({
                    spec: {
                        name, type: 'boss_beast', wanders: true, behavior: 'patrol' as const, detectionRadius: 4,
                        range: `${Math.max(1, point.col - 5)}, ${Math.max(1, point.row - 5)}, ${Math.min(map.width - 2, point.col + 5)}, ${Math.min(map.height - 2, point.row + 5)}`,
                    },
                    place: { kind: 'near' as const, row: point.row, col: point.col },
                    visible: () => true,
                    talk: (game: DwGame) => [
                        { text: `${name} stalks the wilds of ${region.name}. It has noticed thee!` },
                        { text: 'The creature lunges from its patrol!', action: () => {
                            game.queueAfterTalk(() => {
                                game.startEncounter(enemy, { bossName: name });
                            });
                        } },
                    ],
                });
            }
        }
        return out;
    }

    /** Adds story NPCs to hand-made maps (once per map). */
    private addExtraNpcs(map: DwMap) {
        if (this.extraTalks.has(map.name)) {
            return;
        }
        const talks: Record<string, NpcTextGenerator> = {};
        const conditions: Record<string, (game: DwGame) => boolean> = {};
        const town = TOWN_MAPS.includes(map.name) && map.name !== 'tantegelCastleUpstairs';
        const extras = [ ...extraNpcsFor(map.name), ...map.name === 'overworld' ? [ ...this.fieldBossNpcs(), ...this.worldMonsterNpcs(map), ...this.workshop.overworldNpcs(), ...this.skyreach.overworldNpcs(),
            ...overworldServiceNpcs(this) ] : [],
        ...town ? [ this.bankerNpc(map), ...this.serviceNpcs(map) ] : [] ];
        for (const extra of extras) {
            const spot = extra.place.kind === 'far' ? this.findFarTile(map) : this.findFreeTile(map, extra.place.row, extra.place.col);
            if (!spot) {
                continue;
            }
            const npc = new Npc(this, {
                name: extra.spec.name, type: getNpcType(extra.spec.type), direction: Direction.SOUTH,
                wanders: !!extra.spec.wanders, mapRow: spot.row, mapCol: spot.col,
                behavior: 'behavior' in extra.spec ? extra.spec.behavior : undefined,
                detectionRadius: 'detectionRadius' in extra.spec ? extra.spec.detectionRadius : undefined,
                range: 'range' in extra.spec && extra.spec.range ? this.parseRange(extra.spec.range) : undefined,
            });
            map.npcs.push(npc);
            map.getLayer('collisionLayer').setData(spot.row, spot.col, 1);
            talks[extra.spec.name] = extra.talk;
            if (extra.visible) {
                conditions[extra.spec.name] = extra.visible;
            }
        }
        this.extraTalks.set(map.name, talks);
        this.npcConditions.set(map.name, { ...this.npcConditions.get(map.name) ?? {}, ...conditions });
    }

    /** Service NPCs for the hand-made towns, around the middle (generated towns place their own). */
    private serviceNpcs(map: DwMap) {
        const midR = Math.floor(map.height / 2);
        const midC = Math.floor(map.width / 2);
        const ring = [ [ -3, -3 ], [ -3, 3 ], [ 3, -3 ], [ 3, 3 ], [ -5, 0 ], [ 5, 0 ], [ 0, -5 ], [ 0, 5 ], [ -5, -5 ], [ 5, 5 ], [ -5, 5 ], [ 5, -5 ] ];
        return servicesFor(false).map((s, i) => ({
            spec: { name: s.name, type: s.type, wanders: false },
            place: { kind: 'near' as const, row: midR + ring[i % ring.length][0], col: midC + ring[i % ring.length][1] },
            talk: serviceTalk(s),
            visible: s.visible ?? (() => true),
        }));
    }

    /** Opens an Adventurer-style menu from the field (service NPCs). */
    openMenu(root: MenuNodeFactory) {
        (this.state as unknown as { openMenu?: (r: MenuNodeFactory) => void }).openMenu?.(root);
    }

    /** A Banker for the hand-made towns (generated towns place their own). */
    private bankerNpc(map: DwMap) {
        return {
            spec: { name: 'banker', type: 'noble', wanders: false },
            place: { kind: 'near' as const, row: Math.floor(map.height / 2), col: Math.floor(map.width / 2) },
            talk: (game: DwGame) => [
                { text: 'Welcome to the Lantern Bank. Thy gold earns interest here, and thy vault follows thee to every town.',
                    action: () => {
                        game.queueAfterTalk(() => {
                            game.openWorkshopMenu('bank');
                        });
                    } },
            ],
            visible: () => true,
        };
    }

    /** Field bosses stand in their region's wildest zone at night, once per in-game day. */
    private fieldBossNpcs() {
        return FIELD_BOSSES.flatMap((boss) => {
            const zone = fieldBossZone(boss);
            if (zone?.row === undefined || zone.col === undefined) {
                return [];
            }
            return [ {
                spec: { name: boss.id, type: 'boss_beast', wanders: false },
                place: { kind: 'near' as const, row: zone.row, col: zone.col },
                talk: (game: DwGame) => [
                    { text: `${boss.name}, terror of ${zone.name}, rises from the dark!` },
                    {
                        text: 'Its roar shakes the ground!',
                        action: () => {
                            game.queueAfterTalk(() => {
                                game.startEncounter(boss.base, {
                                    bossName: boss.name, scale: boss.scale, flag: fieldBossFlag(boss, game.story.clock),
                                    loot: { level: boss.level + 2, setBias: 0.5, count: 2 }, core: true,
                                });
                            });
                        },
                    },
                ],
                visible: (game: DwGame) => game.isNight() && !game.story.flags.includes(fieldBossFlag(boss, game.story.clock)),
            } ];
        });
    }

    /** Brings a map in line with the story: present NPCs, opened chests, the Dusk Bridge. */
    private refreshMapState(map: DwMap) {
        if (typeof map.getLayer !== 'function') {
            return; // partial maps in unit tests
        }
        this.addExtraNpcs(map);
        if (!this.allNpcs.has(map.name)) {
            this.allNpcs.set(map.name, [ ...map.npcs ]);
        }
        const conditions = this.npcConditions.get(map.name) ?? {};
        const coll = map.getLayer('collisionLayer');
        map.npcs.length = 0;
        for (const npc of this.allNpcs.get(map.name)!) {
            const cond = conditions[npc.name];
            const visible = !cond || cond(this);
            if (visible) {
                map.npcs.push(npc);
                coll.setData(npc.mapRow, npc.mapCol, 1);
            } else {
                coll.setData(npc.mapRow, npc.mapCol, 0);
            }
        }
        const state = getMapState(this.adventureLog, map.name);
        for (const [ loc, chest ] of [ ...map.chests ]) {
            if (state.openedChests.includes(chest.id)) {
                map.chests.delete(loc);
            }
        }
        const barrier = getWorldData().duskBarrier;
        if (map.name === 'overworld' && barrier && duskmoorOpen(this.story)) {
            const bridgeGid = 35; // tile 34 + 1
            map.getLayer('tileLayer').setData(barrier.row, barrier.col, bridgeGid);
            coll.setData(barrier.row, barrier.col, 0);
        }
    }

    /** Whether the tile the hero faces is the sealed Dusk Bridge. */
    isFacingDuskBarrier(): boolean {
        const barrier = getWorldData().duskBarrier;
        if (!barrier || this.getMap().name !== 'overworld' || duskmoorOpen(this.story)) {
            return false;
        }
        let { mapRow: row, mapCol: col } = this.hero;
        switch (this.hero.direction) {
            case Direction.NORTH:
                row--;
                break;
            case Direction.SOUTH:
                row++;
                break;
            case Direction.EAST:
                col++;
                break;
            default:
                col--;
                break;
        }
        return row === barrier.row && col === barrier.col;
    }

    /**
     * Returns the stable locations of hidden discoveries on the current map.
     */
    getDiscoveryLocations(): Map<string, TileLocation> {
        const map = this.getMap();
        let placements = this.discoveryPlacements.get(map.name);
        if (!placements) {
            const collision = map.getLayerIfExists('collisionLayer');
            const warps = map.getLayerIfExists('warpLayer');
            const tileSize = this.getTileSize();
            placements = placeDiscoveries(map.name, map.height, map.width,
                (row, col) => !collision || collision.getData(row, col) === 0,
                (row, col) => !!warps?.getObjectIntersecting(col * tileSize, row * tileSize, tileSize, tileSize) ||
                    map.npcs.some((npc) => npc.isAt(row, col)) ||
                    map.chests.has(toLocationString(row, col)));
            this.discoveryPlacements.set(map.name, placements);
        }
        return placements;
    }

    override start() {
        super.start();

        this.npcs = [];
        this.bumpSoundDelay = 0;
        this.setCameraOffset(0, 0);
        this.inside = false;
        this.randomEncounters = true;
        this.torch = false;

        this.mapLogics.set('Brecconary', new Brecconary());
        this.mapLogics.set('ErdricksCave1', new ErdricksCave1());
        this.mapLogics.set('ErdricksCave2', new ErdricksCave2());
        this.mapLogics.set('Garinham', new Garinham());
        this.mapLogics.set('Kol', new Kol());
        this.mapLogics.set('Overworld', new Overworld());
        this.mapLogics.set('TantegelCastle', new TantegelCastle());
    }

    actionKeyPressed() {
        return this.inputManager.isKeyDown(Keys.KEY_Z, true);
    }

    anyKeyDown(clear = true) {
        const im: InputManager = this.inputManager;
        return im.isKeyDown(Keys.KEY_Z, clear) || im.isKeyDown(Keys.KEY_X, clear) ||
            im.enter(clear);
    }

    cancelKeyPressed() {
        return this.inputManager.isKeyDown(Keys.KEY_X, true);
    }

    continueGame(id: string) {
        this.loadAdventureLog(id);
        this.transitionToGame();
        this.enterRealm();
    }

    /** Applies realm rules and joins the realm's players (no-op in tests). */
    private enterRealm() {
        if (typeof this.realms === 'object' && typeof window !== 'undefined') {
            try {
                this.realms.enter();
            } catch {
                // a partial game (tests) has no multiplayer or story yet
            }
        }
    }

    cycleArmor() {
        if (this.hero?.armor) {
            const curArmor: string = this.hero.armor.name;
            const armorArray: Armor[] = this.assets.get('armorArray');
            let i: number;
            for (i = 0; i < armorArray.length; i++) {
                if (curArmor === armorArray[ i ].name) {
                    break;
                }
            }
            i = (i + 1) % armorArray.length;
            this.hero.armor = armorArray[ i ];
            this.setStatusMessage('Armor changed to: ' + this.hero.armor.name);
        }
    }

    cycleShield() {
        if (this.hero?.shield) {
            const curShield: string = this.hero.shield.name;
            const shieldArray: Shield[] = this.assets.get('shieldArray');
            let i: number;
            for (i = 0; i < shieldArray.length; i++) {
                if (curShield === shieldArray[ i ].name) {
                    break;
                }
            }
            i = (i + 1) % shieldArray.length;
            this.setShield(shieldArray[ i ]);
        }
    }

    setShield(shield: Shield) {
        this.hero.shield = shield;
        this.setStatusMessage(`Shield changed to: ${shield.name}`);
    }

    cycleWeapon() {
        if (this.hero?.weapon) {
            const curWeapon: string = this.hero.weapon.name;
            const weaponArray: Weapon[] = this.assets.get('weaponsArray');
            let i: number;
            for (i = 0; i < weaponArray.length; i++) {
                if (curWeapon === weaponArray[ i ].name) {
                    break;
                }
            }
            i = (i + 1) % weaponArray.length;
            this.hero.weapon = weaponArray[ i ];
            this.setStatusMessage('Weapon changed to: ' + this.hero.weapon.name);
        }
    }

    drawArrow(x: number, y: number) {
        this.drawString('\u007f', x, y); // DEL, but we use for our arrow
    }

    drawDownArrow(x: number, y: number) {
        this.drawString('\\', x, y); // '\' char replaced by down arrow
    }

    /** Replace the nearby server-owned entity snapshot; stale map snapshots are discarded. */
    setWorldEntities(map: string, entities: WorldEntity[]) {
        if (map !== this.getMap().name) return;
        this.worldEntityMap = map;
        this.worldEntities = entities.slice(0, 100);
    }

    drawMap(ctx: CanvasRenderingContext2D) {
        const hero: Hero = this.hero;
        const centerCol: number = hero.mapCol;
        const centerRow: number = hero.mapRow;
        const dx: number = hero.xOffs + this.cameraDx;
        const dy: number = hero.yOffs + this.cameraDy;

        //         if (this._drawMapCount === 10) {
        //            this.timer.start('drawMap');
        //         }
        this.getMap().draw(ctx, centerRow, centerCol, dx, dy);
        this.drawWorldEntities(ctx);
        //         if (this._drawMapCount === 10) {
        //            this.timer.endAndLog('drawMap');
        //            this._drawMapCount = 0;
        //         }

    }

    /** Draws nearby server-owned entities using the game's 8-bit NPC sprite sheet. */
    private drawWorldEntities(ctx: CanvasRenderingContext2D) {
        const map = this.getMap();
        if (this.worldEntityMap !== map.name || !this.worldEntities.length) return;
        const sprites = this.assets.get('npcs') as SpriteSheet;
        const tile = this.getTileSize();
        const columns: Record<string, number> = { south: 0, east: 2, north: 4, west: 6 };
        const rankColours: Record<string, string> = {
            F: '#c7c7c7', E: '#78c878', D: '#78bce8', C: '#a995ed',
            B: '#e5a45d', A: '#e87870', S: '#ead36b', SS: '#e9a5dc', SSS: '#fff2c4',
        };
        for (const entity of this.worldEntities) {
            if (entity.map !== map.name) continue;
            const x = entity.col * tile - this.getMapXOffs();
            const y = entity.row * tile - this.getMapYOffs();
            sprites.drawSprite(ctx, x, y, getNpcSpriteRow(getNpcType(entity.sprite)), columns[entity.dir] ?? 0);
            const label = `[${entity.rank}] ${entity.name} · LV ${entity.level}`;
            ctx.save();
            ctx.font = '7px monospace';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'bottom';
            const labelWidth = Math.min(tile * 5, ctx.measureText(label).width + 6);
            const labelX = x + tile / 2, labelY = y - 1;
            const colour = entity.hostile ? '#f07870' : rankColours[entity.rank] ?? '#e8e8e8';
            ctx.fillStyle = 'rgba(8, 10, 18, 0.86)';
            ctx.fillRect(labelX - labelWidth / 2, labelY - 9, labelWidth, 9);
            ctx.strokeStyle = colour;
            ctx.lineWidth = 0.7;
            ctx.strokeRect(labelX - labelWidth / 2, labelY - 9, labelWidth, 9);
            ctx.fillStyle = colour;
            ctx.fillText(label, labelX, labelY - 1, labelWidth - 4);
            if (entity.hostile && entity.maxHp > 1) {
                const ratio = Math.max(0, Math.min(1, entity.hp / entity.maxHp));
                ctx.fillStyle = '#241010';
                ctx.fillRect(labelX - labelWidth / 2, labelY - 12, labelWidth, 2);
                ctx.fillStyle = '#d84848';
                ctx.fillRect(labelX - labelWidth / 2, labelY - 12, labelWidth * ratio, 2);
            }
            ctx.restore();
        }
    }

    drawString(text: string | number, x: number, y: number, color?: string) {
        const textStr: string = typeof text === 'number' ? text.toString() : text;
        if (this.clearTextDepth > 0 && this.clearFont) {
            // see-through glyphs with a soft shadow, for the battle windows
            const ctx = this.getRenderingContext();
            this.clearFont.drawString(ctx, textStr, x + this.scale, y + this.scale, 'shadow');
            this.clearFont.drawString(ctx, textStr, x, y, color);
            return;
        }
        this.getFont().drawString(this.getRenderingContext(), textStr, x, y, color);
    }

    /** The font without a black background behind each glyph (set when assets load). */
    clearFont?: BitmapFont;
    /** The smaller see-through font of the windowed menus (set when assets load). */
    uiFont?: BitmapFont;
    private clearTextDepth = 0;

    /** Runs a drawing callback with see-through text (the battle windows). */
    withClearText(paint: () => void) {
        this.clearTextDepth++;
        try {
            paint();
        } finally {
            this.clearTextDepth--;
        }
    }

    drawStringWithColor(text: string, spans: ColoredTextSpan[], x: number, y: number): void {
        if (spans.length === 0) {
            this.drawString(text, x, y);
            return;
        }

        const fontW = this.stringWidth('x');
        let pos = 0;
        let drawX = x;

        for (const span of spans) {
            if (pos < span.offs) {
                const before = text.substring(pos, span.offs);
                this.drawString(before, drawX, y);
                drawX += before.length * fontW;
            }
            const spanText = text.substring(span.offs, span.offs + span.count);
            this.drawString(spanText, drawX, y, span.colorId);
            drawX += spanText.length * fontW;
            pos = span.offs + span.count;
        }

        if (pos < text.length) {
            this.drawString(text.substring(pos), drawX, y);
        }
    }

    getAdventureLog(): AdventureLog {
        return this.adventureLog;
    }

    getEnemy(name: string): EnemyData {
        const enemyDatas: Record<string, EnemyData> = this.assets.get('enemies');
        // The game itself looks up by ID/key, but the "Battle" cheats menu looks up by display name
        return enemyDatas[name] ?? Object.values(enemyDatas).find((e) => e.name === name);
    }

    getEnemyDatas(): EnemyData[] {
        const enemyDatas: Record<string, EnemyData> = this.assets.get('enemies');
        return Object.values(enemyDatas);
    }

    private getFont(): BitmapFont {
        return this.assets.get('font');
    }

    getMap(): DwMap {
        if (!this.map) { // This is a logic error
            throw new Error('No map loaded!');
        }
        return this.map;
    }

    getMapLogic(): MapLogic | undefined {
        const map = this.getMap();
        const gen = this.generated.get(map.name);
        if (gen) {
            return GeneratedMapLogic.of(gen.talks);
        }
        let logicFile: string = map.getProperty('logicFile');
        logicFile = logicFile.charAt(0).toUpperCase() + logicFile.substring(1);
        const base = this.mapLogics.get(logicFile);
        const extra = this.extraTalks.get(map.name);
        if (!extra || !Object.keys(extra).length) {
            return base;
        }
        return {
            init: () => base?.init(),
            npcText: (npc, game) => extra[npc.name] ? extra[npc.name](game) : base?.npcText(npc, game) ?? 'I have nothing to say...',
        };
    }

    getMapXOffs(): number {
        const hero: Hero = this.hero;
        const centerCol: number = hero.mapCol;
        const dx: number = hero.xOffs;
        const tileSize: number = this.getTileSize();
        const xOffs: number = centerCol * tileSize + tileSize / 2 + dx - this.getWidth() / 2;
        return xOffs;
    }

    getMapYOffs(): number {
        const hero: Hero = this.hero;
        const centerRow: number = hero.mapRow;
        const dy: number = hero.yOffs;
        const tileSize: number = this.getTileSize();
        const yOffs: number = centerRow * tileSize + tileSize / 2 + dy - this.getHeight() / 2;
        return yOffs;
    }

    getParty(): Party {
        return this.party;
    }

    /**
     * Returns whether the tile at a given location has a "roof" layer tile.
     */
    hasRoofTile(row: number, col: number): boolean {
        const roofLayer: TiledLayer | undefined = this.getMap().getLayerIfExists('tileLayer2');
        return roofLayer ? roofLayer.getData(row, col) > 0 : false;
    }

    private initHeroFromAdventureLog() {
        const hero: Hero = this.hero;
        const log = this.adventureLog.hero;
        hero.name = log.name;
        this.heroLook = log.look ?? 0;
        hero.hp = log.hp;
        hero.maxHp = log.maxHp;
        hero.mp = log.mp;
        hero.maxMp = log.maxMp;
        hero.level = log.level;
        hero.exp = log.exp;
        hero.strength = log.strength;
        hero.agility = log.agility;

        const weaponMap: EquipmentMap<Weapon> = this.assets.get('weapons');
        hero.weapon = weaponMap[log.sword] ?? weaponMap.club;
        const armorMap: EquipmentMap<Armor> = this.assets.get('armor');
        hero.armor = armorMap[log.armor] ?? armorMap.clothes;
        const shieldMap: EquipmentMap<Shield> = this.assets.get('shields');
        hero.shield = shieldMap[log.shield] ?? shieldMap.smallShield;
        this.gear = { ...log.gear ?? {} };
    }

    private initPartyFromAdventureLog() {
        const party = this.party;
        party.gold = this.adventureLog.party.gold;
        party.getInventory().clear();
        for (const itemName of this.adventureLog.party.inventory) {
            const item = getItemByName(itemName);
            if (item) {
                party.addInventoryItem(item);
            }
        }
        this.armory = [ ...this.adventureLog.party.armory ?? [] ];
        this.story = migrateStoryState(this.adventureLog.story);
        this.allNpcs.clear();
    }

    /**
     * Starts loading a new map.  Fades out of the old one and into the new one.
     */
    loadMap(mapName: string, newRow: number, newCol: number, dir?: number) {
        if (!this.ensureMap(mapName)) {
            this.setStatusMessage(`Map not found: ${mapName}`);
            return;
        }
        this.audio.playSound('stairs');
        const updatePlayer: () => void = () => {
            this.hero.setMapLocation(-1, -1); // Free the location he was in the map
            this.setMap(mapName + '.json');
            this.hero.setMapLocation(newRow, newCol);
            this.hero.direction = dir ?? Direction.SOUTH;
            this.saveAdventureLog();
            this.inputManager.clearKeyStates(); // Prevent keydown from being read in the next screen
        };
        this.setState(new /*FadeOutInState*/MapChangeState(this.runningState(), this.fieldState(), updatePlayer));
    }

    /**
     * Brings the hero back to life on a map: no fade, straight back to walking. Falls back to
     * Brecconary if the map cannot be loaded, so a respawn can never leave the hero stuck.
     */
    /** Steps of protection from random monsters after resurrecting. */
    static readonly RESPAWN_GRACE_STEPS = 24;

    /**
     * Puts a resurrected hero on a map and goes straight to walking. Tries the requested spot,
     * then the Brecconary spirit healer; throws only if even Brecconary cannot be entered.
     */
    respawnAt(mapName: string, row: number, col: number) {
        const place = (name: string, r: number, c: number) => {
            if (!this.ensureMap(name)) {
                throw new Error(`Map not found: ${name}`);
            }
            this.hero.setMapLocation(-1, -1);
            this.setMap(`${name}.json`);
            this.hero.setMapLocation(r, c);
        };
        try {
            place(mapName, row, col);
        } catch (e) {
            console.error('Respawn failed, returning to Brecconary', e);
            place(DwGame.SPIRIT_HEALER.map, DwGame.SPIRIT_HEALER.row, DwGame.SPIRIT_HEALER.col);
        }
        this.hero.direction = Direction.SOUTH;
        this.graceSteps = DwGame.RESPAWN_GRACE_STEPS;
        this.inputManager.clearKeyStates();
        this.setState(new RoamingState(this));
    }

    /** Where the spirit healer brings the dead back. */
    static readonly SPIRIT_HEALER = { map: 'brecconary', row: 7, col: 6 };

    private resetMap(map: DwMap) {
        map.npcs.forEach((npc) => {
            npc.reset();
        });
    }

    setMap(assetName: string) {
        const prevMap: DwMap | undefined = this.map;
        this.ensureMap(assetName.replace(/\.json$/, ''));
        this.map = this.maps[ assetName ];
        this.resetMap(this.map);
        this.recordMapVisit(this.map.name);
        this.refreshMapState(this.map);
        if (typeof this.social === 'object' && this.story) {
            this.social.onMapEntered();
        }
        if (prevMap && prevMap.getProperty('requiresTorch', false) !==
            this.getMap().getProperty('requiresTorch', false)) {
            // You blow your torch out leaving a dungeon, but it stays lit
            // when going into another map in the same dungeon that is also dark
            this.setUsingTorch(false);
        }
        this.director.music(this.musicForHere());
    }

    initLoadedMap(asset: string): DwMap {

        const data: TiledMapData = this.assets.get(asset);
        const imagePathModifier: TiledImagePathModifier = (imagePath: string) => {
            return imagePath.replace('../', 'res/');
        };

        const mapName: string = asset.substring(0, asset.indexOf('.')); // Remove trailing '.json'
        const map: DwMap = new DwMap(mapName, data, {
            imagePathModifier: imagePathModifier,
            screenWidth: this.getWidth(),
            screenHeight: this.getHeight(),
            assets: this.assets,
        });
        map.setScale(this.scale);
        this.adjustGameMap(map);

        this.maps[ asset ] = map;
        return map;
    }

    loadAdventureLog(id?: string) {
        this.adventureLog = loadAdventureLog(id);
        this.lastAutoSaveAt = Date.now();
        this.initHeroFromAdventureLog();
        this.initPartyFromAdventureLog();
        this.ext = new Extended(migrateExtSave(this.adventureLog.ext));
        this.ext.externalMods = () => this.externalMods();
        this.ext.catchUpParagonStats(this.hero);
        this.ext.applyDerived(this.hero);
    }

    /** Passive modifiers from the systems that live outside Extended. */
    private externalMods() {
        const of = (c: { mods(): import('./systems/stats').StatMods } | undefined) => typeof c === 'object' ? c.mods() : {};
        return addMods(this.community.mods(), of(this.spellSchools), of(this.heroSystems), of(this.combatPlus), of(this.endgame), of(this.social), of(this.ui), of(this.realms), of(this.worldItems), of(this.gearProgress), of(this.guildOps), of(this.gearMastery),
            of(this.angling), of(this.reforging), this.gearAndProgressMods());
    }

    private syncAdventureLog(): AdventureLog {
        const log = this.adventureLog;
        try {
            if (typeof this.social === 'object') this.social.syncAccount(log.id);
        } catch {
            // Preserve the playable snapshot even if account metadata storage is unavailable.
        }
        const hero = this.hero;

        log.hero.hp = hero.hp;
        log.hero.maxHp = hero.maxHp;
        log.hero.mp = hero.mp;
        log.hero.maxMp = hero.maxMp;
        log.hero.level = hero.level;
        log.hero.exp = hero.exp;
        log.hero.strength = hero.strength;
        log.hero.agility = hero.agility;
        log.hero.sword = hero.weapon?.name ?? log.hero.sword;
        log.hero.armor = hero.armor?.name ?? log.hero.armor;
        log.hero.shield = hero.shield?.name ?? log.hero.shield;
        if (this.map) {
            log.hero.map = this.map.name;
            log.hero.row = hero.mapRow;
            log.hero.col = hero.mapCol;
            log.hero.direction = hero.direction;
        }

        log.party.gold = this.party.gold;
        log.party.inventory = this.party.getInventory().getItems().map((item) => item.name);
        log.party.armory = [ ...this.armory ];
        log.hero.gear = { ...this.gear };
        log.hero.look = this.heroLook;
        log.story = this.story;
        log.ext = this.ext.save;
        return log;
    }

    /** A detached snapshot for save-code export, including changes not yet written to storage. */
    getCurrentAdventureLogSnapshot(): AdventureLog {
        return JSON.parse(JSON.stringify(this.syncAdventureLog())) as AdventureLog;
    }

    saveAdventureLog(): boolean {
        try {
            saveAdventureLog(this.syncAdventureLog());
            this.lastAutoSaveAt = Date.now();
            return true;
        } catch (error) {
            this.setStatusMessage(error instanceof Error ? error.message : 'SAVE FAILED. Export a backup before continuing.');
            return false;
        }
    }

    private adjustGameMap(map: DwMap) {

        // Hide layers that shouldn't be shown. These could be marked as hidden in Tiled, but
        // it's useful to see their data while in the editor.
        for (let i = 0; i < map.getLayerCount(); i++) {
            const layer: TiledLayer = map.getLayerByIndex(i);
            if (layer.name !== 'tileLayer') {
                layer.visible = false;
            }
        }

        map.npcs.length = 0;
        map.doors.length = 0;
        map.talkAcrosses.clear();
        map.chests.clear();
        const npcLayer: TiledLayer | undefined = map.layersByName.get('npcLayer');
        if (npcLayer?.isObjectGroup()) {

            for (const obj of npcLayer.objects) {
                let chest: Chest;
                switch (obj.type) {
                    case 'npc':
                        map.npcs.push(this.parseNpc(obj));
                        break;
                    case 'door':
                        map.doors.push(this.parseDoor(obj));
                        break;
                    case 'talkAcross':
                        map.talkAcrosses.set(this.parseTalkAcrossKey(obj), true);
                        break;
                    case 'chest':
                        chest = this.parseChestContents(obj, map.name);
                        map.chests.set(chest.location, chest);
                        break;
                    default:
                        console.error(`Unhandled npcLayer object type in tiled map: ${obj.type}`);
                        break;
                }
            }

            map.removeLayer('npcLayer');

        }

        map.npcs.forEach((npc: Npc) => {
            map.getLayer('collisionLayer').setData(npc.mapRow, npc.mapCol, 1);
        });

        const hiddenItemLayer: TiledLayer | undefined = map.layersByName.get('hiddenItemLayer');
        if (hiddenItemLayer?.isObjectGroup()) {
            for (const obj of hiddenItemLayer.objects) {
                let hiddenItem: HiddenItem;
                switch (obj.type) {
                    case 'item':
                        hiddenItem = this.parseHiddenItem(obj, map.name);
                        map.hiddenItems.set(hiddenItem.location, hiddenItem);
                        break;
                    default:
                        console.error(`Unhandled hiddenItem object type in tiled map: ${obj.type}`);
                }
            }
        }

        // Don't need to set collision as it is already set in the map.
        // Should we require that?

        //         // Hide layers we aren't interested in seeing.
        //         map.getLayer('collisionLayer').setVisible(collisionLayerVisible);
        //         Layer layer = map.getLayer('enemyTerritoryLayer');
        //         if (layer!=null) {
        //            layer.setVisible(enemyTerritoryLayerVisible);
        //         }

    }

    private parseChestContents(chest: TiledObject, mapName: string): Chest {

        const id: string = chest.name;
        let value: number;

        const contentType: ChestContentType = getProperty(chest, 'contentType');
        let text: string | undefined;
        switch (contentType) {
            case 'gold':
                value = getProperty(chest, 'contents');
                break;
            case 'item':
            case 'gear':
                text = String(getProperty(chest, 'contents'));
                value = 0;
                break;
            case 'magicKey':
                value = 0;
                break;
            default:
                console.error(`Bad map data in ${mapName}: chest ${chest.name} has unsupported contentType "${String(contentType)}"; expected gold, item, gear or magicKey.`);
                value = 1;
                break;
        }

        const tileSize: number = this.getTileSize();
        const row: number = chest.y / tileSize;
        const col: number = chest.x / tileSize;

        return {
            id,
            contentType,
            contents: text ?? value,
            location: toLocationString(row, col),
        };
    }

    private parseDoor(obj: TiledObject): Door {
        const name: string = obj.name;
        const replacementTileIndex: number =
            parseInt(getProperty(obj, 'replacementTileIndex'), 10);
        const tileSize: number = this.getTileSize();
        const row: number = obj.y / tileSize;
        const col: number = obj.x / tileSize;
        return new Door(name, row, col, replacementTileIndex);
    }

    private parseHiddenItem(hiddenItem: TiledObject, mapName: string): HiddenItem {
        const id: string = hiddenItem.name;
        let value: Item;

        const itemType: string = getProperty(hiddenItem, 'item');
        switch (itemType) {
            case 'herb':
                value = HERB;
                break;
            default:
                console.error(`Bad map data in ${mapName}: hidden item ${hiddenItem.name} has unsupported item "${itemType}"; expected herb.`);
                value = HERB;
                break;
        }

        const tileSize: number = this.getTileSize();
        const row: number = hiddenItem.y / tileSize;
        const col: number = hiddenItem.x / tileSize;

        return {
            id,
            // Must be a string before this to handle typos/bugs in the map file not specifying a valid type
            contentType: itemType as HiddenItemType,
            contents: value,
            location: toLocationString(row, col),
        };
    }

    private parseNpc(obj: TiledObject): Npc {
        const name: string = obj.name;
        let type: NpcType | undefined;
        if (obj.propertiesByName.has('type')) {
            type = getNpcType(getProperty(obj, 'type'));
        }
        const tileSize: number = this.getTileSize();
        const row: number = obj.y / tileSize;
        const col: number = obj.x / tileSize;
        const tempDir: string = getProperty(obj, 'dir', 'SOUTH');
        let dir = Direction.fromString(tempDir); // || Direction.SOUTH;
        if (typeof dir === 'undefined') {
            dir = Direction.SOUTH;
        }
        const wanderStr: string = getProperty(obj, 'wanders', 'true');
        const wanders: boolean = wanderStr === 'true';
        const range = this.parseRange(getProperty(obj, 'range', ''));
        return new Npc(this, {
            name, type, direction: dir,
            range, wanders, mapRow: row, mapCol: col,
            behavior: getProperty(obj, 'behavior', '') as NpcBehavior || undefined,
            detectionRadius: Number(getProperty(obj, 'detectionRadius', '5')),
        });
    }

    private parseRange(rangeStr?: string): RoamingEntityRange | undefined {
        let range: RoamingEntityRange | undefined;
        if (rangeStr) {
            const temp: string[] = rangeStr.split(/,\s*/);
            if (temp.length !== 4) {
                throw new Error(`Invalid range string: ${rangeStr}`);
            }
            range = {
                minCol: parseInt(temp[0], 10),
                minRow: parseInt(temp[1], 10),
                maxCol: parseInt(temp[2], 10),
                maxRow: parseInt(temp[3], 10),
            };
        }
        return range;
    }

    private parseTalkAcrossKey(obj: TiledObject): LocationString {
        const tileSize: number = this.getTileSize();
        const row: number = obj.y / tileSize;
        const col: number = obj.x / tileSize;
        return toLocationString(row, col);
    }

    setCameraOffset(dx: number, dy: number) {
        this.cameraDx = dx;
        this.cameraDy = dy;
    }

    startNewGame(heroName?: string, choice?: { race?: string; job?: string; look?: number; slot?: number }) {
        this.loadAdventureLog();
        const name = heroName?.trim();
        if (name) {
            this.adventureLog.hero.name = name;
            this.hero.name = name;
        }
        if (choice) {
            const log = this.adventureLog;
            log.slot = choice.slot;
            log.tag = makeHeroTag(log.hero.name, getAdventureLogSummaries().map((s) => s.tag ?? ''));
            try {
                const session = typeof localStorage === 'undefined' ? undefined : getSession(localStorage);
                if (session) {
                    log.account = session.account;
                    log.realm = session.realm;
                    // a seasonal hero belongs to the season it was made in
                    log.season = isSeasonalRealm(session.realm) ? seasonKey(new Date()) : undefined;
                }
            } catch {
                // no storage
            }
            log.hero.look = choice.look ?? 0;
            this.heroLook = log.hero.look;
            if (choice.race) {
                this.ext.save.race = choice.race;
            }
            if (choice.job) {
                this.ext.save.job = choice.job;
                this.ext.save.jobs[choice.job] ??= { level: 1, xp: 0 };
            }
            this.ext.applyDerived(this.hero);
            // the first record is made right away so the slot is taken
            this.saveAdventureLog();
        }
        this.transitionToGame();
        this.enterRealm();
    }

    /** Overwrites a slot: deletes the quest saved there. */
    clearSlot(id: string) {
        deleteAdventureLog(id);
    }

    /** The hero's tag (NAME#1234); older saves get one the first time it is asked for. */
    heroTag(): string {
        this.adventureLog.tag ??= makeHeroTag(this.hero.name, getAdventureLogSummaries().map((s) => s.tag ?? ''));
        return this.adventureLog.tag;
    }

    /** Id of the quest being played. */
    currentSaveId(): string {
        return this.adventureLog.id;
    }

    /** Hardcore death: deletes the quest being played. */
    deleteCurrentSave() {
        deleteAdventureLog(this.adventureLog.id);
    }

    private transitionToGame() {
        const log = this.adventureLog;
        const transitionLogic: () => void = () => {
            const mapName = this.ensureMap(log.hero.map) ? log.hero.map : 'brecconary';
            if (mapName !== log.hero.map) {
                this.setStatusMessage('Saved location is unavailable. Returned to Brecconary.');
            }
            this.setMap(mapName + '.json');
            this.hero.setMapLocation(mapName === log.hero.map ? log.hero.row : 7, mapName === log.hero.map ? log.hero.col : 6);
            this.hero.direction = mapName === log.hero.map ? log.hero.direction : Direction.SOUTH;
            this.saveAdventureLog();
        };
        this.setState(new FadeOutInState(this.state, new RoamingState(this), transitionLogic));
    }

    setInsideOutside(inside: boolean) {
        this.inside = inside;
        this.getMap().getLayer('tileLayer').visible = !this.inside;
        this.getMap().getLayer('tileLayer2').visible = this.inside;
    }

    getDoorHeroIsFacing(): Door | undefined {
        let row: number = this.hero.mapRow;
        let col: number = this.hero.mapCol;
        switch (this.hero.direction) {
            case Direction.NORTH:
                row--;
                break;
            case Direction.SOUTH:
                row++;
                break;
            case Direction.EAST:
                col++;
                break;
            case Direction.WEST:
                col--;
                break;
        }
        console.log(`Checking for door at: ${row}, ${col}`);
        return this.getMap().doors.find((door) => door.isAt(row, col));
    }

    getNpcHeroIsFacing(): Npc | undefined {

        let row: number = this.hero.mapRow;
        let col: number = this.hero.mapCol;

        do {
            switch (this.hero.direction) {
                case Direction.NORTH:
                    row--;
                    break;
                case Direction.SOUTH:
                    row++;
                    break;
                case Direction.EAST:
                    col++;
                    break;
                case Direction.WEST:
                    col--;
                    break;
            }
        } while (this.getShouldTalkAcross(row, col));

        return this.getMap().npcs.find((npc) => npc.isAt(row, col));
    }

    private getShouldTalkAcross(row: number, col: number): boolean {
        return !!this.getMap().talkAcrosses.get(toLocationString(row, col));
    }

    getUsingTorch(): boolean {
        return this.torch;
    }

    getWeapon(weapon: string): Weapon {
        const weaponMap: EquipmentMap<Weapon> = this.assets.get('weapons');
        return weaponMap[ weapon ];
    }

    getArmor(armor: string): Armor {
        const armorMap: EquipmentMap<Armor> = this.assets.get('armor');
        return armorMap[ armor ];
    }

    /** Hidden developer commands are unlocked by a secret button sequence per game session. */
    cheatsUnlocked = false;

    getCheatsEnabled(): boolean {
        return this.cheatsUnlocked;
    }

    getShield(shield: string): Shield {
        const shieldMap: EquipmentMap<Shield> = this.assets.get('shields');
        return shieldMap[ shield ];
    }

    getShieldArray(): Shield[] {
        return this.assets.get('shieldArray');
    }

    getTileSize(): number {
        return 16 * this.scale;
    }

    getCollisionLayer(): TiledLayer {
        return this.getMap().getLayer('collisionLayer');
    }

    /** Set by RoamingState to react to walking into things (the Dusk Bridge barrier). */
    bumpListener?: () => void;

    bump() {
        this.bumpListener?.();
        if (this.playTime > this.bumpSoundDelay) {
            this.audio.playSound('bump');
            this.bumpSoundDelay = this.playTime + 300;
        }
    }

    removeChest(chest: Chest) {
        getMapState(this.adventureLog, this.getMap().name).openedChests.push(chest.id);
        this.getMap().removeChest(chest);
    }

    removeHiddenItem(hiddenItem: HiddenItem) {
        getMapState(this.adventureLog, this.getMap().name).obtainedHiddenItems.push(hiddenItem.id);
        this.getMap().removeHiddenItem(hiddenItem);
    }

    override renderStatusMessageImpl(ctx: CanvasRenderingContext2D, message: string, color: string) {
        const x = 6;
        const y = this.canvas.height - 24;

        // Slightly larger rectangle for the background, just to look a little nicer
        const font = this.getFont();
        const w = font.stringWidth(message) + 4;
        const h = font.cellH + 4;
        ctx.fillStyle = 'black';
        ctx.fillRect(x - 2, y - 2, w, h);

        this.drawString(message, x, y);
    }

    setHeroStats(hp: number | null, maxHp: number | null, mp?: number, maxMp?: number) {
        if (hp !== null) { // null => keep the same
            this.hero.hp = hp;
        }
        if (maxHp != null) { // null => keep the same
            this.hero.maxHp = maxHp;
        }
        if (typeof mp !== 'undefined') {
            this.hero.mp = mp;
        }
        if (typeof maxMp !== 'undefined') {
            this.hero.maxMp = maxMp;
        }
        this.setStatusMessage(
            `Hero stats now: ${this.hero.hp}/${this.hero.maxHp}, ${this.hero.mp}/${this.hero.maxMp}`);
    }

    setNpcsPaused(paused: boolean) {
        this.npcsPaused = paused;
    }

    setUsingTorch(usingTorch: boolean): boolean {
        this.torch = usingTorch;
        this.setStatusMessage(`Using torch: ${usingTorch}`);
        return true;
    }

    stringHeight(): number {
        const font: BitmapFont = this.assets.get('font'); // Need as 2 lines to appease linter
        return font.cellH; //charHeight();
    }

    stringWidth(str?: string): number {
        const font: BitmapFont = this.assets.get('font'); // Need as 2 lines to appease linter
        return str ? str.length * font.cellW : 0;
    }

    /** The state the game is running, with its real type (gtp keeps it as a plain State<Game>). */
    private running?: BaseState;

    override setState(state: State<Game>) {
        if (state instanceof BaseState) {
            this.running = state;
        }
        super.setState(state);
    }

    private runningState(): State<DwGame> {
        this.running ??= new BaseState(this);
        return this.running;
    }

    /**
     * The field screen to show once a map has loaded: the current one when the hero is already
     * walking about, otherwise a fresh one (e.g. when respawning from the death screen, which must
     * not fade back into itself).
     */
    private fieldState(): RoamingState {
        return this.running instanceof RoamingState ? this.running : new RoamingState(this);
    }

    startEncounter(enemyName: string, options: BattleOptions = {}) {
        this.setState(new BattleTransitionState(this, this.runningState(), new BattleState(this, enemyName, options)));
    }

    /**
     * Possibly turns a random encounter into a rare roaming boss.
     */
    private possiblyStartRareBoss(): boolean {
        if (defaultRng() >= RARE_BOSS_CHANCE) {
            return false;
        }
        const boss = pickRareBoss(defaultRng, this.hero.level);
        if (!boss || !this.getEnemy(boss.baseEnemy)) {
            return false;
        }
        this.startEncounter(boss.baseEnemy, { bossId: boss.id });
        return true;
    }

    /** Encounter pool and scaling from a generated map's properties, if any. */
    private mapEncounter(): { pool: string[]; scale: number; paragon: number } | undefined {
        const map = this.getMap();
        const poolStr = map.getProperty<string | null>('encounterPool', null);
        if (poolStr === null) {
            return undefined;
        }
        const scale = parseFloat(map.getProperty<string>('enemyScale', '1')) || 1;
        const paragon = parseFloat(map.getProperty<string>('paragonScale', '1')) || 1;
        return { pool: poolStr ? poolStr.split(',') : [], scale, paragon };
    }

    /** Ward keeps away monsters that are no real threat to the hero. */
    private wardRepels(enemyName: string): boolean {
        if (this.wardSteps <= 0) {
            return false;
        }
        const e = this.getEnemy(enemyName);
        return !!e && e.str < this.hero.getDefense() * 1.3;
    }

    /** The enemy territory under the hero, or -1 where no monster roams (towns, safe tiles). */
    private heroTerritory(): number {
        const enemyTerritoryLayer: TiledLayer | undefined = this.getMap().layersByName.get('enemyTerritoryLayer');
        const territory = enemyTerritoryLayer?.getData(this.hero.mapRow, this.hero.mapCol) ?? 0;
        if (territory <= 0) {
            return -1;
        }
        // Enemy territory index is offset by the Tiled tileset's firstgid
        // TODO: Remove call to private method
        // eslint-disable-next-line @typescript-eslint/no-explicit-any, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-member-access
        const index: number = territory - (this.map as any).getTilesetForGid(territory).firstgid;
        return index >= 0 ? index : -1;
    }

    /** Whether an ordinary random encounter could happen on the hero's tile. */
    private heroOnHostileTile(): boolean {
        const custom = this.mapEncounter();
        return custom ? custom.pool.length > 0 : this.heroTerritory() >= 0;
    }

    startRandomEncounter(): boolean {
        const region = this.currentRegion();
        // A WANTED foe only turns up where an ordinary monster could; towns and other safe tiles stay safe.
        const wanted = this.randomEncounters && this.heroOnHostileTile() ? this.worldEvents.bountyEncounter(region) : undefined;
        if (wanted && this.getEnemy(wanted.enemy)) {
            this.setStatusMessage(wanted.message ?? 'A WANTED foe appears!');
            this.startEncounter(wanted.enemy, wanted.options);
            return true;
        }
        const eventScale = this.worldEvents.eventScale(region);
        const custom = this.randomEncounters ? this.mapEncounter() : undefined;
        if (custom) {
            if (!custom.pool.length) {
                return false;
            }
            const enemyName = custom.pool[Utils.randomInt(0, custom.pool.length)];
            if (!this.getEnemy(enemyName) || this.wardRepels(enemyName)) {
                return false;
            }
            this.startEncounter(enemyName, {
                ...custom.scale * eventScale !== 1 ? { scale: custom.scale * eventScale } : {},
                ...custom.paragon > 1 ? { paragon: custom.paragon } : {},
            });
            return true;
        }
        if (this.randomEncounters) {
            const territory = this.heroTerritory();
            if (territory >= 0) {
                if (this.possiblyStartRareBoss()) {
                    return true;
                }
                const territories: string[][] = this.assets.get('enemyTerritories');
                const possibleEnemies: readonly string[] = FRONTIER_ENCOUNTERS[this.currentOverworldBiome() ?? ''] ?? territories[territory];
                const enemyName: string = possibleEnemies[Utils.randomInt(0, possibleEnemies.length)];
                if (this.wardRepels(enemyName)) {
                    return false;
                }
                this.startEncounter(enemyName, eventScale !== 1 ? { scale: eventScale } : {});
                return true;
            }
        }
        return false;
    }

    override toggleMuted(): boolean {
        const muted: boolean = this.audio.toggleMuted();
        this.director.syncMuted(muted);
        this.setStatusMessage(muted ? 'Audio muted' : 'Audio enabled');
        return muted;
    }

    toggleRandomEncounters() {
        this.randomEncounters = !this.randomEncounters;
        this.setStatusMessage('Random encounters ' +
            (this.randomEncounters ? 'enabled' : 'disabled'));
    }

    toggleShowCollisionLayer() {
        const layer: TiledLayer = this.getCollisionLayer();
        layer.visible = !layer.visible;
        this.setStatusMessage(layer.visible ?
            'Collision layer showing' : 'Collision layer hidden');
    }

    toggleShowTerritoryLayer() {
        const layer: TiledLayer = this.getMap().getLayer('enemyTerritoryLayer');
        layer.visible = !layer.visible;
        this.setStatusMessage(layer.visible ?
            'Territory layer showing' : 'Territory layer hidden');
    }

    override update() {
        super.update();
        if (this.map && Date.now() - this.lastAutoSaveAt >= 30_000) {
            this.saveAdventureLog();
        }
    }
}
