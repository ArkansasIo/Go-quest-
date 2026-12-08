import { Sellable } from './Sellable';

export interface WeaponData {
    name: string;
    displayName?: string;
    baseCost?: number;
    /** Gear tier 1-13 (0 = classic gear). */
    tier?: number;
    /** Suggested hero level. */
    level?: number;
    /** Armour set this piece belongs to (see equipment.json "sets"). */
    set?: string;
    legendary?: boolean;
    /** Boss enemy key that drops this piece. */
    dropFrom?: string;
    /** Weapon class, e.g. "Greatsword". */
    class?: string;
    /** Attribute scaling shown to the player, e.g. "STR/AGI". */
    scaling?: string;
    /** Affinity name, e.g. "Flame". */
    affinity?: string;
    /** On-hit effect: fire, frost, lightning, holy, bleed, poison, magic. */
    effect?: string;
    /** Chance (0-1) of the on-hit effect. */
    effectChance?: number;
    power?: number;
}

export class Weapon implements Sellable {

    name: string;
    displayName: string;
    baseCost: number;
    tier: number;
    level: number;
    set?: string;
    legendary: boolean;
    dropFrom?: string;
    weaponClass: string;
    scaling: string;
    affinity: string;
    effect?: string;
    effectChance: number;
    power: number;

    constructor(name: string, args: WeaponData) {
        this.name = name;
        this.displayName = args.displayName ?? this.name;
        this.baseCost = args.baseCost ?? 0;
        this.tier = args.tier ?? 0;
        this.level = args.level ?? 0;
        this.set = args.set;
        this.legendary = !!args.legendary;
        this.dropFrom = args.dropFrom;
        this.weaponClass = args.class ?? 'Straight Sword';
        this.scaling = args.scaling ?? 'STR';
        this.affinity = args.affinity ?? 'Standard';
        this.effect = args.effect;
        this.effectChance = args.effectChance ?? 0;
        this.power = args.power ?? 1;
    }

    toString() {
        return `[Weapon: name=${this.name}, baseCost=${this.baseCost}, power=${this.power}]`;
    }
}
