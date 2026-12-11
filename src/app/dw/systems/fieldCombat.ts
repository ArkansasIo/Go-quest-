/* eslint-disable @stylistic/arrow-parens, @stylistic/array-bracket-spacing, @stylistic/brace-style, @stylistic/no-extra-parens, @typescript-eslint/prefer-optional-chain */
/**
 * Field-combat simulation for roaming maps.
 *
 * Coordinates are measured in map tiles. Collision is supplied by the map adapter so this
 * module stays independent of Tiled internals and can be tested deterministically.
 */
import type { Rng } from './rng';

export interface FieldPoint { x: number; y: number }
export type FieldEnemyState = 'idle' | 'chase' | 'windup' | 'recover' | 'dead';
export interface FieldEnemy {
    id: number; kind: string; x: number; y: number; hp: number; maxHp: number;
    speed: number; radius: number; damage: number; ranged: boolean; state: FieldEnemyState;
    timer: number; flash: number; target?: FieldPoint;
}
export interface FieldProjectile {
    id: number; owner: 'hero' | 'enemy'; x: number; y: number; vx: number; vy: number;
    damage: number; radius: number; ttl: number; color: string;
}
export interface FieldZone {
    id: number; x: number; y: number; radius: number; damage: number; ttl: number;
    tick: number; interval: number; owner: 'hero' | 'enemy'; color: string;
}
export interface FieldCombatInput {
    moveX?: number; moveY?: number; attack?: boolean; heavy?: boolean; dodge?: boolean;
    guard?: boolean; projectile?: boolean; area?: boolean;
}
export interface FieldCombatSnapshot {
    version: 1;
    hero: FieldCombatWorld['hero'];
    enemies: FieldEnemy[];
    projectiles: FieldProjectile[];
    zones: FieldZone[];
    nextId: number;
}
export interface FieldCombatConfig {
    moveSpeed?: number; attackRange?: number; attackArcCos?: number; attackCooldown?: number;
    heavyCooldown?: number; dodgeSpeed?: number; dodgeDuration?: number; enemyAggroRange?: number;
    projectileSpeed?: number; projectileRange?: number; areaRadius?: number;
}
export type FieldCombatEvent =
    | { type: 'hero-hit'; enemyId: number; damage: number; killed: boolean }
    | { type: 'enemy-hit'; damage: number; guarded: boolean }
    | { type: 'projectile-hit'; projectileId: number; enemyId: number; damage: number; killed: boolean }
    | { type: 'area-hit'; zoneId: number; enemyId: number; damage: number; killed: boolean }
    | { type: 'enemy-windup'; enemyId: number; target: FieldPoint }
    | { type: 'enemy-defeated'; enemyId: number }
    | { type: 'dodge' };

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
const length = (x: number, y: number) => Math.hypot(x, y);
const DEFAULTS: Required<FieldCombatConfig> = {
    moveSpeed: 4.5, attackRange: 1.35, attackArcCos: 0.35, attackCooldown: 0.38,
    heavyCooldown: 1.1, dodgeSpeed: 11, dodgeDuration: 0.2, enemyAggroRange: 7,
    projectileSpeed: 8, projectileRange: 8, areaRadius: 2.1,
};

export class FieldCombatWorld {
    readonly enemies: FieldEnemy[] = [];
    readonly projectiles: FieldProjectile[] = [];
    readonly zones: FieldZone[] = [];
    readonly hero: { x: number; y: number; faceX: number; faceY: number; hp: number; maxHp: number; invulnerable: number; guard: number; combo: number; comboTimer: number };
    private nextId = 1;
    private attackCd = 0;
    private heavyCd = 0;
    private dodgeTime = 0;
    private dodgeCd = 0;
    private projectileCd = 0;
    private areaCd = 0;
    private readonly cfg: Required<FieldCombatConfig>;

    constructor(
        hero: { x: number; y: number; hp: number; maxHp: number },
        private readonly rng: Rng,
        config: FieldCombatConfig = {},
    ) {
        this.cfg = { ...DEFAULTS, ...config };
        this.hero = { ...hero, faceX: 0, faceY: 1, invulnerable: 0, guard: 0, combo: 0, comboTimer: 0 };
    }

    /** A versioned, JSON-safe snapshot for map transitions and save slots. */
    snapshot(): FieldCombatSnapshot {
        return {
            version: 1,
            hero: { ...this.hero },
            enemies: this.enemies.map(e => ({ ...e, target: e.target ? { ...e.target } : undefined })),
            projectiles: this.projectiles.map(p => ({ ...p })),
            zones: this.zones.map(z => ({ ...z })),
            nextId: this.nextId,
        };
    }

