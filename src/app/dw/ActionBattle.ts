/**
 * Runs an ACTION battle inside BattleState (docs/COMBAT_SYSTEMS.md#action-mode): reads the keys,
 * steps the arena simulation (systems/actionCombat.ts), turns its events into hits through the
 * battle's own damage rules (the hooks), and draws the arena.
 *
 * Keys: arrows or WASD move; Z, J or SPACE attacks; C heavy attack; V guard; X, K or SHIFT dodges; 1-4 use the equipped
 * combat arts; H drinks a healing item.
 */
import { Image, Keys } from 'gtp';
import type { DwGame } from './DwGame';
import {
    ARENA_H, ARENA_W, CAST_RANGE, CAST_SPLASH, ActionArena, ActionEvent, ActionFoe, ActionInput, ActionSkill, NO_INPUT, ART_COOLDOWN_SECONDS, STRIKE_RADIUS, WINDUP,
    isRangedFoe, packSize,
} from './systems/actionCombat';
import type { Rng } from './systems/rng';
import { getArt } from './aelmoor/combatArts';
import type { MechanicId } from './aelmoor/encounters';
import { absorbActionBossBarrier, actionBossDrain, createActionBossState, stepActionBoss } from './systems/actionBoss';
import type { ActionBossEvent, ActionBossState } from './systems/actionBoss';
import { drawHostileTelegraph, drawImpactBurst, drawWeaponTrail } from './systems/actionCombatVisuals';
import { applyCombatStatus, containsPoint, stepCombatStatuses } from './systems/actionCombatEffects';
import type { CombatStatus, CombatStatusId } from './systems/actionCombatEffects';
import { spawnProjectile, stepProjectiles } from './systems/actionCombatProjectiles';
import type { CombatProjectile, ProjectileTarget } from './systems/actionCombatProjectiles';

/** What ActionBattle needs from the battle around it. */
export interface ActionHooks {
    game: DwGame;
    rng: Rng;
    enemyName: string;
    leaderMaxHp: () => number;
    leaderHp: () => number;
    healLeader?: (amount: number) => number;
    agility: number;
    boss: boolean;
    elite: boolean;
    solo?: boolean;
    foeImage: (hit: boolean) => Image;
    backdrop: () => Image;
    /** A hero blow on the leader through the classic rules. */
    strikeLeader: (mult: number) => { damage: number; dead: boolean };
    /** A hero blow's damage against a lesser pack member (not yet applied). */
    addDamage: (mult: number) => { damage: number; crit: boolean };
    /** A foe's blow on the hero (leader or pack member): applies it, returns what to show. */
    foeStrikes: (leader: boolean, multiplier?: number, guarded?: boolean) => { damage: number; dodged: boolean };
    bossMechanics?: readonly MechanicId[];
    applySkillSelf?: (skill: ActionSkill) => void;
    applySkillEnemy?: (skill: ActionSkill, leader: boolean) => void;
    partyAssist?: (deltaSeconds: number) => boolean;
    groupStatus?: () => string;
    /** Heals a share of max HP; returns the amount. */
    healHero: (pct: number) => number;
    /** Uses the best healing item in the bag; returns HP healed, or undefined when there is none. */
    drinkPotion: () => number | undefined;
    victory: () => void;
    death: () => void;
}

/** Healing items for H, best first, and the share of max HP each restores. */
export const POTIONS: [string, number][] = [ [ 'Elixir', 0.6 ], [ 'Greater Herb', 0.35 ], [ 'Herb', 0.2 ] ];

interface Floater { text: string; color: string; x: number; y: number; age: number }

/** The hero's equipped arts as action skills. */
export const skillsFromArts = (ids: string[]): ActionSkill[] => ids.map(getArt).filter((a) => !!a).slice(0, 4).map((a) => ({
    name: a.name, kind: a.kind, strike: a.nova ? 0 : a.effect.strike ?? 0, cooldown: Math.max(1, a.cooldown) * ART_COOLDOWN_SECONDS, heal: !!a.nova,
    healPct: a.effect.healPct, selfEffect: a.effect.selfEffect, enemyEffect: a.effect.enemyEffect,
}));

