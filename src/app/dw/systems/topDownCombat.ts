/**
 * Hybrid top-down field combat for Go-quest.
 *
 * Real-time exploration combat uses Zelda-like directional attacks, hit windows,
 * dodge i-frames, guard, knockback and enemy telegraphs. Tactical mode pauses the
 * field and resolves the same combatants through the existing turn-based encounter
 * rules (including boss phases, enrage, barriers, drain and crushing-blow telegraphs).
 *
 * This module is deliberately renderer/input agnostic so RoamingState and BattleState
 * can share it without duplicating damage, status or encounter rules.
 */
import { CRUSH_GUARDED, absorbWithBarrier, drainHeal, encounterTurn, interruptCharge } from '../aelmoor/encounters';
import type { EncounterState } from '../aelmoor/encounters';
import type { Rng } from './rng';

export type FieldDirection = 'north' | 'east' | 'south' | 'west';
export type FieldCombatMode = 'action' | 'tactical';
export type FieldAction = 'attack' | 'heavy' | 'guard' | 'dodge' | 'skill' | 'item' | 'wait';

export interface FieldCombatant {
    id: string;
    name: string;
    hp: number;
    maxHp: number;
    attack: number;
    defense: number;
    speed: number;
    x: number;
    y: number;
    facing: FieldDirection;
    alive: boolean;
    stagger: number;
    guard: number;
    dodgeTime: number;
    attackCooldown: number;
    telegraph?: { x: number; y: number; remaining: number; radius: number; power: number };
}

export interface FieldCombatState {
    mode: FieldCombatMode;
    hero: FieldCombatant;
    enemies: FieldCombatant[];
    encounter?: EncounterState;
    turn: number;
    log: string[];
    combo: number;
    comboTimer: number;
    paused: boolean;
}

export interface FieldInput {
    dx: number;
    dy: number;
    attack?: boolean;
    heavy?: boolean;
    guard?: boolean;
    dodge?: boolean;
    tactical?: boolean;
}

export interface FieldEvent {
    type: 'hit' | 'miss' | 'guard' | 'dodge' | 'telegraph' | 'defeat' | 'turn' | 'mode';
    source: string;
    target?: string;
    amount?: number;
    detail?: string;
}

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));
const distance = (a: FieldCombatant, b: FieldCombatant) => Math.hypot(a.x - b.x, a.y - b.y);
const vector: Record<FieldDirection, [number, number]> = {
    north: [0, -1], east: [1, 0], south: [0, 1], west: [-1, 0],
};

export const createFieldCombatant = (args: Omit<FieldCombatant, 'alive' | 'stagger' | 'guard' | 'dodgeTime' | 'attackCooldown'>): FieldCombatant => ({
    ...args, alive: args.hp > 0, stagger: 0, guard: 0, dodgeTime: 0, attackCooldown: 0,
});

export const createFieldCombat = (hero: FieldCombatant, enemies: FieldCombatant[], encounter?: EncounterState): FieldCombatState => ({
    mode: 'action', hero, enemies, encounter, turn: 0, log: [], combo: 0, comboTimer: 0, paused: false,
});

/** Eight-way movement is normalized; attacks retain four cardinal facing for readable arcs. */
export const moveFieldCombatant = (
    actor: FieldCombatant, dx: number, dy: number, seconds: number, blocked: (x: number, y: number) => boolean,
): void => {
    if (!actor.alive || actor.stagger > 0 || actor.guard > 0) {
        return;
    }
    const magnitude = Math.hypot(dx, dy);
    if (!magnitude) {
        return;
    }
    const nx = dx / magnitude, ny = dy / magnitude;
    if (Math.abs(nx) > Math.abs(ny)) {
        actor.facing = nx > 0 ? 'east' : 'west';
    } else {
        actor.facing = ny > 0 ? 'south' : 'north';
    }
    const speed = actor.dodgeTime > 0 ? actor.speed * 2.8 : actor.speed;
    const x = actor.x + nx * speed * seconds;
    const y = actor.y + ny * speed * seconds;
    if (!blocked(x, actor.y)) actor.x = x;
    if (!blocked(actor.x, y)) actor.y = y;
};

