/**
 * ACTION battles: real-time, ARPG-style fights (docs/COMBAT_SYSTEMS.md#action-mode).
 *
 * This is the simulation only: positions, timers, who is in range, and what happened each step.
 * It never works out damage. BattleState turns its events into real hits with the classic
 * damage rules (crits, procs, powers, d20, effects), so ACTION fights pay out exactly like the
 * others.
 *
 * - The arena is ARENA_W x ARENA_H tiles. The hero moves freely in eight directions.
 * - Basic attack: a short sweep in front of the hero that hits every foe it reaches.
 * - Dodge: a quick dash; the hero cannot be hit while it lasts.
 * - Skills: the hero's equipped combat arts (up to 4), each on a cooldown in seconds. Physical arts
 *   sweep a wider area in front; casting arts land on the nearest foe within range and splash
 *   around it; nova arts heal.
 * - Foes: the encounter's monster leads a pack of lesser copies. Each chases the hero, then
 *   telegraphs a strike on the spot where the hero stood (a growing circle); after the wind-up,
 *   anyone still inside is hit. Ranged foes strike from afar. Leave the circle or dodge.
 */
import type { Rng } from './rng';

export const ARENA_W = 16;
export const ARENA_H = 9;
export const HERO_SPEED = 5; // tiles per second
export const HERO_RADIUS = 0.35;
export const ATTACK_RANGE = 1.6;
export const ATTACK_ARC = 0.55; // cos of the half-angle: about 113 degrees across
export const ATTACK_COOLDOWN = 0.45;
export const DODGE_TIME = 0.22;
export const DODGE_SPEED = 15;
export const DODGE_COOLDOWN = 1.1;
export const SKILL_RANGE = 2.4;
export const CAST_RANGE = 6;
export const CAST_SPLASH = 1.6;
/** Converts authored combat-art cooldown units into real-time seconds. */
export const ART_COOLDOWN_SECONDS = 1.5;
export const POTION_COOLDOWN = 4;

export const WINDUP = 0.65;
export const RECOVER = 0.75;
export const STRIKE_RADIUS = 0.95;
export const MELEE_REACH = 1.2;
export const RANGED_REACH = 5;

export interface ActionSkill {
    name: string;
    kind: 'physical' | 'casting';
    /** Damage multiplier (0: no damage, e.g. a buff). */
    strike: number;
    cooldown: number;
    /** Heals the hero instead (nova arts). */
    heal?: boolean;
    healPct?: number;
    selfEffect?: { id: string; turns: number; pool?: number };
    enemyEffect?: { id: string; turns: number; stacks?: number };
}

export interface ActionInput {
    /** -1, 0 or 1 each. */
    dx: number;
    dy: number;
    attack: boolean;
    heavy?: boolean;
    guard?: boolean;
    dodge: boolean;
    /** 0-3: an equipped skill to use, if any. */
    skill?: number;
    potion: boolean;
}

export const NO_INPUT: ActionInput = { dx: 0, dy: 0, attack: false, dodge: false, potion: false };

export interface ActionFoe {
    id: number;
    leader: boolean;
    ranged: boolean;
    x: number;
    y: number;
    /** Pack members keep their own health; the leader's lives on the battle's Enemy. */
    hp: number;
    maxHp: number;
    speed: number;
    state: 'chase' | 'windup' | 'recover' | 'dead';
    timer: number;
    /** Where the telegraphed strike will land. */
    target?: { x: number; y: number };
    targetRadius?: number;
    targetDuration?: number;
    flash: number;
}

export interface ActionHero {
    x: number;
    y: number;
    faceX: number;
    faceY: number;
    attackCd: number;
    dodgeCd: number;
    dodging: number;
    potionCd: number;
    skillCd: number[];
    /** Seconds of the last swing's animation left. */
    swing: number;
    heavyCd: number;
    guardTime: number;
    combo: number;
    comboTime: number;
}

export type ActionEvent =
    | { kind: 'swing'; skill?: number }
    | { kind: 'hit'; foe: ActionFoe; mult: number; skill?: number }
    | { kind: 'heal'; skill: number }
    | { kind: 'buff'; skill: number }
    | { kind: 'telegraph'; foe: ActionFoe }
    | { kind: 'strike'; foe: ActionFoe; guarded?: boolean }
    | { kind: 'evade'; foe: ActionFoe }
    | { kind: 'potion' }
    | { kind: 'whiff'; skill?: number };

