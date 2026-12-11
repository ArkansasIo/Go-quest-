import { Delay, Image, Keys, Utils } from 'gtp';
import { isKitSchool, kitSchool, knownKitSpells } from './aelmoor/classKits';
import { BaseState } from './BaseState';
import { DwGame } from './DwGame';
import { RoamingState } from './RoamingState';
import { DeadState } from './DeadState';
import { StatBubble } from './StatBubble';
import { Enemy } from './Enemy';
import { BattleCommandBubble } from './BattleCommandBubble';
import { TextBubble } from './TextBubble';
import {
    BattleLayout, FieldFighter, GaugeSpec, PartyRow, STRIP_LINES, battleLayout, paintFoe, paintFoeWindow, paintField, paintParty, paintPartyWindow,
} from './FfBattleView';
import { followerLook } from './PartyTrail';
import { Conversation } from './Conversation';
import { EnemyAiResult } from './EnemyAI';
import { ChoiceBubble } from './ChoiceBubble';
import { BossDef, FIXED_BOSS_BY_ENEMY, getBoss , toBossScale } from './systems/bosses';
import { EffectSet, EFFECTS } from './systems/effects';
import { JobAbility, MONSTER_JOBS, MonsterJob, MonsterJobId, RACE_ABILITIES, availableAbilities, getJob, rollMonsterJob, supportLevel } from './systems/jobs';
import { HitContext, conditionalMultiplier, elementFromName, heroHit, incomingHit } from './systems/battleMath';
import type { FiredPower } from './GearMastery';
import type { PowerTrigger } from './systems/gearPowers';
import { Rng, defaultRng } from './systems/rng';
import { ActionBattle, POTIONS, skillsFromArts } from './ActionBattle';
import { StatMods, addMods, capMods } from './systems/stats';
import { GroupMember, foeStrikesGroup, groupHealthLine, groupHpScale, groupRound, groupWiped, heroAggroShare, partyXpBonus, reviveGroup } from './aelmoor/groups';
import { battleTrack, cueFor, isTownMusic } from './aelmoor/soundtrack';
import { BossKind, CRUSH_GUARDED, EncounterState, MechanicId, absorbWithBarrier, createEncounter, drainHeal, encounterStatus, encounterTurn, interruptCharge } from './aelmoor/encounters';
import { ELEMENT_SUBSTAT, SchoolSpell, getSchool , castableSpells } from './aelmoor/spellSchools';
import { companionAssist, getCompanion } from './systems/companions';
import { wearGear } from './systems/gear';
import { SUPPLIES, SupplyId } from './systems/professions';
import { getInstance, worldTierScaling } from './systems/instances';
import { lootSourceFor, rollLootTable } from './systems/lootTables';
import { addToBag, socketableName } from './systems/sockets';
import { getItemByName } from './Item';
import { Spell } from './Spell';
import { BAR_SLOTS, SWAP_COMBO } from './aelmoor/combatPlus';
import { artMultiplier, getArtByName } from './aelmoor/combatArts';
import { EquipmentTables, legendaryFor, rollWeaponProc } from './aelmoor/gearSystem';
import { StoryState, addPage, getPage, roman, setFlag } from './aelmoor/story';
import {
    CombatSettings, EMBER_BURST, FOE_DEBUFF_CHANCE, FURY_MAX, STANCE_MODS, createCombatSettings, normalizeBattleMode, foeDebuff, furyGain, gaugeGain, gaugeSpeed,
} from './systems/combat';
import {
    abilityMod, attackRoll, combineModes, critRangeFor, deathSave, describeCheck, heroArmorClass, monsterArmorClass, monsterAttackBonus,
    proficiencyBonus, saveDc, savingThrow,
} from './systems/d20';
import { getBiome } from './systems/world';
import { EndingState } from './EndingState';
import { NIGHT_SCALE, masteryLevel } from './aelmoor/features';
import { fusionResult, getCore, rollCore } from './systems/characters';

/**
 * Options for a battle beyond the enemy type.
 */
export interface BattleOptions {
    /** A boss from the boss catalog; its stats scale the base enemy. */
    bossId?: string;
    /** A hidden world discovery whose guardian this is. */
    discoveryId?: string;
    /** Display name override. */
    name?: string;
    /** Part of a dungeon / raid / trial / tower run. */
    instance?: boolean;
    /** An instance fight started on the instance's map: the run waits for the hero to walk to the next guardian. */
    instanceMap?: boolean;
    /** Multiplies the foe's HP, strength, experience and gold (instances, bosses, guardians). */
    scale?: number;
    /**
     * Paragon content (levels past 30): HP, strength, agility, experience and gold all grow
     * by this factor, the same curve hero stats follow (`paragonGrowth`).
     */
    paragon?: number;
    /** Display name for a guardian built on another monster's art. */
    bossName?: string;
    /** Story flag set when the foe is defeated. */
    flag?: string;
    /** Codex page recovered when the foe is defeated. */
    pageId?: number;
    /** The Dusk King's first form: victory leads into his last form. */
    finalBoss?: boolean;
    /** The Dusk King's last form: victory ends the game. */
    finalForm?: boolean;
    /** After victory, travel here (instances send the hero back to the Gatehall). */
    returnTo?: { map: string; row: number; col: number };
    /** Gear rewards on victory. */
    loot?: { level: number; setBias?: number; set?: string; count?: number };
    /** Tower of Trials floor whose sentinel this is. */
    towerFloor?: number;
    /** The guardian of the open rift. */
    riftGuardian?: boolean;
    /** An arena duel against a rival (id): losing is a yield, not a death. */
    arena?: string;
    /** A spatial raid-wing encounter; enables raid boss mechanics and group scaling. */
    raid?: boolean;
    /** Fixed elite role for an authored raid mob instead of the random elite roll. */
    monsterJob?: MonsterJobId;
    /** Authored boss mechanics; omitted encounters keep their seeded mechanic selection. */
    mechanics?: MechanicId[];
    /** True only for the final raid boss, so the group receives a clear rather than a wing reset. */
    raidFinal?: boolean;
    /** Zone activity encounter currently resolved by this battle. */
    zoneEncounterId?: string;
    /** Group Finder content that is not part of the legacy chained-instance save. */
    groupContent?: boolean;
    groupContentFinal?: boolean;
    /** Replaces the base monster's stats (world bosses and rift guardians borrow only the art). */
    baseStats?: { hp: number; str: number; agility: number; xp: number; gp: number };
    /** A zone boss (id) or a biome's arch-boss (biome id). */
    zoneBoss?: string;
    archBoss?: string;
    /** Guarantees a skill core on victory (field bosses). */
    core?: boolean;
    /** Endgame content tag (keystone, raid, gauntlet, stronghold, battleground, world quest). */
    endgame?: string;
    /** A co-op battle joined from a friend (their peer id). */
    coop?: string;
}

/** Foes that holy weapons sear (undead and the shadows of the long night). */
const UNDEAD = /Skeleton|Bone|Wraith|Grave|Barrow|Lich|Crypt|Mourn|Shade|Wisp|Dead|Wight|Specter|Dusk|Night|Morrow/i;

interface AbilityChoice {
    ability: JobAbility;
    label: string;
}

const HEALING_SUPPLIES: SupplyId[] = [ 'elixir', 'bandage', 'feast' ];

/** One key of the SKILL BAR as drawn on screen. */
export interface SkillBarSlot {
    key: number;
    label: string;
    cost?: number;
    state: 'empty' | 'ready' | 'used' | 'nomp';
}

export class BattleState extends BaseState {

    private readonly enemyName: string;
    private readonly enemy: Enemy;
    private commandExecuting = false;
    private fightDelay?: Delay;
    private readonly textBubble: TextBubble;
    private readonly commandBubble: BattleCommandBubble;
    private readonly statBubble: StatBubble;
    private enemyFlashDelay?: Delay;
    private flashMillis = 0;
    private enemiesDead = false;
    private enemyAttackDelay?: Delay;
    private shake = false;
    private enemyAttackShakeDelay?: Delay;
    private shakeXOffs = 0;
    private shakeMillisCount = 0;
    private dead = false;

    private readonly rng: Rng = defaultRng;
    /** Boss mechanics (phases, enrage, crushing blows, barriers...), for boss fights. */
    private readonly encounter?: EncounterState;
    /** Damage multiplier and crushing-blow flag for the attack in progress. */
    private pendingMult = 1;
    private pendingCrush = false;
    /** Party or group members fighting alongside the hero. */
    private readonly groupMembers: GroupMember[] = [];
    private readonly options: BattleOptions;
    private readonly boss?: BossDef;
    private readonly monsterJob?: MonsterJob;
    private readonly heroEffects = new EffectSet();
    private readonly enemyEffects = new EffectSet();
    private readonly usedAbilities = new Set<string>();
    private pendingEnemyResult?: EnemyAiResult;
    private relentlessUsed = false;
    /** A low-health legendary power fires once a battle. */
    private lowHealthFired = false;
    private skillBubble?: ChoiceBubble<AbilityChoice>;
    private spellBubble?: ChoiceBubble<Spell | SchoolSpell>;
    /** Picks between the classic spells and each attuned school. */
    private spellGroupBubble?: ChoiceBubble<string>;
    private nextInstanceFight?: { enemy: string; bossId?: string; scale?: number };
    private nextFight?: { enemy: string; options: BattleOptions };
    private deathSaveUsed = false;
    /** Real-time gauges (0-100) and the Fury gauge. */
    private heroGauge = 0;
    private enemyGauge = 0;
    private fury = 0;
    private endGame = false;
    private readonly night: boolean;
    /** Skill-rank power and the weapon-swap combo for the action under way. */
    private skillBoost = 1;
    private swapCombo = 1;
    /** Class mechanic charges this fight. */
    private charges = 0;
    /** Floating damage numbers. */
    private floaters: { text: string; color: string; age: number; foe: boolean; dx: number }[] = [];
    private lastFoeHp?: number;
    private lastHeroHp?: number;
    /** Retained for compatibility; turn-based encounters do not construct the action arena. */
    private readonly action?: ActionBattle;
    private actionRegenRemainder = 0;
    private actionEnemyRegenRemainder = 0;
    private groupActionTimer = 0;

    constructor(game: DwGame, enemyName: string, options: BattleOptions = {}) {
        super(game);
        this.enemyName = enemyName;
        this.options = options;
        this.enemy = new Enemy(game, game.getEnemy(this.enemyName)).prepare();
        this.textBubble = new TextBubble(game);
        this.statBubble = new StatBubble(game);
        this.commandBubble = new BattleCommandBubble(game);
        this.applyFfLayout();

        const bossId = options.bossId ?? FIXED_BOSS_BY_ENEMY[enemyName];
        this.boss = bossId ? getBoss(bossId) : undefined;
        if (this.boss && !this.boss.fixed) {
            const e = this.enemy;
            e.name = options.name ?? this.boss.name;
            e.hp = e.maxHp = Math.max(1, Math.round(e.maxHp * this.boss.hpMult));
            e.str = Math.round(e.str * this.boss.strMult);
            e.xp = Math.round(e.xp * this.boss.hpMult);
            e.gp = Math.round(e.gp * this.boss.hpMult);
        } else if (options.name) {
            this.enemy.name = options.name;
        }

        const forcedJob = options.monsterJob ? MONSTER_JOBS.find((job) => job.id === options.monsterJob) : undefined;
        if (options.monsterJob && !forcedJob) {
            throw new Error(`Unknown monster role: ${options.monsterJob}`);
        }
        this.monsterJob = forcedJob ?? rollMonsterJob(this.rng, !!this.boss);
        if (this.monsterJob) {
            const e = this.enemy;
            e.hp = e.maxHp = Math.max(1, Math.round(e.maxHp * this.monsterJob.hpMult));
            e.str = Math.round(e.str * this.monsterJob.strMult);
        }

        // World tier scaling
        const ext = game.ext;
        if (ext.save.worldTier > 1) {
            const tier = worldTierScaling(ext.save.worldTier);
            this.enemy.hp = this.enemy.maxHp = Math.max(1, Math.round(this.enemy.maxHp * tier.hpMult));
            this.enemy.str = Math.round(this.enemy.str * tier.strMult);
        }

        if (options.baseStats) {
            const e = this.enemy;
            const b = options.baseStats;
            e.hp = e.maxHp = b.hp;
            e.str = b.str;
            e.agility = b.agility;
            e.xp = b.xp;
            e.gp = b.gp;
        }

        // Paragon content: the foe grows exactly as a hero of that level does
        if (options.paragon && options.paragon > 1) {
            const e = this.enemy;
            const p = options.paragon;
            e.hp = e.maxHp = Math.max(1, Math.round(e.maxHp * p));
            e.str = Math.round(e.str * p);
            e.agility = Math.round(e.agility * p);
            e.xp = Math.round(e.xp * p);
            e.gp = Math.round(e.gp * p);
        }

        // Instance / tower / guardian scaling
        if (options.scale && options.scale !== 1) {
            const e = this.enemy;
            e.hp = e.maxHp = Math.max(1, Math.round(e.maxHp * options.scale));
            e.str = Math.round(e.str * Math.sqrt(options.scale) * 1.1);
            e.agility = Math.round(e.agility * Math.min(2, Math.sqrt(options.scale)));
            e.xp = Math.round(e.xp * options.scale * 1.2);
            e.gp = Math.round(e.gp * options.scale);
        }
        // Difficulty (world tier): every foe outside duels grows
        const difficulty = !options.arena && typeof game.combatPlus === 'object' ? game.combatPlus.tier().scale : 1;
        if (difficulty > 1) {
            const e = this.enemy;
            e.hp = e.maxHp = Math.max(1, Math.round(e.maxHp * difficulty));
            e.str = Math.round(e.str * Math.sqrt(difficulty));
            e.xp = Math.round(e.xp * Math.sqrt(difficulty));
            e.gp = Math.round(e.gp * Math.sqrt(difficulty));
        }
        if (options.bossName) {
            this.enemy.name = options.bossName;
        }
        // Night: fiercer monsters, richer rewards (overworld only)
        this.night = typeof game.isNight === 'function' && game.isNight() && game.getMap().name === 'overworld' && !options.finalForm;
        if (this.night) {
            const e = this.enemy;
            e.hp = e.maxHp = Math.max(1, Math.round(e.maxHp * NIGHT_SCALE.hp));
            e.str = Math.round(e.str * NIGHT_SCALE.str);
            e.xp = Math.round(e.xp * NIGHT_SCALE.rewards);
            e.gp = Math.round(e.gp * NIGHT_SCALE.rewards);
        }

        // Party and group content: allies fight beside the hero, so foes are tougher
        this.groupMembers = !options.arena && typeof game.groups?.battleMembers === 'function' ? game.groups.battleMembers(!!options.instance || !!options.raid || !!options.groupContent) : [];
        if (this.groupMembers.length) {
            const e = this.enemy;
            e.hp = e.maxHp = Math.max(1, Math.round(e.maxHp * groupHpScale(this.groupMembers.length, this.isBossFight())));
        }

        // Bosses fight with mechanics
        if (this.isBossFight() || options.zoneBoss || options.archBoss || options.riftGuardian) {
            const o = options;
            const kind: BossKind = o.finalBoss || o.finalForm ? 'final' : o.archBoss ? 'arch' :
                o.raid || o.instance && o.bossId && game.ext.save.activeRun?.instanceId.startsWith('raid') ? 'raid' : o.zoneBoss ? 'zone' : 'boss';
            this.encounter = createEncounter(this.enemy.name, kind, o.mechanics);
        }

        // Supplies used before battle, and racial starts
        for (const buff of ext.save.pendingBuffs) {
            this.heroEffects.apply(buff, 5, { pool: buff === 'barrier' ? 20 : undefined });
        }
        ext.save.pendingBuffs = [];
        if (ext.save.race === 'lunari') {
            this.heroEffects.apply('trueveil', 2);
        }

        // Turn-based command combat is the default. Legacy action and gauge saves migrate here.
        if (this.settings().mode === 'action') {
            this.action = this.createActionBattle();
        }
    }

