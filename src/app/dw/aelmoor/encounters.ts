/**
 * Boss encounter mechanics (docs/WORLD_SYSTEMS.md): every boss gets a seeded set of
 * mechanics that run on its turns.
 *
 * - PHASES: at 66% and 33% health the boss changes phase and grows stronger.
 * - ENRAGE: after a turn limit the boss enrages (+50% strength), so long fights get dangerous.
 * - TELEGRAPH: the boss spends a turn gathering power, then unleashes a crushing blow next
 *   turn. GUARD that turn to take a fraction of it; stunning the boss breaks the charge.
 * - BARRIER: at half health the boss raises a barrier that absorbs damage.
 * - DRAIN: the boss heals for part of the damage it deals.
 * - FRENZY: below 25% health the boss strikes harder every turn.
 *
 * Pure and seeded: the same boss always has the same mechanics.
 */
import { hashString, Rng, seededRng } from '../systems/rng';

export type MechanicId = 'phases' | 'enrage' | 'telegraph' | 'barrier' | 'drain' | 'frenzy';

export interface MechanicDef {
    id: MechanicId;
    name: string;
    hint: string;
    /** Role advice for the journal. */
    role: string;
}

export const MECHANICS: Record<MechanicId, MechanicDef> = {
    phases: { id: 'phases', name: 'PHASES', hint: 'Grows stronger at 66% and 33% health.', role: 'Save cooldowns and Ember Burst for the last phase.' },
    enrage: { id: 'enrage', name: 'ENRAGE', hint: 'Enrages after a turn limit (+50% strength).', role: 'Damage dealers: finish it before the timer.' },
    telegraph: { id: 'telegraph', name: 'CRUSHING BLOW', hint: 'Gathers power for a turn, then strikes for 2.5x.', role: 'GUARD on the strike, or stun it while it charges.' },
    barrier: { id: 'barrier', name: 'BARRIER', hint: 'Raises a damage-absorbing barrier at half health.', role: 'Burst through the barrier with strong skills.' },
    drain: { id: 'drain', name: 'LIFE DRAIN', hint: 'Heals for 30% of the damage it deals.', role: 'Tanks: guard and keep thy health high.' },
    frenzy: { id: 'frenzy', name: 'FRENZY', hint: 'Below 25% health it hits 10% harder each turn.', role: 'Healers: be ready for the end of the fight.' },
};

export type BossKind = 'boss' | 'zone' | 'arch' | 'raid' | 'final';

/** How many mechanics a boss has: field and region bosses 2, zone 2, arch and raid 3, the final boss all of them. */
const MECHANIC_COUNT: Record<BossKind, number> = { boss: 2, zone: 2, arch: 3, raid: 3, final: 6 };

/** The mechanics of a boss, chosen from its name. */
export const bossMechanics = (name: string, kind: BossKind): MechanicId[] => {
    const all = Object.keys(MECHANICS) as MechanicId[];
    if (MECHANIC_COUNT[kind] >= all.length) {
        return all;
    }
    const rng = seededRng(hashString(`boss:${name.toUpperCase()}`));
    const pool = [ ...all ];
    const out: MechanicId[] = [];
    while (out.length < MECHANIC_COUNT[kind]) {
        out.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
    }
    return out;
};

export interface EncounterState {
    name: string;
    mechanics: MechanicId[];
    turn: number;
    phase: number;
    enrageTurn: number;
    enraged: boolean;
    /** True when the boss gathered power last turn and strikes this turn. */
    charging: boolean;
    barrier: number;
    barrierUsed: boolean;
    frenzyStacks: number;
}

export const createEncounter = (name: string, kind: BossKind, overrides?: readonly MechanicId[]): EncounterState => {
    const mechanics = overrides ? [ ...overrides ] : bossMechanics(name, kind);
    return {
        name, mechanics, turn: 0, phase: 1,
        enrageTurn: kind === 'final' ? 14 : kind === 'arch' || kind === 'raid' ? 12 : 10,
        enraged: false, charging: false, barrier: 0, barrierUsed: false, frenzyStacks: 0,
    };
};

