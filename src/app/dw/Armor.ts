import { Sellable } from './Sellable';

export interface ArmorData {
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
    defense?: number;
}

export class Armor implements Sellable {

    name: string;
    displayName: string;
    baseCost: number;
    tier: number;
    level: number;
    set?: string;
    legendary: boolean;
    dropFrom?: string;
    defense: number;

    constructor(name: string, args: ArmorData) {
        this.name = name;
        this.displayName = args.displayName ?? this.name;
        this.baseCost = args.baseCost ?? 0;
        this.tier = args.tier ?? 0;
        this.level = args.level ?? 0;
        this.set = args.set;
        this.legendary = !!args.legendary;
        this.dropFrom = args.dropFrom;
        this.defense = args.defense ?? 1;
    }

    toString(): string {
        return `[Armor: name=${this.name}, baseCost=${this.baseCost}, defense=${this.defense}]`;
    }
}