export interface PackOptions {
    /** Lesser copies alongside the leader. */
    adds: number;
    /** A share of the leader's health each add gets. */
    addHpShare: number;
    leaderMaxHp: number;
    /** The leader's agility, for speed. */
    agility: number;
    leaderRanged: boolean;
}

const len = (x: number, y: number) => Math.hypot(x, y);
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** How many lesser foes join a fight: more for elites, a couple of guards for bosses. */
export const packSize = (opts: { boss: boolean; elite: boolean }, rng: Rng): number =>
    opts.boss ? 2 : opts.elite ? 3 : 1 + Math.floor(rng() * 3);

/** Ranged by name: casters, archers, breathers and the like keep their distance. */
export const isRangedFoe = (name: string): boolean => /mage|magic|wizard|sorcer|archer|priest|witch|warlock|lich|shaman|dragon|drake|wyvern|eye|wisp/i.test(name);

export class ActionArena {
    readonly hero: ActionHero;
    readonly foes: ActionFoe[] = [];
    /** Total seconds simulated. */
    time = 0;

    constructor(readonly skills: ActionSkill[], pack: PackOptions, private readonly rng: Rng) {
        this.hero = { x: 3, y: ARENA_H / 2, faceX: 1, faceY: 0, attackCd: 0, dodgeCd: 0, dodging: 0, potionCd: 0, skillCd: skills.map(() => 0), swing: 0, heavyCd: 0, guardTime: 0, combo: 0, comboTime: 0 };
        const speed = clamp(1.8 + pack.agility / 60, 1.8, 3.4);
        this.foes.push({ id: 0, leader: true, ranged: pack.leaderRanged, x: ARENA_W - 3, y: ARENA_H / 2, hp: pack.leaderMaxHp, maxHp: pack.leaderMaxHp,
            speed, state: 'chase', timer: 0.6, flash: 0 });
        for (let i = 1; i <= pack.adds; i++) {
            const maxHp = Math.max(1, Math.round(pack.leaderMaxHp * pack.addHpShare));
            const angle = i / (pack.adds + 1) * Math.PI - Math.PI / 2;
            this.foes.push({ id: i, leader: false, ranged: this.rng() < 0.3, x: ARENA_W - 4.5 + Math.cos(angle) * 1.5, y: ARENA_H / 2 + Math.sin(angle) * 2.5,
                hp: maxHp, maxHp, speed: speed * (0.9 + this.rng() * 0.3), state: 'chase', timer: 0.6 + this.rng() * 0.8, flash: 0 });
        }
    }

    get leader(): ActionFoe {
        return this.foes[0];
    }

    living(): ActionFoe[] {
        return this.foes.filter((f) => f.state !== 'dead');
    }

    /** The hero cannot be hit while dodging. */
    get invulnerable(): boolean {
        return this.hero.dodging > 0;
    }

    /** A shield/guard only covers the forward cone, as in a directional top-down action game. */
    isGuardingToward(x: number, y: number): boolean {
        const h = this.hero;
        if (h.guardTime <= 0) return false;
        const dx = x - h.x, dy = y - h.y, d = len(dx, dy);
        if (d < 0.0001) return true;
        return (dx * h.faceX + dy * h.faceY) / d >= 0.35;
    }

    /** Hit feedback pushes a living foe away from the hero without changing its health. */
    knockback(foe: ActionFoe, force = 0.42): void {
        if (foe.state === 'dead' || !Number.isFinite(force) || force <= 0) return;
        const h = this.hero;
        let dx = foe.x - h.x, dy = foe.y - h.y, d = len(dx, dy);
        if (d < 0.0001) {
            dx = h.faceX;
            dy = h.faceY;
            d = Math.max(0.0001, len(dx, dy));
        }
        foe.x = clamp(foe.x + dx / d * force, 0.4, ARENA_W - 0.4);
        foe.y = clamp(foe.y + dy / d * force, 0.4, ARENA_H - 0.4);
    }