    /** The real-time arena, wired to this battle's damage rules, rewards and death. */
    private createActionBattle(): ActionBattle {
        const game = this.game;
        const arts = typeof game.gearProgress === 'object' ? game.gearProgress.state.arts : [];
        return new ActionBattle({
            game, rng: this.rng, enemyName: this.enemyName, agility: this.enemy.agility,
            boss: !this.options.arena && this.isBossFight(), elite: !this.options.arena && !!this.monsterJob, solo: !!this.options.arena,
            bossMechanics: this.encounter?.mechanics,
            applySkillSelf: (skill) => {
                if (skill.selfEffect) this.heroEffects.apply(skill.selfEffect.id, skill.selfEffect.turns, { pool: skill.selfEffect.pool });
            },
            applySkillEnemy: (skill) => {
                const effect = skill.enemyEffect;
                if (!effect || !EFFECTS[effect.id] || this.enemy.isDead()) return;
                const resisted = !!this.boss && this.rng() < 0.4 && !!EFFECTS[effect.id]?.loseTurn;
                if (!resisted) this.enemyEffects.apply(effect.id, effect.turns, { stacks: effect.stacks, bonus: Math.floor(game.hero.level / 3) });
            },
            partyAssist: (seconds) => this.actionPartyAssist(seconds),
            groupStatus: () => this.groupMembers.length ? groupHealthLine(this.groupMembers) : '',
            leaderMaxHp: () => this.enemy.maxHp,
            leaderHp: () => this.enemy.hp,
            healLeader: (amount) => {
                const before = this.enemy.hp;
                this.enemy.hp = Math.min(this.enemy.maxHp, this.enemy.hp + amount);
                return this.enemy.hp - before;
            },
            foeImage: (hit) => this.enemy.getImage(hit),
            backdrop: () => this.getBackdrop(),
            strikeLeader: (mult) => {
                const r = this.strikeEnemy(mult);
                return { damage: r.damage, dead: r.dead || this.enemy.isDead() };
            },
            addDamage: (mult) => {
                const hero = game.hero;
                const base = hero.computePhysicalAttackDamage(this.enemy) * mult;
                const hit = heroHit(this.rng, base, this.heroMods(), 0, this.monsterJob?.armour ?? 0, false, hero.computePhysicalAttackDamage(this.enemy) * mult, this.hitContext());
                const damage = Math.max(1, Math.round(hit.damage));
                this.addFury(damage, 0);
                return { damage, crit: hit.crit };
            },
            foeStrikes: (leader, multiplier = 1, guarded = false) => {
                const hero = game.hero;
                const result = this.enemy.ai(hero, this.enemy);
                const raw = Math.max(1, Math.round(result.damage * (leader ? multiplier : 0.55)));
                if (this.groupMembers.length) {
                    const heroRole = getJob(game.ext.save.job).role;
                    if (this.rng() > heroAggroShare(heroRole, this.groupMembers)) {
                        const groupStrike = foeStrikesGroup(this.groupMembers, raw, this.isBossFight(), this.rng);
                        const groupDamage = Object.values(groupStrike.hurt).reduce((sum, amount) => sum + amount, 0);
                        return { damage: groupDamage, dodged: false };
                    }
                }
                const guardedRaw = Math.max(1, Math.round(raw * (guarded ? 0.35 : 1)));
                const incoming = incomingHit(this.rng, guardedRaw, this.heroMods(), this.heroEffects.getTakenPct(), result.type === 'physical', {
                    element: result.type === 'physical' ? 'physical' : elementFromName(`${this.enemy.name} ${result.type}`),
                    elite: this.isBossFight() || this.isEliteFight(),
                    heroHealth: hero.hp / Math.max(1, hero.maxHp),
                });
                if (incoming.dodged) {
                    return { damage: 0, dodged: true };
                }
                const damage = this.heroEffects.absorbDamage(incoming.damage);
                hero.takeDamage(damage);
                const debuff = foeDebuff(this.enemy.name);
                if (damage > 0 && debuff && this.rng() < (this.isBossFight() ? 0.3 : FOE_DEBUFF_CHANCE)) this.heroEffects.apply(debuff, 2);
                this.addFury(0, damage);
                return { damage, dodged: false };
            },
            healHero: (pct) => {
                const hero = game.hero, healPct = Math.max(0, 1 + (this.heroMods().heal ?? 0) / 100);
                const n = Math.min(hero.maxHp - hero.hp, Math.round(hero.maxHp * pct * healPct));
                hero.incHp(n);
                return n;
            },
            drinkPotion: () => {
                const hero = game.hero, bag = game.party.getInventory();
                for (const [ name, pct ] of POTIONS) {
                    if (bag.remove(name)) {
                        const n = Math.min(hero.maxHp - hero.hp, Math.round(hero.maxHp * pct));
                        hero.incHp(n);
                        return n;
                    }
                }
                return undefined;
            },
            victory: () => {
                if (this.options.arena) {
                    const lines = this.game.trading?.arenaResult(true, this.options.arena) ?? [ 'Duel won.' ];
                    this.textBubble.addToConversation({ text: [ 'Thou hast won the duel!', ...lines ].join('\\n') }, true);
                    this.game.multiplayer?.onArenaEnd?.(this.options.arena, true);
                    this.enemiesDead = true;
                } else {
                    this.textBubble.addToConversation({ text: `The ${this.enemy.name} and its pack are beaten!` }, true);
                    this.defeatedEnemy();
                }
            },
            death: () => {
                if (this.options.arena) {
                    game.hero.hp = 1;
                    const lines = this.game.trading?.arenaResult(false, this.options.arena) ?? [ 'Thou yieldest the duel.' ];
                    this.textBubble.addToConversation({ text: lines.join('\\n') }, true);
                    this.game.multiplayer?.onArenaEnd?.(this.options.arena, false);
                    this.enemiesDead = true;
                } else {
                    this.textBubble.addToConversation({ text: 'Thou art dead.' }, true);
                    this.dead = true;
                }
            },
        }, skillsFromArts(arts));
    }

    private backToRoaming() {
        if ((this.options.instance || this.options.raid || this.options.groupContent) && !this.enemiesDead) {
            if (this.options.instance) {
                this.game.ext.abandonRun(); // Fled from a chained instance run
            }
            this.game.groups?.runFailed(false);
        }
        if (!this.options.instance && this.groupMembers.length) {
            reviveGroup(this.groupMembers);
        }
        this.game.audio.fadeOutMusic(this.game.musicForHere());
        this.game.setState(new RoamingState(this.game));
        const back = this.enemiesDead ? this.options.returnTo : undefined;
        if (back) {
            this.game.loadMap(back.map, back.row, back.col);
        }
    }

    /** Hero modifiers: passive bonuses plus active combat effects. */
    private heroMods(): StatMods {
        return capMods(addMods(this.game.getExtMods(), this.heroEffects.getMods(), STANCE_MODS[this.settings().stance]), true);
    }

    /** Battle mode, speed, auto-battle and stance (CHARACTER > COMBAT SETTINGS). */
    private settings(): CombatSettings {
        const saved = (this.game.story as Partial<StoryState> | undefined)?.combat ?? createCombatSettings();
        const normalized = { ...saved, mode: normalizeBattleMode(saved.mode) };
        // Persist migration so older saves use the current turn-based battle flow.
        if (this.game.story.combat) {
            this.game.story.combat.mode = normalized.mode;
        }
        return normalized;
    }

    private realTime(): boolean {
        return this.settings().mode === 'realtime';
    }

    private addFury(dealt: number, taken: number) {
        const before = this.fury;
        const gen = 1 + (this.heroMods().resourceGen ?? 0) / 100;
        this.fury = Math.min(FURY_MAX, this.fury + Math.round(furyGain(dealt, this.enemy.maxHp, taken, this.game.hero.maxHp) * Math.max(0, gen)));
        if (before < FURY_MAX && this.fury >= FURY_MAX) {
            this.textBubble.addToConversation({ text: 'Thy fury is full! EMBER BURST is ready (SKILL).', sound: 'buff' }, true);
        }
    }

    // ------------------------------------------------------------------------- D20 mode

    /** Whether this battle uses the D20 rules (an option in CHARACTER). */
    private d20Mode(): boolean {
        return (this.game.story as Partial<StoryState> | undefined)?.rules === 'd20';
    }

    private abilityScores(): Record<string, number> {
        return typeof this.game.ext?.attributes === 'function' ? this.game.ext.attributes() : {};
    }

    private isBossFight(): boolean {
        const bossFlag = this.options.flag && !this.options.flag.startsWith('zoneTrash:');
        return !!this.boss || !!this.options.bossName || !!bossFlag;
    }

    /** Mana cost after COOLDOWN RED (cdr), never below 1 for a spell that costs mana. */
    private mpCost(cost: number): number {
        if (cost <= 0) {
            return cost;
        }
        return Math.max(1, Math.round(cost * (1 - Math.min(40, this.heroMods().cdr ?? 0) / 100)));
    }

    /** Elites: monsters with a job, and paragon-scaled foes. */
    private isEliteFight(): boolean {
        return !!this.monsterJob || (this.options.paragon ?? 0) > 1;
    }

    /** What the hit math needs to know about this moment (conditional damage). */
    private hitContext(): HitContext {
        const hero = this.game.hero;
        const weapon = `${(hero.weapon as { weaponClass?: string } | undefined)?.weaponClass ?? ''} ${hero.weapon?.name ?? ''}`;
        return {
            vulnerable: this.enemyEffects.has('vulnerable'),
            controlled: typeof this.enemyEffects.isControlled === 'function' && this.enemyEffects.isControlled(),
            enemyHealth: this.enemy.hp / Math.max(1, this.enemy.maxHp),
            heroHealth: hero.hp / Math.max(1, hero.maxHp),
            boss: this.isBossFight(),
            elite: this.isEliteFight(),
            ranged: /bow|gun|crossbow|staff|wand|sling|musket/i.test(weapon),
        };
    }

    /** Fires the legendary gear powers for a trigger. Returns the lines to show. */
    private firePowers(trigger: PowerTrigger, hitDamage = 0): string[] {
        const gm = this.game.gearMastery as Partial<typeof this.game.gearMastery> | undefined;
        if (typeof gm?.fire !== 'function') {
            return [];
        }
        if (trigger === 'lowHealth') {
            const hero = this.game.hero;
            if (this.lowHealthFired || hero.isDead() || hero.hp > hero.maxHp * 0.35) {
                return [];
            }
            const fired = gm.fire('lowHealth', this.rng);
            if (fired.length) {
                this.lowHealthFired = true;
            }
            return fired.flatMap((f) => this.applyPower(f, 0));
        }
        return gm.fire(trigger, this.rng).flatMap((f) => this.applyPower(f, trigger === 'battleStart' ? this.enemy.maxHp : hitDamage));
    }

    private applyPower(fired: FiredPower, base: number): string[] {
        const { power, action } = fired;
        const hero = this.game.hero;
        const lines = [ `${power.name}!` ];
        if (action.enemyEffect && !this.enemy.isDead()) {
            const e = action.enemyEffect;
            const turns = this.enemyEffects.applyCc(e.id, e.turns, this.isBossFight() ? 30 : 0, this.rng);
            lines.push(turns > 0 ? `The ${this.enemy.name} is ${EFFECTS[e.id]?.name.toLowerCase() ?? e.id}!` : `The ${this.enemy.name} resists.`);
        }
        if (action.selfEffect) {
            this.heroEffects.apply(action.selfEffect.id, action.selfEffect.turns);
            lines.push(`Thou art ${EFFECTS[action.selfEffect.id]?.name.toLowerCase() ?? action.selfEffect.id}.`);
        }
        if (action.extraDamagePct && base > 0 && !this.enemy.isDead()) {
            const extra = Math.max(1, Math.round(base * action.extraDamagePct / 100));
            this.damageEnemy(extra);
            lines.push(`${extra} more damage.`);
        }
        if (action.healPct && !hero.isDead()) {
            const amount = Math.max(1, Math.round(hero.maxHp * action.healPct / 100));
            hero.incHp(amount);
            lines.push(`Thou regainest ${amount} HP.`);
        }
        if (action.barrierPct) {
            const pool = Math.max(1, Math.round(hero.maxHp * action.barrierPct / 100));
            this.heroEffects.apply('barrier', 3, { pool });
            lines.push(`A barrier of ${pool} shields thee.`);
        }
        return lines;
    }

    /** Hero attack: d20 + proficiency + STR (or DEX for light weapons), advantage against helpless foes. */
    private heroAttackRoll(mods: StatMods) {
        const hero = this.game.hero;
        const scores = this.abilityScores();
        const finesse = /dagger|bow|rapier|katana|whip|claw|fist|crossbow/i.test((hero.weapon as { class?: string } | undefined)?.class ?? hero.weapon?.name ?? '');
        const mod = Math.max(abilityMod(scores.STR ?? 10), finesse ? abilityMod(scores.DEX ?? 10) : -99);
        const bonus = proficiencyBonus(hero.level) + mod;
        const ac = monsterArmorClass(this.enemy.agility, hero.agility, hero.level, this.isBossFight());
        const helpless = this.enemyEffects.has('asleep') || this.enemyEffects.has('stunned');
        const mode = combineModes(helpless || this.heroEffects.has('foresight'), this.heroEffects.has('blind'));
        return attackRoll(this.rng, bonus, ac, mode, critRangeFor(mods.crit ?? 0));
    }