export class ActionBattle {
    readonly arena: ActionArena;
    private floaters: Floater[] = [];
    private projectiles: CombatProjectile[] = [];
    private readonly projectileSkills = new Map<string, { skill: number; targetId: number }>();
    private projectileSequence = 0;
    private readonly statusDamageRemainder = new Map<number, number>();
    private over = false;
    readonly bossState?: ActionBossState;
    private bossCrushMultiplier = 1;

    constructor(private readonly h: ActionHooks, skills: ActionSkill[]) {
        const adds = h.solo ? 0 : packSize({ boss: h.boss, elite: h.elite }, h.rng);
        this.bossState = h.bossMechanics?.length ? createActionBossState(h.bossMechanics) : undefined;
        this.arena = new ActionArena(skills, {
            adds, addHpShare: h.boss ? 0.15 : 0.4, leaderMaxHp: h.leaderMaxHp(), agility: h.agility, leaderRanged: isRangedFoe(h.enemyName),
        }, h.rng);
    }

    get finished(): boolean {
        return this.over;
    }

    /** Ends the action encounter when a real-time status tick defeats the hero. */
    finishByDeath(): void {
        if (this.over) return;
        this.over = true;
        this.h.death();
    }

    /** Ends the action encounter when damage-over-time defeats the last foe. */
    finishByVictory(): void {
        if (this.over) return;
        this.over = true;
        this.h.victory();
    }

    /** A status tick defeated the canonical leader; lesser enemies still have to be cleared. */
    defeatLeaderByEffects(): void {
        if (this.over || this.arena.leader.state === 'dead') return;
        this.arena.kill(this.arena.leader);
        if (!this.arena.living().length) this.finishByVictory();
    }

    /** Reads the keyboard (and gamepad, through the input manager) into an arena input. */
    readInput(): ActionInput {
        const im = this.h.game.inputManager;
        const key = (k: number, clear = false) => im.isKeyDown(k, clear);
        const dx = (im.right() || key(Keys.KEY_D) ? 1 : 0) - (im.left() || key(Keys.KEY_A) ? 1 : 0);
        const dy = (im.down() || key(Keys.KEY_S) ? 1 : 0) - (im.up() || key(Keys.KEY_W) ? 1 : 0);
        let skill: number | undefined;
        for (let i = 0; i < 4; i++) {
            if (key(Keys.KEY_1 + i, true)) {
                skill = i;
            }
        }
        return {
            dx, dy, skill,
            attack: key(Keys.KEY_Z) || key(Keys.KEY_J) || key(Keys.KEY_SPACE),
            heavy: key(Keys.KEY_C),
            guard: key(Keys.KEY_V),
            dodge: key(Keys.KEY_X, true) || key(Keys.KEY_K, true) || im.shift(true),
            potion: key(Keys.KEY_H, true),
        };
    }

    update(delta: number, input: ActionInput = this.readInput()) {
        this.floaters.forEach((f) => {
            f.age += delta;
            f.y -= delta / 1000 * 0.8;
        });
        this.floaters = this.floaters.filter((f) => f.age < 900);
        if (this.over) {
            return;
        }
        // a long frame becomes several short steps, so a slow device does not slow the fight down;
        // one-shot inputs (a skill, a dodge, a potion) count in the first step only
        let left = Math.min(delta, 1000) / 1000;
        let inp: ActionInput = input ?? NO_INPUT;
        while (left > 0) {
            const dt = Math.min(0.05, left);
            left -= dt;
            if (this.h.partyAssist?.(dt)) {
                this.arena.leader.hp = this.h.leaderHp();
                this.finishByVictory();
                return;
            }
            this.arena.leader.hp = this.h.leaderHp();
            if (this.bossState && this.arena.leader.state !== 'dead') {
                for (const event of stepActionBoss(this.bossState, dt, this.arena.leader.hp / Math.max(1, this.arena.leader.maxHp), this.arena.leader.maxHp, this.h.rng)) {
                    this.resolveBossEvent(event);
                }
            }
            this.tickAddStatuses(dt);
            for (const e of this.arena.step(dt, inp)) {
                this.resolve(e);
                if (this.over) {
                    return;
                }
            }
            this.stepMagicProjectiles(dt);
            inp = { ...inp, skill: undefined, dodge: false, potion: false };
        }
        if (!this.arena.living().length) {
            this.over = true;
            this.h.victory();
        }
    }

