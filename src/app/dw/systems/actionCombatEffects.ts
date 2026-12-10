/**
 * Reusable real-time area effects for action combat.
 * Geometry is deterministic and renderer-independent; callers own damage formulas,
 * faction rules, status resistance, and visual/audio presentation.
 */
export type CombatSide = 'hero' | 'enemy' | 'ally' | 'neutral';
export type AreaShape =
    | { kind: 'circle'; x: number; y: number; radius: number }
    | { kind: 'ring'; x: number; y: number; innerRadius: number; outerRadius: number }
    | { kind: 'line'; x: number; y: number; endX: number; endY: number; width: number }
    | { kind: 'cone'; x: number; y: number; directionX: number; directionY: number; range: number; halfAngleRadians: number };

export type CombatStatusId = 'burn' | 'poison' | 'bleed' | 'slow' | 'stun' | 'weaken' | 'vulnerable' | 'shield';
export interface CombatStatus {
    id: CombatStatusId;
    duration: number;
    /** Damage per second for damage-over-time statuses. */
    damagePerSecond?: number;
    /** Movement multiplier for slow (0..1). */
    movementMultiplier?: number;
    /** Damage multiplier adjustment, e.g. vulnerable = 1.2. */
    damageTakenMultiplier?: number;
    /** Remaining absorb amount for shield. */
    absorb?: number;
    sourceId?: string;
}
export interface CombatTarget {
    id: string;
    side: CombatSide;
    x: number;
    y: number;
    radius?: number;
    hp: number;
    statuses: CombatStatus[];
}
export interface AreaEffect {
    id: string;
    owner: CombatSide;
    shape: AreaShape;
    /** Which sides can be hit. Defaults to all opposing sides. */
    affects?: CombatSide[];
    damage: number;
    damageType: 'physical' | 'fire' | 'ice' | 'lightning' | 'arcane' | 'holy' | 'poison' | 'shadow' | 'true';
    duration: number;
    tickInterval?: number;
    status?: Omit<CombatStatus, 'duration'> & { duration?: number };
    hitOnce?: boolean;
    elapsed?: number;
    tickElapsed?: number;
    hitTargets?: string[];
}
export interface AreaHit {
    effectId: string;
    targetId: string;
    damage: number;
    damageType: AreaEffect['damageType'];
    status?: CombatStatus;
}
const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
const distance = (x: number, y: number) => Math.hypot(x, y);
const dot = (ax: number, ay: number, bx: number, by: number) => ax * bx + ay * by;

export function containsPoint(shape: AreaShape, x: number, y: number, padding = 0): boolean {
    if (shape.kind === 'circle') return distance(x - shape.x, y - shape.y) <= Math.max(0, shape.radius + padding);
    if (shape.kind === 'ring') {
        const d = distance(x - shape.x, y - shape.y);
        return d <= shape.outerRadius + padding && d + padding >= Math.max(0, shape.innerRadius);
    }
    if (shape.kind === 'line') {
        const dx = shape.endX - shape.x, dy = shape.endY - shape.y;
        const lengthSq = dx * dx + dy * dy;
        const t = lengthSq === 0 ? 0 : clamp(((x - shape.x) * dx + (y - shape.y) * dy) / lengthSq, 0, 1);
        return distance(x - (shape.x + t * dx), y - (shape.y + t * dy)) <= shape.width / 2 + padding;
    }
    const dx = x - shape.x, dy = y - shape.y, d = distance(dx, dy);
    if (d > shape.range + padding) return false;
    if (d <= padding) return true;
    const directionLength = distance(shape.directionX, shape.directionY);
    if (directionLength === 0) return false;
    const facing = dot(dx / d, dy / d, shape.directionX / directionLength, shape.directionY / directionLength);
    return facing >= Math.cos(shape.halfAngleRadians);
}