    /** Hero AC from DEX, body armour class, shield and dodge. */
    private heroArmorClassNow(mods: StatMods): number {
        const hero = this.game.hero;
        const scores = this.abilityScores();
        return heroArmorClass(abilityMod(scores.DEX ?? 10), this.game.bodyArmorClass(), !!hero.shield, mods.dodge ?? 0);
    }

    fight() {
        this.commandExecuting = true;
        this.fightDelay = new Delay({ millis: [ 300 ], callback: this.fightCallback.bind(this) });
        this.textBubble.addToConversation({ text: 'You attack!', sound: 'attack' }, true);
    }

    private fightCallback() {
        this.game.audio.playSound('hit');
        delete this.fightDelay;
        this.enemyFlashDelay = new Delay({ millis: 400, callback: this.enemyFlashCallback.bind(this) });
        this.flashMillis = 0;
    }

    /**
     * Resolves a hero strike against the enemy.
     */
    private strikeEnemy(multiplier: number): { damage: number; dead: boolean; lines: string[] } {
        const hero = this.game.hero;
        const lines: string[] = [];
        // D20 mode: an attack roll against the foe's AC decides hit, miss and critical
        let d20Crit = false;
        let mods = this.heroMods();
        if (this.d20Mode()) {
            const atk = this.heroAttackRoll(mods);
            if (!atk.success) {
                return { damage: 0, dead: false, lines: [ `Attack ${describeCheck(atk)}: ${atk.fumble ? 'a fumble!' : 'a miss!'}` ] };
            }
            d20Crit = atk.critical;
            lines.push(`Attack ${describeCheck(atk)}: ${atk.critical ? 'CRITICAL HIT!' : 'a hit.'}`);
            mods = { ...mods, crit: 0 };
        }
        multiplier *= this.swapCombo;
        this.swapCombo = 1;
        const base = hero.computePhysicalAttackDamage(this.enemy) * multiplier;
        const second = hero.computePhysicalAttackDamage(this.enemy) * multiplier;
        const hit = heroHit(this.rng, base, mods, this.enemyEffects.getTakenPct(),
            this.monsterJob?.armour ?? 0, d20Crit || this.enemyEffects.attacksAutoCrit(), second, this.hitContext());
        if (hit.crit) {
            lines.push('Excellent move!');
        }
        if (hit.overpower) {
            lines.push('Overpower!');
        }
        if (hit.extraHit) {
            lines.push('Thou strikest twice!');
        }
        if (this.action?.bossState) {
            const barrier = this.action.absorbBossBarrier(hit.damage);
            if (barrier.absorbed > 0) {
                lines.push(`The boss barrier absorbs ${barrier.absorbed} damage${barrier.broke ? ' and shatters' : ''}!`);
                hit.damage = barrier.damage;
            }
        }
        this.enemyEffects.absorbDamage(hit.damage); // wakes sleeping foes
        this.addFury(hit.damage, 0);
        let dead = this.damageEnemy(hit.damage);
        const weaponDef = hero.weapon;
        const proc = weaponDef && !dead ? rollWeaponProc(this.rng, weaponDef.effect, weaponDef.effectChance, hit.damage, this.enemy.maxHp,
            UNDEAD.test(this.enemyName) || UNDEAD.test(this.enemy.name)) : undefined;
        if (proc) {
            lines.push(`${proc.text} ${proc.extraDamage} more damage.`);
            dead = this.damageEnemy(proc.extraDamage);
            if (proc.freeze && !dead) {
                this.enemyEffects.apply('stunned', 1);
            }
            hit.damage += proc.extraDamage;
        }
        if (hit.healed > 0) {
            hero.incHp(hit.healed);
            lines.push(`Thou drainest ${hit.healed} HP.`);
        }
        if (!dead && hit.lucky && hit.damage > 0) {
            this.enemyEffects.apply('vulnerable', 2);
            lines.push(`Lucky hit! The ${this.enemy.name} is vulnerable.`);
        }
        if (!dead && hit.damage > 0) {
            lines.push(...this.firePowers('hit', hit.damage));
            if (hit.crit) {
                lines.push(...this.firePowers('crit', hit.damage));
            }
            dead = this.enemy.isDead();
        }
        if (dead) {
            const onKill = Math.round(mods.hpOnKill ?? 0);
            if (onKill > 0 && hero.hp < hero.maxHp) {
                hero.incHp(onKill);
                lines.push(`Thou regainest ${onKill} HP.`);
            }
            lines.push(...this.firePowers('kill', hit.damage));
        }
        const weapon = this.game.ext.save.enhancements.weapon;
        if (weapon && wearGear(weapon, this.rng, 0.04)) {
            lines.push('Thy weapon has broken! Repair it in town.');
        }
        return { damage: hit.damage, dead, lines };
    }

    private enemyFlashCallback() {

        delete this.enemyFlashDelay;

        const { damage, dead, lines } = this.strikeEnemy(1);
        lines.forEach((text) => {
            this.textBubble.addToConversation({ text }, true);
        });

        const text = `Direct hit! Thy enemy's hit points have been reduced by ${damage}.`;
        this.textBubble.addToConversation({ text: text }, true);

        if (dead) {
            this.defeatedEnemy();
        } else {
            this.afterHeroAction();
        }
    }

    /**
     * The companion acts, then the enemy takes its turn.
     */
    private afterHeroAction() {
        this.skillBoost = 1;
        if (typeof this.game.gearProgress === 'object') {
            this.game.gearProgress.tickCooldowns();
        }
        if (this.classMechanic()) {
            this.defeatedEnemy();
            return;
        }
        if (this.companionTurn() || this.groupTurn()) {
            this.defeatedEnemy();
            return;
        }
        if (this.realTime()) {
            // the foe acts on its own gauge
            this.commandExecuting = false;
            return;
        }
        this.enemyAttack();
    }

    /** The class mechanic builds a charge; at full it fires. Returns whether the enemy died. */
    private classMechanic(): boolean {
        const cp = this.game.combatPlus;
        if (typeof cp !== 'object' || this.enemy.isDead()) {
            return false;
        }
        const m = cp.mechanic();
        this.charges++;
        if (this.charges < m.max) {
            return false;
        }
        this.charges = 0;
        const hero = this.game.hero;
        this.textBubble.addToConversation({ text: `${m.name}!` }, true);
        if (m.burst.self) {
            const id = m.burst.self;
            this.heroEffects.apply(id === 'fortify' ? 'barrier' : id, 3, { pool: id === 'fortify' ? Math.round(hero.maxHp * 0.15) : undefined });
        }
        if (m.burst.healPct) {
            const amount = Math.max(1, Math.round(hero.maxHp * m.burst.healPct / 100));
            hero.incHp(amount);
            this.textBubble.addToConversation({ text: `Thou recoverest ${amount} HP.` }, true);
        }
        if (m.burst.damage) {
            const { damage, dead } = this.strikeEnemy(m.burst.damage);
            this.textBubble.addToConversation({ text: `The ${this.enemy.name} takes ${damage} damage.` }, true);
            return dead;
        }
        return false;
    }

    /** A skill begins: its rank sets its power, and the use counts toward the next rank. */
    private beginSkill(kind: 'ability' | 'school' | 'classic', ref: string, name: string) {
        const cp = this.game.combatPlus;
        if (typeof cp !== 'object') {
            return;
        }
        this.skillBoost = cp.skillPower(kind, ref);
        const up = cp.useSkill(kind, ref, name);
        if (up) {
            this.textBubble.addToConversation({ text: up }, true);
        }
    }

    /** Keys 1-8 cast what is on the skill bar; Q swaps weapons. Returns whether a key was used. */
    private hotkeys(): boolean {
        const cp = this.game.combatPlus;
        if (typeof cp !== 'object' || this.realTime() && this.heroGauge < 100) {
            return false;
        }
        const im = this.game.inputManager;
        if (im.isKeyDown(Keys.KEY_Q, true)) {
            const line = cp.swapWeapons();
            this.textBubble.addToConversation({ text: line ? `${line} Thy next blow is empowered!` : 'Set a swap weapon in COMBAT & PROGRESS.' }, true);
            if (line) {
                this.swapCombo = SWAP_COMBO;
            }
            return true;
        }
        if (im.isKeyDown(Keys.KEY_E, true) && typeof this.game.worldItems === 'object') {
            this.useWorldPower();
            return true;
        }
        if (im.isKeyDown(Keys.KEY_F, true) && typeof this.game.endgame === 'object') {
            this.textBubble.addToConversation({ text: this.game.endgame.cycleForm() ?? 'Thou knowest no shapeshift forms.' }, true);
            return true;
        }
        for (let i = 0; i < 8; i++) {
            if (im.isKeyDown(Keys.KEY_1 + i, true)) {
                this.useBarSlot(i);
                return true;
            }
        }
        return false;
    }

    /** E: the attuned world item's world-class power (once per battle). */
    private useWorldPower() {
        const wp = this.game.worldItems.activePower();
        if (!wp) {
            this.textBubble.addToConversation({ text: 'No world power is ready (set one in WORLD ITEMS; once per battle).' }, true);
            return;
        }
        const { item, power } = wp;
        const hero = this.game.hero;
        this.commandExecuting = true;
        const lines = [ `${hero.name} invokes the ${item.name}: ${power.name}!` ];
        let dead = false;
        if (power.kind === 'strike') {
            const { damage, dead: d } = this.strikeEnemy(power.amount);
            dead = d;
            lines.push(`The ${this.enemy.name} takes ${damage} damage.`);
        } else if (power.kind === 'barrier') {
            this.heroEffects.apply('barrier', 5, { pool: Math.round(hero.maxHp * power.amount / 100) });
            lines.push('A world-class aegis surrounds thee.');
        } else if (power.kind === 'stun') {
            this.enemyEffects.apply('stunned', power.amount);
            lines.push(`The ${this.enemy.name} is bound by the world itself.`);
        } else if (power.kind === 'erase') {
            const boss = !!this.boss || this.isBossFight();
            const damage = boss ? Math.max(1, Math.round(this.enemy.maxHp * power.amount / 100)) : this.enemy.hp;
            dead = this.damageEnemy(Math.min(damage, this.enemy.hp));
            lines.push(boss ? `The ${this.enemy.name} loses ${power.amount}% of its being (${damage}).` : `The ${this.enemy.name} is erased from the world!`);
        } else if (power.kind === 'renew') {
            hero.hp = hero.maxHp;
            hero.mp = hero.maxMp;
            this.heroEffects.list().filter((x) => EFFECTS[x.id]?.kind !== 'buff').forEach((x) => {
                this.heroEffects.remove(x.id);
            });
            lines.push('Thou art made whole.');
        }
        const spent = this.game.worldItems.spendPower(item);
        if (spent) {
            lines.push(spent);
        }
        this.textBubble.addToConversation({ text: lines.join('\n'), sound: 'castSpell' }, true);
        if (dead) {
            this.defeatedEnemy();
            return;
        }
        this.afterHeroAction();
    }

    /** What each SKILL BAR key holds and whether it can be used now, for the on-screen bar. */
    barSlotStates(): SkillBarSlot[] {
        const bar = typeof this.game.combatPlus === 'object' ? this.game.combatPlus.state.bar : [];
        const hero = this.game.hero;
        return Array.from({ length: BAR_SLOTS }, (u, i): SkillBarSlot => {
            const slot = bar[i];
            if (!slot) {
                return { key: i + 1, label: '', state: 'empty' };
            }
            if (slot.kind === 'ability') {
                const ready = this.abilityChoices().some((c) => c.ability.name === slot.ref);
                return { key: i + 1, label: slot.ref, state: ready ? 'ready' : 'used' };
            }
            const school = slot.kind === 'school' ? castableSpells(this.game.spellSchools.book).find((x) => x.id === slot.ref) : undefined;
            const classic = slot.kind === 'school' ? undefined : hero.spells.find((x) => x.name === slot.ref);
            const sp = school ?? classic;
            if (!sp) {
                return { key: i + 1, label: slot.ref, state: 'used' };
            }
            const cost = this.mpCost(sp.cost);
            return { key: i + 1, label: sp.name, cost, state: hero.mp >= cost ? 'ready' : 'nomp' };
        });
    }

    /** The hero's active effects with turns left (for the HUD). */
    heroEffectList(): readonly { id: string; turns: number; stacks?: number }[] {
        return this.heroEffects.list();
    }

    private useBarSlot(i: number) {
        const slot = this.game.combatPlus.state.bar[i];
        const nope = (text: string) => {
            this.textBubble.addToConversation({ text }, true);
        };
        if (!slot) {
            nope(`Nothing on key ${i + 1}. Fill the SKILL BAR in COMBAT & PROGRESS.`);
        } else if (slot.kind === 'ability') {
            const choice = this.abilityChoices().find((c) => c.ability.name === slot.ref);
            if (choice) {
                this.useAbility(choice.ability);
            } else {
                nope(`${slot.ref} is not ready.`);
            }
        } else if (slot.kind === 'school') {
            const sp = castableSpells(this.game.spellSchools.book).find((x) => x.id === slot.ref);
            if (sp) {
                this.castSchoolSpell(sp);
            } else {
                nope('That spell is not known.');
            }
        } else {
            const sp = this.game.hero.spells.find((x) => x.name === slot.ref);
            if (sp) {
                this.castSpell(sp);
            } else {
                nope('That spell is not known.');
            }
        }
    }

    /** Damage friends dealt in a shared battle lands on this foe too. */
    private applyCoopDamage() {
        const social = this.game.social;
        if (typeof social !== 'object' || this.enemiesDead || this.dead || this.commandExecuting || !this.textBubble.isDone()) {
            return;
        }
        const n = social.takeCoopDamage();
        if (n <= 0) {
            return;
        }
        const dead = this.enemy.takeDamage(Math.min(n, this.enemy.hp));
        this.lastFoeHp = this.enemy.hp; // not echoed back
        this.floaters.push({ text: `${n}`, color: '#7db8ff', age: 0, foe: true, dx: 20 });
        this.textBubble.addToConversation({ text: `An ally strikes the ${this.enemy.name} for ${n}!` }, true);
        if (dead) {
            this.commandExecuting = true;
            this.defeatedEnemy();
        }
    }

