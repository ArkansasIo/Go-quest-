/**
 * Applies extended modifiers to Dragon Warrior's base damage formulas.
 */
import { Rng, chance } from './rng';
import { StatMods, elementalBonus, getMod } from './stats';

export interface HeroHitResult {
    damage: number;
    crit: boolean;
    /** A second strike from haste. */
    extraHit: boolean;
    healed: number;
    /** The hit overpowered (+50% plus overpower damage). */
    overpower?: boolean;
    /** A lucky hit landed (the battle applies its effect). */
    lucky?: boolean;
}

/** What the battle knows about a hit, for conditional damage. All optional. */
export interface HitContext {
    /** The foe is vulnerable. */
    vulnerable?: boolean;
    /** The foe is under crowd control. */
    controlled?: boolean;
    /** Foe's health as a fraction (0-1). */
    enemyHealth?: number;
    /** Hero's health as a fraction (0-1). */
    heroHealth?: number;
    elite?: boolean;
    boss?: boolean;
    /** A bow, gun or staff. */
    ranged?: boolean;
}

/**
 * The multiplier from secondary ratings and conditional damage buckets. Each bucket multiplies
 * separately, ARPG style, so stacking one bucket has diminishing value against spreading out.
 */
export const conditionalMultiplier = (mods: StatMods, ctx: HitContext): number => {
    let mult = 1 + getMod(mods, 'versatility') / 100;
    if (ctx.vulnerable) {
        mult *= 1 + getMod(mods, 'vulnDmg') / 100;
    }
    if (ctx.controlled) {
        mult *= 1 + getMod(mods, 'ccDmg') / 100;
    }
    if (ctx.enemyHealth !== undefined && ctx.enemyHealth <= 0.35) {
        mult *= 1 + getMod(mods, 'injuredDmg') / 100;
    }
    if (ctx.heroHealth !== undefined && ctx.heroHealth >= 0.8) {
        mult *= 1 + getMod(mods, 'healthyDmg') / 100;
    }
    if (ctx.boss) {
        mult *= 1 + getMod(mods, 'bossDmg') / 100;
    } else if (ctx.elite) {
        mult *= 1 + getMod(mods, 'eliteDmg') / 100;
    }
    mult *= 1 + getMod(mods, ctx.ranged ? 'distantDmg' : 'closeDmg') / 100;
    return mult;
};

/**
 * Hero attack: base damage (already includes accuracy as attack power) scaled by damage %
 * and elemental bonuses, with crits, haste second hits, enemy vulnerability, enemy armour
 * and lifesteal.
 *
 * @param base Damage from the classic formula.
 * @param mods Hero modifiers including combat effects.
 * @param takenPct Enemy's % extra damage taken.
 * @param armour Enemy's % damage reduction (monster jobs).
 * @param autoCrit Whether the enemy's condition makes every hit critical.
 * @param secondBase Classic damage for a possible second strike.
 */
export const heroHit = (rng: Rng, base: number, mods: StatMods, takenPct: number, armour: number,
    autoCrit = false, secondBase = base, ctx: HitContext = {}): HeroHitResult => {
    // mastery amplifies the whole damage % bucket; armour penetration ignores part of the foe's armour
    const bonusPct = (getMod(mods, 'dmg') + getMod(mods, 'physical') + elementalBonus(mods)) * (1 + getMod(mods, 'mastery') / 100);
    const effArmour = armour * (1 - Math.min(100, getMod(mods, 'armorPen')) / 100);
    const conditional = conditionalMultiplier(mods, ctx);
    const scale = (dmg: number) => dmg * (1 + bonusPct / 100) * (1 + takenPct / 100) * (1 - effArmour / 100) * conditional;
    const crit = autoCrit || chance(rng, getMod(mods, 'crit') / 100);
    let damage = scale(base);
    if (crit) {
        damage = Math.max(damage * 1.5, 1) * (1 + getMod(mods, 'critdmg') / 100);
    }
    const overpower = getMod(mods, 'overpower') > 0 && chance(rng, getMod(mods, 'overpower') / 100);
    if (overpower) {
        damage *= 1.5 + getMod(mods, 'overpowerDmg') / 100;
    }
    const extraHit = chance(rng, getMod(mods, 'haste') / 100);
    if (extraHit) {
        damage += scale(secondBase);
    }
    damage = Math.max(0, Math.round(damage));
    const healed = Math.floor(damage * getMod(mods, 'leech') / 100);
    const lucky = getMod(mods, 'luckyHit') > 0 && chance(rng, getMod(mods, 'luckyHit') / 100);
    return { damage, crit, extraHit, healed, overpower, lucky };
};