    /** Boss barrier is applied before canonical BattleState damage/reward hooks. */
    absorbBossBarrier(damage: number): { damage: number; absorbed: number; broke: boolean } {
        return this.bossState ? absorbActionBossBarrier(this.bossState, damage) : { damage, absorbed: 0, broke: false };
    }

    private projectileElement(name: string): string {
        if (/fire|meteor|burn/i.test(name)) return 'fire';
        if (/frost|ice/i.test(name)) return 'ice';
        if (/shock|storm|lightning/i.test(name)) return 'lightning';
        if (/holy|radiance|smite|judgement/i.test(name)) return 'holy';
        if (/poison|venom|thorn/i.test(name)) return 'poison';
        if (/void|shadow|doom|hex/i.test(name)) return 'shadow';
        return 'arcane';
    }

    private applyAddStatus(foe: ActionFoe, skill: ActionSkill): void {
        const effect = skill.enemyEffect;
        if (!effect) return;
        const statusMap: Record<string, CombatStatusId> = {
            burning: 'burn',
            venom: 'poison',
            poison: 'poison',
            bleeding: 'bleed',
            slowed: 'slow',
            frostbite: 'slow',
            stunned: 'stun',
            paralyzed: 'stun',
            weakened: 'weaken',
            vulnerable: 'vulnerable',
        };
        const id = statusMap[effect.id];
        if (!id) return;
        const status: CombatStatus = {
            id,
            duration: Math.max(0.25, effect.turns * 1.2),
            sourceId: skill.name,
        };
        if (id === 'burn' || id === 'poison' || id === 'bleed') {
            status.damagePerSecond = Math.max(1, foe.maxHp * 0.015);
        } else if (id === 'slow') {
            status.movementMultiplier = 0.55;
        } else if (id === 'vulnerable') {
            status.damageTakenMultiplier = 1.25;
        }
        applyCombatStatus({
            id: String(foe.id),
            side: 'enemy',
            x: foe.x,
            y: foe.y,
            hp: foe.hp,
            statuses: foe.statuses,
        }, status);
    }

    private tickAddStatuses(deltaSeconds: number): void {
        for (const foe of this.arena.foes) {
            if (foe.leader || foe.state === 'dead' || !foe.statuses.length) {
                if (!foe.statuses.length) this.statusDamageRemainder.delete(foe.id);
                continue;
            }
            const target = {
                id: String(foe.id),
                side: 'enemy' as const,
                x: foe.x,
                y: foe.y,
                hp: foe.hp,
                statuses: foe.statuses,
            };
            const damage = stepCombatStatuses(target, deltaSeconds);
            foe.statuses = target.statuses;
            if (damage <= 0) {
                if (!foe.statuses.length) this.statusDamageRemainder.delete(foe.id);
                continue;
            }
            const accumulated = damage + (this.statusDamageRemainder.get(foe.id) ?? 0);
            const dealt = Math.min(foe.hp, Math.floor(accumulated));
            this.statusDamageRemainder.set(foe.id, accumulated - dealt);
            if (dealt <= 0) continue;
            foe.hp -= dealt;
            foe.flash = 0.15;
            this.float(`-${dealt} DOT`, '#ff9a52', foe.x, foe.y);
            if (foe.hp <= 0) this.arena.kill(foe);
        }
    }