    /** Spawns floating numbers and log lines for any HP change since last frame. */
    private trackDamage() {
        const hero = this.game.hero;
        const foeHp = this.enemy.hp;
        const cp = typeof this.game.combatPlus === 'object' ? this.game.combatPlus : undefined;
        if (this.lastFoeHp !== undefined && foeHp !== this.lastFoeHp) {
            const d = this.lastFoeHp - foeHp;
            if (d > 0 && typeof this.game.social === 'object') {
                this.game.social.coopDamage(d);
            }
            const tp = d > 0 && foeHp > 0 && typeof this.game.gearProgress === 'object' ? this.game.gearProgress.tierPower() : undefined;
            if (tp && !this.enemyEffects.has(tp.effect)) {
                this.enemyEffects.apply(tp.effect, tp.turns);
                this.floaters.push({ text: tp.name, color: '#ffb040', age: 0, foe: true, dx: -20 });
            }
            this.floaters.push({ text: d > 0 ? `${d}` : `+${-d}`, color: d > 0 ? '#ffffff' : '#7dff7d', age: 0, foe: true, dx: (this.rng() - 0.5) * 30 });
            cp?.log(d > 0 ? `${hero.name} hits ${this.enemy.name} for ${d}.` : `${this.enemy.name} heals ${-d}.`);
        }
        if (this.lastHeroHp !== undefined && hero.hp !== this.lastHeroHp) {
            const d = this.lastHeroHp - hero.hp;
            this.floaters.push({ text: d > 0 ? `-${d}` : `+${-d}`, color: d > 0 ? '#ff6060' : '#7dff7d', age: 0, foe: false, dx: 0 });
            const guard = d > 0 && hero.hp > 0 && typeof this.game.gearProgress === 'object' ? this.game.gearProgress.tierGuard() : undefined;
            if (guard && !this.heroEffects.has(guard)) {
                this.heroEffects.apply(guard, 2, { pool: guard === 'barrier' ? Math.round(hero.maxHp * 0.1) : undefined });
                this.floaters.push({ text: guard.toUpperCase(), color: '#9dd0ff', age: 0, foe: false, dx: 0 });
            }
            cp?.log(d > 0 ? `${this.enemy.name} hits ${hero.name} for ${d}.` : `${hero.name} heals ${-d}.`);
        }
        this.lastFoeHp = foeHp;
        this.lastHeroHp = hero.hp;
    }

    private paintFloaters(ctx: CanvasRenderingContext2D, enemyBottom: number) {
        const sc = this.game.scale;
        ctx.save();
        ctx.textAlign = 'center';
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#000';
        for (const f of this.floaters) {
            const rise = f.age / 1000 * 24 * sc;
            ctx.globalAlpha = Math.max(0, 1 - f.age / 1100);
            ctx.font = `bold ${(f.foe ? 9 : 7) * sc}px sans-serif`;
            ctx.fillStyle = f.color;
            const l = this.layout;
            const x = f.foe ? l.foeX + f.dx * sc : l.heroX + this.game.getTileSize();
            const y = f.foe ? Math.max(l.stripH + 12 * sc, enemyBottom + 4 * sc) - rise : l.groundY - this.game.getTileSize() * 2 - rise;
            ctx.strokeText(f.text, x, y);
            ctx.fillText(f.text, x, y);
        }
        ctx.globalAlpha = 1;
        const cp = this.game.combatPlus;
        if (typeof cp === 'object' && this.enemy && !this.enemiesDead) {
            const m = cp.mechanic();
            ctx.font = `bold ${5 * sc}px sans-serif`;
            ctx.textAlign = 'left';
            const label = `${m.name} ${'*'.repeat(this.charges)}${'.'.repeat(Math.max(0, m.max - this.charges))}`;
            // sit above the skill bar when it is shown
            const base = this.layout.panelY - (this.barSlotStates().some((sl) => sl.state !== 'empty') ? 14 : 3) * sc;
            ctx.fillStyle = '#ffe080';
            ctx.strokeText(label, 8 * sc, base);
            ctx.fillText(label, 8 * sc, base);
            const status = typeof this.game.endgame === 'object' ? this.game.endgame.battleStatus() : '';
            if (status) {
                ctx.fillStyle = '#9dd0ff';
                ctx.strokeText(status, 8 * sc, base - 6 * sc);
                ctx.fillText(status, 8 * sc, base - 6 * sc);
            }
        }
        ctx.restore();
    }

    /**
     * Lets the active companion assist. Returns whether the enemy died.
     */
    private companionTurn(): boolean {
        const ext = this.game.ext;
        const id = ext.save.activeCompanion;
        const state = ext.activeCompanionState();
        const def = id ? getCompanion(id) : undefined;
        if (!def || !state) {
            return false;
        }
        const hero = this.game.hero;
        const action = companionAssist(state.stance, getJob(def.job).role, hero.hp / Math.max(1, hero.maxHp));
        switch (action.type) {
            case 'attack': {
                const damage = Math.max(1, Math.round(hero.computePhysicalAttackDamage(this.enemy) * action.multiplier *
                    (1 + (ext.companionMods().dmg ?? 0) / 100)));
                this.textBubble.addToConversation({ text: `${def.name} attacks! ${damage} damage.` }, true);
                return this.damageEnemy(damage);
            }
            case 'heal': {
                const amount = Math.max(1, Math.round(hero.maxHp * action.pct / 100));
                hero.incHp(amount);
                this.textBubble.addToConversation({ text: `${def.name} heals thee for ${amount}.` }, true);
                return false;
            }
            case 'guard':
                this.heroEffects.apply('fortify', 1);
                this.textBubble.addToConversation({ text: `${def.name} guards thee.` }, true);
                return false;
            default:
                return false;
        }
    }

    /**
     * The party or group acts: damage dealers strike, healers mend. Returns whether the
     * enemy died.
     */
    private groupTurn(): boolean {
        const members = this.groupMembers;
        if (!members.some((m) => m.hp > 0) || this.enemy.isDead()) {
            return false;
        }
        const hero = this.game.hero;
        const heroHit = Math.max(1, hero.computePhysicalAttackDamage(this.enemy));
        const res = this.game.groups.round(members, heroHit, 0, this.isBossFight(), this.rng);
        const lines = [ `Thy ${members.length > 3 ? 'group' : 'party'} strikes for ${res.damage}.` ];
        if (res.heroHeal > 0) {
            const before = hero.hp;
            hero.incHp(res.heroHeal);
            lines.push(`A healer mends thee for ${hero.hp - before}.`);
        }
        lines.push(...res.lines);
        this.textBubble.addToConversation({ text: lines.join('\n'), sound: res.heroHeal > 0 ? 'heal' : 'attack' }, true);
        return this.damageEnemy(res.damage);
    }

    /** Damage to the foe from the hero's side, soaked by a boss barrier first. */
    private damageEnemy(amount: number): boolean {
        amount = Math.round(amount * this.skillBoost);
        if (this.encounter && this.encounter.barrier > 0) {
            const r = absorbWithBarrier(this.encounter, amount);
            if (r.absorbed > 0) {
                this.textBubble.addToConversation({ text: r.broke ? `The barrier shatters! (${r.absorbed} absorbed)` : `The barrier absorbs ${r.absorbed}.` }, true);
            }
            amount = r.damage;
        }
        return amount > 0 ? this.enemy.takeDamage(amount) : this.enemy.isDead();
    }

    /** The foe goes after the party instead of the hero. */
    private foeAttacksGroup() {
        const strike = this.game.groups.strikeGroup(this.groupMembers, this.enemy.str, this.isBossFight(), this.rng);
        const lines = [ `The ${this.enemy.name} attacks ${strike.target ?? 'thy group'}!`, ...strike.lines ];
        if (groupWiped(this.groupMembers)) {
            lines.push('Thy allies have fallen! Thou fightest on alone.');
        }
        lines.push(...this.endOfTurn());
        if (this.enemy.isDead()) {
            this.textBubble.addToConversation({ text: lines.join('\n') }, true);
            this.defeatedEnemy();
            return;
        }
        lines.push('Command?');
        this.textBubble.addToConversation({ text: lines.join('\n') }, true);
        this.commandExecuting = false;
    }

    private defeatedEnemy() {

        this.enemiesDead = true;
        const ext = this.game.ext;
        const result = ext.onVictory({
            hero: this.game.hero,
            party: this.game.party,
            enemyName: this.enemyName,
            baseXp: this.enemy.xp,
            baseGold: this.enemy.gp,
            bossId: this.boss?.id,
            elite: !!this.monsterJob,
            discoveryId: this.options.discoveryId,
        });
        ext.applyDerived(this.game.hero);
        const storyLines = this.applyStoryRewards();

        const text = `
Thou hast defeated the ${this.enemy.name}.
Thy experience increases by ${result.xp}.
Thy gold increases by ${result.gold}.`;

        this.textBubble.addToConversation({ text: text, music: 'victory' });
        result.lines.forEach((line) => {
            this.textBubble.addToConversation({ text: line, sound: cueFor([ line ]) });
        });
        storyLines.forEach((line) => {
            this.textBubble.addToConversation({ text: line, sound: cueFor([ line ]) });
        });

        // Open-world party: shared XP bonus
        const members = this.groupMembers;
        if (members.length && !this.options.instance && !this.options.raid && !this.options.groupContent) {
            const bonus = Math.round(result.xp * partyXpBonus(members.length));
            if (bonus > 0) {
                this.game.hero.exp += bonus;
                this.textBubble.addToConversation({ text: `Party bonus: ${bonus} experience.` });
            }
        }

        // Zone-owned dungeon/raid encounters advance through the shared BattleState runtime.
        if (this.options.zoneEncounterId) {
            const run = this.game.completeZoneEncounter(this.options.zoneEncounterId);
            if (run.completed) {
                this.textBubble.addToConversation({ text: `Zone ${run.kind.toUpperCase()} cleared! The final encounter is defeated.` });
                if (typeof this.game.community?.goal === 'function') {
                    this.game.community.goal('instances');
                }
            } else {
                const next = this.game.currentZoneEncounter();
                if (next) {
                    this.textBubble.addToConversation({ text: `The next wing is unlocked: ${next.name}. Explore the halls to find its guardian.` });
                }
            }
            this.game.refreshCurrentMap();
        }
        if (this.options.flag?.startsWith('zoneTrash:')) {
            this.game.refreshCurrentMap();
        }

        // Instance runs chain into the next fight
        if (this.options.instance && ext.save.activeRun) {
            const run = ext.advanceRun(this.game.party);
            run.lines.forEach((line) => {
                this.textBubble.addToConversation({ text: line });
            });
            if (run.rewardRarity && typeof this.game.endgame?.giveGear === 'function') {
                // a capstone's first clear, or any clear on HEROIC or harder: a piece of this grade or better
                this.textBubble.addToConversation({ text: `Clear reward: ${this.game.endgame.giveGear(run.rewardRarity)}.`, sound: 'questComplete' });
            }
            if (run.done && typeof this.game.community?.goal === 'function') {
                this.game.community.goal('instances');
            }
            if (members.length) {
                this.game.groups.afterVictory(members, run.done, this.rng).forEach((text) => {
                    this.textBubble.addToConversation({ text, sound: cueFor([ text ]) });
                });
            }
            const next = run.done ? undefined : ext.currentRunEncounter();
            if (next && this.options.instanceMap) {
                // on the map, the next guardian appears in its chamber instead of attacking at once
                this.textBubble.addToConversation({ text: `The way deeper opens: ${next.label} awaits.` });
                this.game.refreshCurrentMap();
            } else if (next) {
                this.textBubble.addToConversation({ text: `Onward: ${next.label}.` });
                this.nextInstanceFight = next;
            } else if (this.options.instanceMap) {
                this.game.refreshCurrentMap();
            }
        }
        if (members.length && !this.options.instance) {
            this.game.groups.afterVictory(members, !!this.options.raidFinal || !!this.options.groupContentFinal, this.rng);
        }
        this.commandExecuting = false;
    }

    /**
     * Rolls this victory's loot table (dungeon and raid trash, elites, bosses, world and
     * arch-bosses; see systems/lootTables.ts) and hands the drops out. Returns lines to show.
     */
    private rollVictoryLoot(eq: EquipmentTables | undefined): string[] {
        const game = this.game;
        const o = this.options;
        let mapName: string | undefined;
        try {
            mapName = game.getMap().name;
        } catch {
            mapName = undefined;
        }
        const ext = typeof game.ext === 'object' ? game.ext : undefined;
        const runId = ext?.save?.activeRun?.instanceId;
        const source = lootSourceFor(o, { mapName, bossCategory: this.boss?.category, runKind: runId ? getInstance(runId)?.kind : undefined });
        if (!source) {
            return [];
        }
        let partySize = 1;
        try {
            partySize = game.zoneInstancePartySize;
        } catch {
            partySize = 1;
        }
        const drops = rollLootTable(source, {
            rng: this.rng,
            level: o.loot?.level ?? game.hero.level,
            eq,
            magicFind: (game.getExtMods?.().mf ?? 0) / 100,
            paragon: o.paragon,
            set: o.loot?.set,
            setBias: o.loot?.setBias,
            minGear: o.loot ? o.loot.count ?? 1 : 0,
            partySize,
            // catalogue bosses already drop their gems and runes (Extended.bossRewards)
            skipSocketables: !!this.boss,
        });
        const lines: string[] = [];
        for (const drop of drops) {
            switch (drop.kind) {
                case 'gear': {
                    const line = typeof game.ui === 'object' ? game.ui.lootDrop(drop.key, drop.rarity) :
                        game.grantGear(drop.key, drop.rarity) && `Thou foundest ${drop.key}!`;
                    if (line) {
                        lines.push(line);
                    }
                    break;
                }
                case 'gold':
                    game.party.gold += drop.amount;
                    lines.push(`Thou foundest ${drop.amount} more gold.`);
                    break;
                case 'item': {
                    const item = getItemByName(drop.name);
                    if (item) {
                        game.party.addInventoryItem(item);
                        lines.push(`Thou foundest a ${item.displayName}.`);
                    }
                    break;
                }
                case 'gem':
                case 'rune':
                    if (ext?.save) {
                        addToBag(drop.kind === 'gem' ? ext.save.gems : ext.save.runes, drop.id);
                        lines.push(`Thou foundest a ${socketableName(drop.id)} ${drop.kind}.`);
                    }
                    break;
            }
        }
        return lines;
    }