const inFront = (attacker: FieldCombatant, target: FieldCombatant, range: number): boolean => {
    const [fx, fy] = vector[attacker.facing];
    const dx = target.x - attacker.x, dy = target.y - attacker.y;
    return Math.hypot(dx, dy) <= range && (dx * fx + dy * fy) >= -0.1;
};

/** Resolve an action-mode sword swing; the game can replace this damage with its battleMath result. */
export const fieldStrike = (
    state: FieldCombatState, attacker: FieldCombatant, targets: FieldCombatant[], heavy = false,
): FieldEvent[] => {
    if (!attacker.alive || attacker.attackCooldown > 0 || attacker.stagger > 0) return [];
    attacker.attackCooldown = heavy ? 0.85 : 0.38;
    const range = heavy ? 1.65 : 1.2;
    const events: FieldEvent[] = [];
    const hits = targets.filter((target) => target.alive && inFront(attacker, target, range));
    if (!hits.length) return [{ type: 'miss', source: attacker.id, detail: 'The strike missed.' }];
    for (const target of hits) {
        const rawDamage = Math.max(1, Math.round(attacker.attack * (heavy ? 1.65 : 1) - target.defense * 0.35));
        const barrierResult = state.encounter && target === targets[0]
            ? absorbWithBarrier(state.encounter, rawDamage)
            : { damage: rawDamage, absorbed: 0, broke: false };
        const damage = barrierResult.damage;
        target.hp = Math.max(0, target.hp - damage);
        target.alive = target.hp > 0;
        target.stagger = Math.max(target.stagger, heavy ? 0.65 : 0.2);
        events.push({ type: 'hit', source: attacker.id, target: target.id, amount: damage,
            detail: barrierResult.absorbed > 0 ? `Barrier absorbed ${barrierResult.absorbed}${barrierResult.broke ? ' and broke' : ''}.` : undefined });
        if (attacker === state.hero) {
            state.combo = Math.min(99, state.combo + 1);
            state.comboTimer = 1.25;
        }
        if (state.encounter && target === targets[0] && damage > 0) {
            // A boss's drain mechanic restores health from damage dealt to the hero, not from incoming player damage.
            // Barrier absorption is already accounted for before the boss loses HP.
        }
        if (!target.alive) events.push({ type: 'defeat', source: attacker.id, target: target.id });
    }
    return events;
};

