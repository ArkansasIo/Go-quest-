import { Delay, InputManager, Keys, TiledLayerData } from 'gtp';
import { BaseState } from './BaseState';
import { DwGame } from './DwGame';
import { PartyTrail } from './PartyTrail';
import { isTownMusic } from './aelmoor/soundtrack';
import { canClaim, dateKey } from './aelmoor/loginRewards';
import { CommandBubble } from './CommandBubble';
import { StatBubble } from './StatBubble';
import { TextBubble } from './TextBubble';
import { Conversation } from './Conversation';
import { StatusBubble } from './StatusBubble';
import { ItemBubble } from './ItemBubble';
import { Item } from './Item';
import { Npc } from './Npc';
import { Hero } from './Hero';
import { Direction } from './Direction';
import { MapLogic } from './engine/systems/scripting/MapLogic';
import { CheatOption, Cheats, GoldOption, WarpLocation } from './Cheats';
import { EnemyData } from './Enemy';
import { Armor } from './Armor';
import { ChoiceBubble } from './ChoiceBubble';
import { Shield } from './Shield';
import { Weapon } from './Weapon';
import { Door } from './Door';
import { DwMap } from './DwMap';
import { Chest } from './Chest';
import { toRowAndColumn } from './LocationString';
import { getChestConversation } from './ChestConversations';
import { getSearchConversation } from './SearchConversations';
import { spawnProjectile, stepProjectiles } from '@/app/dw/systems/actionCombatProjectiles';
import type { CombatProjectile, ProjectileTarget } from '@/app/dw/systems/actionCombatProjectiles';
import { beginThreatTelegraph, selectThreatTarget, stepThreatTelegraph } from '@/app/dw/systems/roamingCombatAI';
import type { ThreatTelegraph } from '@/app/dw/systems/roamingCombatAI';
import { SpellBubble } from '@/app/dw/SpellBubble';
import { Spell } from '@/app/dw/Spell';
import { ExtMenu , MenuNodeFactory, MenuItem } from '@/app/dw/ExtMenu';
import { ExtMenus } from '@/app/dw/ExtMenus';
import { EASTER_EGGS, InputKey, SequenceRecognizer, discover, discoverEgg, getDiscovery, withinGlimmer } from '@/app/dw/systems/discoveries';
import type { EasterEgg } from '@/app/dw/systems/discoveries';
import { pickRareBoss } from '@/app/dw/systems/bosses';
import { seededRng, hashString } from '@/app/dw/systems/rng';
import { describeLocation, getBiome, getRegion, kingdomForRegion, landmarkForMap, regionForMap, LocationInfo } from '@/app/dw/systems/world';
import { WorldMapState } from '@/app/dw/WorldMapState';
import { EquipmentState } from '@/app/dw/EquipmentState';
import { CharacterSheetState } from '@/app/dw/CharacterSheetState';
import { WardrobeState } from '@/app/dw/WardrobeState';
import {
    GATES, GateKind, MAX_ASCENSION, TOWER_FLOORS, ascensionCheck, ascensionUnlockLevel, gateMapName, gateUnlockLevel, towerLevel,
    towerMapName,
} from '@/app/dw/aelmoor/gates';
import {
    COLLECTION_TIERS, FIELD_BOSSES, WEATHER_LABEL, Weather, clockLabel, contractLine, darkness, fieldBossFlag,
    fieldBossZone, timeOfDay, weatherFor,
} from '@/app/dw/aelmoor/features';
import { HotkeyAction, keyName } from '@/app/dw/aelmoor/keybinds';
import { ControlsState } from '@/app/dw/ControlsState';
import { coreSlotsFor, fusionResult, getCore } from '@/app/dw/systems/characters';
import { CODEX_PAGES, PAGES_TO_OPEN_DUSKMOOR, hasFlag, nextObjective, regionDisplayName, roman, setFlag } from '@/app/dw/aelmoor/story';
import { MAX_LEVEL, xpToNextLevel } from '@/app/dw/systems/progression';

type RoamingSubState = 'ROAMING' | 'MENU' | 'TALKING' | 'OVERNIGHT' | 'WARP_SELECTION' | 'CHEAT_SELECTION' | 'BATTLE_SELECTION' | 'WEAPON_SELECTION' | 'ARMOR_SELECTION' | 'SHIELD_SELECTION' | 'GOLD_SELECTION' | 'EXT_MENU';

/** Keys watched for button-code secrets, and the symbol each maps to. */
const EGG_KEYS: [number, InputKey][] = [
    [ Keys.KEY_UP_ARROW, 'U' ], [ Keys.KEY_DOWN_ARROW, 'D' ], [ Keys.KEY_LEFT_ARROW, 'L' ],
    [ Keys.KEY_RIGHT_ARROW, 'R' ], [ Keys.KEY_Z, 'A' ], [ Keys.KEY_X, 'B' ], [ Keys.KEY_ENTER, 'S' ],
];

/** Separate developer-menu code; intentionally not listed in the normal secret archive. */
const DEVELOPER_MENU_CODE: EasterEgg[] = [ {
    id: 'developer_menu', name: 'DEVELOPER MENU', hint: 'A hidden sequence.',
    sequence: [ 'U', 'D', 'L', 'R', 'U', 'D', 'L', 'R', 'B', 'B' ], reward: {},
} ];

type UpdateFunction = (delta: number) => void;

export class RoamingState extends BaseState {

    private commandBubble: CommandBubble;
    private readonly statBubble: StatBubble;
    private statusBubble?: StatusBubble;
    private itemBubble?: ItemBubble;
    private spellBubble?: SpellBubble;
    private warpBubble?: ChoiceBubble<WarpLocation>;
    private cheatBubble?: ChoiceBubble<CheatOption>;
    private battleBubble?: ChoiceBubble<EnemyData>;
    private weaponSelectBubble?: ChoiceBubble<Weapon>;
    private armorBubble?: ChoiceBubble<Armor>;
    private shieldBubble?: ChoiceBubble<Shield>;
    private goldSelectBubble?: ChoiceBubble<GoldOption>;
    private readonly stationaryTimer: Delay;
    private overnightDelay?: Delay;
    private readonly updateMethods: Map<RoamingSubState, UpdateFunction>;
    private readonly textBubble: TextBubble;
    private showTextBubble: boolean;
    private substate: RoamingSubState;
    private showStats: boolean;
    private extMenu?: ExtMenu;
    private readonly extMenus: ExtMenus;
    private readonly eggRecognizer = new SequenceRecognizer();
    private readonly developerRecognizer = new SequenceRecognizer(DEVELOPER_MENU_CODE);
    private readonly eggKeysDown = new Set<number>();
    private glimmerMillis = 0;
    /** Remaining time for the roaming-world weapon swing trail. */
    private fieldSwingMillis = 0;
    private fieldProjectileSequence = 0;
    private fieldProjectiles: CombatProjectile[] = [];
    private readonly fieldProjectileTargets = new Map<string, { kind: 'monster' | 'player'; targetId: string }>();
    private fieldMonsterThreat?: ThreatTelegraph;
    private fieldMonsterStrikeCooldown = 0;
    private weatherMillis = 0;
    private lastLocationId?: string;
    /** Shared across RoamingState instances (each battle creates a new one). */
    private static lastRegionId?: string;
    /** Region banner shown when entering a new region: text and remaining time. */
    private banner?: { title: string; subtitle: string; millis: number };

    private static readonly OVERNIGHT_DARK_TIME: number = 2500;

    private static readonly OVERNIGHT_FADE_TIME: number = 500;

    private static totalTime = 0;

    private static hintShown = false;

    /** The daily-reward notice is shown once per session. */
    private static dailyNoticeShown = false;

    /** The open-world party following the hero. */
    private readonly partyTrail: PartyTrail;

    constructor(game: DwGame) {

        super(game);

        this.partyTrail = new PartyTrail(game);
        this.commandBubble = new CommandBubble(game);
        this.commandBubble.skin = 'wow';
        this.statBubble = new StatBubble(this.game);
        this.statBubble.skin = 'wow';
        this.stationaryTimer = new Delay({ millis: 1000 });

        this.updateMethods = new Map<RoamingSubState, UpdateFunction>();
        this.updateMethods.set('ROAMING', this.updateRoaming.bind(this));
        this.updateMethods.set('MENU', this.updateMenu.bind(this));
        this.updateMethods.set('TALKING', this.updateTalking.bind(this));
        this.updateMethods.set('OVERNIGHT', this.updateOvernight.bind(this));
        this.updateMethods.set('WARP_SELECTION', this.updateWarpSelection.bind(this));
        this.updateMethods.set('CHEAT_SELECTION', this.updateCheatSelection.bind(this));
        this.updateMethods.set('BATTLE_SELECTION', this.updateBattleSelection.bind(this));
        this.updateMethods.set('WEAPON_SELECTION', this.updateWeaponSelection.bind(this));
        this.updateMethods.set('ARMOR_SELECTION', this.updateArmorSelection.bind(this));
        this.updateMethods.set('SHIELD_SELECTION', this.updateShieldSelection.bind(this));
        this.updateMethods.set('GOLD_SELECTION', this.updateGoldSelection.bind(this));
        this.updateMethods.set('EXT_MENU', this.updateExtMenu.bind(this));
        this.extMenus = new ExtMenus(game, () => {
            this.startRoaming();
            this.game.setState(new CharacterSheetState(this.game, this));
        }, () => {
            this.startRoaming();
            this.game.setState(new WardrobeState(this.game, this));
        });

        this.textBubble = new TextBubble(this.game);
        this.textBubble.skin = 'wow';
        this.showTextBubble = false;
        this.substate = 'ROAMING'; // Can't call setState to appease tsc
        this.showStats = false;
        if (!RoamingState.hintShown) {
            RoamingState.hintShown = true;
            game.setStatusMessage(`${'[' + keyName(game.keybinds.controls) + ']'} CONTROLS  ${'[' + keyName(game.keybinds.map) + ']'} MAP`);
        }
        game.bumpListener = () => {
            if (this.substate === 'ROAMING' && game.isFacingDuskBarrier()) {
                this.showOneLineConversation(false, 'A wall of living night seals the Dusk Bridge.',
                    `It yields only to one who bears ${PAGES_TO_OPEN_DUSKMOOR} pages of the Codex. (${game.story.pages.length}/${PAGES_TO_OPEN_DUSKMOOR})`);
            }
        };
    }