    /** Pages, flags, loot and the final battle's chain. Returns lines to show. */
    private applyStoryRewards(): string[] {
        const game = this.game;
        const story = game.story;
        const lines: string[] = [];
        const o = this.options;
        if (o.flag) {
            setFlag(story, o.flag);
        }
        // weapon mastery, the monster collection and contracts
        if (story.mastery) {
            const cls = game.weaponClass();
            const before = masteryLevel(story.mastery[cls] ?? 0);
            story.mastery[cls] = (story.mastery[cls] ?? 0) + Math.max(1, Math.round(this.enemy.xp / 2));
            const after = masteryLevel(story.mastery[cls]);
            if (after > before) {
                lines.push(`${cls} mastery rises to ${after}!`);
            }
            const firstKill = !story.kills[this.enemyName];
            story.kills[this.enemyName] = (story.kills[this.enemyName] ?? 0) + 1;
            if (firstKill) {
                lines.push(`New monster recorded in thy collection (${Object.keys(story.kills).length}).`);
            }
            lines.push(...game.advanceContracts({ kind: 'slay', target: game.currentRegion() }));
            const guardian = !!o.flag && /^(boss|inst|site|tower|fieldboss):/.test(o.flag) && !/:c\d$/.test(o.flag);
            if (guardian) {
                lines.push(...game.advanceContracts({ kind: 'guardian' }));
            }
            // skill cores: tyrants, field bosses and instance guardians
            const coreChance = o.pageId || o.core ? 1 : guardian ? 0.5 : 0;
            if (coreChance && this.rng() < coreChance) {
                const level = o.loot?.level ?? this.game.hero.level;
                const core = rollCore(this.rng, toBossScale(level));
                game.ext.save.cores.push(core.id);
                lines.push(`Thou hast obtained a skill core: ${core.name}!`);
                const fused = fusionResult(core.id);
                if (fused && game.ext.save.cores.filter((c) => c === core.id).length >= 3) {
                    lines.push(`Three ${core.name} cores can fuse into ${getCore(fused.id)?.name ?? fused.name}. (CODEX)`);
                }
            }
        }
        if (o.towerFloor) {
            story.towerFloor = Math.max(story.towerFloor, o.towerFloor);
            lines.push(`The lantern on floor ${o.towerFloor} is lit. The tower guide can send thee here.`);
        }
        let eq: EquipmentTables | undefined;
        try {
            eq = game.getEquipment();
        } catch {
            eq = undefined;
        }
        if (o.pageId) {
            const page = getPage(o.pageId);
            if (addPage(story, o.pageId) && page) {
                lines.push(`Thou hast recovered Codex Page ${roman(page.number)}: ${page.title}!`);
                lines.push(`Pages of the Ember Codex: ${story.pages.length} of 12.`);
                const legendary = eq ? legendaryFor(eq, this.enemyName) : undefined;
                const name = legendary ? game.grantGear(legendary) : undefined;
                if (name) {
                    lines.push(`From the tyrant's hoard: ${name}! (See EQUIP.)`);
                }
                if (story.pages.length === 11) {
                    lines.push('Far to the east, the wall of night across the Dusk Bridge shudders and breaks.');
                }
            }
        }
        lines.push(...this.rollVictoryLoot(eq));
        if (typeof game.quests?.onVictory === 'function' && typeof game.questLocation === 'function') {
            game.quests.onVictory(game.questLocation());
        }
        if (typeof game.workshop?.onVictory === 'function') {
            const extra = game.workshop.onVictory(o);
            lines.push(...extra.lines);
            if (extra.next) {
                this.nextFight = extra.next;
            }
        }
        if (typeof game.combatPlus === 'object') {
            lines.push(...game.combatPlus.onVictory());
        }
        if (typeof game.gearMastery === 'object') {
            lines.push(...game.gearMastery.onVictory(this.isBossFight(), this.rng));
        }
        if (typeof game.ui === 'object') {
            game.ui.onVictory(this.enemyName);
        }
        if (typeof game.worldItems === 'object') {
            lines.push(...game.worldItems.onVictory(o));
        }
        if (typeof game.guildOps === 'object') {
            lines.push(...game.guildOps.onVictory(o, this.isBossFight()));
        }
        if (typeof game.social === 'object') {
            const so = game.social.onVictory(o);
            lines.push(...so.lines);
            if (so.next && !this.nextFight) {
                this.nextFight = so.next;
            }
        }
        if (typeof game.endgame === 'object' && !this.nextFight) {
            const eg = game.endgame.onVictory(o, this.enemyName, this.isBossFight());
            lines.push(...eg.lines);
            if (eg.next) {
                this.nextFight = eg.next;
            }
        }
        if (typeof game.trading?.onVictory === 'function') {
            lines.push(...game.trading.onVictory(o));
        }
        if (typeof game.worldEvents?.onVictory === 'function') {
            lines.push(...game.worldEvents.onVictory(o, game.currentRegion()));
        }
        if (typeof game.materials?.onVictory === 'function' && !o.arena) {
            lines.push(...game.materials.onVictory({
                boss: this.isBossFight() || !!o.zoneBoss || !!o.archBoss, night: this.night, sky: game.getMap().name.startsWith('sky'),
                level: typeof game.currentZoneLevel === 'function' ? game.currentZoneLevel() : game.hero.level * 4,
            }));
        }
        if (o.arena && typeof game.multiplayer?.onArenaEnd === 'function') {
            game.multiplayer.onArenaEnd(o.arena, true);
        }
        if (typeof game.heroSystems?.onVictory === 'function' && !o.arena) {
            lines.push(...game.heroSystems.onVictory(this.isBossFight() || !!o.zoneBoss || !!o.archBoss, this.enemy.xp));
        }
        if (typeof game.skyreach?.onVictory === 'function') {
            lines.push(...game.skyreach.onVictory(o));
        }
        if (typeof game.community?.onVictory === 'function') {
            lines.push(...game.community.onVictory(o, game.currentRegion(), this.isBossFight() || !!o.zoneBoss || !!o.archBoss));
        }
        if (typeof game.angling?.onVictory === 'function' && !o.arena) {
            lines.push(...game.angling.onVictory());
        }
        if (typeof game.appearance?.onVictory === 'function') {
            lines.push(...game.appearance.onVictory());
        }
        if (o.finalBoss) {
            lines.push('The Dusk King laughs as his crown cracks. "Did you think the night had only one face?"');
            this.nextFight = { enemy: 'DuskKingUnbound', options: { finalForm: true, flag: 'boss:DuskKingUnbound' } };
        }
        if (o.finalForm) {
            story.complete = true;
            setFlag(story, 'boss:DuskKing');
            addPage(story, 12);
            lines.push('The Dusk King unravels into a thousand fading shadows.');
            lines.push('The twelfth page settles into thy hands, warm as a hearth.');
            this.endGame = true;
        }
        return lines;
    }

    private rollEnemyAction(): EnemyAiResult {
        const result = this.enemy.ai(this.game.hero, this.enemy);
        if (this.monsterJob?.casts && this.rng() < 0.25) {
            return { type: 'magic', spellName: 'HURT', damage: this.enemy.computeHurtSpellDamage(this.game.hero) };
        }
        return result;
    }

    private enemyAttack() {

        if (this.enemyEffects.losesTurn()) {
            const lines = [ `The ${this.enemy.name} cannot move!`, ...this.endOfTurn() ];
            if (this.encounter && interruptCharge(this.encounter)) {
                lines.splice(1, 0, 'Its gathered power fades: the blow is broken!');
            }
            if (this.enemy.isDead()) {
                lines.forEach((text) => {
                    this.textBubble.addToConversation({ text }, true);
                });
                this.defeatedEnemy();
                return;
            }
            lines.push('Command?');
            this.textBubble.addToConversation({ text: lines.join('\n') }, true);
            this.commandExecuting = false;
            return;
        }

        this.pendingMult = 1;
        this.pendingCrush = false;
        if (this.encounter) {
            const plan = encounterTurn(this.encounter, this.enemy.hp / Math.max(1, this.enemy.maxHp), this.enemy.maxHp, this.rng);
            if (plan.strengthMult !== 1) {
                this.enemy.str = Math.round(this.enemy.str * plan.strengthMult);
            }
            if (plan.skipAttack) {
                const lines = [ ...plan.lines, ...this.endOfTurn() ];
                if (this.enemy.isDead()) {
                    this.textBubble.addToConversation({ text: lines.join('\n') }, true);
                    this.defeatedEnemy();
                    return;
                }
                lines.push('Command?');
                this.textBubble.addToConversation({ text: lines.join('\n'), sound: 'buff' }, true);
                this.commandExecuting = false;
                return;
            }
            this.pendingMult = plan.damageMult;
            this.pendingCrush = plan.crushing;
            if (plan.lines.length) {
                this.textBubble.addToConversation({ text: plan.lines.join('\n'), sound: plan.crushing ? 'critical' : 'debuff' }, true);
            }
            if (plan.crushing) {
                // a crushing blow always goes for the hero (unless a tank stands in front)
                if (this.groupMembers.some((m) => m.role === 'tank' && m.hp > 0)) {
                    this.foeAttacksGroup();
                    return;
                }
            }
        }
        if (!this.pendingCrush && this.groupMembers.length && this.game.groups.foeTargetsGroup(this.groupMembers, this.rng)) {
            this.foeAttacksGroup();
            return;
        }

        const result: EnemyAiResult = this.rollEnemyAction();
        this.pendingEnemyResult = result;

        switch (result.type) {
            case 'physical': {
                const text = `The ${this.enemy.name} attacks!`;
                this.textBubble.addToConversation({ text,
                    afterSound: 'prepareToAttack' }, true);
                this.textBubble.onDone(() => {
                    this.enemyAttackDelay = new Delay({
                        millis: 350,
                        callback: this.enemyAttackCallback.bind(this),
                    });
                });
                break;
            }
            case 'magic': {
                if (this.enemyEffects.cannotCast()) {
                    this.pendingEnemyResult = undefined;
                    this.textBubble.addToConversation({ text: `The ${this.enemy.name} chants a spell, but its voice is silenced.\nCommand?`,
                        afterSound: 'castSpell' }, true);
                    this.commandExecuting = false;
                    return;
                }
                const text = `The ${this.enemy.name} chants the spell of ${result.spellName}.`;
                // TODO: Should conversations auto-wait for afterSounds to complete?
                this.textBubble.addToConversation({ text, afterSound: 'castSpell' }, true);
                this.textBubble.onDone(() => {
                    this.enemyAttackDelay = new Delay({
                        millis: 900,
                        callback: this.enemyAttackCallback.bind(this),
                    });
                });
                break;
            }
            case 'fire': {
                const text = `The ${this.enemy.name} is breathing fire.`;
                this.textBubble.addToConversation({ text, afterSound: 'breatheFire' }, true);
                this.textBubble.onDone(() => {
                    this.enemyAttackDelay = new Delay({
                        millis: 600,
                        callback: this.enemyAttackCallback.bind(this),
                    });
                });
                break;
            }
        }
    }

    private enemyAttackCallback() {
        delete this.enemyAttackDelay;
        this.shake = true;
        this.game.audio.playSound('receiveDamage');
        this.enemyAttackShakeDelay = new Delay({
            millis: 1000,
            callback: this.enemyAttackShakeCallback.bind(this),
        });

    }

    private enemyAttackShakeCallback() {

        delete this.enemyAttackShakeDelay;
        this.shake = false;

        const hero = this.game.hero;
        const result = this.pendingEnemyResult ?? this.enemy.ai(hero, this.enemy);
        delete this.pendingEnemyResult;
        const physical = result.type === 'physical';
        const lines: string[] = [];
        let mods = this.heroMods();
        let damageIn = Math.round(result.damage * this.pendingMult);
        if (this.pendingCrush && this.heroEffects.has('fortify')) {
            damageIn = Math.round(damageIn * CRUSH_GUARDED);
            lines.push('Thy guard holds against the crushing blow!');
        }
        this.pendingMult = 1;
        this.pendingCrush = false;
        let missed = false;
        if (this.d20Mode()) {
            const scores = this.abilityScores();
            if (physical) {
                const bonus = monsterAttackBonus(this.enemy.str, hero.getDefense(), hero.level, this.isBossFight());
                const atk = attackRoll(this.rng, bonus, this.heroArmorClassNow(mods), this.heroEffects.has('ac') ? 'disadvantage' : 'normal');
                missed = !atk.success;
                lines.push(`${this.enemy.name} attacks ${describeCheck(atk)}: ${atk.critical ? 'CRITICAL!' : atk.success ? 'hit.' : 'miss!'}`);
                if (atk.critical) {
                    damageIn *= 2;
                }
            } else {
                // spells and breath: DEX save against breath, WIS save against spells; success halves
                const ability = result.type === 'fire' ? 'DEX' : 'WIS';
                const save = savingThrow(this.rng, abilityMod(scores[ability] ?? 10) + proficiencyBonus(hero.level) + Math.floor((mods.saves ?? 0) / 5),
                    saveDc(hero.level, 3, this.isBossFight() ? 2 : 0));
                lines.push(`${ability} save ${describeCheck(save)}: ${save.success ? 'half damage!' : 'failed.'}`);
                if (save.success) {
                    damageIn = Math.floor(damageIn / 2);
                }
            }
            mods = { ...mods, dodge: 0 };
        }
        const incoming = missed ? { damage: 0, dodged: true, blocked: false, thorns: 0 } :
            incomingHit(this.rng, damageIn, mods, this.heroEffects.getTakenPct(), physical, {
                element: physical ? 'physical' : elementFromName(`${this.enemy.name} ${result.type}`),
                elite: this.isBossFight() || this.isEliteFight(),
                heroHealth: hero.hp / Math.max(1, hero.maxHp),
            });

        if (incoming.dodged) {
            lines.push(missed ? 'The blow glances off thine armour!' : incoming.parried ? 'Thou parriest the blow!' : 'Thou hast dodged the attack!');
        } else {
            if (incoming.blocked) {
                lines.push('Thou blockest with thy shield!');
            }
            const damage = this.heroEffects.absorbDamage(incoming.damage);
            if (damage < incoming.damage) {
                lines.push(`A barrier absorbs ${incoming.damage - damage} damage.`);
            }
            hero.takeDamage(damage);
            lines.push(`Thy Hit Points decreased by ${damage}.`);
            const drained = this.encounter ? drainHeal(this.encounter, damage) : 0;
            if (drained > 0 && !this.enemy.isDead()) {
                this.enemy.hp = Math.min(this.enemy.maxHp, this.enemy.hp + drained);
                lines.push(`The ${this.enemy.name} drains ${drained} health.`);
            }
            this.addFury(0, damage);
            const debuff = physical && damage > 0 ? foeDebuff(`${this.enemyName} ${this.enemy.name}`) : undefined;
            if (debuff && this.rng() < FOE_DEBUFF_CHANCE + (this.isBossFight() ? 0.1 : 0) && !hero.isDead()) {
                // tenacity shortens or shrugs off crowd control
                const turns = this.heroEffects.applyCc(debuff, 3, mods.tenacity ?? 0, this.rng);
                lines.push(turns > 0 ? `Thou art ${EFFECTS[debuff]?.name.toLowerCase() ?? debuff}!` : 'Thou shruggest it off!');
            }
            if (damage > 0 && !hero.isDead()) {
                lines.push(...this.firePowers('hurt', damage), ...this.firePowers('lowHealth'));
            }
            const armor = this.game.ext.save.enhancements.armor;
            if (armor && wearGear(armor, this.rng, 0.04)) {
                lines.push('Thy armor has broken! Repair it in town.');
            }
            if (hero.isDead() && this.game.ext.save.race === 'tuskborn' && !this.relentlessUsed) {
                this.relentlessUsed = true;
                hero.hp = 1;
                lines.push('Thou refusest to fall!');
            }
            // D20 mode: one death saving throw per battle
            if (hero.isDead() && this.d20Mode() && !this.deathSaveUsed) {
                this.deathSaveUsed = true;
                const save = deathSave(this.rng);
                if (save.success) {
                    hero.hp = save.natural === 20 ? Math.max(1, Math.floor(hero.maxHp / 4)) : 1;
                    lines.push(`Death save: ${save.natural}. Thou clingest to life!`);
                } else {
                    lines.push(`Death save: ${save.natural}. Thy strength fails...`);
                }
            }
        }

        if (incoming.thorns > 0 && !hero.isDead()) {
            lines.push(`Thorns deal ${incoming.thorns} damage to the ${this.enemy.name}.`);
            if (this.enemy.takeDamage(incoming.thorns)) {
                this.textBubble.addToConversation({ text: lines.join('\n') }, true);
                this.commandExecuting = false;
                this.defeatedEnemy();
                return;
            }
        }

        if (!hero.isDead()) {
            lines.push(...this.endOfTurn());
        }

        if (hero.isDead() && this.options.arena && typeof this.game.trading?.arenaResult === 'function') {
            // arena duels end in a yield
            hero.hp = 1;
            lines.push('Thou yieldest the duel.', ...this.game.trading.arenaResult(false, this.options.arena));
            if (typeof this.game.multiplayer?.onArenaEnd === 'function') {
                this.game.multiplayer.onArenaEnd(this.options.arena, false);
            }
            this.textBubble.addToConversation({ text: lines.join('\n') }, true);
            this.commandExecuting = false;
            this.enemiesDead = true;
            return;
        }

        if (hero.isDead()) {
            lines.push('Thou art dead.');
            this.textBubble.addToConversation({ text: lines.join('\n') }, true);
            this.dead = true;
        } else if (this.enemy.isDead()) {
            this.textBubble.addToConversation({ text: lines.join('\n') }, true);
            this.commandExecuting = false;
            this.defeatedEnemy();
            return;
        } else {
            lines.push('Command?');
            this.textBubble.addToConversation({ text: lines.join('\n') }, true);
        }

        this.commandExecuting = false;
    }