/** Action mode advances in small fixed-safe steps and never changes the game's canonical stats. */
export const stepFieldCombat = (
    state: FieldCombatState, deltaMs: number, input: FieldInput,
    blocked: (x: number, y: number) => boolean, rng: Rng,
): FieldEvent[] => {
    if (state.paused) return [];
    if (input.tactical) {
        state.mode = state.mode === 'action' ? 'tactical' : 'action';
        state.paused = state.mode === 'tactical';
        return [{ type: 'mode', source: 'hero', detail: state.mode }];
    }
    if (state.mode !== 'action') return [];
    const dt = clamp(deltaMs, 0, 100) / 1000;
    const hero = state.hero;
    for (const actor of [hero, ...state.enemies]) {
        actor.attackCooldown = Math.max(0, actor.attackCooldown - dt);
        actor.stagger = Math.max(0, actor.stagger - dt);
        actor.guard = Math.max(0, actor.guard - dt);
        actor.dodgeTime = Math.max(0, actor.dodgeTime - dt);
        if (actor.telegraph) actor.telegraph.remaining -= dt;
    }
    if (input.dodge && hero.dodgeTime <= 0) hero.dodgeTime = 0.22;
    if (input.guard) hero.guard = 0.12;
    moveFieldCombatant(hero, input.dx, input.dy, dt, blocked);
    const events: FieldEvent[] = [];
    if (input.attack || input.heavy) events.push(...fieldStrike(state, hero, state.enemies, !!input.heavy));

    for (const enemy of state.enemies) {
        if (!enemy.alive || enemy.stagger > 0) continue;
        if (!enemy.telegraph && distance(enemy, hero) > 1.25) {
            const dx = hero.x - enemy.x, dy = hero.y - enemy.y;
            moveFieldCombatant(enemy, dx, dy, dt * 0.55, blocked);
        }
        if (!enemy.telegraph && distance(enemy, hero) < 2.1 && rng() < 0.025) {
            enemy.telegraph = { x: hero.x, y: hero.y, remaining: 0.55, radius: 0.8, power: enemy.attack };
            events.push({ type: 'telegraph', source: enemy.id, detail: 'Incoming attack — move or dodge.' });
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
    if (state.comboTimer === 0) state.combo = 0;
    return events;
};

/**
 * Tactical mode consumes exactly one player command and one enemy response.
 * Boss mechanics are delegated to aelmoor/encounters.ts, preserving the existing turn system.
 */
export const resolveTacticalTurn = (
    state: FieldCombatState, action: FieldAction, rng: Rng,
    applySkill?: (hero: FieldCombatant, enemies: FieldCombatant[]) => FieldEvent[],
): FieldEvent[] => {
    if (state.mode !== 'tactical' || !state.paused || !state.hero.alive) return [];
    state.turn++;
    const hero = state.hero;
    const events: FieldEvent[] = [{ type: 'turn', source: 'hero', detail: `Turn ${state.turn}` }];
    switch (action) {
        case 'attack':
            events.push(...fieldStrike(state, hero, state.enemies));
            break;
        case 'heavy':
            events.push(...fieldStrike(state, hero, state.enemies, true));
            break;
        case 'guard':
            hero.guard = 1;
            events.push({ type: 'guard', source: hero.id, detail: 'Guard stance.' });
            break;
        case 'dodge':
            hero.dodgeTime = 0.5;
            events.push({ type: 'dodge', source: hero.id });
            break;
        case 'skill':
            events.push(...(applySkill?.(hero, state.enemies) ?? []));
            break;
        case 'item':
            events.push({ type: 'miss', source: hero.id, detail: 'Connect the item action to the inventory service.' });
            break;
        case 'wait':
            break;
    }

    const living = state.enemies.filter((enemy) => enemy.alive);
    if (state.encounter && living.length) {
        const boss = living[0];
        const plan = encounterTurn(state.encounter, boss.hp / Math.max(1, boss.maxHp), boss.maxHp, rng);
        events.push(...plan.lines.map((line) => ({ type: 'telegraph' as const, source: boss.id, detail: line })));
        if (plan.crushing) interruptCharge(state.encounter);
        if (!plan.skipAttack) {
            const guarded = hero.guard > 0;
            const guardFactor = plan.crushing && guarded ? CRUSH_GUARDED : guarded ? 0.35 : 1;
            const damage = Math.max(1, Math.round(boss.attack * plan.damageMult * plan.strengthMult * guardFactor - hero.defense));
            hero.hp = Math.max(0, hero.hp - damage);
            hero.alive = hero.hp > 0;
            events.push({ type: guarded ? 'guard' : 'hit', source: boss.id, target: hero.id, amount: damage });
            const healing = drainHeal(state.encounter, damage);
            if (healing > 0) {
                boss.hp = Math.min(boss.maxHp, boss.hp + healing);
                events.push({ type: 'hit', source: boss.id, target: boss.id, amount: -healing, detail: 'Life drain.' });
            }
        }
    } else {
        for (const enemy of living) {
            const damage = Math.max(1, enemy.attack - hero.defense);
            hero.hp = Math.max(0, hero.hp - damage);
            hero.alive = hero.hp > 0;
            events.push({ type: 'hit', source: enemy.id, target: hero.id, amount: damage });
            if (!hero.alive) break;
        }
    }
    return events;
};

export const leaveTacticalMode = (state: FieldCombatState): void => {
    state.mode = 'action';
    state.paused = false;
};