    search() {
        if (this.searchForDiscovery()) {
            return;
        }
        this.showTextBubble = true;
        this.textBubble.setConversation(getSearchConversation(this));
        this.setSubstate('TALKING');
    }

    take() {
        this.showTextBubble = true;
        this.textBubble.setConversation(getChestConversation(this));
        this.setSubstate('TALKING');
    }

    takeStairs() {
        if (this.game.hero.possiblyHandleIntersectedObject()) {
            this.setSubstate('ROAMING');
        } else {
            this.showOneLineConversation(true, 'There are no stairs here.');
        }
    }

    override update(delta: number) {

        const game: DwGame = this.game;
        this.fieldSwingMillis = Math.max(0, this.fieldSwingMillis - delta);
        if (this.substate === 'ROAMING') {
            this.updateFieldProjectiles(delta);
            this.updateFieldMonsterAI(delta);
        }

        this.handleDefaultKeys();
        const shift = game.inputManager.shift();
        if (typeof game.ui === 'object' && (game.story as unknown)) {
            game.ui.tick(delta);
        }
        if (shift && game.inputManager.isKeyDown(Keys.KEY_R, true)) { // debug: fight now
            game.startRandomEncounter();
            return;
        } else if (shift && game.inputManager.isKeyDown(Keys.KEY_O, true)) { // debug: skip the night
            this.setSubstate('OVERNIGHT');
        } else if (this.substate === 'ROAMING' && shift && this.handleFieldSpell()) {
            return;
        } else if (this.substate === 'ROAMING' && !shift && !game.hero.isMoving() && typeof game.ui === 'object' && game.ui.fieldKeys()) {
            return;
        } else if (this.substate === 'ROAMING' && !shift && this.handleFieldAttack()) {
            return;
        } else if (this.substate === 'ROAMING' && !shift && this.handleFieldSpell()) {
            return;
        } else if (this.substate === 'ROAMING' && !shift && !game.hero.isMoving() && this.handleHotkeys()) {
            return;
        }

        game.hero.update(delta);
        if (typeof game.advanceClock === 'function') {
            game.advanceClock(delta);
        }
        this.weatherMillis += delta;

        RoamingState.totalTime += delta;
        if (RoamingState.totalTime >= 1000) {
            RoamingState.totalTime = 0;
        }

      this.updateMethods.get(this.substate)!.call(this, delta);
    }

    private updateCheatSelection(delta: number) {

        // Do check here to appease tsc of cheatBubble being defined
        this.cheatBubble ??= Cheats.createCheatBubble(this.game);

        this.cheatBubble.update(delta);
        if (this.cheatBubble.handleInput()) {
            const cheat: CheatOption | undefined = this.cheatBubble.getSelectedItem();
            this.cheatBubble = undefined;
            if (cheat) {
                switch (cheat) {
                    case 'Change Gold...':
                        this.setSubstate('GOLD_SELECTION');
                        break;
                    case 'Level Up': {
                        const hero = this.game.hero;
                        if (hero.level < MAX_LEVEL) {
                            const xpNeeded = xpToNextLevel(hero.level, hero.exp);
                            const lines = this.game.ext.gainExperience(hero, xpNeeded);
                            this.game.setStatusMessage(lines[0] ?? `Level increased to ${hero.level}.`);
                            this.game.audio.playSound('castSpell');
                        } else {
                            this.game.setStatusMessage('Maximum level reached.');
                            this.game.audio.playSound('bump');
                        }
                        this.setSubstate('ROAMING');
                        break;
                    }
                    case 'Change Weapon...':
                        this.setSubstate('WEAPON_SELECTION');
                        break;
                    case 'Change Armor...':
                        this.setSubstate('ARMOR_SELECTION');
                        break;
                    case 'Change Shield...':
                        this.setSubstate('SHIELD_SELECTION');
                        break;
                    case 'Max HP/MP':
                        this.game.setHeroStats(255, 255, 255, 255);
                        this.game.audio.playSound('castSpell');
                        this.setSubstate('ROAMING');
                        break;
                    case 'Min HP/MP':
                        this.game.setHeroStats(1, 1, 1, 1);
                        this.game.audio.playSound('castSpell');
                        this.setSubstate('ROAMING');
                        break;
                    case 'Battle...':
                        this.setSubstate('BATTLE_SELECTION');
                        break;
                    default:
                        this.game.audio.playSound('bump');
                        break;
                }
            } else {
                this.setSubstate('MENU');
            }
            delete this.cheatBubble;
        }
    }

    private updateMenu(delta: number) {

        if (this.statBubble) {
            this.statBubble.update(delta);
        }

        if (this.statusBubble) {
            this.statusBubble.update(delta);
            if (this.game.anyKeyDown()) {
                delete this.statusBubble;
                return;
            }
        }

        let done: boolean;
        if (this.spellBubble) {
            this.spellBubble.update(delta);
            done = this.spellBubble.handleInput();
            if (done) {
                const selectedSpell: Spell | undefined = this.spellBubble.getSelectedItem();

                if (selectedSpell && (selectedSpell.field === false || [ 'GLOW', 'ESCAPE', 'HOMEWARD', 'WARD' ].includes(selectedSpell.name))) {
                    delete this.spellBubble;
                    this.castFieldSpell(selectedSpell);
                    return;
                }
                if (selectedSpell) {
                    const conversation = new Conversation(this.game, false);

                    if (selectedSpell.cost <= this.game.hero.mp) {
                        conversation.setSegments([
                            {
                                text: `\\w{hero.name} chanted the spell of ${selectedSpell.name}.`,
                                afterSound: 'castSpell',
                                afterAutoAdvanceDelay: 900,
                                afterAction: () => {
                                    // Stats are updated after the sound effect
                                    this.game.hero.mp -= selectedSpell.cost;
                                    const result = selectedSpell.cast(this.game.hero, undefined);
                                    return result.conversationSegments;
                                },
                            },
                        ]);
                        this.textBubble.setConversation(conversation);
                    } else {
                        conversation.addSegment('Thy MP is too low.');
                    }

                    this.showConversation(conversation);
                }

                delete this.spellBubble;
            }
            return;
        } else if (this.itemBubble) {
            this.itemBubble.update(delta);
            done = this.itemBubble.handleInput();
            if (done) {
                let success = false;
                const selectedItem: Item | undefined = this.itemBubble.getSelectedItem();

                if (selectedItem) {
                    success = selectedItem.use(this);
                    if (success) {
                        this.game.getParty().getInventory().remove(selectedItem.name);
                    }
                } else {
                    // Either canceled the dialog or selected item is unimplemented
                    success = false;
                }

                if (success) {
                    // Only bump back to roaming state if the item didn't change it first.
                    // TODO: Find a better way to do this
                    if (this.substate === 'MENU') {
                        this.setSubstate('ROAMING');
                    }
                }
                delete this.itemBubble;
            }
            return;
        }

        this.commandBubble.update(delta);
        done = this.commandBubble.handleInput();
        if (done) {
            this.commandBubble.handleCommandChosen(this);
            return;
        }
    }

    // ---------------------------------------------------------------------
    // Extended menus, button-code secrets and hidden discoveries

    showGearMenu() {
        this.extMenu = new ExtMenu(this.game, this.extMenus.hubRoot());
        this.setSubstate('EXT_MENU');
    }

    showMoreMenu() {
        this.extMenu = new ExtMenu(this.game, this.extMenus.hubRoot());
        this.setSubstate('EXT_MENU');
    }

    private updateExtMenu(delta: number) {
        if (this.statBubble) {
            this.statBubble.update(delta);
        }
        if (!this.extMenu || this.extMenu.isClosed()) {
            delete this.extMenu;
            this.startRoaming();
            return;
        }
        this.extMenu.update(delta);
    }