/** Applies a status with refresh/stack-safe semantics: same id refreshes rather than duplicates. */
export function applyCombatStatus(target: CombatTarget, incoming: CombatStatus): void {
    const existing = target.statuses.find((s) => s.id === incoming.id);
    if (existing) {
        existing.duration = Math.max(existing.duration, incoming.duration);
        if (incoming.damagePerSecond !== undefined) existing.damagePerSecond = Math.max(existing.damagePerSecond ?? 0, incoming.damagePerSecond);
        if (incoming.movementMultiplier !== undefined) existing.movementMultiplier = Math.min(existing.movementMultiplier ?? 1, incoming.movementMultiplier);
        if (incoming.damageTakenMultiplier !== undefined) existing.damageTakenMultiplier = Math.max(existing.damageTakenMultiplier ?? 1, incoming.damageTakenMultiplier);
        if (incoming.absorb !== undefined) existing.absorb = Math.max(existing.absorb ?? 0, incoming.absorb);
        existing.sourceId = incoming.sourceId ?? existing.sourceId;
    } else target.statuses.push({ ...incoming });
}

/** Creates a fresh effect runtime from authored combat data. */
export function createAreaEffect(effect: Omit<AreaEffect, 'elapsed' | 'tickElapsed' | 'hitTargets'>): AreaEffect {
    return { ...effect, elapsed: 0, tickElapsed: 0, hitTargets: [] };
}

/**
 * Advances an effect and resolves its hits. DoT ticks are represented as ordinary hit packets;
 * the caller applies armor/resistance/crit rules. Targets at zero HP are ignored.
 */
export function stepAreaEffect(effect: AreaEffect, dt: number, targets: CombatTarget[]): AreaHit[] {
    const step = Math.max(0, Math.min(dt, 1));
    effect.elapsed = (effect.elapsed ?? 0) + step;
    effect.tickElapsed = (effect.tickElapsed ?? 0) + step;
    const interval = Math.max(0.05, effect.tickInterval ?? 0.25);
    const shouldTick = (effect.elapsed ?? 0) <= effect.duration && effect.tickElapsed + 1e-9 >= interval;
    if (!shouldTick) return [];
    effect.tickElapsed %= interval;
    effect.hitTargets ??= [];
    const hits: AreaHit[] = [];
    for (const target of targets) {
        if (target.hp <= 0 || (effect.affects ? !effect.affects.includes(target.side) : target.side === effect.owner || target.side === 'neutral')) continue;
        if (effect.hitOnce && effect.hitTargets.includes(target.id)) continue;
        if (!containsPoint(effect.shape, target.x, target.y, target.radius ?? 0)) continue;
        const shield = target.statuses.find((s) => s.id === 'shield' && (s.absorb ?? 0) > 0);
        let damage = Math.max(0, effect.damage);
        if (shield) {
            const absorbed = Math.min(shield.absorb ?? 0, damage);
            shield.absorb = (shield.absorb ?? 0) - absorbed;
            damage -= absorbed;
            if (shield.absorb <= 0) target.statuses = target.statuses.filter((s) => s !== shield);
        }
        const status: CombatStatus | undefined = effect.status ? { ...effect.status, duration: effect.status.duration ?? effect.duration } : undefined;
        if (status) applyCombatStatus(target, status);
        hits.push({ effectId: effect.id, targetId: target.id, damage, damageType: effect.damageType, status });
        if (effect.hitOnce) effect.hitTargets.push(target.id);
    }
    return hits;
}

/** Advances timed statuses, returning periodic damage packets and removing expired statuses. */
export function stepCombatStatuses(target: CombatTarget, dt: number): number {
    const step = Math.max(0, dt);
    let damage = 0;
    for (const status of target.statuses) {
        if (status.damagePerSecond && status.duration > 0) damage += status.damagePerSecond * Math.min(step, status.duration);
        status.duration -= step;
    }
    target.statuses = target.statuses.filter((status) => status.duration > 0 && (status.id !== 'shield' || (status.absorb ?? 0) > 0));
    return damage;
}