    /**
     * Applies per-turn effect ticks to both sides. Returns lines describing them.
     */
    private endOfTurn(): string[] {
        const lines: string[] = [];
        const hero = this.game.hero;
        const heroTick = this.heroEffects.tick(hero.maxHp, this.rng);
        const mods = this.heroMods();
        const regen = mods.regen ? Math.max(1, Math.floor(hero.maxHp * Math.min(10, mods.regen) / 100)) : 0;
        heroTick.heal += regen;
        if (heroTick.heal > 0 && hero.hp < hero.maxHp) {
            hero.incHp(heroTick.heal);
            lines.push(`Thou regainest ${heroTick.heal} HP.`);
        }
        if (heroTick.damage > 0) {
            hero.takeDamage(heroTick.damage);
            lines.push(`Thou sufferest ${heroTick.damage} damage.`);
        }
        const enemyTick = this.enemyEffects.tick(this.enemy.maxHp, this.rng);
        // the hero's DOT DMG strengthens burns, bleeds and poisons on the foe
        enemyTick.damage = Math.round(enemyTick.damage * (1 + (mods.dotDmg ?? 0) / 100));
        if (enemyTick.damage > 0) {
            this.enemy.takeDamage(enemyTick.damage);
            lines.push(`The ${this.enemy.name} suffers ${enemyTick.damage} damage.`);
        }
        if (this.monsterJob?.regenPct && !this.enemy.isDead() && this.enemy.hp < this.enemy.maxHp) {
            const amount = Math.max(1, Math.floor(this.enemy.maxHp * this.monsterJob.regenPct / 100));
            this.enemy.hp = Math.min(this.enemy.maxHp, this.enemy.hp + amount);
            lines.push(`The ${this.enemy.name} mends its wounds.`);
        }
        enemyTick.expired.forEach((id) => {
            if (EFFECTS[id] && !this.enemy.isDead()) {
                lines.push(`The ${this.enemy.name} is no longer ${EFFECTS[id].name.toLowerCase()}.`);
            }
        });
        return lines;
    }

    /** The BARRIER stat and battle-start legendary powers. */
    private battleStartLines(): string[] {
        const lines: string[] = [];
        const hero = this.game.hero;
        const barrier = Math.min(50, this.heroMods().barrier ?? 0);
        if (barrier > 0) {
            const pool = Math.max(1, Math.round(hero.maxHp * barrier / 100));
            this.heroEffects.apply('barrier', 3, { pool });
            lines.push(`A barrier of ${pool} shields thee.`);
        }
        if (typeof this.game.gearMastery === 'object') {
            lines.push(...this.firePowers('battleStart'));
        }
        return lines;
    }

    override enter() {

        super.enter();
        this.commandExecuting = false;
        if (typeof this.game.social === 'object' && typeof this.game.multiplayer === 'object') {
            this.game.social.onBattleStart(this.enemyName, this.options);
        }
        if (typeof this.game.ui === 'object') {
            this.game.ui.showTip('battle');
        }
        if (typeof this.game.worldItems === 'object') {
            this.game.worldItems.onBattleStart();
        }
        if (typeof this.game.gearProgress === 'object') {
            this.game.gearProgress.onBattleStart();
        }
        const startLines = this.battleStartLines();
        const conversation: Conversation = new Conversation(this.game);
        let intro = `A ${this.enemy.name} draws near!`;
        if (this.boss && !this.boss.fixed) {
            intro = `The ${this.enemy.name} blocks thy path!`;
        }
        if (this.options.pageId || this.options.bossName || this.options.finalBoss || this.options.finalForm) {
            intro = `${this.enemy.name} blocks thy path!`;
        }
        if (this.night) {
            intro += ' The night makes it fierce.';
        }
        if (this.monsterJob) {
            intro += ` It is a ${this.monsterJob.id}.`;
        }
        conversation.addSegment({ text: [ intro, ...startLines ].join(' ') + '  Command?' });
        this.textBubble.setConversation(conversation);
    }

    /** The battle theme for this fight. */
    musicId(): string {
        const o = this.options;
        return battleTrack({
            finalBoss: !!o.finalBoss || !!o.finalForm,
            archBoss: !!o.archBoss,
            raidBoss: !!o.instance && !!o.bossId && this.game.ext.save.activeRun?.instanceId.startsWith('raid') === true,
            boss: this.isGuardianBattle() || !!o.zoneBoss || !!o.riftGuardian,
            arena: !!o.arena,
            night: this.night,
        });
    }

    /** Whether this is a tyrant, guardian, field boss or other named foe (boss music). */
    isGuardianBattle(): boolean {
        const o = this.options;
        return o.pageId !== undefined || !!o.finalBoss || !!o.finalForm || !!o.bossName || !!o.bossId;
    }

    getEnemy(): Enemy {
        return this.enemy;
    }

    getTextBubble(): TextBubble {
        return this.textBubble;
    }

    getMonsterJob(): MonsterJob | undefined {
        return this.monsterJob;
    }

    /**
     * Uses the best healing item: a Herb, then crafted healing supplies.
     */
    item() {
        const game = this.game;
        const hero = game.hero;
        const healMult = 1 + (this.heroMods().heal ?? 0) / 100;
        if (game.party.getInventory().remove('Herb')) {
            const amount = Math.round(Utils.randomInt(23, 31) * healMult);
            hero.incHp(amount);
            this.commandExecuting = true;
            this.textBubble.addToConversation({ text: `${hero.name} used the Herb and recovered ${amount} HP.` }, true);
            this.afterHeroAction();
            return;
        }
        const supply = HEALING_SUPPLIES.find((id) => (game.ext.save.supplies[id] ?? 0) > 0);
        if (supply) {
            const result = game.ext.useSupply(supply, hero, healMult);
            const buff = SUPPLIES[supply].buff;
            if (buff) {
                // Supplies used in battle take effect right away
                game.ext.save.pendingBuffs = game.ext.save.pendingBuffs.filter((b) => b !== buff);
                this.heroEffects.apply(buff, 5);
            }
            this.commandExecuting = true;
            this.textBubble.addToConversation({ text: result.message }, true);
            this.afterHeroAction();
            return;
        }
        this.textBubble.addToConversation({ text: 'Thou hast no healing items. Command?' });
    }

    /**
     * Raises the hero's guard: takes less damage this turn.
     */
    guard() {
        this.commandExecuting = true;
        this.heroEffects.apply('fortify', 1);
        this.heroEffects.apply('ac', 1);
        this.textBubble.addToConversation({ text: `${this.game.hero.name} raises a guard.` }, true);
        this.afterHeroAction();
    }

    private abilityChoices(): AbilityChoice[] {
        const ext = this.game.ext;
        const save = ext.save;
        const mainLevel = ext.jobLevel(save.job);
        const support = save.supportJob ? getJob(save.supportJob) : undefined;
        const supLevel = support ? supportLevel(mainLevel, ext.jobLevel(support.id)) : 0;
        const choices: AbilityChoice[] = availableAbilities(getJob(save.job), mainLevel, support, supLevel)
            .map((a) => ({ ability: a.ability, label: a.support ? `${a.ability.name} SUP` : a.ability.name }));
        const racial = RACE_ABILITIES[save.race] as JobAbility | undefined;
        if (racial) {
            choices.push({ ability: racial, label: `${racial.name} RACE` });
        }
        for (const core of ext.coreSkills()) {
            choices.push({ ability: { name: core.name, level: 1, effect: core.skill }, label: core.name.substring(0, 18) });
        }
        if (typeof this.game.gearProgress === 'object') {
            for (const art of this.game.gearProgress.readyArts()) {
                choices.push({ ability: { name: art.name, level: art.level, effect: art.effect }, label: `${art.name} ART` });
            }
            for (const kit of this.game.gearProgress.readyKitAbilities()) {
                if (!choices.some((c) => c.ability.name === kit.name)) {
                    choices.push({ ability: { name: kit.name, level: kit.level, effect: kit.effect }, label: `${kit.name} CD${kit.cooldown}`.substring(0, 18) });
                }
            }
            for (const skill of this.game.gearProgress.readyTreeSkills()) {
                if (!choices.some((c) => c.ability.name === skill.name)) {
                    choices.push({ ability: { name: skill.name, level: 1, effect: skill.effect }, label: `${skill.name} CD${skill.cooldown}`.substring(0, 18) });
                }
            }
        }
        const ready = choices.filter((c) => !this.usedAbilities.has(c.ability.name));
        return this.fury >= FURY_MAX ? [ { ability: EMBER_BURST, label: 'EMBER BURST (FURY)' }, ...ready ] : ready;
    }

    /**
     * Opens the list of once-per-battle job and racial abilities.
     */
    skill() {
        const choices = this.abilityChoices();
        if (!choices.length) {
            this.textBubble.addToConversation({ text: 'Thou hast no abilities left this battle. Command?' });
            return;
        }
        const tileSize = this.game.getTileSize();
        this.skillBubble = new ChoiceBubble<AbilityChoice>(this.game, tileSize * 6, this.listTop(), tileSize * 10,
            this.listHeight(choices.length), choices, (c) => c.label, true, 'SKILL');
        this.skillBubble.skin = 'ff';
    }

    private useAbility(ability: JobAbility) {
        if (ability.name === EMBER_BURST.name) {
            // spends the fury and burns away every debuff
            this.fury = 0;
            for (const e of [ ...this.heroEffects.list() ]) {
                if (EFFECTS[e.id]?.kind !== 'buff') {
                    this.heroEffects.remove(e.id);
                }
            }
        }
        const art = typeof this.game.gearProgress === 'object' && this.game.gearProgress.state.arts.includes(getArtByName(ability.name)?.id ?? '') ?
            getArtByName(ability.name) : undefined;
        // a skill tree active recharges over turns instead of once per battle
        const treeSkill = !art && typeof this.game.gearProgress === 'object' ? this.game.gearProgress.treeSkills().find((t) => t.name === ability.name) : undefined;
        const kitAbility = !art && !treeSkill && typeof this.game.gearProgress === 'object' ?
            this.game.gearProgress.kitAbilities().find((k) => k.name === ability.name) : undefined;
        if (treeSkill) {
            this.game.gearProgress.useTreeSkill(treeSkill);
        } else if (kitAbility) {
            this.game.gearProgress.useKitAbility(kitAbility);
        } else if (!art && ability.name !== EMBER_BURST.name) {
            this.usedAbilities.add(ability.name);
        }
        const artBonus = art ? this.game.gearProgress.useArt(art) * artMultiplier(art, this.enemy.hp / Math.max(1, this.enemy.maxHp) * 100) : 1;
        this.commandExecuting = true;
        this.beginSkill('ability', ability.name, ability.name);
        this.skillBoost *= artBonus;
        const hero = this.game.hero;
        const effect = ability.effect;
        this.textBubble.addToConversation({ text: `${hero.name} uses ${ability.name}!`, sound: 'castSpell' }, true);

        if (effect.selfEffect) {
            this.heroEffects.apply(effect.selfEffect.id, effect.selfEffect.turns, { pool: effect.selfEffect.pool });
            this.textBubble.addToConversation({ text: `Thou art ${EFFECTS[effect.selfEffect.id]?.name.toLowerCase() ?? 'empowered'}.` }, true);
        }
        if (effect.healPct) {
            const amount = Math.max(1, Math.round(hero.maxHp * effect.healPct / 100 * (1 + (this.heroMods().heal ?? 0) / 100)));
            hero.incHp(amount);
            this.textBubble.addToConversation({ text: `Thou recoverest ${amount} HP.` }, true);
        }
        if (effect.strike) {
            const { damage, dead, lines } = this.strikeEnemy(effect.strike);
            lines.forEach((text) => {
                this.textBubble.addToConversation({ text }, true);
            });
            this.textBubble.addToConversation({ text: `The ${this.enemy.name} takes ${damage} damage.` }, true);
            if (art?.drainPct && damage > 0) {
                const healed = Math.max(1, Math.round(damage * art.drainPct / 100));
                hero.incHp(healed);
                this.textBubble.addToConversation({ text: `Thou drainest ${healed} HP.` }, true);
            }
            if (dead) {
                this.defeatedEnemy();
                return;
            }
        }
        if (effect.enemyEffect) {
            const resisted = !!this.boss && this.rng() < 0.4 && !!EFFECTS[effect.enemyEffect.id]?.loseTurn;
            if (resisted) {
                this.textBubble.addToConversation({ text: `The ${this.enemy.name} resists!` }, true);
            } else {
                this.enemyEffects.apply(effect.enemyEffect.id, effect.enemyEffect.turns,
                    { stacks: effect.enemyEffect.stacks, bonus: Math.floor(hero.level / 3) });
                this.textBubble.addToConversation({ text: `The ${this.enemy.name} is ${EFFECTS[effect.enemyEffect.id]?.name.toLowerCase() ?? 'afflicted'}.` }, true);
            }
        }
        this.afterHeroAction();
    }