    private stepMagicProjectiles(deltaSeconds: number): void {
        const targets: ProjectileTarget[] = this.arena.living().map((foe) => ({
            id: String(foe.id),
            faction: 'enemy',
            x: foe.x,
            y: foe.y,
            radius: 0.28,
            hp: foe.hp,
            alive: foe.state !== 'dead',
        }));
        const hits = stepProjectiles(this.projectiles, deltaSeconds, targets);
        for (const hit of hits) {
            const metadata = this.projectileSkills.get(hit.projectileId);
            this.projectileSkills.delete(hit.projectileId);
            if (!metadata) continue;
            const primary = this.arena.foes.find((foe) => foe.id === metadata.targetId);
            const skill = this.arena.skills[metadata.skill];
            if (!primary || !skill) continue;
            const impact = { kind: 'circle' as const, x: hit.x, y: hit.y, radius: CAST_SPLASH };
            for (const foe of this.arena.living()) {
                if (containsPoint(impact, foe.x, foe.y, 0.18)) {
                    this.resolve({
                        kind: 'hit',
                        foe,
                        mult: foe === primary ? skill.strike : skill.strike * 0.6,
                        skill: metadata.skill,
                    });
                }
            }
            this.float(skill.name, '#b9a0ff', hit.x, hit.y);
        }
        this.projectiles = this.projectiles.filter((projectile) => projectile.active);
        const activeIds = new Set(this.projectiles.map((projectile) => projectile.id));
        for (const id of this.projectileSkills.keys()) {
            if (!activeIds.has(id)) this.projectileSkills.delete(id);
        }
    }

    private resolveBossEvent(event: ActionBossEvent) {
        const h = this.arena.hero;
        const boss = this.arena.leader;
        if (event.type === 'charge') {
            boss.state = 'windup';
            boss.timer = event.duration;
            boss.targetDuration = event.duration;
            boss.target = { x: h.x, y: h.y };
            boss.targetRadius = event.radius;
            this.float(event.message, '#ff6b6b', boss.x, boss.y);
        } else if (event.type === 'crush') {
            this.bossCrushMultiplier = event.power;
        } else if (event.type === 'drain') {
            const restored = this.h.healLeader?.(event.amount) ?? event.amount;
            boss.hp = Math.min(boss.maxHp, this.h.leaderHp() + (this.h.healLeader ? 0 : restored));
            this.float(`+${restored} DRAIN`, '#9dff9d', boss.x, boss.y);
        } else {
            this.float(event.message, event.type === 'enrage' || event.type === 'frenzy' ? '#ff5b5b' : '#ffd36a', boss.x, boss.y);
        }
    }

    private float(text: string, color: string, x: number, y: number) {
        this.floaters.push({ text, color, x: x + (this.h.rng() - 0.5) * 0.4, y: y - 0.6, age: 0 });
    }