export interface TurnPlan {
    lines: string[];
    /** The boss spends this turn charging (no attack). */
    skipAttack: boolean;
    /** Multiplier on this turn's damage. */
    damageMult: number;
    /** A crushing blow lands this turn (guarding reduces it). */
    crushing: boolean;
    /** Raise strength permanently by this factor (phase, enrage). */
    strengthMult: number;
}

const has = (s: EncounterState, m: MechanicId) => s.mechanics.includes(m);

/**
 * Runs the boss's mechanics at the start of its turn.
 * @param hpRatio the boss's health, 0-1.
 * @param maxHp for sizing the barrier.
 */
export const encounterTurn = (s: EncounterState, hpRatio: number, maxHp: number, rng: Rng): TurnPlan => {
    const plan: TurnPlan = { lines: [], skipAttack: false, damageMult: 1, crushing: false, strengthMult: 1 };
    s.turn++;

    if (has(s, 'phases')) {
        const phase = hpRatio <= 0.33 ? 3 : hpRatio <= 0.66 ? 2 : 1;
        if (phase > s.phase) {
            s.phase = phase;
            plan.strengthMult *= 1.15;
            plan.lines.push(phase === 3 ? `${s.name} enters its final phase!` : `${s.name} shifts into phase ${phase}!`);
        }
    }
    if (has(s, 'enrage') && !s.enraged && s.turn >= s.enrageTurn) {
        s.enraged = true;
        plan.strengthMult *= 1.5;
        plan.lines.push(`${s.name} becomes ENRAGED!`);
    }
    if (has(s, 'barrier') && !s.barrierUsed && hpRatio <= 0.5) {
        s.barrierUsed = true;
        s.barrier = Math.round(maxHp * 0.15);
        plan.lines.push(`${s.name} raises a barrier (${s.barrier})!`);
    }
    if (has(s, 'frenzy') && hpRatio <= 0.25) {
        s.frenzyStacks++;
        plan.damageMult *= 1 + 0.1 * s.frenzyStacks;
        if (s.frenzyStacks === 1) {
            plan.lines.push(`${s.name} flies into a frenzy!`);
        }
    }
    if (has(s, 'telegraph')) {
        if (s.charging) {
            s.charging = false;
            plan.crushing = true;
            plan.damageMult *= 2.5;
            plan.lines.push(`${s.name} unleashes a CRUSHING BLOW!`);
        } else if (s.turn >= 2 && (s.turn % 4 === 0 || rng() < 0.12)) {
            s.charging = true;
            plan.skipAttack = true;
            plan.lines.push(`${s.name} gathers power... GUARD!`);
        }
    }
    return plan;
};

/** Stunning or freezing the boss breaks a charge. Returns whether it did. */
export const interruptCharge = (s: EncounterState): boolean => {
    if (!s.charging) {
        return false;
    }
    s.charging = false;
    return true;
};

/** Guarding against a crushing blow takes it down to 35% (so 2.5x becomes about 0.9x). */
export const CRUSH_GUARDED = 0.35;

/** Damage left after the barrier soaks what it can. */
export const absorbWithBarrier = (s: EncounterState, damage: number): { damage: number; absorbed: number; broke: boolean } => {
    if (s.barrier <= 0 || damage <= 0) {
        return { damage, absorbed: 0, broke: false };
    }
    const absorbed = Math.min(s.barrier, damage);
    s.barrier -= absorbed;
    return { damage: damage - absorbed, absorbed, broke: s.barrier === 0 };
};

/** Health the boss drains back from damage it dealt. */
export const drainHeal = (s: EncounterState, damageDealt: number): number => has(s, 'drain') ? Math.floor(damageDealt * 0.3) : 0;

/** Short status for the battle HUD. */
export const encounterStatus = (s: EncounterState): string => {
    const parts: string[] = [];
    if (has(s, 'phases')) {
        parts.push(`PHASE ${s.phase}`);
    }
    if (has(s, 'enrage')) {
        parts.push(s.enraged ? 'ENRAGED' : `ENRAGE IN ${Math.max(0, s.enrageTurn - s.turn)}`);
    }
    if (s.barrier > 0) {
        parts.push(`BARRIER ${s.barrier}`);
    }
    if (s.charging) {
        parts.push('CHARGING!');
    }
    return parts.join('  ');
};