    /** Restore validated combat state; unknown versions and malformed coordinates are rejected. */
    restore(snapshot: FieldCombatSnapshot): void {
        if (!snapshot || snapshot.version !== 1 || !snapshot.hero || !Array.isArray(snapshot.enemies) ||
            !Array.isArray(snapshot.projectiles) || !Array.isArray(snapshot.zones)) {
            throw new Error('Unsupported or malformed field-combat save data');
        }
        const finite = (n: number) => Number.isFinite(n);
        if (![snapshot.hero.x, snapshot.hero.y, snapshot.hero.hp, snapshot.hero.maxHp].every(finite) ||
            snapshot.enemies.some(e => ![e.x, e.y, e.hp, e.maxHp, e.speed].every(finite)) ||
            snapshot.projectiles.some(p => ![p.x, p.y, p.vx, p.vy, p.ttl].every(finite))) {
            throw new Error('Field-combat save contains invalid numeric state');
        }
        Object.assign(this.hero, snapshot.hero);
        this.enemies.splice(0, this.enemies.length, ...snapshot.enemies.map(e => ({ ...e, target: e.target ? { ...e.target } : undefined })));
        this.projectiles.splice(0, this.projectiles.length, ...snapshot.projectiles.map(p => ({ ...p })));
        this.zones.splice(0, this.zones.length, ...snapshot.zones.map(z => ({ ...z })));
        const highest = Math.max(0, ...this.enemies.map(e => e.id), ...this.projectiles.map(p => p.id), ...this.zones.map(z => z.id));
        this.nextId = Math.max(highest + 1, Math.floor(snapshot.nextId));
    }

    spawnEnemy(args: Partial<Omit<FieldEnemy, 'id' | 'state'>> & Pick<FieldEnemy, 'kind' | 'x' | 'y' | 'hp'>): FieldEnemy {
        const maxHp = Math.max(1, args.maxHp ?? args.hp);
        const enemy: FieldEnemy = {
            id: this.nextId++, kind: args.kind, x: args.x, y: args.y, hp: clamp(args.hp, 0, maxHp), maxHp,
            speed: args.speed ?? 1.8, radius: args.radius ?? 0.32, damage: args.damage ?? 5,
            ranged: args.ranged ?? false, state: args.hp > 0 ? 'idle' : 'dead',
            timer: args.timer ?? 0.2 + this.rng() * 0.4, flash: 0,
        };
        this.enemies.push(enemy);
        return enemy;
    }

    spawnProjectile(args: Omit<FieldProjectile, 'id'>): FieldProjectile {
        const p = { ...args, id: this.nextId++ };
        this.projectiles.push(p);
        return p;
    }

    createArea(args: Omit<FieldZone, 'id'>): FieldZone {
        const zone = { ...args, id: this.nextId++ };
        this.zones.push(zone);
        return zone;
    }