    private resolve(e: ActionEvent) {
        const h = this.h, hero = this.arena.hero;
        switch (e.kind) {
            case 'projectile': {
                const dx = e.foe.x - hero.x;
                const dy = e.foe.y - hero.y;
                const distance = Math.hypot(dx, dy);
                if (distance <= 0.001) {
                    this.resolve({ kind: 'hit', foe: e.foe, mult: this.arena.skills[e.skill].strike, skill: e.skill });
                    break;
                }
                const id = `spell-${++this.projectileSequence}`;
                const element = this.projectileElement(this.arena.skills[e.skill].name);
                const projectile = spawnProjectile({
                    id,
                    ownerId: 'hero',
                    faction: 'player',
                    x: hero.x,
                    y: hero.y,
                    velocityX: dx / distance * 10,
                    velocityY: dy / distance * 10,
                    radius: 0.16,
                    maxDistance: Math.min(CAST_RANGE, distance + 0.3),
                    damage: 0,
                    damageType: element,
                    hitFactions: [ 'enemy' ],
                    ttl: 1.25,
                });
                this.projectiles.push(projectile);
                this.projectileSkills.set(id, { skill: e.skill, targetId: e.foe.id });
                break;
            }
            case 'swing':
                h.game.audio.playSound(e.skill === undefined ? 'attack' : 'hit');
                if (e.skill !== undefined) h.applySkillSelf?.(this.arena.skills[e.skill]);
                break;
            case 'hit': {
                if (e.foe.state === 'dead') {
                    break;
                }
                hero.combo = Math.min(99, hero.combo + 1);
                hero.comboTime = 1.5;
                if (e.foe.leader) {
                    const r = h.strikeLeader(e.mult);
                    if (e.skill !== undefined && r.damage > 0) h.applySkillEnemy?.(this.arena.skills[e.skill], true);
                    e.foe.hp = h.leaderHp();
                    e.foe.flash = 0.15;
                    this.float(r.damage > 0 ? String(r.damage) : 'MISS', r.damage > 0 ? '#fff' : '#aaa', e.foe.x, e.foe.y);
                    if (r.dead) {
                        this.arena.kill(e.foe);
                    }
                } else {
                    if (e.skill !== undefined) this.applyAddStatus(e.foe, this.arena.skills[e.skill]);
                    const r = h.addDamage(e.mult);
                    const vulnerable = e.foe.statuses.find((status) => status.id === 'vulnerable' && status.duration > 0);
                    const damage = vulnerable ? Math.round(r.damage * (vulnerable.damageTakenMultiplier ?? 1.25)) : r.damage;
                    e.foe.hp = Math.max(0, e.foe.hp - damage);
                    e.foe.flash = 0.15;
                    this.float(r.crit ? `${damage}!` : String(damage), r.crit ? '#ffd84a' : '#fff', e.foe.x, e.foe.y);
                    if (e.foe.hp <= 0) {
                        this.arena.kill(e.foe);
                    }
                }
                break;
            }
            case 'heal': {
                h.applySkillSelf?.(this.arena.skills[e.skill]);
                const n = h.healHero((this.arena.skills[e.skill].healPct ?? 25) / 100);
                this.float(`+${n}`, '#5fd35f', hero.x, hero.y);
                break;
            }
            case 'buff':
                h.applySkillSelf?.(this.arena.skills[e.skill]);
                this.float(this.arena.skills[e.skill].name, '#8fd0ff', hero.x, hero.y);
                break;
            case 'whiff':
                this.float('NO TARGET', '#aaa', hero.x, hero.y);
                break;
            case 'potion': {
                const n = h.drinkPotion();
                this.float(n === undefined ? 'NO POTION' : `+${n}`, n === undefined ? '#aaa' : '#5fd35f', hero.x, hero.y);
                break;
            }
            case 'telegraph':
                break;
            case 'evade':
                if (e.foe.leader) this.bossCrushMultiplier = 1;
                if (this.arena.invulnerable) {
                    this.float('DODGE', '#8fd0ff', hero.x, hero.y);
                }
                break;
            case 'strike': {
                const weakened = e.foe.statuses.some((status) => status.id === 'weaken' && status.duration > 0);
                const multiplier = (e.foe.leader ? this.bossCrushMultiplier * (this.bossState?.attackMultiplier ?? 1) : 1) * (weakened ? 0.75 : 1);
                const r = h.foeStrikes(e.foe.leader, multiplier, !!e.guarded);
                if (e.foe.leader) this.bossCrushMultiplier = 1;
                if (this.bossState && e.foe.leader && r.damage > 0) {
                    const healed = actionBossDrain(this.bossState, r.damage);
                    if (healed > 0) {
                        const restored = h.healLeader?.(healed) ?? healed;
                        this.arena.leader.hp = Math.min(this.arena.leader.maxHp, h.leaderHp() + (h.healLeader ? 0 : restored));
                        this.float(`+${restored} DRAIN`, '#9dff9d', this.arena.leader.x, this.arena.leader.y);
                    }
                }
                this.float(r.dodged ? 'DODGE' : `-${r.damage}`, r.dodged ? '#8fd0ff' : '#ff5b5b', hero.x, hero.y);
                if (!r.dodged && h.game.hero.isDead()) {
                    this.over = true;
                    h.death();
                }
                break;
            }
        }
    }