    /** Marks a foe dead (BattleState decides, after damage). */
    kill(foe: ActionFoe) {
        foe.state = 'dead';
        foe.hp = 0;
        delete foe.target;
        delete foe.targetRadius;
        delete foe.targetDuration;
    }

    /** Foes in the hero's sweep: within `range` and roughly in front. */
    inSweep(range: number): ActionFoe[] {
        const h = this.hero;
        return this.living().filter((f) => {
            const dx = f.x - h.x, dy = f.y - h.y, d = len(dx, dy);
            if (d > range + 0.3) {
                return false;
            }
            return d < 0.6 || (dx * h.faceX + dy * h.faceY) / d >= ATTACK_ARC;
        });
    }

    nearest(range: number): ActionFoe | undefined {
        const h = this.hero;
        return this.living().map((f) => ({ f, d: len(f.x - h.x, f.y - h.y) })).filter((x) => x.d <= range).sort((a, b) => a.d - b.d)[0]?.f;
    }

    /** Advances the fight by `dt` seconds. Returns what happened, for BattleState to resolve. */
    step(dt: number, input: ActionInput): ActionEvent[] {
        const events: ActionEvent[] = [];
        const h = this.hero;
        dt = Math.min(dt, 0.1); // a hitch never teleports anyone
        this.time += dt;
        h.attackCd = Math.max(0, h.attackCd - dt);
        h.dodgeCd = Math.max(0, h.dodgeCd - dt);
        h.potionCd = Math.max(0, h.potionCd - dt);
        h.swing = Math.max(0, h.swing - dt);
        h.heavyCd = Math.max(0, h.heavyCd - dt);
        h.guardTime = Math.max(0, h.guardTime - dt);
        h.comboTime = Math.max(0, h.comboTime - dt);
        if (h.comboTime <= 0) h.combo = 0;
        if (input.guard) h.guardTime = 0.18;
        h.skillCd = h.skillCd.map((c) => Math.max(0, c - dt));

        // movement and facing
        const ml = len(input.dx, input.dy);
        if (ml > 0) {
            h.faceX = input.dx / ml;
            h.faceY = input.dy / ml;
        }
        if (input.dodge && h.dodgeCd <= 0 && h.dodging <= 0) {
            h.dodging = DODGE_TIME;
            h.dodgeCd = DODGE_COOLDOWN;
        }
        const speed = h.dodging > 0 ? DODGE_SPEED : HERO_SPEED;
        const mx = h.dodging > 0 ? h.faceX : ml ? input.dx / ml : 0;
        const my = h.dodging > 0 ? h.faceY : ml ? input.dy / ml : 0;
        h.x = clamp(h.x + mx * speed * dt, HERO_RADIUS, ARENA_W - HERO_RADIUS);
        h.y = clamp(h.y + my * speed * dt, HERO_RADIUS, ARENA_H - HERO_RADIUS);
        h.dodging = Math.max(0, h.dodging - dt);

        // the hero's actions
        if (input.potion && h.potionCd <= 0) {
            h.potionCd = POTION_COOLDOWN;
            events.push({ kind: 'potion' });
        }
        const s = input.skill;
        if (s !== undefined && s >= 0 && s < this.skills.length && h.skillCd[s] <= 0) {
            const skill = this.skills[s];
            if (skill.heal) {
                h.skillCd[s] = skill.cooldown;
                events.push({ kind: 'heal', skill: s });
            } else if (skill.strike <= 0) {
                h.skillCd[s] = skill.cooldown;
                events.push({ kind: 'buff', skill: s });
            } else if (skill.kind === 'casting') {
                const target = this.nearest(CAST_RANGE);
                if (target) {
                    h.skillCd[s] = skill.cooldown;
                    h.swing = 0.25;
                    events.push({ kind: 'swing', skill: s });
                    for (const f of this.living()) {
                        if (len(f.x - target.x, f.y - target.y) <= CAST_SPLASH) {
                            events.push({ kind: 'hit', foe: f, mult: f === target ? skill.strike : skill.strike * 0.6, skill: s });
                        }
                    }
                } else {
                    events.push({ kind: 'whiff', skill: s });
                }
            } else {
                h.skillCd[s] = skill.cooldown;
                h.swing = 0.25;
                events.push({ kind: 'swing', skill: s });
                for (const f of this.inSweep(SKILL_RANGE)) {
                    events.push({ kind: 'hit', foe: f, mult: skill.strike, skill: s });
                }
            }
        } else if (input.heavy && h.attackCd <= 0 && h.heavyCd <= 0) {
            h.attackCd = 0.85;
            h.heavyCd = 1.15;
            h.swing = 0.36;
            // Heavy attacks are a deliberate area finisher, not part of the light chain.
            h.combo = 0;
            h.comboTime = 0;
            events.push({ kind: 'swing' });
            for (const f of this.inSweep(ATTACK_RANGE * 1.45)) events.push({ kind: 'hit', foe: f, mult: 1.65 });
        } else if (input.attack && h.attackCd <= 0) {
            h.attackCd = ATTACK_COOLDOWN;
            h.swing = 0.2;
            // Three-hit light chain: the final strike rewards maintaining pressure.
            h.combo = h.combo >= 3 ? 1 : h.combo + 1;
            h.comboTime = 0.9;
            const comboMultiplier = h.combo === 3 ? 1.4 : h.combo === 2 ? 1.15 : 1;
            events.push({ kind: 'swing' });
            for (const f of this.inSweep(ATTACK_RANGE)) events.push({ kind: 'hit', foe: f, mult: comboMultiplier });
        }

        // the foes
        for (const f of this.living()) {
            f.flash = Math.max(0, f.flash - dt);
            f.timer -= dt;
            const dx = h.x - f.x, dy = h.y - f.y, d = len(dx, dy);
            const reach = f.ranged ? RANGED_REACH : MELEE_REACH;
            if (f.state === 'chase') {
                if (d > reach * 0.85) {
                    f.x = clamp(f.x + dx / d * f.speed * dt, 0.4, ARENA_W - 0.4);
                    f.y = clamp(f.y + dy / d * f.speed * dt, 0.4, ARENA_H - 0.4);
                } else if (f.ranged && d < 2.2) {
                    // Casters back away a little. If they overlap the hero exactly, choose a
                    // deterministic escape direction instead of dividing by zero (NaN positions).
                    const awayX = d > 0.0001 ? dx / d : f.id % 2 === 0 ? -1 : 1;
                    const awayY = d > 0.0001 ? dy / d : 0;
                    f.x = clamp(f.x - awayX * f.speed * 0.6 * dt, 0.4, ARENA_W - 0.4);
                    f.y = clamp(f.y - awayY * f.speed * 0.6 * dt, 0.4, ARENA_H - 0.4);
                }
                if (d <= reach && f.timer <= 0) {
                    f.state = 'windup';
                    f.timer = WINDUP;
                    f.target = { x: h.x, y: h.y };
                    f.targetDuration = WINDUP;
                    events.push({ kind: 'telegraph', foe: f });
                }
            } else if (f.state === 'windup' && f.timer <= 0) {
                const t = f.target ?? { x: f.x, y: f.y };
                const inside = len(h.x - t.x, h.y - t.y) <= (f.targetRadius ?? STRIKE_RADIUS) + HERO_RADIUS;
                events.push(inside && !this.invulnerable ? { kind: 'strike', foe: f, guarded: this.isGuardingToward(f.x, f.y) } : { kind: 'evade', foe: f });
                f.state = 'recover';
                f.timer = RECOVER + this.rng() * 0.5;
                delete f.target;
                delete f.targetRadius;
                delete f.targetDuration;
            } else if (f.state === 'recover' && f.timer <= 0) {
                f.state = 'chase';
                f.timer = 0.2 + this.rng() * 0.6;
            }
        }
        // foes do not stack on one another
        const alive = this.living();
        for (let i = 0; i < alive.length; i++) {
            for (let j = i + 1; j < alive.length; j++) {
                const a = alive[i], b = alive[j], dx = b.x - a.x, dy = b.y - a.y, d = len(dx, dy);
                if (d > 0 && d < 0.8) {
                    const push = (0.8 - d) / 2;
                    a.x -= dx / d * push; a.y -= dy / d * push;
                    b.x += dx / d * push; b.y += dy / d * push;
                }
            }
        }
        return events;
    }
}