    /** Final Fantasy style windows and where they sit (FfBattleView). */
    private layout!: BattleLayout;
    private time = 0;

    private applyFfLayout() {
        const game = this.game;
        this.layout = battleLayout(game.getWidth(), game.getHeight(), game.scale);
        const l = this.layout;
        this.textBubble.skin = 'ff';
        this.textBubble.x = l.margin;
        this.textBubble.y = l.margin;
        this.textBubble.w = game.getWidth() - 2 * l.margin;
        this.textBubble.h = l.stripH;
        this.textBubble.maxLines = STRIP_LINES;
        this.commandBubble.skin = 'ff';
        this.commandBubble.title = undefined; // FF menus have no title tab
        this.commandBubble.x = l.margin;
        this.commandBubble.y = l.panelY;
        this.commandBubble.w = l.leftW;
        this.commandBubble.h = l.panelH;
        this.statBubble.skin = 'ff';
    }

    override render(ctx: CanvasRenderingContext2D) {

        if (this.action && !this.enemiesDead && !this.dead) {
            this.action.render(ctx);
            this.textBubble?.paint(ctx);
            return;
        }
        const game: DwGame = this.game;
        const l = this.layout;
        const width: number = game.getWidth();

        const still = typeof game.ui === 'object' && game.ui.reduceMotion;
        const shakeX = this.shake && !still ? this.shakeXOffs : 0;
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, width, game.getHeight());
        paintField(ctx, this.getBackdrop(), width, l, shakeX);

        let foeTop = l.groundY;
        if (this.enemy && !this.enemiesDead) {
            const flash: boolean = !still && Math.round(this.flashMillis) % 40 > 20;
            foeTop = paintFoe(ctx, this.enemy.getImage(flash), width, l, shakeX).top;
        }
        paintParty(ctx, game, this.fieldFighters(), l, still ? 0 : this.time, this.commandExecuting && !this.enemiesDead);

        // bottom panel: foes (or the command menu over them) and the party
        const choosing = !this.enemiesDead && !this.commandExecuting && this.textBubble.isDone();
        if (choosing) {
            this.commandBubble.paint(ctx);
        } else {
            paintFoeWindow(ctx, game, this.foeLines(), l);
        }
        paintPartyWindow(ctx, game, this.partyRows(), l, Math.max(0, this.groupMembers.length - 3));