    // ------------------------------------------------------------------------------ drawing

    render(ctx: CanvasRenderingContext2D) {
        const game = this.h.game;
        const W = game.getWidth(), H = game.getHeight(), sc = game.scale;
        const hudH = 46 * sc;
        const cell = Math.min(W / ARENA_W, (H - hudH) / ARENA_H);
        const ox = (W - cell * ARENA_W) / 2, oy = Math.max(2 * sc, (H - hudH - cell * ARENA_H) / 2);
        const px = (x: number) => ox + x * cell, py = (y: number) => oy + y * cell;

        ctx.save();
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, W, H);
        ctx.imageSmoothingEnabled = false;
        const bg = this.h.backdrop();
        bg.drawScaled(ctx, ox, oy, cell * ARENA_W, cell * ARENA_H);
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.fillRect(ox, oy, cell * ARENA_W, cell * ARENA_H);
        ctx.strokeStyle = '#c9a44a';
        ctx.lineWidth = sc;
        ctx.strokeRect(ox, oy, cell * ARENA_W, cell * ARENA_H);

        // Reusable hostile AoE telegraph: stable danger boundary plus a filling warning ring.
        for (const f of this.arena.living()) {
            if (f.state === 'windup' && f.target) {
                const done = Math.max(0, Math.min(1, 1 - Math.max(0, f.timer) / (f.targetDuration ?? WINDUP)));
                drawHostileTelegraph(ctx, px(f.target.x), py(f.target.y), (f.targetRadius ?? STRIKE_RADIUS) * cell, done);
            }
        }

        // Moving spell projectiles are rendered in the same arena coordinate space as foes.
        for (const projectile of this.projectiles) {
            const color = projectile.damageType === 'fire' ? '#ff7138' :
                projectile.damageType === 'ice' ? '#8deaff' :
                    projectile.damageType === 'lightning' ? '#fff36a' :
                        projectile.damageType === 'holy' ? '#fff4bd' :
                            projectile.damageType === 'poison' ? '#9be35b' :
                                projectile.damageType === 'shadow' ? '#a58acb' : '#c49aff';
            ctx.save();
            ctx.strokeStyle = color;
            ctx.fillStyle = color;
            ctx.globalAlpha = 0.8;
            ctx.lineWidth = Math.max(1, cell * 0.07);
            ctx.beginPath();
            ctx.moveTo(px(projectile.x - projectile.velocityX * 0.055), py(projectile.y - projectile.velocityY * 0.055));
            ctx.lineTo(px(projectile.x), py(projectile.y));
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(px(projectile.x), py(projectile.y), Math.max(2, cell * 0.13), 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        }

        // foes
        for (const f of this.arena.foes) {
            if (f.state === 'dead') {
                continue;
            }
            this.paintFoe(ctx, f, px(f.x), py(f.y), cell);
            if (f.flash > 0) {
                drawImpactBurst(ctx, px(f.x), py(f.y), cell * 0.62, 'arcane', 1 - f.flash / 0.15);
            }
        }

        // hero
        const hero = this.arena.hero;
        this.paintHero(ctx, px(hero.x), py(hero.y), cell);

        // floating numbers
        ctx.font = `${8 * sc}px monospace`;
        ctx.textAlign = 'center';
        for (const f of this.floaters) {
            ctx.globalAlpha = Math.max(0, 1 - f.age / 900);
            ctx.fillStyle = '#000';
            ctx.fillText(f.text, px(f.x) + sc, py(f.y) + sc);
            ctx.fillStyle = f.color;
            ctx.fillText(f.text, px(f.x), py(f.y));
        }
        ctx.globalAlpha = 1;
        this.paintHud(ctx, W, H, hudH, sc);
        ctx.restore();
    }