    /**
     * Feeds newly pressed keys to the button-code recognizer.
     */
    private sampleEggKeys() {
        const im: InputManager = this.game.inputManager;
        for (const [ key, symbol ] of EGG_KEYS) {
            const down = im.isKeyDown(key, false);
            if (down && !this.eggKeysDown.has(key)) {
                this.eggKeysDown.add(key);
                const developerCode = this.developerRecognizer.push(symbol);
                if (developerCode && !this.game.cheatsUnlocked) {
                    this.developerRecognizer.clear();
                    this.game.cheatsUnlocked = true;
                    // Rebuild the command list now that the hidden commands are enabled.
                    this.commandBubble = new CommandBubble(this.game);
                    this.commandBubble.skin = 'wow';
                    this.game.audio.playSound('openChest');
                    this.game.setStatusMessage('A hidden developer menu has been unlocked.');
                    return true;
                }
                const egg = this.eggRecognizer.push(symbol);
                if (egg) {
                    this.eggRecognizer.clear();
                    const reward = discoverEgg(this.game.ext.save.eggs, egg);
                    if (reward) {
                        this.game.ext.record(undefined, 'eggs');
                        const lines = [
                            `A secret: ${egg.name}!`,
                            ...this.game.ext.grantReward(reward, this.game.hero, this.game.party, (n) => this.extMenus.addHerbs(n)),
                            ...this.game.ext.achievementLines(this.game.hero),
                            `(${this.game.ext.save.eggs.length}/${EASTER_EGGS.length} secrets found.)`,
                        ];
                        this.game.audio.playSound('openChest');
                        this.game.setNpcsPaused(true);
                        this.showOneLineConversation(false, ...lines);
                        return true;
                    }
                }
            } else if (!down) {
                this.eggKeysDown.delete(key);
            }
        }
        return false;
    }

    /**
     * Checks for a hidden discovery under the hero. Returns whether one was handled.
     */
    private searchForDiscovery(): boolean {
        const hero = this.game.hero;
        const locations = this.game.getDiscoveryLocations();
        for (const [ id, loc ] of locations) {
            if (loc.row !== hero.mapRow || loc.col !== hero.mapCol) {
                continue;
            }
            const d = getDiscovery(id);
            if (!d) {
                return false;
            }
            const ext = this.game.ext;
            const result = discover(ext.save.discoveries, d, hero.level, d.type === 'boss');
            if (result.status === 'too_low') {
                this.showOneLineConversation(false, `${hero.name} searched the ground.`,
                    'Something hidden is here, but thou art not yet strong enough to uncover it.');
                return true;
            }
            if (result.status === 'already') {
                return false; // Normal search
            }
            if (d.type === 'boss') {
                const boss = pickRareBoss(seededRng(hashString(d.id)), Math.max(hero.level, d.minLevel));
                if (boss && this.game.getEnemy(boss.baseEnemy)) {
                    this.startRoaming();
                    this.game.startEncounter(boss.baseEnemy, { bossId: boss.id, discoveryId: d.id, name: d.title.replace(/^The /, '') });
                    return true;
                }
                ext.save.discoveries.push(d.id); // No battle possible; grant directly
            }
            ext.record('dungeons', 'secrets');
            this.game.audio.playSound('openChest');
            this.showOneLineConversation(false, d.text,
                ...ext.grantReward(d.reward, hero, this.game.party, (n) => this.extMenus.addHerbs(n)),
                ...ext.achievementLines(hero));
            return true;
        }
        return false;
    }

    /** Draws a faint glimmer over undiscovered places within range. */
    private renderGlimmers(ctx: CanvasRenderingContext2D) {
        const hero = this.game.hero;
        const found = this.game.ext.save.discoveries;
        const tileSize = this.game.getTileSize();
        const pulse = 0.35 + 0.35 * Math.sin(this.glimmerMillis / 180);
        const heroLoc = { row: hero.mapRow, col: hero.mapCol };
        for (const [ id, loc ] of this.game.getDiscoveryLocations()) {
            if (found.includes(id) || !withinGlimmer(heroLoc, loc)) {
                continue;
            }
            const x = loc.col * tileSize - this.game.getMapXOffs() + tileSize / 2;
            const y = loc.row * tileSize - this.game.getMapYOffs() + tileSize / 2;
            const s = tileSize / 8;
            ctx.fillStyle = `rgba(255, 255, 210, ${pulse})`;
            ctx.fillRect(x - s / 2, y - s * 2, s, s * 4);
            ctx.fillRect(x - s * 2, y - s / 2, s * 4, s);
        }
    }

    /** Real-time field attack: movement can continue while the weapon trail plays. */
    private handleFieldAttack(): boolean {
        const key = this.game.keybinds.attack;
        if (!this.game.inputManager.isKeyDown(key, true)) return false;
        const sent = this.game.multiplayer.attackNearestWorldEntity();
        if (sent) {
            this.fieldSwingMillis = 280;
            this.game.audio.playSound('attack');
        }
        return true;
    }

    /** Starts visible hostile wind-ups and requests strikes only after their warning completes. */
    private updateFieldMonsterAI(delta: number): void {
        const hero = this.game.hero;
        if (hero.hp <= 0) {
            this.fieldMonsterThreat = undefined;
            return;
        }
        this.fieldMonsterStrikeCooldown = Math.max(0, this.fieldMonsterStrikeCooldown - delta);
        if (this.fieldMonsterThreat) {
            const target = this.game.worldEntities.find((entity) =>
                entity.id === this.fieldMonsterThreat?.targetId &&
                entity.kind === 'monster' &&
                entity.hostile &&
                entity.hp > 0 &&
                entity.map === this.game.getMap().name,
            );
            if (!target) {
                this.fieldMonsterThreat = undefined;
                return;
            }
            const stepped = stepThreatTelegraph(this.fieldMonsterThreat, delta);
            this.fieldMonsterThreat = stepped.telegraph;
            if (stepped.ready) {
                this.game.multiplayer.attackMonsterEntity(target.id);
                this.fieldMonsterStrikeCooldown = 1_200;
            }
            return;
        }
        if (this.fieldMonsterStrikeCooldown > 0) return;
        const target = selectThreatTarget(
            this.game.worldEntities,
            this.game.getMap().name,
            hero.mapRow,
            hero.mapCol,
            1,
        );
        if (target) this.fieldMonsterThreat = beginThreatTelegraph(target.id, 650);
    }

    /** Casts a field bolt at the nearest server-spawned hostile within eight tiles. */
    private handleFieldSpell(): boolean {
        if (!this.game.inputManager.shift() || !this.game.inputManager.isKeyDown(this.game.keybinds.attack, true)) return false;
        const hero = this.game.hero;
        const map = this.game.getMap().name;
        const monster = this.game.worldEntities
            .filter((entity) => entity.kind === 'monster' && entity.hostile && entity.hp > 0 && entity.map === map)
            .map((entity) => ({
                kind: 'monster' as const,
                id: entity.id,
                row: entity.row,
                col: entity.col,
                distance: Math.abs(entity.row - hero.mapRow) + Math.abs(entity.col - hero.mapCol),
            }))
            .filter((entry) => entry.distance <= 8)
            .sort((a, b) => a.distance - b.distance)[0];
        const player = this.game.multiplayer.rangedPvpTargets()
            .map((target) => ({
                kind: 'player' as const,
                id: target.id,
                row: target.row,
                col: target.col,
                distance: Math.abs(target.row - hero.mapRow) + Math.abs(target.col - hero.mapCol),
            }))
            .filter((entry) => entry.distance <= 8)
            .sort((a, b) => a.distance - b.distance)[0];
        const target = !monster ? player : !player || monster.distance <= player.distance ? monster : player;
        if (!target) {
            this.game.setStatusMessage('No hostile target within spell range.');
            return true;
        }
        const dx = target.col - hero.mapCol;
        const dy = target.row - hero.mapRow;
        const distance = Math.hypot(dx, dy);
        if (distance <= 0.001) {
            if (target.kind === 'monster') this.game.multiplayer.attackRangedWorldEntity(target.id);
            else this.game.multiplayer.attackRangedPeer(target.id);
            return true;
        }
        const id = `field-spell-${++this.fieldProjectileSequence}`;
        this.fieldProjectiles.push(spawnProjectile({
            id,
            ownerId: 'hero',
            faction: 'player',
            x: hero.mapCol + 0.5,
            y: hero.mapRow + 0.5,
            velocityX: dx / distance * 10,
            velocityY: dy / distance * 10,
            radius: 0.14,
            maxDistance: distance + 0.4,
            damage: 0,
            damageType: 'arcane',
            hitFactions: [ 'enemy' ],
            ttl: 1.5,
        }));
        this.fieldProjectileTargets.set(id, { kind: target.kind, targetId: target.id });
        this.game.audio.playSound('castSpell');
        return true;
    }