        this.textBubble?.paint(ctx);
        if (this.enemy && !this.enemiesDead) {
            this.skillBubble?.paint(ctx);
            this.spellBubble?.paint(ctx);
            this.spellGroupBubble?.paint(ctx);
            this.paintCombatHud(ctx, foeTop);
            this.paintFloaters(ctx, foeTop);
        }
    }

    /** Skill and spell lists open just below the message strip. */
    /** A list's height for its rows, no taller than the space above the bottom windows (it scrolls). */
    private listHeight(rows: number): number {
        const want = (rows + 2) * 18 * this.game.scale;
        const room = this.layout.panelY - this.listTop() - this.layout.margin;
        return Math.max(4 * 18 * this.game.scale, Math.min(want, room));
    }

    private listTop(): number {
        return this.layout.stripH + 2 * this.layout.margin;
    }

    /** The hero and up to three group members, as they stand on the battlefield. */
    private fieldFighters(): FieldFighter[] {
        const hero = this.game.hero;
        return [
            { row: Math.max(0, Math.min(7, this.game.heroLook ?? 0)), look: hero.wornLook(), down: hero.hp <= 0 },
            ...this.groupMembers.slice(0, 3).map((m) => ({ row: m.look, look: followerLook(m), down: m.hp <= 0 })),
        ];
    }

    /** One row per party member for the party window. */
    private partyRows(): PartyRow[] {
        const hero = this.game.hero;
        const fx = this.heroEffects.list().filter((e) => !!EFFECTS[e.id]);
        const gauge: GaugeSpec = this.realTime() ?
            { value: this.heroGauge, color: this.heroGauge >= 100 ? '#7dff7d' : '#4aa8ff', label: 'ATB' } :
            { value: this.fury, color: this.fury >= FURY_MAX ? '#ffd040' : '#e0702a', label: 'LIMIT' };
        const rows: PartyRow[] = [ {
            name: hero.name,
            hp: hero.hp,
            maxHp: hero.maxHp,
            active: !this.commandExecuting && !this.enemiesDead,
            gauge,
            detail: [
                { text: `LV${hero.level}`, color: '#b8b8c4' },
                { text: `MP ${hero.mp}/${hero.maxMp}`, color: '#9fe0ff' },
                ...fx.slice(0, 3).map((e) => ({ text: `${EFFECTS[e.id].name.substring(0, 6)}${e.turns}`, color: EFFECTS[e.id].kind === 'buff' ? '#9dff9d' : '#ff9d9d' })),
            ],
        } ];
        for (const m of this.groupMembers.slice(0, 3)) {
            rows.push({
                name: m.name,
                hp: m.hp,
                maxHp: m.maxHp,
                gauge: { value: m.hp / Math.max(1, m.maxHp) * 100, color: m.hp > 0 ? '#5fd35f' : '#555', label: '' },
                detail: [ { text: `${m.role.toUpperCase()} LV${m.level}`, color: m.role === 'tank' ? '#9fd0ff' : m.role === 'healer' ? '#9dff9d' : '#ffb38a' } ],
            });
        }
        return rows;
    }

    /** The foe's name and state for the bottom-left window. */
    private foeLines(): { text: string; color?: string }[] {
        if (!this.enemy || this.enemiesDead) {
            return [ { text: 'VICTORY' } ];
        }
        const lines: { text: string; color?: string }[] = [ { text: this.options.bossName ?? this.enemy.name } ];
        if (this.encounter) {
            lines.push({ text: encounterStatus(this.encounter), color: this.encounter.charging || this.encounter.enraged ? '#ff8080' : '#ffd080' });
        }
        const foeFx = this.enemyEffects.list().filter((e) => !!EFFECTS[e.id]);
        foeFx.slice(0, 4).forEach((e) => {
            lines.push({ text: `${EFFECTS[e.id].name} ${e.turns}`, color: '#ffb070' });
        });
        if (this.groupMembers.length) {
            lines.push({ text: groupHealthLine(this.groupMembers), color: '#9dd0ff' });
        }
        return lines;
    }

    /** The foe's time gauge (real-time battles) and the skill bar; the rest is in the windows. */
    private paintCombatHud(ctx: CanvasRenderingContext2D, foeTop: number) {
        const sc = this.game.scale;
        if (this.realTime()) {
            const w = 60 * sc;
            const x = this.layout.foeX - w / 2;
            const y = Math.max(this.layout.stripH + 4 * sc, foeTop - 8 * sc);
            ctx.fillStyle = 'rgba(0,0,0,0.75)';
            ctx.fillRect(x - 1, y - 1, w + 2, 4 * sc + 2);
            ctx.fillStyle = '#ff6a4a';
            ctx.fillRect(x, y, w * Math.max(0, Math.min(100, this.enemyGauge)) / 100, 4 * sc);
        }
        this.paintSkillBar(ctx);
    }

    /** The SKILL BAR along the bottom: key, name, mana cost, greyed when not usable. */
    private paintSkillBar(ctx: CanvasRenderingContext2D) {
        const slots = this.barSlotStates();
        if (!slots.some((sl) => sl.state !== 'empty')) {
            return;
        }
        const game = this.game;
        const sc = game.scale;
        const w = game.getWidth();
        const h = game.getHeight();
        const cell = Math.floor((w - 8 * sc) / slots.length);
        const y = (this.layout?.panelY ?? h) - 11 * sc;
        ctx.save();
        ctx.font = `bold ${4.5 * sc}px sans-serif`;
        ctx.textAlign = 'center';
        slots.forEach((sl, i) => {
            const x = 4 * sc + i * cell;
            ctx.fillStyle = 'rgba(0,0,0,0.7)';
            ctx.fillRect(x + 1, y, cell - 2, 9 * sc);
            ctx.strokeStyle = sl.state === 'ready' ? '#b99a61' : '#444';
            ctx.strokeRect(x + 1, y, cell - 2, 9 * sc);
            ctx.fillStyle = sl.state === 'ready' ? '#ffffff' : sl.state === 'nomp' ? '#6a8fd0' : '#707070';
            const name = sl.label ? sl.label.substring(0, Math.max(3, Math.floor(cell / (3 * sc)) - 2)) : '-';
            ctx.fillText(`${sl.key} ${name}`, x + cell / 2, y + 4 * sc);
            if (sl.cost !== undefined) {
                ctx.fillText(`${sl.cost}MP`, x + cell / 2, y + 8 * sc);
            } else if (sl.state === 'used') {
                ctx.fillText('USED', x + cell / 2, y + 8 * sc);
            }
        });
        ctx.restore();
    }

    private backdrop?: Image;

    /** The battle backdrop for where the fight happens. */
    private getBackdrop(): Image {
        if (!this.backdrop) {
            const game = this.game;
            const map = game.getMap();
            let id: string = map.getProperty('battleBg', '');
            if (!id && map.name === 'overworld') {
                id = getBiome(game.currentOverworldBiome() ?? 'grassland')?.backdrop ?? 'grassland';
            } else if (!id) {
                id = map.getProperty('requiresTorch', false) ? 'cave' : 'dungeon';
                if (isTownMusic(map.getProperty<string>('music', ''))) {
                    id = 'grassland';
                }
            }
            try {
                this.backdrop = game.assets.get(`backdrop_${id}`);
            } catch {
                this.backdrop = game.assets.get('battleBG');
            }
        }
        return this.backdrop;
    }

    /**
     * Opens the list of spells usable in battle.
     */
    spell() {
        const hero = this.game.hero;
        const spells = hero.spells.filter((sp) => sp.battle !== false);
        const school = typeof this.game.spellSchools?.castable === 'function' ? this.game.spellSchools.castable() : [];
        const kit = this.kitSpells();
        if (!spells.length && !school.length && !kit.length) {
            this.textBubble.addToConversation({ text: 'Thou hast not learned any battle spells. Command?' });
            return;
        }
        const groups = [ ...kit.length ? [ 'CLASS' ] : [], ...spells.length ? [ 'CLASSIC' ] : [], ...new Set(school.map((sp) => sp.school)) ];
        if (groups.length === 1) {
            this.openSpellGroup(groups[0]);
            return;
        }
        const tileSize = this.game.getTileSize();
        this.spellGroupBubble = new ChoiceBubble<string>(this.game, tileSize * 6, this.listTop(), tileSize * 10,
            (groups.length + 2) * 18 * this.game.scale, groups, (g) => g === 'CLASS' ? 'CLASS SPELLS' : g === 'CLASSIC' ? 'CLASSIC SPELLS' : getSchool(g)?.name ?? g, true, 'SPELL');
        this.spellGroupBubble.skin = 'ff';
    }

    /** The spells of one group: the classic spells or one attuned school. */
    private openSpellGroup(group: string) {
        const list: (Spell | SchoolSpell)[] = group === 'CLASS' ? this.kitSpells() : group === 'CLASSIC' ? this.game.hero.spells.filter((sp) => sp.battle !== false) :
            this.game.spellSchools.castable().filter((sp) => sp.school === group);
        const tileSize = this.game.getTileSize();
        this.spellBubble = new ChoiceBubble<Spell | SchoolSpell>(this.game, tileSize * 3, this.listTop(), tileSize * 13,
            this.listHeight(list.length), list, (sp) => `${sp.name} ${this.mpCost(sp.cost)}MP`, true,
            group === 'CLASS' ? 'CLASS SPELLS' : group === 'CLASSIC' ? 'SPELL' : getSchool(group)?.name);
        this.spellBubble.skin = 'ff';
    }

    /** The hero's class spells (classKits.ts) known at this level. */
    private kitSpells(): SchoolSpell[] {
        const ext = this.game.ext as Partial<DwGame['ext']> | undefined;
        return ext?.save ? knownKitSpells(ext.save.job, this.game.hero.level) : [];
    }

    /** Casts a spell from an attuned school, or a class spell. */
    private castSchoolSpell(sp: SchoolSpell) {
        const hero = this.game.hero;
        const school = getSchool(sp.school) ?? (isKitSchool(sp.school) ? kitSchool(this.game.ext.save.job) : undefined);
        if (!school) {
            return;
        }
        const cost = this.mpCost(sp.cost);
        if (hero.mp < cost) {
            this.textBubble.addToConversation({ text: 'Thy MP is too low. Command?' });
            return;
        }
        if (this.heroEffects.has('silenced')) {
            this.textBubble.addToConversation({ text: 'Thou art silenced! Command?' });
            return;
        }
        this.commandExecuting = true;
        this.beginSkill('school', sp.id, sp.name);
        hero.mp -= cost;
        const e = sp.effect;
        const lines = [ `${hero.name} casts ${sp.name}!` ];
        let dead = false;
        if (e.damage) {
            const mods = this.heroMods();
            const elemBonus = (mods[ELEMENT_SUBSTAT[school.element]] ?? 0) + (ELEMENT_SUBSTAT[school.element] === 'dmg' ? 0 : (mods.dmg ?? 0) / 2);
            let dmg = this.game.spellSchools.power(school) * e.damage * (0.9 + this.rng() * 0.2) * (1 + elemBonus / 100);
            dmg *= 1 + this.enemyEffects.getTakenPct() / 100;
            // spell power, mastery-free conditional buckets (vulnerable, injured, boss...)
            dmg *= (1 + (mods.spellPower ?? 0) / 100) * conditionalMultiplier(mods, this.hitContext());
            if (this.rng() * 100 < (mods.crit ?? 0)) {
                dmg *= 1.5 + (mods.critdmg ?? 0) / 100;
                lines.push('A critical spell!');
            }
            const damage = Math.max(1, Math.round(dmg));
            this.enemyEffects.absorbDamage(damage);
            this.addFury(damage, 0);
            dead = this.damageEnemy(damage);
            lines.push(`The ${this.enemy.name} takes ${damage} ${school.element.toLowerCase()} damage.`);
        }
        if (e.healPct) {
            const amount = Math.max(1, Math.round(hero.maxHp * e.healPct / 100 * (1 + (this.heroMods().heal ?? 0) / 100)));
            const before = hero.hp;
            hero.incHp(amount);
            lines.push(`Thou recoverest ${hero.hp - before} HP.`);
        }
        if (e.cleanse) {
            const removed = this.heroEffects.list().filter((x) => EFFECTS[x.id]?.kind !== 'buff');
            removed.forEach((x) => {
                this.heroEffects.remove(x.id);
            });
            lines.push(removed.length ? 'Thy afflictions are washed away.' : 'Thou feelest clean.');
        }
        if (e.self) {
            this.heroEffects.apply(e.self.id, e.self.turns, { pool: e.self.pool ? Math.round(e.self.pool * (1 + hero.level / 30)) : undefined });
            lines.push(`Thou art ${EFFECTS[e.self.id]?.name.toLowerCase() ?? 'empowered'}.`);
        }
        if (e.foe && !dead) {
            const resisted = (!!this.boss || this.isBossFight()) && this.rng() < 0.4 && !!EFFECTS[e.foe.id]?.loseTurn;
            if (resisted) {
                lines.push(`The ${this.enemy.name} resists!`);
            } else {
                this.enemyEffects.apply(e.foe.id, e.foe.turns, { stacks: e.foe.stacks, bonus: Math.floor(hero.level / 3) });
                lines.push(`The ${this.enemy.name} is ${EFFECTS[e.foe.id]?.name.toLowerCase() ?? 'afflicted'}.`);
            }
        }
        // class spells don't train a school
        const up = isKitSchool(sp.school) ? undefined : this.game.spellSchools.afterCast(sp);
        if (up) {
            lines.push(up);
        }
        this.textBubble.addToConversation({ text: lines.join('\n'), sound: e.damage ? 'castSpell' : e.healPct ? 'heal' : e.foe ? 'debuff' : 'buff' }, true);
        if (dead) {
            this.defeatedEnemy();
            return;
        }
        this.afterHeroAction();
    }

    private resisted(kind: 'sleep' | 'stopSpell' | 'hurt'): boolean {
        const data = this.game.getEnemy(this.enemyName);
        const resist = data?.resist?.[kind] ?? 0;
        return this.rng() * 16 < resist || !!this.boss && kind !== 'hurt' && this.rng() < 0.4;
    }

    private castSpell(spell: Spell) {
        const hero = this.game.hero;
        const cost = this.mpCost(spell.cost);
        if (hero.mp < cost) {
            this.textBubble.addToConversation({ text: 'Thy MP is too low. Command?' });
            return;
        }
        this.commandExecuting = true;
        this.beginSkill('classic', spell.name, spell.name);
        hero.mp -= cost;
        this.textBubble.addToConversation({ text: `${hero.name} chants the spell of ${spell.name}.`, sound: 'castSpell' }, true);
        const lines: string[] = [];
        let dead = false;
        switch (spell.name) {
            case 'SLEEP':
                if (this.resisted('sleep')) {
                    lines.push('The spell will not work.');
                } else {
                    this.enemyEffects.apply('asleep', 6);
                    lines.push(`Thou hast put the ${this.enemy.name} to sleep.`);
                }
                break;
            case 'SILENCE':
                if (this.resisted('stopSpell')) {
                    lines.push('The spell will not work.');
                } else {
                    this.enemyEffects.apply('silenced', 99);
                    lines.push(`The ${this.enemy.name}'s spells have been blocked.`);
                }
                break;
            default: {
                const healing = spell.field !== false && spell.name !== 'HURT';
                if (healing) {
                    const before = hero.hp;
                    spell.cast(hero);
                    lines.push(`Thou recoverest ${hero.hp - before} HP.`);
                } else if (this.resisted('hurt')) {
                    lines.push('The spell will not work.');
                } else {
                    const result = spell.cast(hero, this.enemy);
                    result.conversationSegments?.forEach((seg) => seg.text && lines.push(seg.text));
                    dead = this.enemy.isDead();
                }
            }
        }
        this.textBubble.addToConversation({ text: lines.join('\n') }, true);
        if (dead) {
            this.defeatedEnemy();
        } else {
            this.afterHeroAction();
        }
    }

    run() {

        const game: DwGame = this.game;

        this.commandExecuting = true;
        this.fightDelay = new Delay({ millis: [ 600 ], callback: this.runCallback.bind(this) });
        game.audio.playSound('run');
        this.textBubble.addToConversation({ text: game.hero.name + ' started to run away.' }, true);
    }

    private runCallback() {
        delete this.fightDelay;
        const temp: number = Utils.randomInt(2);
        // Roaming bosses are harder to escape
        const guardian = this.options.pageId !== undefined || !!this.options.finalBoss || !!this.options.finalForm || !!this.options.zoneEncounterId;
        const success: boolean = !guardian && temp === 1 && !(this.boss && !this.boss.fixed && this.rng() < 0.5);
        if (success) {
            this.commandExecuting = false;
            this.backToRoaming();
        } else {
            this.commandBubble.reset();
            this.textBubble.addToConversation({ text: 'Couldn\'t run!' });
            this.textBubble.onDone(() => {
                this.enemyAttack();
            });
        }
    }

    /** Active time battle: fill both gauges; whoever is full acts. */
    private updateRealTime(delta: number) {
        const hero = this.game.hero;
        const mods = this.heroMods();
        const set = this.settings();
        const busy = this.commandExecuting || !!this.fightDelay || !!this.enemyFlashDelay || !!this.enemyAttackDelay || !!this.enemyAttackShakeDelay;
        if (!busy) {
            this.heroGauge = Math.min(100, this.heroGauge + gaugeGain(delta, set.speed, gaugeSpeed(hero.agility, this.enemy.agility, mods.haste ?? 0)));
            const enemyHaste = this.enemyEffects.has('slowed') ? -50 : this.enemyEffects.has('frostbite') ? -25 : 0;
            if (!this.enemyEffects.losesTurn() || this.enemyGauge < 100) {
                this.enemyGauge = Math.min(100, this.enemyGauge + gaugeGain(delta, set.speed, gaugeSpeed(this.enemy.agility, hero.agility, enemyHaste)));
            }
        }
        if (!busy && this.enemyGauge >= 100) {
            this.enemyGauge = 0;
            this.commandExecuting = true;
            this.commandBubble.reset();
            this.enemyAttack();
            return;
        }
        if (this.heroGauge < 100 || this.commandExecuting) {
            return;
        }
        if (set.auto && !this.skillBubble && !this.spellBubble && !this.spellGroupBubble) {
            this.heroGauge = 0;
            this.fight();
            return;
        }
        if (this.commandBubble.handleInput()) {
            this.heroGauge = 0;
            this.commandBubble.handleCommandChosen(this);
        }
    }

    /** Group companions contribute on a short real-time cadence; healers support the weakest member. */
    private actionPartyAssist(deltaSeconds: number): boolean {
        if (!this.groupMembers.length || this.enemy.isDead()) return this.enemy.isDead();
        this.groupActionTimer += deltaSeconds;
        if (this.groupActionTimer < 1.8) return false;
        this.groupActionTimer %= 1.8;
        const hero = this.game.hero;
        const baseHit = Math.max(1, hero.computePhysicalAttackDamage(this.enemy) * 0.55);
        const result = groupRound(this.groupMembers, {
            heroHit: baseHit,
            heroItemLevel: Math.max(1, hero.level * 10),
            heroHpRatio: hero.hp / Math.max(1, hero.maxHp),
            heroMaxHp: hero.maxHp,
            enemyStrength: this.enemy.str,
            boss: this.isBossFight(),
            enemyActs: false,
        }, this.rng);
        if (result.damage > 0) {
            this.enemy.takeDamage(result.damage);
            this.addFury(result.damage, 0);
        }
        if (result.heroHeal > 0) hero.incHp(result.heroHeal);
        return this.enemy.isDead();
    }

    /** Runs turn-authored buffs, debuffs and damage-over-time on the action-combat clock. */
    private tickActionEffects(delta: number): void {
        if (!this.action || this.action.finished || this.enemiesDead || this.dead) return;
        const seconds = Math.max(0, delta / 1000);
        const hero = this.game.hero;
        const mods = this.heroMods();
        const heroTick = this.heroEffects.tickRealtime(hero.maxHp, this.rng, seconds);
        const regen = mods.regen ? Math.max(1, Math.floor(hero.maxHp * Math.min(10, mods.regen) / 100)) : 0;
        this.actionRegenRemainder += regen * seconds / 1.5;
        const regenHeal = Math.floor(this.actionRegenRemainder);
        this.actionRegenRemainder -= regenHeal;
        heroTick.heal += regenHeal;
        if (heroTick.heal > 0 && hero.hp < hero.maxHp) hero.incHp(heroTick.heal);
        if (heroTick.damage > 0) hero.takeDamage(heroTick.damage);

        const enemyTick = this.enemyEffects.tickRealtime(this.enemy.maxHp, this.rng, seconds);
        enemyTick.damage = Math.round(enemyTick.damage * (1 + (mods.dotDmg ?? 0) / 100));
        if (enemyTick.damage > 0) this.enemy.takeDamage(enemyTick.damage);
        if (this.monsterJob?.regenPct && !this.enemy.isDead() && this.enemy.hp < this.enemy.maxHp) {
            this.actionEnemyRegenRemainder += this.enemy.maxHp * this.monsterJob.regenPct / 100 * seconds / 1.5;
            const amount = Math.floor(this.actionEnemyRegenRemainder);
            this.actionEnemyRegenRemainder -= amount;
            if (amount > 0) this.enemy.hp = Math.min(this.enemy.maxHp, this.enemy.hp + amount);
        }
        if (hero.isDead()) this.action.finishByDeath();
        else if (this.enemy.isDead()) this.action.defeatLeaderByEffects();
    }

    override update(delta: number) {

        const game: DwGame = this.game;
        this.time += delta;

        if (typeof game.ui === 'object') {
            game.ui.pollGamepad();
        }
        if (this.enemy) {
            this.applyCoopDamage();
            this.trackDamage();
            this.tickActionEffects(delta);
            this.floaters.forEach((f) => f.age += delta);
            this.floaters = this.floaters.filter((f) => f.age < 1100);
        }

        if (this.dead && this.textBubble.isDone()) {
            if (typeof game.endgame === 'object') {
                game.endgame.onDefeat(this.options);
            }
            if (typeof game.social === 'object') {
                game.social.onBattleEnd(false);
            }
            if (!this.options.arena && typeof game.combatPlus === 'object' && game.combatPlus.state.hardcore && typeof game.worldItems === 'object') {
                game.worldItems.onHardcoreDeath();
            }
            if (!this.options.arena && typeof game.combatPlus === 'object' && game.combatPlus.hardcoreDeath()) {
                this.textBubble.addToConversation({ text: 'HARDCORE: thy legend ends here. This save is gone.' }, true);
            }
            if (this.options.instance) {
                game.ext.abandonRun();
            }
            if (this.options.zoneEncounterId) {
                game.leaveZoneInstance();
                game.refreshCurrentMap();
            }
            if (this.options.instance || this.options.raid || this.options.groupContent) {
                game.groups?.runFailed(this.groupMembers.length > 0);
            }
            reviveGroup(this.groupMembers);
            game.setState(new DeadState(game, this));
            return;
        }

        this.statBubble.update(delta);
        this.commandBubble.update(delta);

        this.handleDefaultKeys();

        if (this.enemiesDead && this.textBubble.isDone()) {
            if (game.anyKeyDown()) {
                const next = this.nextInstanceFight;
                if (this.endGame) {
                    game.setState(new EndingState(game));
                } else if (this.nextFight) {
                    game.setState(new BattleState(game, this.nextFight.enemy, this.nextFight.options));
                } else if (next) {
                    game.setState(new BattleState(game, next.enemy, { bossId: next.bossId, instance: true, ...next.scale ? { scale: next.scale } : {} }));
                } else {
                    this.backToRoaming();
                }
                return;
            }
        }

        if (this.fightDelay) {
            this.fightDelay.update(delta);
        }
        if (this.enemyFlashDelay) {
            this.flashMillis += delta;
            this.enemyFlashDelay.update(delta);
        } else if (this.enemyAttackDelay) {
            this.enemyAttackDelay.update(delta);
        } else if (this.enemyAttackShakeDelay) {
            this.enemyAttackShakeDelay.update(delta);
            this.shakeMillisCount += delta;
            this.shakeXOffs = this.shakeMillisCount % 100 > 50 ? 4 : -4;
        }

        if (this.spellGroupBubble) {
            this.spellGroupBubble.update(delta);
            if (this.spellGroupBubble.handleInput()) {
                const group = this.spellGroupBubble.getSelectedItem();
                delete this.spellGroupBubble;
                if (group) {
                    this.openSpellGroup(group);
                }
            }
            return;
        }

        if (this.spellBubble) {
            this.spellBubble.update(delta);
            if (this.spellBubble.handleInput()) {
                const choice = this.spellBubble.getSelectedItem();
                delete this.spellBubble;
                if (choice && 'school' in choice) {
                    this.castSchoolSpell(choice);
                } else if (choice) {
                    this.castSpell(choice);
                }
            }
            return;
        }

        if (this.skillBubble) {
            this.skillBubble.update(delta);
            if (this.skillBubble.handleInput()) {
                const choice = this.skillBubble.getSelectedItem();
                delete this.skillBubble;
                if (choice) {
                    this.useAbility(choice.ability);
                }
            }
            return;
        }

        if (!this.textBubble.isDone()) {
            this.textBubble.handleInput();
            this.textBubble.update(delta);
        } else if (this.action && !this.action.finished && !this.enemiesDead && !this.dead) {
            this.action.update(delta);
        } else if (this.realTime() && !this.enemiesDead && !this.dead) {
            this.updateRealTime(delta);
        } else if (!this.commandExecuting && !this.enemiesDead && !this.dead && this.hotkeys()) {
            // a skill-bar key or weapon swap was used
        } else if (!this.commandExecuting && this.commandBubble.handleInput()) {
            this.commandBubble.handleCommandChosen(this);
        }

    }
}