    /** One deterministic simulation step. blocked() should test a circle against solid map tiles. */
    step(deltaSeconds: number, input: FieldCombatInput, blocked: (x: number, y: number, radius: number) => boolean): FieldCombatEvent[] {
        const dt = clamp(deltaSeconds, 0, 0.05);
        const events: FieldCombatEvent[] = [];
        this.attackCd = Math.max(0, this.attackCd - dt);
        this.heavyCd = Math.max(0, this.heavyCd - dt);
        this.dodgeCd = Math.max(0, this.dodgeCd - dt);
        this.projectileCd = Math.max(0, this.projectileCd - dt);
        this.areaCd = Math.max(0, this.areaCd - dt);
        this.dodgeTime = Math.max(0, this.dodgeTime - dt);
        this.hero.invulnerable = Math.max(0, this.hero.invulnerable - dt);
        this.hero.guard = input.guard ? 0.12 : Math.max(0, this.hero.guard - dt);
        this.hero.comboTimer = Math.max(0, this.hero.comboTimer - dt);
        if (this.hero.comboTimer === 0) this.hero.combo = 0;

        const moveX = input.moveX ?? 0, moveY = input.moveY ?? 0;
        const ml = length(moveX, moveY);
        if (ml > 0) { this.hero.faceX = moveX / ml; this.hero.faceY = moveY / ml; }
        if (input.dodge && this.dodgeCd <= 0) {
            this.dodgeTime = this.cfg.dodgeDuration; this.dodgeCd = 0.85;
            this.hero.invulnerable = this.cfg.dodgeDuration; events.push({ type: 'dodge' });
        }
        const speed = this.dodgeTime > 0 ? this.cfg.dodgeSpeed : this.cfg.moveSpeed;
        const mx = ml ? moveX / ml : 0, my = ml ? moveY / ml : 0;
        this.moveCircle(this.hero, mx * speed * dt, my * speed * dt, 0.28, blocked);

        if (input.attack && this.attackCd <= 0) {
            this.attackCd = this.cfg.attackCooldown;
            this.hero.combo = this.hero.combo >= 3 ? 1 : this.hero.combo + 1;
            this.hero.comboTimer = 0.9;
            const mult = this.hero.combo === 3 ? 1.4 : this.hero.combo === 2 ? 1.15 : 1;
            for (const e of this.enemies) if (this.alive(e) && this.inFront(e, this.cfg.attackRange, this.cfg.attackArcCos)) {
                this.damageEnemy(e, Math.max(1, Math.round(10 * mult)), 'hero-hit', events);
            }
        }
        if (input.heavy && this.heavyCd <= 0) {
            this.heavyCd = this.cfg.heavyCooldown; this.hero.combo = 0; this.hero.comboTimer = 0;
            for (const e of this.enemies) if (this.alive(e) && this.inFront(e, this.cfg.attackRange * 1.45, -0.15)) {
                this.damageEnemy(e, 18, 'hero-hit', events);
            }
        }
        if (input.projectile && this.projectileCd <= 0) {
            this.projectileCd = 0.65;
            this.spawnProjectile({ owner: 'hero', x: this.hero.x + this.hero.faceX * 0.35, y: this.hero.y + this.hero.faceY * 0.35,
                vx: this.hero.faceX * this.cfg.projectileSpeed, vy: this.hero.faceY * this.cfg.projectileSpeed,
                damage: 14, radius: 0.16, ttl: this.cfg.projectileRange / this.cfg.projectileSpeed, color: '#7bdcff' });
        }
        if (input.area && this.areaCd <= 0) {
            this.areaCd = 3.5;
            this.createArea({ owner: 'hero', x: this.hero.x, y: this.hero.y, radius: this.cfg.areaRadius,
                damage: 7, ttl: 0.8, tick: 0, interval: 0.25, color: '#ffb34d' });
        }

        this.stepEnemies(dt, blocked, events);
        this.stepProjectiles(dt, blocked, events);
        this.stepZones(dt, events);
        return events;
    }

    private moveCircle(point: { x: number; y: number }, dx: number, dy: number, radius: number, blocked: (x: number, y: number, radius: number) => boolean) {
        const nx = point.x + dx;
        if (!blocked(nx, point.y, radius)) point.x = nx;
        const ny = point.y + dy;
        if (!blocked(point.x, ny, radius)) point.y = ny;
    }

    private alive(e: FieldEnemy) { return e.state !== 'dead' && e.hp > 0; }
    private inFront(e: FieldEnemy, range: number, arc: number) {
        const dx = e.x - this.hero.x, dy = e.y - this.hero.y, d = length(dx, dy);
        return d <= range + e.radius && d > 0 && (dx * this.hero.faceX + dy * this.hero.faceY) / d >= arc;
    }
    private damageEnemy(e: FieldEnemy, damage: number, type: 'hero-hit', events: FieldCombatEvent[]) {
        e.hp = Math.max(0, e.hp - damage); e.flash = 0.16;
        const killed = e.hp === 0;
        if (killed) { e.state = 'dead'; events.push({ type: 'enemy-defeated', enemyId: e.id }); }
        events.push({ type, enemyId: e.id, damage, killed });
    }

    private stepEnemies(dt: number, blocked: (x: number, y: number, radius: number) => boolean, events: FieldCombatEvent[]) {
        for (const e of this.enemies) {
            if (!this.alive(e)) continue;
            e.flash = Math.max(0, e.flash - dt); e.timer -= dt;
            const dx = this.hero.x - e.x, dy = this.hero.y - e.y, d = length(dx, dy);
            if (e.state === 'idle' && d <= this.cfg.enemyAggroRange) e.state = 'chase';
            if (e.state === 'chase') {
                const reach = e.ranged ? 4.5 : 0.9;
                if (d > reach && d > 0) this.moveCircle(e, dx / d * e.speed * dt, dy / d * e.speed * dt, e.radius, blocked);
                if (d <= reach && e.timer <= 0) {
                    e.state = 'windup'; e.timer = e.ranged ? 0.75 : 0.55;
                    e.target = { x: this.hero.x, y: this.hero.y };
                    events.push({ type: 'enemy-windup', enemyId: e.id, target: e.target });
                }
            } else if (e.state === 'windup' && e.timer <= 0) {
                const target = e.target ?? { x: e.x, y: e.y };
                const hit = length(this.hero.x - target.x, this.hero.y - target.y) <= (e.ranged ? 0.7 : 0.85) && this.hero.invulnerable <= 0;
                if (e.ranged) {
                    const vx = this.hero.x - e.x, vy = this.hero.y - e.y, magnitude = Math.max(0.0001, length(vx, vy));
                    this.spawnProjectile({ owner: 'enemy', x: e.x, y: e.y, vx: vx / magnitude * 5, vy: vy / magnitude * 5,
                        damage: e.damage, radius: 0.14, ttl: 2.2, color: '#ff775e' });
                } else if (hit) {
                    const toward = (e.x - this.hero.x) * this.hero.faceX + (e.y - this.hero.y) * this.hero.faceY;
                    const guarded = this.hero.guard > 0 && toward > 0;
                    const damage = guarded ? Math.max(0, Math.floor(e.damage * 0.2)) : e.damage;
                    this.hero.hp = Math.max(0, this.hero.hp - damage);
                    events.push({ type: 'enemy-hit', damage, guarded });
                }
                e.state = 'recover'; e.timer = 0.55; delete e.target;
            } else if (e.state === 'recover' && e.timer <= 0) {
                e.state = 'chase'; e.timer = 0.25 + this.rng() * 0.35;
            }
        }
    }