    /** Advances field projectiles; only the world server applies the resulting damage. */
    private updateFieldProjectiles(delta: number): void {
        if (!this.fieldProjectiles.length) return;
        let remaining = Math.min(1000, Math.max(0, delta)) / 1000;
        while (remaining > 0) {
            const step = Math.min(0.1, remaining);
            remaining -= step;
            const targetRefs = [ ...this.fieldProjectileTargets.values() ];
            const monsterIds = new Set(targetRefs.filter((target) => target.kind === 'monster').map((target) => target.targetId));
            const playerIds = new Set(targetRefs.filter((target) => target.kind === 'player').map((target) => target.targetId));
            const monsters: ProjectileTarget[] = this.game.worldEntities
                .filter((entity) => monsterIds.has(entity.id) && entity.kind === 'monster' && entity.hostile && entity.hp > 0 && entity.map === this.game.getMap().name)
                .map((entity) => ({
                    id: entity.id,
                    faction: 'enemy',
                    x: entity.col + 0.5,
                    y: entity.row + 0.5,
                    radius: 0.3,
                    hp: entity.hp,
                    alive: true,
                }));
            const players: ProjectileTarget[] = this.game.multiplayer.rangedPvpTargets()
                .filter((target) => playerIds.has(target.id))
                .map((target) => ({
                    id: target.id,
                    faction: 'enemy',
                    x: target.col + 0.5,
                    y: target.row + 0.5,
                    radius: 0.3,
                    hp: 1,
                    alive: true,
                }));
            const hits = stepProjectiles(this.fieldProjectiles, step, [ ...monsters, ...players ]);
            for (const hit of hits) {
                const target = this.fieldProjectileTargets.get(hit.projectileId);
                this.fieldProjectileTargets.delete(hit.projectileId);
                const sent = target?.kind === 'monster'
                    ? this.game.multiplayer.attackRangedWorldEntity(target.targetId)
                    : target?.kind === 'player'
                        ? this.game.multiplayer.attackRangedPeer(target.targetId)
                        : false;
                if (sent) {
                    this.game.audio.playSound('hit');
                    this.game.setStatusMessage('Spell impact! Server validating damage.');
                }
            }
        }
        if (this.fieldMonsterThreat) {
            const target = this.game.worldEntities.find((entity) => entity.id === this.fieldMonsterThreat?.targetId);
            if (target) {
                const x = (target.col + 0.5) * tile - this.game.getMapXOffs();
                const y = (target.row + 0.5) * tile - this.game.getMapYOffs();
                const progress = 1 - this.fieldMonsterThreat.remainingMs / this.fieldMonsterThreat.totalMs;
                ctx.save();
                ctx.strokeStyle = '#ff5b54';
                ctx.lineWidth = Math.max(2, tile * 0.09);
                ctx.globalAlpha = 0.55 + progress * 0.4;
                ctx.beginPath();
                ctx.arc(x, y, tile * 0.58, 0, Math.PI * 2);
                ctx.stroke();
                ctx.strokeStyle = '#ffd0c8';
                ctx.beginPath();
                ctx.arc(x, y, tile * 0.7, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * progress);
                ctx.stroke();
                ctx.restore();
            }
        }
        for (const projectile of this.fieldProjectiles) {
            if (!projectile.active) this.fieldProjectileTargets.delete(projectile.id);
        }
        this.fieldProjectiles = this.fieldProjectiles.filter((projectile) => projectile.active);
    }

    /** Field hotkeys. Returns whether one fired. */
    private handleHotkeys(): boolean {
        const game = this.game;
        const im = game.inputManager;
        const binds = game.keybinds;
        const pressed = (Object.keys(binds) as HotkeyAction[]).find((a) => im.isKeyDown(binds[a], true));
        if (!pressed) {
            return false;
        }
        this.game.audio.playSound('menu');
        const openMenuThen = (fn: () => void) => {
            game.setNpcsPaused(true);
            this.commandBubble.reset();
            this.setSubstate('MENU');
            this.showStats = true;
            fn();
        };
        switch (pressed) {
            case 'map':
                this.showWorldMap();
                break;
            case 'equip':
                this.showEquipment();
                break;
            case 'codex':
                this.showJournal();
                break;
            case 'controls':
                this.showControls();
                break;
            case 'hub':
                this.showMoreMenu();
                break;
            case 'status':
                openMenuThen(() => {
                    this.showStatus();
                });
                break;
            case 'spells':
                openMenuThen(() => {
                    this.showSpellList();
                });
                break;
            case 'items':
                openMenuThen(() => {
                    this.showInventory();
                });
                break;
            case 'inventory':
                this.startRoaming();
                game.openInventory();
                break;
            case 'talk':
                game.setNpcsPaused(true);
                this.talkToNpc();
                break;
            case 'search':
                game.setNpcsPaused(true);
                this.search();
                break;
            case 'stairs':
                this.takeStairs();
                break;
            case 'door':
                this.openDoor();
                break;
            case 'take':
                game.setNpcsPaused(true);
                this.take();
                break;
            default:
                return false;
        }
        return true;
    }

    showControls() {
        this.startRoaming();
        this.game.setState(new ControlsState(this.game, this));
    }

    /** Short hint of a hotkey's current key, e.g. "[M]". */
    hotkeyHint(action: HotkeyAction): string {
        return `[${keyName(this.game.keybinds[action])}]`;
    }

    /** Describes where the hero is standing. */
    private currentLocation(): LocationInfo {
        const map = this.game.getMap();
        const hero = this.game.hero;
        if (map.name === 'overworld') {
            const zoneLayer = map.getLayerIfExists('zoneLayer');
            const areaLayer = map.getLayerIfExists('areaLayer');
            const z = zoneLayer ? zoneLayer.getData(hero.mapRow, hero.mapCol) : 0;
            const a = areaLayer ? areaLayer.getData(hero.mapRow, hero.mapCol) : 0;
            const tile = map.getLayer('tileLayer').getData(hero.mapRow, hero.mapCol) - 1;
            return describeLocation('overworld', z > 0 ? z - 434 : -1, tile, undefined, a > 0 ? a - 446 : -1);
        }
        return describeLocation(map.name, -1, -1, map.getProperty<string>('displayName', map.name));
    }

    /** Announces the region / biome / settlement when the hero enters a new one. */
    private checkLocation() {
        const loc = this.currentLocation();
        if (loc.id !== this.lastLocationId) {
            this.lastLocationId = loc.id;
            const isNew = this.game.ext.visit(loc.id);
            if (loc.zone) {
                setFlag(this.game.story, `zone:${loc.zone.index}`);
                const done = this.game.advanceContracts({ kind: 'explore', target: String(loc.zone.index) });
                if (done.length) {
                    this.game.audio.playSound('confirmation');
                    this.game.setStatusMessage(done[0].substring(0, 33));
                    return;
                }
            }
            const levels = loc.zone ? ` LV${loc.zone.minLevel}-${loc.zone.maxLevel}` : '';
            this.game.setStatusMessage(isNew ? `${loc.label} *NEW*` : `${loc.label}${levels}`.substring(0, 33));
        }
        const regionId = loc.region?.id ?? regionForMap(this.game.getMap().name);
        if (this.game.getMap().name === 'overworld') {
            // region, nightfall and riding all change the field theme
            this.game.director.music(this.game.musicForHere());
        }
        if (!RoamingState.dailyNoticeShown && (this.game.story as unknown) && typeof this.game.heroSystems === 'object') {
            RoamingState.dailyNoticeShown = true;
            if (canClaim(this.game.heroSystems.state.login, dateKey(new Date()))) {
                this.game.setStatusMessage('Daily reward ready! ENTER > DAILY');
            }
        }
        const news = this.game.worldEvents.announce();
        if (news) {
            this.game.setStatusMessage(news.substring(0, 33));
            this.game.director.sfx('readyCheck');
        }
        if (regionId && regionId !== RoamingState.lastRegionId) {
            const firstTime = setFlag(this.game.story, `visit:${regionId}`);
            const prevKingdom = RoamingState.lastRegionId ? kingdomForRegion(RoamingState.lastRegionId) : undefined;
            const kingdom = kingdomForRegion(regionId);
            if (kingdom && kingdom !== prevKingdom) {
                setFlag(this.game.story, `kingdom:${kingdom.id}`);
            }
            if (RoamingState.lastRegionId !== undefined || firstTime) {
                const region = getRegion(regionId);
                if (region) {
                    this.banner = {
                        title: region.name,
                        subtitle: kingdom && kingdom !== prevKingdom ? kingdom.name :
                            `${firstTime ? 'DISCOVERED  ' : ''}LV ${region.levels[0]}-${region.levels[1]}  ACT ${roman(region.act)}`,
                        millis: 3200,
                    };
                }
            }
            RoamingState.lastRegionId = regionId;
        }
    }

    private renderBanner(ctx: CanvasRenderingContext2D) {
        if (!this.banner || this.substate !== 'ROAMING') {
            return;
        }
        const game = this.game;
        const sc = game.scale;
        const alpha = Math.min(1, this.banner.millis / 600, (3200 - this.banner.millis) / 400 + 0.2);
        const w = game.getWidth();
        const y = 34 * sc;
        ctx.save();
        ctx.globalAlpha = Math.max(0, alpha);
        ctx.fillStyle = 'rgba(8, 12, 18, 0.78)';
        ctx.fillRect(0, y - 6 * sc, w, 34 * sc);
        ctx.fillStyle = '#d8b048';
        ctx.fillRect(w * 0.2, y - 6 * sc, w * 0.6, sc);
        ctx.fillRect(w * 0.2, y + 27 * sc, w * 0.6, sc);
        const title = `- ${this.banner.title} -`;
        game.drawString(title, (w - game.stringWidth(title)) / 2, y);
        game.drawString(this.banner.subtitle, (w - game.stringWidth(this.banner.subtitle)) / 2, y + 13 * sc, 'blue');
        ctx.restore();
    }