    private paintFoe(ctx: CanvasRenderingContext2D, f: ActionFoe, x: number, y: number, cell: number) {
        const img = this.h.foeImage(f.flash > 0);
        const size = cell * (f.leader ? 1.6 : 1.1);
        const w = size * Math.min(1.4, img.width / Math.max(1, img.height)), h = size;
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.beginPath();
        ctx.ellipse(x, y + h * 0.42, w * 0.4, h * 0.1, 0, 0, Math.PI * 2);
        ctx.fill();
        if (!f.leader) {
            ctx.globalAlpha = 0.85;
        }
        img.drawScaled(ctx, x - w / 2, y - h / 2, w, h);
        ctx.globalAlpha = 1;
        // health bar
        const bw = w * 0.9, bh = Math.max(2, cell * 0.08);
        ctx.fillStyle = '#300';
        ctx.fillRect(x - bw / 2, y - h / 2 - bh * 2, bw, bh);
        ctx.fillStyle = f.leader ? '#e0483c' : '#c07a3a';
        ctx.fillRect(x - bw / 2, y - h / 2 - bh * 2, bw * Math.max(0, f.hp / Math.max(1, f.maxHp)), bh);
    }

    private paintHero(ctx: CanvasRenderingContext2D, x: number, y: number, cell: number) {
        const game = this.h.game, hero = this.arena.hero, tile = game.getTileSize();
        let sheet: { drawSprite?: (c: CanvasRenderingContext2D, x: number, y: number, row: number, col: number) => void } | undefined;
        try {
            sheet = game.assets.get('hero');
        } catch {
            sheet = undefined; // not loaded (tests, or a failed download): a plain marker instead
        }
        const size = cell * 1.2;
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.beginPath();
        ctx.ellipse(x, y + size * 0.42, size * 0.3, size * 0.08, 0, 0, Math.PI * 2);
        ctx.fill();
        if (hero.dodging > 0) {
            ctx.globalAlpha = 0.5;
        }
        // facing column: south 0, west 2, north 4, east 6 (two frames each), as on the map
        const col = Math.abs(hero.faceX) > Math.abs(hero.faceY) ? hero.faceX < 0 ? 2 : 6 : hero.faceY < 0 ? 4 : 0;
        const frame = Math.floor(this.arena.time * 6) % 2;
        if (sheet?.drawSprite) {
            ctx.save();
            ctx.translate(x - size / 2, y - size / 2);
            ctx.scale(size / tile, size / tile);
            sheet.drawSprite(ctx, 0, 0, Math.max(0, Math.min(7, game.heroLook ?? 0)), col + frame);
            ctx.restore();
        } else {
            ctx.fillStyle = '#4aa3ff';
            ctx.fillRect(x - size / 3, y - size / 2, size * 2 / 3, size);
        }
        ctx.globalAlpha = 1;
        // Animated weapon trail: directional double arc with a heavier strike accent.
        if (hero.swing > 0) {
            const progress = Math.max(0, Math.min(1, 1 - hero.swing / 0.36));
            drawWeaponTrail(ctx, x, y, cell, hero.faceX, hero.faceY, progress, hero.heavyCd > 0.75);
        }
    }

