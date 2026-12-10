/**
 * Top-down action combat simulation for overworld encounters.
 * No turn queue, command menu, or turn-based fallback exists in this module.
 */
import type { Rng } from './rng';

export type FieldDirection = 'north' | 'east' | 'south' | 'west';
export interface FieldCombatant {
    id: string; name: string; hp: number; maxHp: number; attack: number; defense: number;
    speed: number; x: number; y: number; facing: FieldDirection; alive: boolean;
    stagger: number; guard: number; dodgeTime: number; attackCooldown: number;
    telegraph?: { x: number; y: number; remaining: number; radius: number; power: number };
}
export interface FieldCombatState {
    hero: FieldCombatant; enemies: FieldCombatant[]; combo: number; comboTimer: number;
}
export interface FieldInput {
    dx: number; dy: number; attack?: boolean; heavy?: boolean; guard?: boolean; dodge?: boolean;
}
export interface FieldEvent {
    type: 'hit' | 'miss' | 'guard' | 'dodge' | 'telegraph' | 'defeat';
    source: string; target?: string; amount?: number; detail?: string;
}
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));
const distance = (a: FieldCombatant, b: FieldCombatant) => Math.hypot(a.x - b.x, a.y - b.y);
const vector: Record<FieldDirection, [number, number]> = {
    north: [0, -1], east: [1, 0], south: [0, 1], west: [-1, 0],
};
export const createFieldCombatant = (args: Omit<FieldCombatant, 'alive' | 'stagger' | 'guard' | 'dodgeTime' | 'attackCooldown'>): FieldCombatant => ({
    ...args, alive: args.hp > 0, stagger: 0, guard: 0, dodgeTime: 0, attackCooldown: 0,
});
export const createFieldCombat = (hero: FieldCombatant, enemies: FieldCombatant[]): FieldCombatState => ({
    hero, enemies, combo: 0, comboTimer: 0,
});
export const moveFieldCombatant = (
    actor: FieldCombatant, dx: number, dy: number, seconds: number, blocked: (x: number, y: number) => boolean,
): void => {
    if (!actor.alive || actor.stagger > 0 || actor.guard > 0) return;
    const magnitude = Math.hypot(dx, dy);
    if (!magnitude) return;
    const nx = dx / magnitude, ny = dy / magnitude;
    actor.facing = Math.abs(nx) > Math.abs(ny) ? (nx > 0 ? 'east' : 'west') : (ny > 0 ? 'south' : 'north');
    const speed = actor.dodgeTime > 0 ? actor.speed * 2.8 : actor.speed;
    const x = actor.x + nx * speed * seconds, y = actor.y + ny * speed * seconds;
    if (!blocked(x, actor.y)) actor.x = x;
    if (!blocked(actor.x, y)) actor.y = y;
};
const inFront = (a: FieldCombatant, b: FieldCombatant, range: number): boolean => {
    const [fx, fy] = vector[a.facing], dx = b.x - a.x, dy = b.y - a.y;
    return Math.hypot(dx, dy) <= range && dx * fx + dy * fy >= -0.1;
};
export const fieldStrike = (state: FieldCombatState, attacker: FieldCombatant, targets: FieldCombatant[], heavy = false): FieldEvent[] => {
    if (!attacker.alive || attacker.attackCooldown > 0 || attacker.stagger > 0) return [];
    attacker.attackCooldown = heavy ? 0.85 : 0.38;
    const hits = targets.filter((target) => target.alive && inFront(attacker, target, heavy ? 1.65 : 1.2));
    if (!hits.length) return [{ type: 'miss', source: attacker.id, detail: 'The strike missed.' }];
    const events: FieldEvent[] = [];
    for (const target of hits) {
        const damage = Math.max(1, Math.round(attacker.attack * (heavy ? 1.65 : 1) - target.defense * 0.35));
        target.hp = Math.max(0, target.hp - damage);
        target.alive = target.hp > 0;
        target.stagger = Math.max(target.stagger, heavy ? 0.65 : 0.2);
        events.push({ type: 'hit', source: attacker.id, target: target.id, amount: damage });
        if (attacker === state.hero) {
            state.combo = Math.min(99, state.combo + 1);
            state.comboTimer = 1.25;
        }
        if (!target.alive) events.push({ type: 'defeat', source: attacker.id, target: target.id });
    }
    return events;
};
/** Fixed-safe real-time step: movement, cooldowns, enemy AI and telegraphed attacks. */
export const stepFieldCombat = (
    state: FieldCombatState, deltaMs: number, input: FieldInput,
    blocked: (x: number, y: number) => boolean, rng: Rng,
): FieldEvent[] => {
    const dt = clamp(deltaMs, 0, 100) / 1000, hero = state.hero, events: FieldEvent[] = [];
    for (const actor of [hero, ...state.enemies]) {
        actor.attackCooldown = Math.max(0, actor.attackCooldown - dt);
        actor.stagger = Math.max(0, actor.stagger - dt);
        actor.guard = Math.max(0, actor.guard - dt);
        actor.dodgeTime = Math.max(0, actor.dodgeTime - dt);
        if (actor.telegraph) actor.telegraph.remaining -= dt;
    }
    if (input.dodge && hero.dodgeTime <= 0) hero.dodgeTime = 0.22;
    if (input.guard) hero.guard = 0.18;
    moveFieldCombatant(hero, input.dx, input.dy, dt, blocked);
    if (input.attack || input.heavy) events.push(...fieldStrike(state, hero, state.enemies, !!input.heavy));
    for (const enemy of state.enemies) {
        if (!enemy.alive || enemy.stagger > 0) continue;
        if (!enemy.telegraph && distance(enemy, hero) > 1.25) {
            moveFieldCombatant(enemy, hero.x - enemy.x, hero.y - enemy.y, dt * 0.55, blocked);
        }
        if (!enemy.telegraph && distance(enemy, hero) < 2.1 && rng() < 0.025) {
            enemy.telegraph = { x: hero.x, y: hero.y, remaining: 0.55, radius: 0.8, power: enemy.attack };
            events.push({ type: 'telegraph', source: enemy.id, detail: 'Incoming attack — move, guard, or dodge.' });
        }
        if (enemy.telegraph && enemy.telegraph.remaining <= 0) {
            const t = enemy.telegraph;
            const safe = hero.dodgeTime > 0 || Math.hypot(hero.x - t.x, hero.y - t.y) > t.radius;
            if (safe) events.push({ type: 'dodge', source: hero.id, target: enemy.id });
            else {
                const damage = Math.max(1, Math.round(t.power - hero.defense * (hero.guard > 0 ? 0.8 : 0.35)));
                hero.hp = Math.max(0, hero.hp - damage);
                hero.alive = hero.hp > 0;
                events.push({ type: hero.guard > 0 ? 'guard' : 'hit', source: enemy.id, target: hero.id, amount: damage });
            }
            delete enemy.telegraph;
        }
    }
    state.comboTimer = Math.max(0, state.comboTimer - dt);
    if (!state.comboTimer) state.combo = 0;
    return events;
};