    // ---------------------------------------------------------------------------------- Aelmoor actions

    showWorldMap() {
        this.game.setState(new WorldMapState(this.game, this));
    }

    showEquipment() {
        this.startRoaming();
        this.game.setState(new EquipmentState(this.game, this));
    }

    /** The Codex journal: story, contracts, mastery, collection, skill cores and the world. */
    showJournal() {
        const game = this.game;
        const story = game.story;
        const cleared = GATES.filter((g) => hasFlag(story, `inst:${g.id}`)).length;
        const root: MenuNodeFactory = () => ({
            title: 'CODEX JOURNAL',
            items: [
                this.menuInfo('NEXT', [ nextObjective(story) ]),
                this.menuInfo(`PAGES ${story.pages.length}/12`, CODEX_PAGES.map((p) =>
                    `${roman(p.number).padEnd(4)} ${story.pages.includes(p.number) ? p.title.replace('The Page of ', '') : '???'} - ${regionDisplayName(p.region)}`.substring(0, 34))),
                { label: 'CONTRACTS', run: () => this.contractsMenu() },
                { label: `CORES ${game.ext.save.equippedCores.length}/${coreSlotsFor(game.hero.level)}`, run: () => this.coresMenu() },
                { label: 'MASTERY', run: () => this.extMenus.tradeMenus.masteryRoot() },
                this.menuInfo(`BESTIARY ${Object.keys(story.kills).length}`, [
                    `Kinds of monster defeated: ${Object.keys(story.kills).length}`,
                    ...COLLECTION_TIERS.map((t) => `${Object.keys(story.kills).length >= t.count ? '*' : ' '}${t.count} ${t.name}`),
                ]),
                this.menuInfo('WORLD', this.worldLines()),
                this.menuInfo(`GATES ${cleared}/${GATES.length}`, [
                    `Dungeons cleared: ${GATES.filter((g) => g.kind === 'dungeon' && hasFlag(story, `inst:${g.id}`)).length}/30`,
                    `Raids cleared: ${GATES.filter((g) => g.kind === 'raid' && hasFlag(story, `inst:${g.id}`)).length}/30`,
                    `Trials cleared: ${GATES.filter((g) => g.kind === 'trial' && hasFlag(story, `inst:${g.id}`)).length}/30`,
                    `Tower of Trials: floor ${story.towerFloor}/${TOWER_FLOORS}${story.ascension ? ` (ascension ${story.ascension})` : ''}`,
                ]),
                this.menuInfo(`SHRINES ${story.shrines.length}/12`, story.shrines.length ?
                    story.shrines.map((r) => regionDisplayName(r)) : [ 'No lantern shrines lit yet.' ]),
            ],
        });
        this.extMenu = new ExtMenu(this.game, root);
        this.setSubstate('EXT_MENU');
    }

    private worldLines(): string[] {
        const game = this.game;
        const t = timeOfDay(game.story.clock);
        const lines = [ `${clockLabel(game.story.clock)}  ${t.phase.toUpperCase()}`, 'Field bosses (abroad at night):' ];
        for (const boss of FIELD_BOSSES) {
            const zone = fieldBossZone(boss);
            const down = game.story.flags.includes(fieldBossFlag(boss, game.story.clock));
            lines.push(`${down ? '*' : ' '}${boss.name.substring(0, 18)} ${zone?.name.substring(0, 12) ?? ''}`);
        }
        return lines;
    }

    private contractsMenu(): MenuNodeFactory {
        return () => ({
            title: 'DAILY CONTRACTS',
            items: this.game.contracts().map((c) => ({
                label: contractLine(c).substring(0, 16),
                color: c.claimed ? 'statIncrease' : undefined,
                run: () => {
                    if (c.claimed) {
                        return { title: c.title, lines: [ 'Already claimed. New contracts arrive tomorrow.' ] };
                    }
                    if (c.progress < c.goal) {
                        return { title: c.title, lines: [ `Progress ${c.progress}/${c.goal}.`, `Reward: ${c.rewardGold} gold, ${c.rewardXp} XP.` ] };
                    }
                    c.claimed = true;
                    this.game.party.gold += c.rewardGold;
                    const lines = this.game.ext.gainExperience(this.game.hero, c.rewardXp);
                    this.game.audio.playSound('confirmation');
                    return { title: 'CONTRACT CLAIMED', lines: [ `+${c.rewardGold} gold, +${c.rewardXp} XP.`, ...lines ] };
                },
            })),
        });
    }

    private coresMenu(): MenuNodeFactory {
        return () => {
            const ext = this.game.ext;
            const owned = [ ...new Set(ext.save.cores) ];
            const items: MenuItem[] = ext.save.equippedCores.map((id, i) => ({
                label: `-${getCore(id)?.name ?? id}`.substring(0, 15), color: 'blue',
                run: () => ({ title: 'CORE', lines: [ ext.unequipCore(i, this.game.hero) ] }),
            }));
            for (const id of owned) {
                const count = ext.save.cores.filter((c) => c === id).length;
                const core = getCore(id);
                items.push({
                    label: `${(core?.name ?? id).replace('LESSER ', 'L.').replace('GREATER ', 'G.').replace('GRAND ', 'GR.').replace('PRIME ', 'P.').replace('MYTHIC ', 'M.').substring(0, 13)} x${count}`,
                    run: () => {
                        const fused = fusionResult(id);
                        if (count >= 3 && fused) {
                            for (let n = 0; n < 3; n++) {
                                ext.save.cores.splice(ext.save.cores.indexOf(id), 1);
                            }
                            ext.save.cores.push(fused.id);
                            this.game.audio.playSound('castSpell');
                            return { title: 'CORE FUSION', lines: [ `Three ${core?.name ?? id} fused into ${fused.name}!` ] };
                        }
                        const r = ext.equipCore(id, this.game.hero);
                        return { title: 'CORE', lines: [ r.message ] };
                    },
                });
            }
            if (!items.length) {
                items.push({ label: 'NO CORES YET', run: () => ({ title: 'SKILL CORES', lines: [
                    'Tyrants, field bosses and guardians drop skill cores.',
                    'Slotted cores grant passives or battle skills (SKILL).', 'Three of a kind fuse into the next tier.' ] }) });
            }
            return { title: `CORES ${ext.save.equippedCores.length}/${coreSlotsFor(this.game.hero.level)}`, items };
        };
    }

    /** Night tint, clock and weather on the overworld. */
    private renderSkyAndWeather(ctx: CanvasRenderingContext2D) {
        const game = this.game;
        const map = game.getMap();
        if (map.name !== 'overworld' || !game.story) {
            return;
        }
        const w = game.getWidth();
        const h = game.getHeight();
        const biome = game.currentOverworldBiome();
        const tint = biome ? getBiome(biome)?.overworldTint : undefined;
        if (tint) {
            ctx.fillStyle = tint;
            ctx.fillRect(0, 0, w, h);
        }
        const dark = darkness(game.story.clock);
        if (dark > 0) {
            ctx.fillStyle = `rgba(10, 12, 40, ${dark})`;
            ctx.fillRect(0, 0, w, h);
            // the lantern's glow around the hero
            const ts = game.getTileSize();
            const g = ctx.createRadialGradient(w / 2, h / 2, ts / 2, w / 2, h / 2, ts * 3);
            g.addColorStop(0, `rgba(255, 210, 120, ${dark * 0.45})`);
            g.addColorStop(1, 'rgba(255, 210, 120, 0)');
            ctx.fillStyle = g;
            ctx.fillRect(w / 2 - ts * 3, h / 2 - ts * 3, ts * 6, ts * 6);
        }
        const weather: Weather = weatherFor(biome, game.story.clock);
        const t = this.weatherMillis;
        const sc = game.scale;
        const particles = (n: number, color: string, dx: number, dy: number, len: number, size: number) => {
            ctx.strokeStyle = color;
            ctx.fillStyle = color;
            ctx.lineWidth = sc;
            for (let i = 0; i < n; i++) {
                const seed = i * 7919 % 1000 / 1000;
                const seed2 = i * 104729 % 1000 / 1000;
                const x = (seed * w + t * dx * 0.06) % w;
                const y = (seed2 * h + t * dy * 0.06) % h;
                if (len > 0) {
                    ctx.beginPath();
                    ctx.moveTo(x, y);
                    ctx.lineTo(x - dx * len, y - dy * len);
                    ctx.stroke();
                } else {
                    ctx.fillRect(x, y, size * sc, size * sc);
                }
            }
        };
        switch (weather) {
            case 'rain':
                particles(70, 'rgba(160, 190, 255, 0.55)', 0.6, 4, 2, 0);
                break;
            case 'storm':
                particles(110, 'rgba(160, 190, 255, 0.6)', 1.4, 5, 2, 0);
                if (Math.floor(t / 97) % 53 === 0) {
                    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
                    ctx.fillRect(0, 0, w, h);
                }
                break;
            case 'snow':
                particles(60, 'rgba(255, 255, 255, 0.85)', 0.4, 1.2, 0, 2);
                break;
            case 'blizzard':
                particles(140, 'rgba(255, 255, 255, 0.85)', 3, 1.5, 0, 2);
                ctx.fillStyle = 'rgba(230, 240, 255, 0.18)';
                ctx.fillRect(0, 0, w, h);
                break;
            case 'sandstorm':
                ctx.fillStyle = 'rgba(210, 170, 100, 0.25)';
                ctx.fillRect(0, 0, w, h);
                particles(90, 'rgba(230, 200, 140, 0.7)', 5, 0.5, 2, 0);
                break;
            case 'ashfall':
                ctx.fillStyle = 'rgba(80, 40, 30, 0.15)';
                ctx.fillRect(0, 0, w, h);
                particles(60, 'rgba(120, 110, 110, 0.8)', 0.3, 1, 0, 2);
                particles(12, 'rgba(255, 140, 60, 0.9)', 0.5, -0.6, 0, 1);
                break;
            case 'mist':
                ctx.fillStyle = 'rgba(220, 225, 235, 0.22)';
                ctx.fillRect(0, 0, w, h);
                break;
            default:
                break;
        }
        // clock and weather, top right
        const label = `${clockLabel(game.story.clock).replace('DAY ', 'D')} ${WEATHER_LABEL[weather]}`;
        const x = w - game.stringWidth(label) - 6 * sc;
        ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
        ctx.fillRect(x - 3 * sc, 3 * sc, game.stringWidth(label) + 6 * sc, game.stringHeight() + 4 * sc);
        game.drawString(label, x, 5 * sc);
    }