    private paintHud(ctx: CanvasRenderingContext2D, width: number, height: number, hudH: number, sc: number) {
        const game = this.h.game, hero = game.hero, a = this.arena.hero;
        const top = height - hudH, r = hudH * 0.42;
        ctx.fillStyle = 'rgba(10,8,6,0.9)';
        ctx.fillRect(0, top, width, hudH);
        const globe = (cx: number, value: number, max: number, color: string, label: string) => {
            const pct = Math.max(0, Math.min(1, value / Math.max(1, max)));
            ctx.save();
            ctx.beginPath();
            ctx.arc(cx, top + hudH / 2, r, 0, Math.PI * 2);
            ctx.fillStyle = '#1a1210';
            ctx.fill();
            ctx.clip();
            ctx.fillStyle = color;
            ctx.fillRect(cx - r, top + hudH / 2 + r - 2 * r * pct, 2 * r, 2 * r * pct);
            ctx.restore();
            ctx.strokeStyle = '#c9a44a';
            ctx.lineWidth = sc;
            ctx.beginPath();
            ctx.arc(cx, top + hudH / 2, r, 0, Math.PI * 2);
            ctx.stroke();
            ctx.fillStyle = '#fff';
            ctx.font = `${6 * sc}px monospace`;
            ctx.textAlign = 'center';
            ctx.fillText(`${label} ${Math.max(0, Math.round(value))}`, cx, top + hudH / 2 + 2 * sc);
        };
        globe(r + 6 * sc, hero.hp, hero.maxHp, '#b3201c', 'HP');
        globe(width - r - 6 * sc, hero.mp, hero.maxMp, '#2a4fc0', 'MP');
        const groupStatus = this.h.groupStatus?.();
        if (groupStatus) {
            ctx.fillStyle = '#9dd0ff';
            ctx.font = `${5 * sc}px monospace`;
            ctx.textAlign = 'center';
            ctx.fillText(groupStatus, width / 2, top + 14 * sc);
        }
        if (a.combo > 1) {
            ctx.fillStyle = '#ffe27a';
            ctx.font = `bold ${7 * sc}px monospace`;
            ctx.textAlign = 'center';
            ctx.fillText(`${a.combo} HIT COMBO`, width / 2, top + 7 * sc);
        }
        if (this.bossState) {
            const status = [ `PHASE ${this.bossState.phase}`, this.bossState.charging ? 'CHARGING' : '', this.bossState.enraged ? 'ENRAGED' : '', this.bossState.barrier > 0 ? `BARRIER ${this.bossState.barrier}` : '' ].filter(Boolean).join('  ');
            ctx.fillStyle = this.bossState.enraged ? '#ff6b6b' : '#ffd36a';
            ctx.font = `${5 * sc}px monospace`;
            ctx.textAlign = 'center';
            ctx.fillText(status, width / 2, top + hudH - 2 * sc);
        }

        // action bar: attack, dodge, the arts, potion
        const slots: { key: string; name: string; cd: number; max: number }[] = [
            { key: 'Z', name: 'ATTACK', cd: a.attackCd, max: 0.45 },
            { key: 'C', name: 'HEAVY', cd: a.heavyCd, max: 1.15 },
            { key: 'V', name: 'GUARD', cd: 0, max: 1 },
            { key: 'X', name: 'DODGE', cd: a.dodgeCd, max: 1.1 },
            ...this.arena.skills.map((s, i) => ({ key: String(i + 1), name: s.name, cd: a.skillCd[i], max: s.cooldown })),
            { key: 'H', name: 'POTION', cd: a.potionCd, max: 4 },
        ];
        const sw = Math.min(46 * sc, (width - 4 * r - 30 * sc) / slots.length - 3 * sc), sh = hudH * 0.7;
        let x = (width - slots.length * (sw + 3 * sc)) / 2;
        for (const s of slots) {
            ctx.fillStyle = '#231a14';
            ctx.fillRect(x, top + (hudH - sh) / 2, sw, sh);
            if (s.cd > 0) {
                ctx.fillStyle = 'rgba(0,0,0,0.65)';
                ctx.fillRect(x, top + (hudH - sh) / 2, sw, sh * Math.min(1, s.cd / s.max));
            }
            ctx.strokeStyle = s.cd > 0 ? '#5a4a30' : '#c9a44a';
            ctx.strokeRect(x, top + (hudH - sh) / 2, sw, sh);
            ctx.fillStyle = '#ffd84a';
            ctx.font = `${6 * sc}px monospace`;
            ctx.textAlign = 'left';
            ctx.fillText(s.key, x + 2 * sc, top + (hudH - sh) / 2 + 7 * sc);
            ctx.fillStyle = '#ddd';
            ctx.font = `${5 * sc}px monospace`;
            ctx.textAlign = 'center';
            ctx.fillText(s.name.substring(0, 8), x + sw / 2, top + (hudH + sh) / 2 - 3 * sc);
            x += sw + 3 * sc;
        }
    }
}