    private stepProjectiles(dt: number, blocked: (x: number, y: number, radius: number) => boolean, events: FieldCombatEvent[]) {
        for (const p of this.projectiles) {
            p.ttl -= dt; p.x += p.vx * dt; p.y += p.vy * dt;
            if (p.owner === 'hero') {
                const target = this.enemies.find(e => this.alive(e) && length(e.x - p.x, e.y - p.y) <= e.radius + p.radius);
                if (target) {
                    const damage = p.damage; this.damageEnemy(target, damage, 'hero-hit', events);
                    events.push({ type: 'projectile-hit', projectileId: p.id, enemyId: target.id, damage, killed: !this.alive(target) });
                    p.ttl = 0;
                }
            } else if (length(this.hero.x - p.x, this.hero.y - p.y) <= 0.28 + p.radius && this.hero.invulnerable <= 0) {
                const toward = (p.x - this.hero.x) * this.hero.faceX + (p.y - this.hero.y) * this.hero.faceY;
                const guarded = this.hero.guard > 0 && toward > 0;
                const damage = guarded ? Math.max(0, Math.floor(p.damage * 0.2)) : p.damage;
                this.hero.hp = Math.max(0, this.hero.hp - damage);
                events.push({ type: 'enemy-hit', damage, guarded });
                p.ttl = 0;
            }
            if (blocked(p.x, p.y, p.radius)) p.ttl = 0;
        }
        for (let i = this.projectiles.length - 1; i >= 0; i--) if (this.projectiles[i].ttl <= 0) this.projectiles.splice(i, 1);
    }

    private stepZones(dt: number, events: FieldCombatEvent[]) {
        for (const z of this.zones) {
            z.ttl -= dt; z.tick -= dt;
            if (z.tick <= 0 && z.owner === 'hero') {
                z.tick = z.interval;
                for (const e of this.enemies) if (this.alive(e) && length(e.x - z.x, e.y - z.y) <= z.radius + e.radius) {
                    const before = e.hp; this.damageEnemy(e, z.damage, 'hero-hit', events);
                    events.push({ type: 'area-hit', zoneId: z.id, enemyId: e.id, damage: before - e.hp, killed: !this.alive(e) });
                }
            }
        }
        for (let i = this.zones.length - 1; i >= 0; i--) if (this.zones[i].ttl <= 0) this.zones.splice(i, 1);
    }
}

/** Deterministic spawn helper: no enemies in safe maps and no random placement inside solid tiles. */
export const spawnFieldPack = (
    world: FieldCombatWorld, args: { kind: string; center: FieldPoint; count: number; radius: number; hp: number; speed?: number; damage?: number },
    blocked: (x: number, y: number, radius: number) => boolean,
): FieldEnemy[] => {
    const spawned: FieldEnemy[] = [];
    const count = clamp(Math.floor(args.count), 0, 12);
    for (let i = 0; i < count; i++) {
        const angle = i / Math.max(1, count) * Math.PI * 2;
        const distance = args.radius * (0.55 + worldRandomOffset(i));
        const x = args.center.x + Math.cos(angle) * distance;
        const y = args.center.y + Math.sin(angle) * distance;
        if (!blocked(x, y, 0.32)) spawned.push(world.spawnEnemy({ kind: args.kind, x, y, hp: args.hp, speed: args.speed, damage: args.damage }));
    }
    return spawned;
};
const worldRandomOffset = (index: number) => ((index * 37) % 11) / 20;