    private menuInfo(label: string, lines: string[]): MenuItem {
        return { label, run: () => ({ title: label, lines }) };
    }

    /** The Gatehall / tower guide menu. */
    openGateMenu(kind: GateKind | 'tower') {
        const game = this.game;
        let root: MenuNodeFactory;
        if (kind === 'tower') {
            const floors = [ 1, ...Array.from({ length: TOWER_FLOORS / 10 }, (u, i) => (i + 1) * 10) ]
                .filter((f) => f === 1 || game.story.towerFloor >= f);
            const asc = game.story.ascension ?? 0;
            const check = ascensionCheck(game.story.flags, asc, game.hero.level);
            root = () => ({
                title: asc ? `TOWER A${asc}` : 'TOWER OF TRIALS',
                items: [
                    ...floors.map((f) => ({
                        label: `${f === 1 ? 'FLOOR 1 (ENTRANCE)' : `FLOOR ${f} LANTERN`} L${towerLevel(f, asc)}`,
                        run: () => {
                            game.loadMapAtEntry(towerMapName(f));
                            return 'close' as const;
                        },
                    })),
                    ...asc < MAX_ASCENSION ? [ {
                        label: `${check.ok ? ' ' : '-'}ASCEND TO ${asc + 1} (LV${ascensionUnlockLevel(asc + 1)})`,
                        color: check.ok ? 'statIncrease' as const : 'statDecrease' as const,
                        run: () => {
                            if (!check.ok) {
                                return { title: 'ASCENSION', lines: [ check.reason ] };
                            }
                            game.setStatusMessage(game.ascendTower());
                            return 'close' as const;
                        },
                    } ] : [],
                ],
            });
        } else {
            const gates = GATES.filter((g) => g.kind === kind);
            root = () => ({
                title: `${kind.toUpperCase()}S`,
                items: gates.map((g) => {
                    const done = hasFlag(game.story, `inst:${g.id}`);
                    const locked = game.hero.level < gateUnlockLevel(g);
                    return {
                        label: `${done ? '*' : locked ? '-' : ' '}${g.name.substring(0, 20)} L${g.level}`,
                        color: locked ? 'statDecrease' : done ? 'statIncrease' : undefined,
                        run: () => {
                            if (locked) {
                                return { title: g.name, lines: [ `Thou must reach level ${gateUnlockLevel(g)} to enter.` ] };
                            }
                            game.loadMapAtEntry(gateMapName(g, 1));
                            return 'close' as const;
                        },
                    };
                }),
            });
        }
        this.extMenu = new ExtMenu(game, root);
        this.setSubstate('EXT_MENU');
    }

    /** The Riftkeeper's and Forgemaster's menus. */
    openWorkshopMenu(kind: 'rift' | 'forge' | 'arena' | 'market' | 'bank' | 'sky') {
        const menus = this.extMenus.workshopMenus;
        const trade = this.extMenus.tradeMenus;
        const root = kind === 'sky' ? this.game.skyreach.gateMenu() : kind === 'rift' ? menus.riftRoot() : kind === 'forge' ? menus.forgeRoot() : kind === 'arena' ? trade.arenaRoot() :
            kind === 'bank' ? this.extMenus.inventoryMenus.bankRoot() : trade.tradeRoot();
        this.extMenu = new ExtMenu(this.game, root);
        this.setSubstate('EXT_MENU');
    }

    /** Opens any menu from the field (service NPCs). */
    openMenu(root: MenuNodeFactory) {
        this.extMenu = new ExtMenu(this.game, root);
        this.setSubstate('EXT_MENU');
    }

    /** A town shopkeeper's vendor menu. */
    openVendor(kind: 'weapons' | 'armor' | 'items', tier: number, shopId: string, items: string[]) {
        this.extMenu = new ExtMenu(this.game, this.extMenus.inventoryMenus.vendorRoot(kind, tier, shopId, items));
        this.setSubstate('EXT_MENU');
    }

    /** A lantern shrine on the overworld: heal, light it, record progress. */
    onShrine(region: string, name: string) {
        const game = this.game;
        const first = !game.story.shrines.includes(region);
        if (first) {
            game.story.shrines.push(region);
        }
        game.hero.replenishHealthAndMagic();
        game.setHomeward({ map: game.getMap().name, row: game.hero.mapRow, col: game.hero.mapCol });
        game.saveAdventureLog();
        game.audio.playSound('castSpell');
        this.showOneLineConversation(false,
            first ? `Thou lightest the ${name.toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase())}.` : 'The lantern shrine burns warm and steady.',
            'Thy wounds close and thy spirit is restored. Thy deeds are recorded.',
            'HOMEWARD and the Homeward Feather will return thee here.');
    }

    /** Sends the hero to the last lantern lit (Homeward Feather, HOMEWARD). */
    goHomeward(text: string): boolean {
        const game = this.game;
        const home = game.story.homeward ?? { map: 'brecconary', row: 7, col: 6 };
        game.audio.playSound('castSpell');
        this.startRoaming();
        game.setStatusMessage(text.replace('\\w{hero.name}', game.hero.name));
        game.loadMap(home.map, home.row, home.col);
        return true;
    }

    private castFieldSpell(spell: Spell) {
        const game = this.game;
        const hero = game.hero;
        if (spell.field === false) {
            this.showOneLineConversation(false, `${spell.name} can only be cast in battle.`);
            return;
        }
        if (spell.cost > hero.mp) {
            this.showOneLineConversation(false, 'Thy MP is too low.');
            return;
        }
        const map = game.getMap();
        switch (spell.name) {
            case 'GLOW':
                if (!map.getProperty('requiresTorch', false)) {
                    this.showOneLineConversation(false, `${hero.name} chanted the spell of GLOW.`, 'It is bright enough here already.');
                    return;
                }
                hero.mp -= spell.cost;
                game.setGlowSteps(240);
                this.showOneLineConversation(false, `${hero.name} chanted the spell of GLOW.`, 'A warm light spreads around thee.');
                return;
            case 'WARD':
                hero.mp -= spell.cost;
                game.setWardSteps(160);
                this.showOneLineConversation(false, `${hero.name} chanted the spell of WARD.`, 'Weak monsters will keep their distance.');
                return;
            case 'ESCAPE': {
                const lm = landmarkForMap(map.name);
                if (map.name === 'overworld' || !lm || isTownMusic(map.getProperty<string>('music', ''))) {
                    this.showOneLineConversation(false, `${hero.name} chanted the spell of ESCAPE.`, 'But nothing happened.');
                    return;
                }
                hero.mp -= spell.cost;
                game.audio.playSound('castSpell');
                this.startRoaming();
                game.loadMap('overworld', lm.row + 1, lm.col);
                return;
            }
            case 'HOMEWARD':
                hero.mp -= spell.cost;
                this.goHomeward(`${hero.name} chanted the spell of HOMEWARD.`);
                return;
            default:
                this.showOneLineConversation(false, 'But nothing happened.');
        }
    }

