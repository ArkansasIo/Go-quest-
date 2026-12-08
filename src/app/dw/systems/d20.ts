/**
 * D20 rules in the style of the D&D System Reference Document 5.2.1 (CC BY 4.0): d20 rolls
 * with advantage and disadvantage, ability modifiers, proficiency bonus, attack rolls against
 * Armor Class, natural 1s and 20s, saving throws against a DC, ability checks, and death
 * saves.
 *
 * Aelmoor runs 720 levels, but 5e's bounded accuracy is built for 20. Character levels map
 * onto 5e levels 1-20 (one 5e level per 36 Aelmoor levels) for proficiency, so to-hit
 * chances stay in the 5e range all game. Damage still comes from Aelmoor's own formulas,
 * which scale with level and gear.
 */
import { Rng } from './rng';

export type RollMode = 'normal' | 'advantage' | 'disadvantage';

export interface D20Roll {
    /** The die that counts. */
    natural: number;
    /** Both dice when rolled with advantage or disadvantage. */
    dice: number[];
    mode: RollMode;
}

export const rollDie = (rng: Rng, sides: number): number => 1 + Math.floor(rng() * sides);

export const rollD20 = (rng: Rng, mode: RollMode = 'normal'): D20Roll => {
    const a = rollDie(rng, 20);
    if (mode === 'normal') {
        return { natural: a, dice: [ a ], mode };
    }
    const b = rollDie(rng, 20);
    return { natural: mode === 'advantage' ? Math.max(a, b) : Math.min(a, b), dice: [ a, b ], mode };
};

/** Advantage and disadvantage cancel out, as in 5e. */
export const combineModes = (advantage: boolean, disadvantage: boolean): RollMode =>
    advantage === disadvantage ? 'normal' : advantage ? 'advantage' : 'disadvantage';

/** 5e ability modifier. */
export const abilityMod = (score: number): number => Math.floor((score - 10) / 2);

/** The 5e level (1-20) an Aelmoor level (1-720) counts as. */
export const d20Level = (level: number): number => Math.max(1, Math.min(20, Math.ceil(level / 36)));

/** Proficiency bonus: +2 at 5e level 1 up to +6 at 17. */
export const proficiencyBonus = (level: number): number => 2 + Math.floor((d20Level(level) - 1) / 4);

export interface CheckResult {
    roll: D20Roll;
    total: number;
    target: number;
    success: boolean;
    critical: boolean;
    fumble: boolean;
}

const describeDice = (r: D20Roll): string => r.dice.length > 1 ? `${r.dice.join('/')}${r.mode === 'advantage' ? ' ADV' : ' DIS'}` : String(r.natural);

/** "14+5=19 vs 15" */
export const describeCheck = (c: CheckResult): string => {
    const bonus = c.total - c.roll.natural;
    return `${describeDice(c.roll)}${bonus >= 0 ? '+' : ''}${bonus}=${c.total} vs ${c.target}`;
};

/**
 * Attack roll against AC. A natural 20 always hits and is a critical hit; so does any roll
 * at or above `critRange` (19 or less for keen strikers). A natural 1 always misses.
 */
export const attackRoll = (rng: Rng, bonus: number, ac: number, mode: RollMode = 'normal', critRange = 20): CheckResult => {
    const roll = rollD20(rng, mode);
    const total = roll.natural + bonus;
    const fumble = roll.natural === 1;
    const critical = !fumble && roll.natural >= critRange;
    return { roll, total, target: ac, success: !fumble && (critical || total >= ac), critical, fumble };
};

/** Saving throw or ability check against a DC (no automatic success or failure). */
export const savingThrow = (rng: Rng, bonus: number, dc: number, mode: RollMode = 'normal'): CheckResult => {
    const roll = rollD20(rng, mode);
    const total = roll.natural + bonus;
    return { roll, total, target: dc, success: total >= dc, critical: roll.natural === 20, fumble: roll.natural === 1 };
};

export const abilityCheck = savingThrow;

/** Spell / ability save DC: 8 + proficiency + ability modifier. */
export const saveDc = (level: number, mod: number, bonus = 0): number => 8 + proficiencyBonus(level) + mod + bonus;

/** A death saving throw: 10 or more succeeds; a natural 20 brings the hero back with more. */
export const deathSave = (rng: Rng): { success: boolean; natural: number } => {
    const n = rollDie(rng, 20);
    return { success: n >= 10, natural: n };
};

/** Armour bonus to AC by armour class of the body piece, as 5e light/medium/heavy armour. */
export const ARMOR_AC: Record<string, number> = { cloth: 1, leather: 2, chain: 4, plate: 6 };

/** Hero AC: 10 + DEX modifier (capped at +2 in chain, none in plate) + armour + shield + dodge training. */
export const heroArmorClass = (dexMod: number, armorClass: string | undefined, shield: boolean, dodgePct: number): number => {
    const cls = armorClass === 'mail' ? 'chain' : armorClass;
    const dex = cls === 'plate' ? 0 : cls === 'chain' ? Math.min(2, dexMod) : dexMod;
    return 10 + dex + (ARMOR_AC[cls ?? ''] ?? 0) + (shield ? 2 : 0) + Math.floor(Math.max(0, dodgePct) / 5);
};

/**
 * A monster's AC. Monsters scale with Aelmoor's formulas, so their AC is set relative to the
 * hero: 11 + proficiency, plus up to +3 for a monster quicker than the hero (or -2 for a slow
 * one), +1 for bosses. A typical hero then hits about 65% of the time, as in 5e.
 */
export const monsterArmorClass = (monsterAgility: number, heroAgility: number, heroLevel: number, boss: boolean): number => {
    const ratio = monsterAgility / Math.max(1, heroAgility);
    const adj = Math.max(-2, Math.min(3, Math.round((ratio - 0.5) * 4)));
    return 11 + proficiencyBonus(heroLevel) + adj + (boss ? 1 : 0);
};

/** A monster's attack bonus: proficiency + 3, more for monsters that hit harder than the hero can guard, +2 for bosses. */
export const monsterAttackBonus = (monsterStr: number, heroDefense: number, heroLevel: number, boss: boolean): number => {
    const ratio = monsterStr / Math.max(1, heroDefense);
    const adj = Math.max(-2, Math.min(4, Math.round((ratio - 0.8) * 4)));
    return proficiencyBonus(heroLevel) + 3 + adj + (boss ? 2 : 0);
};

/** Crit range from the CRIT substat: every 5% widens it by one (20, 19-20, ...), down to 17. */
export const critRangeFor = (critPct: number): number => Math.max(17, 20 - Math.floor(Math.max(0, critPct) / 5));