/** Element of an incoming attack, for the matching resistance. */
export type DamageElement = 'physical' | 'fire' | 'cold' | 'shock' | 'shadow' | 'holy' | 'poison';

const ELEMENT_RES: Partial<Record<DamageElement, keyof StatMods>> = {
    fire: 'resFire', cold: 'resCold', shock: 'resShock', shadow: 'resShadow', holy: 'resHoly', poison: 'resPoison',
};

/** What the battle knows about an incoming attack. All optional. */
export interface IncomingContext {
    element?: DamageElement;
    /** The attacker is a boss or elite. */
    elite?: boolean;
    /** Hero's health as a fraction (0-1), for fortify. */
    heroHealth?: number;
}

/** Guesses an attack's element from the monster's or spell's name. */
export const elementFromName = (name: string): DamageElement => {
    if (/fire|flame|ember|magma|burn|blaze|cinder|pyr|breath/i.test(name)) {
        return 'fire';
    }
    if (/frost|ice|snow|rime|cold|glacier|winter/i.test(name)) {
        return 'cold';
    }
    if (/storm|lightning|thunder|shock|spark|wisp/i.test(name)) {
        return 'shock';
    }
    if (/shadow|wraith|ghost|lich|night|dusk|gloom|necro|wight|shade|void/i.test(name)) {
        return 'shadow';
    }
    if (/holy|radiant|angel|sun|light|seraph/i.test(name)) {
        return 'holy';
    }
    if (/venom|poison|ooze|slime|scorp|spider|bog|toxic/i.test(name)) {
        return 'poison';
    }
    return 'physical';
};

export interface IncomingResult {
    damage: number;
    dodged: boolean;
    blocked: boolean;
    thorns: number;
    /** Turned aside by a parry (counted as dodged). */
    parried?: boolean;
}

/**
 * Enemy attack against the hero: dodge, block (halves), resist and extra-taken modifiers.
 * Spells and breath can't be dodged or blocked but can be resisted by saves.
 */
export const incomingHit = (rng: Rng, base: number, mods: StatMods, takenPct: number, physical: boolean,
    ctx: IncomingContext = {}): IncomingResult => {
    if (physical && base > 0 && chance(rng, getMod(mods, 'dodge') / 100)) {
        return { damage: 0, dodged: true, blocked: false, thorns: 0 };
    }
    if (physical && base > 0 && getMod(mods, 'parry') > 0 && chance(rng, getMod(mods, 'parry') / 100)) {
        return { damage: 0, dodged: true, blocked: false, thorns: 0, parried: true };
    }
    let damage = base * (1 - Math.min(75, getMod(mods, 'resist')) / 100) * (1 + takenPct / 100);
    if (!physical) {
        damage *= 1 - Math.min(50, getMod(mods, 'saves')) / 200;
    }
    // each damage-reduction bucket multiplies on its own
    damage *= 1 - Math.min(40, getMod(mods, physical ? 'drClose' : 'drDistant')) / 100;
    damage *= 1 - Math.min(40, getMod(mods, 'versatility')) / 200;
    if (ctx.elite) {
        damage *= 1 - Math.min(40, getMod(mods, 'drElite')) / 100;
    }
    const resKey = ctx.element ? ELEMENT_RES[ctx.element] : undefined;
    if (resKey) {
        damage *= 1 - Math.min(70, mods[resKey] ?? 0) / 100;
    }
    if (ctx.heroHealth !== undefined && getMod(mods, 'fortify') > 0 && ctx.heroHealth * 100 <= getMod(mods, 'fortify')) {
        damage *= 0.85;
    }
    const blocked = physical && chance(rng, getMod(mods, 'block') / 100);
    if (blocked) {
        damage /= 2;
    }
    return {
        damage: Math.max(0, Math.round(damage)),
        dodged: false,
        blocked,
        thorns: physical ? Math.round(getMod(mods, 'thorns')) : 0,
    };
};