    private updateRoaming(delta: number) {

        this.glimmerMillis += delta;
        if (this.banner) {
            this.banner.millis -= delta;
            if (this.banner.millis <= 0) {
                delete this.banner;
            }
        }
        if (!this.game.hero.isMoving()) {
            this.checkLocation();
        }
        if (this.sampleEggKeys()) {
            return;
        }

        if (this.showStats) {
            this.statBubble.update(delta);
        }

        const hero: Hero = this.game.hero;
        const im: InputManager = this.game.inputManager;

        // ENTER opens the ADVENTURER menu (every system); Z opens the command menu
        if (im.enter(true)) {
            this.game.audio.playSound('menu');
            this.showMoreMenu();
            return;
        }

        if (this.game.actionKeyPressed()) {
            this.game.setNpcsPaused(true);
            this.commandBubble.reset();
            this.game.audio.playSound('menu');
            this.setSubstate('MENU');
            this.showStats = true;
            return;
        }

        // Make sure we're not in BattleTransitionState
        if (!hero.isMoving() && this.game.state === this) {

            if (im.up()) {
                hero.tryToMoveUp();
                this.stationaryTimer.reset();
                this.statBubble.init();
            //this.yOffs = Math.max(this.yOffs-inc, 0);
            } else if (im.down()) {
                hero.tryToMoveDown();
                this.stationaryTimer.reset();
                this.statBubble.init();
            //this.yOffs = Math.min(this.yOffs+inc, maxY);
            } else if (im.left()) {
                hero.tryToMoveLeft();
                this.stationaryTimer.reset();
                this.statBubble.init();
            //this.xOffs = Math.max(this.xOffs-inc, 0);
            } else if (im.right()) {
                hero.tryToMoveRight();
                this.stationaryTimer.reset();
                this.statBubble.init();
            //this.xOffs = Math.min(this.xOffs+inc, maxX);
            }

        }

        this.showStats = this.stationaryTimer.update(delta);

        if (im.isKeyDown(Keys.KEY_SHIFT)) {
            if (im.isKeyDown(Keys.KEY_C, true)) {
                this.game.toggleShowCollisionLayer();
            }
            if (im.isKeyDown(Keys.KEY_T, true)) {
                this.game.toggleShowTerritoryLayer();
            }
        }

        this.game.getMap().npcs.forEach((npc: Npc) => {
            npc.update(delta);
        });

    }

    private updateTalking(delta: number) {

        const done: boolean = this.textBubble.handleInput();
        if (/*this._textBubble.currentTextDone() && */this.textBubble.isOvernight()) {
            this.setSubstate('OVERNIGHT');
            this.textBubble.clearOvernight();
        } else if (this.showTextBubble) {
            this.textBubble.update(delta);
        }

        if (done) {
            this.startRoaming();
            this.game.runAfterTalk();
            return;
        }
    }

    private updateOvernight(delta: number) {

        if (this.overnightDelay) {
            this.overnightDelay.update(delta);
        } else {
            this.game.audio.playMusic('overnight', false);
            this.overnightDelay = new Delay({
                millis: [ RoamingState.OVERNIGHT_DARK_TIME ],
                callback: this.overnightOver.bind(this),
            });
        }
    }

    private updateWarpSelection(delta: number) {

        // Do check here to appease tsc of warpBubble being defined
        this.warpBubble ??= Cheats.createWarpBubble(this.game);

        this.warpBubble.update(delta);
        if (this.warpBubble.handleInput()) {
            const warpTo: WarpLocation | undefined = this.warpBubble.getSelectedItem();
            this.warpBubble = undefined;
            if (warpTo) {
                this.warpTo(warpTo); // TODO: Make me cleaner
                this.setSubstate('ROAMING');
            } else {
                this.setSubstate('MENU');
            }
            this.warpBubble = undefined;
        }
    }

    private updateBattleSelection(delta: number) {

        // Do check here to appease tsc of battleBubble being defined
        this.battleBubble ??= Cheats.createBattleBubble(this.game);

        this.battleBubble.update(delta);
        if (this.battleBubble.handleInput()) {
            const enemy = this.battleBubble.getSelectedItem();
            this.battleBubble = undefined;
            if (enemy) {
                this.game.startEncounter(enemy.name);
                this.setSubstate('ROAMING');
            } else {
                this.setSubstate('CHEAT_SELECTION');
            }
        }
    }

    private updateWeaponSelection(delta: number) {

        // Do check here to appease tsc of weaponSelectBubble being defined
        this.weaponSelectBubble ??= Cheats.createWeaponSelectBubble(this.game);

        this.weaponSelectBubble.update(delta);
        if (this.weaponSelectBubble.handleInput()) {
            const weapon: Weapon | undefined = this.weaponSelectBubble.getSelectedItem();
            this.weaponSelectBubble = undefined;
            if (weapon) {
                this.game.hero.weapon = weapon;
                this.game.setStatusMessage('Weapon changed to: ' + weapon.name);
                this.setSubstate('ROAMING');
            } else {
                this.setSubstate('CHEAT_SELECTION');
            }
        }
    }

    private updateArmorSelection(delta: number) {

        // Do check here to appease tsc of armorBubble being defined
        this.armorBubble ??= Cheats.createArmorSelectBubble(this.game);

        this.armorBubble.update(delta);
        if (this.armorBubble.handleInput()) {
            const armor = this.armorBubble.getSelectedItem();
            this.armorBubble = undefined;
            if (armor) {
                this.game.hero.armor = armor;
                this.game.setStatusMessage(`Armor changed to: ${armor.displayName}`);
                this.setSubstate('ROAMING');
            } else {
                this.setSubstate('CHEAT_SELECTION');
            }
        }
    }

    private updateShieldSelection(delta: number) {

        // Do check here to appease tsc of shieldBubble being defined
        this.shieldBubble ??= Cheats.createShieldSelectBubble(this.game);

        this.shieldBubble.update(delta);
        if (this.shieldBubble.handleInput()) {
            const shield = this.shieldBubble.getSelectedItem();
            this.shieldBubble = undefined;
            if (shield) {
                this.game.setShield(shield);
                this.setSubstate('ROAMING');
            } else {
                this.setSubstate('CHEAT_SELECTION');
            }
        }
    }

    private updateGoldSelection(delta: number) {

        // Do check here to appease tsc of goldSelectBubble being defined
        this.goldSelectBubble ??= Cheats.createGoldSelectBubble(this.game);

        this.goldSelectBubble.update(delta);
        if (this.goldSelectBubble.handleInput()) {
            const goldOption: GoldOption | undefined = this.goldSelectBubble.getSelectedItem();
            this.goldSelectBubble = undefined;
            if (goldOption) {
                const goldAmountMap = new Map<GoldOption, number>([
                    [ '9999 Gold', 9999 ],
                    [ '1000 Gold', 1000 ],
                    [ '1 Gold', 1 ],
                    [ '0 Gold', 0 ],
                ]);
                const newGold = goldAmountMap.get(goldOption)!;
                this.game.party.gold = newGold;
                this.game.setStatusMessage(`Gold changed to ${newGold}`);
                this.game.audio.playSound('openChest');
                this.setSubstate('ROAMING');
            } else {
                this.setSubstate('CHEAT_SELECTION');
            }
        }
    }

    private overnightOver() {
        this.game.audio.playMusic('MUSIC_TOWN');
        delete this.overnightDelay;
        this.setSubstate('TALKING');
        //         this._textBubble.nudgeConversation(); // User doesn't have to press a key
    }

    openDoor(): boolean {

        const door: Door | undefined = this.game.getDoorHeroIsFacing();

        if (door) {

            const game: DwGame = this.game;
            if (!game.party.getInventory().remove('Magic Key')) {
                this.showOneLineConversation(false, 'Thou hast no key to open this door.');
                return false;
            }

            this.game.audio.playSound('door');
            const map: DwMap = this.game.getMap();
            map.getLayer('tileLayer').setData(door.row, door.col, door.replacementTileIndex);
            const index: number = map.doors.indexOf(door);
            if (index > -1) {
                map.doors.splice(index, 1);
                map.getLayer('collisionLayer').setData(door.row, door.col, 0);
            } else { // Should never happen
                console.error(`Door not found in map.doors! - ${door.toString()}`);
            }
            this.setSubstate('ROAMING');
            return true;
        }

        this.showOneLineConversation(false, 'There is no door here.');
        return false;
    }

    private possiblyRenderNpc(npc: Npc, ctx: CanvasRenderingContext2D) {

        const row: number = npc.mapRow;
        const col: number = npc.mapCol;
        const underRoof: boolean = this.game.hasRoofTile(row, col);
        if (underRoof && this.game.inside || !underRoof && !this.game.inside) {
            npc.render(ctx);
        }
    }

    override render(ctx: CanvasRenderingContext2D) {

        if (this.game.getMap().propertiesByName.get('requiresTorch')) {
            this.game.clearScreen('#000000');
            ctx.save();
            const ts = this.game.getTileSize();
            const clipRadius: number = this.game.getGlowSteps() > 0 ? ts * 7 / 2 : this.game.getUsingTorch() ? ts * 3 / 2 : ts / 2;
            const x0: number = this.game.getWidth() / 2 - clipRadius;
            const y0: number = this.game.getHeight() / 2 - clipRadius;
            ctx.beginPath();
            ctx.rect(x0, y0, 2 * clipRadius, 2 * clipRadius);
            ctx.clip();
        } else if (this.game.inside) {
            this.game.clearScreen('#000000');
        }

        this.game.drawMap(ctx);

        // TODO: Be more efficient here
        this.game.getMap().chests.forEach((chest: Chest) => {

            const { row, col } = toRowAndColumn(chest.location);

            let x: number = col * this.game.getTileSize();
            x -= this.game.getMapXOffs();
            let y: number = row * this.game.getTileSize();
            y -= this.game.getMapYOffs();
            this.game.getMap().drawTile(ctx, x, y, 5, {} as TiledLayerData);
        });

        this.renderGlimmers(ctx);

        if (typeof this.game.skyreach === 'object') {
            this.game.skyreach.renderGround(ctx);
        }
        if ((this.game.story as unknown) && typeof this.game.groups === 'object') {
            this.partyTrail.track();
            // connected players are drawn live by the multiplayer layer, not as followers
            this.partyTrail.render(ctx, this.game.groups.party.filter((m) => !m.id.startsWith('peer:')), this.game.heroSystems.activePetSprite());
            this.game.multiplayer.tick(typeof performance === 'undefined' ? 0 : performance.now());
            this.game.multiplayer.render(ctx);
        }
        if (typeof this.game.ui === 'object') {
            this.game.ui.renderAura(ctx);
        }
        this.game.hero.render(ctx);
        this.renderFieldCombat(ctx);

        this.game.getMap().npcs.forEach((npc: Npc) => {
            this.possiblyRenderNpc(npc, ctx);
        });
        if (typeof this.game.skyreach === 'object') {
            this.game.skyreach.renderSky(ctx, typeof performance === 'undefined' ? 0 : performance.now());
        }

        if (this.game.getMap().propertiesByName.get('requiresTorch')) {
            ctx.restore();
        }

        this.renderSkyAndWeather(ctx);
        if (typeof this.game.ui === 'object' && this.substate === 'ROAMING') {
            this.game.ui.renderHud(ctx);
        }

        if (this.substate !== 'ROAMING') {
            this.commandBubble.paint(ctx);
        }

        if (this.showTextBubble) {
            this.textBubble.paint(ctx);
        }

        // the field bars show health and mana while walking, so the stat window waits for menus
        const bars = typeof this.game.ui === 'object' && this.game.ui.fieldHud.enabled;
        if (this.substate !== 'ROAMING' || this.showStats && !bars) {
            this.statBubble.paint(ctx);
        }
        if (this.statusBubble) {
            this.statusBubble.paint(ctx);
        }
        if (this.spellBubble) {
            this.spellBubble.paint(ctx);
        }
        if (this.itemBubble) {
            this.itemBubble.paint(ctx);
        }
        if (this.warpBubble) {
            this.warpBubble.paint(ctx);
        }
        if (this.cheatBubble) {
            this.cheatBubble.paint(ctx);
        }
        if (this.battleBubble) {
            this.battleBubble.paint(ctx);
        }
        if (this.weaponSelectBubble) {
            this.weaponSelectBubble.paint(ctx);
        }
        if (this.armorBubble) {
            this.armorBubble.paint(ctx);
        }
        if (this.shieldBubble) {
            this.shieldBubble.paint(ctx);
        }
        if (this.goldSelectBubble) {
            this.goldSelectBubble.paint(ctx);
        }
        this.extMenu?.paint(ctx);
        this.renderBanner(ctx);

        if (this.overnightDelay) {
            ctx.save();
            const overnightRemaining: number = this.overnightDelay.getRemaining();
            let alpha: number;
            const fadeInTime: number = RoamingState.OVERNIGHT_FADE_TIME;
            if (overnightRemaining > RoamingState.OVERNIGHT_DARK_TIME - fadeInTime) {
                alpha = (RoamingState.OVERNIGHT_DARK_TIME - overnightRemaining) / fadeInTime;
                ctx.fillStyle = `rgba(0, 0, 0, ${alpha})`;
            } else if (overnightRemaining < fadeInTime) {
                alpha = overnightRemaining / fadeInTime;
                ctx.fillStyle = `rgba(0, 0, 0, ${alpha})`;
            } else {
                ctx.fillStyle = 'rgba(0, 0, 0, 1)';
            }
            ctx.fillRect(0, 0, this.game.getWidth(), this.game.getHeight());
            ctx.restore();
        }
    }

    /** Draws a directional sword trail over the roaming hero without replacing the map sprite. */
    private renderFieldCombat(ctx: CanvasRenderingContext2D) {
        if (this.fieldSwingMillis <= 0 && !this.fieldProjectiles.length && !this.fieldMonsterThreat) return;
        const hero = this.game.hero;
        const tile = this.game.getTileSize();
        for (const projectile of this.fieldProjectiles) {
            const x = projectile.x * tile - this.game.getMapXOffs();
            const y = projectile.y * tile - this.game.getMapYOffs();
            ctx.save();
            ctx.strokeStyle = '#c49aff';
            ctx.fillStyle = '#e1c9ff';
            ctx.lineWidth = Math.max(1, tile * 0.08);
            ctx.globalAlpha = 0.9;
            ctx.beginPath();
            ctx.moveTo(x - projectile.velocityX * tile * 0.045, y - projectile.velocityY * tile * 0.045);
            ctx.lineTo(x, y);
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(x, y, Math.max(2, tile * 0.16), 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        }
        if (this.fieldSwingMillis <= 0) return;
        const x = hero.mapCol * tile - this.game.getMapXOffs() + hero.xOffs + tile / 2;
        const y = hero.mapRow * tile - this.game.getMapYOffs() + hero.yOffs + tile / 2;
        const angle = hero.direction === Direction.NORTH ? -Math.PI / 2 :
            hero.direction === Direction.EAST ? 0 :
                hero.direction === Direction.WEST ? Math.PI : Math.PI / 2;
        const progress = 1 - this.fieldSwingMillis / 280;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(angle);
        ctx.globalAlpha = Math.max(0, 1 - progress);
        ctx.lineCap = 'round';
        ctx.strokeStyle = '#fff0ad';
        ctx.lineWidth = Math.max(2, tile * 0.13);
        ctx.beginPath();
        ctx.arc(0, 0, tile * 0.95, -1.05 + progress * 0.3, 1.05 - progress * 0.3);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = Math.max(1, tile * 0.035);
        ctx.beginPath();
        ctx.arc(0, 0, tile * 0.78, -0.9 + progress * 0.3, 0.9 - progress * 0.3);
        ctx.stroke();
        ctx.restore();
    }

    private setSubstate(substate: RoamingSubState) {
        const prevSubstate: RoamingSubState = this.substate;
        if (substate !== 'ROAMING') this.fieldMonsterThreat = undefined;
        this.substate = substate;
        if (substate === 'MENU' && prevSubstate === 'ROAMING') {
            this.commandBubble.init();
        } else if (substate === 'TALKING' && prevSubstate !== 'OVERNIGHT') {
            this.textBubble.init();
        }
    }

    showCheatBubble() {
        this.setSubstate('CHEAT_SELECTION');
    }

    showInventory() {
        this.itemBubble = new ItemBubble(this.game);
        this.itemBubble.skin = 'wow';
    }

    private showNoSpellsMessage() {
        this.showOneLineConversation(false, 'You have not learned any spells yet!');
    }

    /**
     * Displays one or more static lines of text in the conversation bubble.
     *
     * @param voice Whether to play the "talking" sound effect.
     * @param text The text to display.
     */
    showOneLineConversation(voice: boolean, ...text: string[]) {
        const conversation: Conversation = new Conversation(this.game, voice);
        text.forEach((line) => {
            conversation.addSegment(line);
        });
        this.showConversation(conversation);
    }

    showConversation(conversation: Conversation) {
        this.showTextBubble = true;
        this.textBubble.setConversation(conversation);
        this.setSubstate('TALKING');
    }

    showSpellList() {

        const hero: Hero = this.game.hero;

        if (!hero.spells.length) {
            this.showNoSpellsMessage();
            return;
        }

        this.spellBubble = new SpellBubble(this.game);
        this.spellBubble.skin = 'wow';
    }

    showStatus() {
        this.statusBubble = new StatusBubble(this.game);
        this.statusBubble.skin = 'wow';
    }

    showWarpBubble() {
        this.extMenu = new ExtMenu(this.game, Cheats.warpMenu(this.game));
        this.setSubstate('EXT_MENU');
    }

    startRoaming() {
        this.game.setNpcsPaused(false);
        this.showTextBubble = false;
        this.setSubstate('ROAMING');
    }

    talkToNpc() {

        const logic: MapLogic | undefined = this.game.getMapLogic();
        if (!logic) {
            console.log('Error: No map logic found for this map!  Cannot talk to NPCs!');
            return;
        }

        const npc: Npc | undefined = this.game.getNpcHeroIsFacing();
        const conversation: Conversation = new Conversation(this.game, true);

        if (npc) {
            const hero: Hero = this.game.hero;
            //var newNpcDir = this.getHero().direction.opposite();
            const newNpcDir: number = (hero.direction + 2) % 4;
            npc.direction = newNpcDir;
            conversation.setSegments(logic.npcText(npc, this.game));
        } else {
            conversation.addSegment('There is no one there.');
        }
        this.showTextBubble = true;
        this.textBubble.setConversation(conversation);
        this.setSubstate('TALKING');
    }

    warpTo(location: WarpLocation) {
        this.setSubstate('ROAMING');
        Cheats.warp(this.game, location);
    }
}
