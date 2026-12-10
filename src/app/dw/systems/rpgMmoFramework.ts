/**
 * Extended nine-attribute RPG/MMORPG stat model.
 *
 * This is an additive layer: the legacy six-key combat model in stats.ts and
 * attributes.ts remains authoritative until a gameplay adapter explicitly opts in.
 * Do not collapse CON/VIT, WIS/SPI, or LCK into legacy attributes; their semantics differ.
 */

export const RPG_ATTRIBUTES = [
    'STR', 'DEX', 'CON', 'INT', 'WIS', 'VIT', 'SPI', 'LCK', 'WIL', 'CHA',
] as const;

export type RpgAttribute = typeof RPG_ATTRIBUTES[number];

export interface AttributeDefinition {
    id: RpgAttribute;
    name: string;
    description: string;
}

export const RPG_ATTRIBUTE_DEFINITIONS: Record<RpgAttribute, AttributeDefinition> = {
    STR: { id: 'STR', name: 'Strength', description: 'Physical force, melee scaling, impact and carrying capacity.' },
    DEX: { id: 'DEX', name: 'Dexterity', description: 'Precision, accuracy, critical chance, evasion and weapon handling.' },
    CON: { id: 'CON', name: 'Constitution', description: 'Physical durability, health contribution and recovery.' },
    INT: { id: 'INT', name: 'Intelligence', description: 'Arcane power, spell scaling, mana capacity and magical penetration.' },
    WIS: { id: 'WIS', name: 'Wisdom', description: 'Awareness, healing, control resistance and resource regeneration.' },
    VIT: { id: 'VIT', name: 'Vitality', description: 'Life force and maximum health contribution.' },
    SPI: { id: 'SPI', name: 'Spirit', description: 'Spiritual reserves, magic resistance and energy recovery.' },
    LCK: { id: 'LCK', name: 'Luck', description: 'Configured loot, crafting and proc weighting; never implicit combat randomness.' },
    WIL: { id: 'WIL', name: 'Willpower', description: 'Mental resilience, crowd-control resistance and force of will.' },
    CHA: { id: 'CHA', name: 'Charisma', description: 'Social influence, leadership, negotiation and presence.' },
};

export type AttributeBlock = Record<RpgAttribute, number>;

export interface StatModifier {
    source: string;
    flat?: number;
    additivePercent?: number;
    multiplier?: number;
}

export interface StatDefinition {
    id: string;
    base: number;
    minimum: number;
    softCap?: number;
    hardCap: number;
    dependencies: readonly string[];
}

export interface EffectiveStat {
    id: string;
    value: number;
    uncappedValue: number;
    capped: boolean;
    sources: readonly string[];
}

/** Returns a finite, non-negative attribute block without mutating the input. */
export const normalizeAttributes = (input: Partial<AttributeBlock>): AttributeBlock => {
    const result = {} as AttributeBlock;
    for (const key of RPG_ATTRIBUTES) {
        const value = input[key] ?? 0;
        result[key] = Number.isFinite(value) ? Math.max(0, value) : 0;
    }
    return result;
};

/**
 * Evaluates one stat with a deterministic modifier order:
 * (base + all flat bonuses) * (1 + sum of additive percentages) * product(multipliers).
 * Soft caps are metadata for downstream curve functions; hard caps are enforced here.
 */
export const evaluateStat = (
    definition: StatDefinition,
    modifiers: readonly StatModifier[] = [],
): EffectiveStat => {
    const valid = modifiers.filter((modifier) =>
        Number.isFinite(modifier.flat ?? 0)
        && Number.isFinite(modifier.additivePercent ?? 0)
        && Number.isFinite(modifier.multiplier ?? 1),
    );
    const flat = valid.reduce((sum, modifier) => sum + (modifier.flat ?? 0), 0);
    const additivePercent = valid.reduce((sum, modifier) => sum + (modifier.additivePercent ?? 0), 0);
    const multiplier = valid.reduce((product, modifier) => product * (modifier.multiplier ?? 1), 1);
    const uncappedValue = (definition.base + flat) * (1 + additivePercent / 100) * multiplier;
    const value = Math.min(definition.hardCap, Math.max(definition.minimum, uncappedValue));
    return {
        id: definition.id,
        value,
        uncappedValue,
        capped: value !== uncappedValue,
        sources: valid.map((modifier) => modifier.source),
    };
};

/** Creates a zero-filled nine-attribute block for new characters and migrations. */
export const emptyAttributeBlock = (): AttributeBlock => ({
    STR: 0, DEX: 0, CON: 0, INT: 0, WIS: 0, VIT: 0, SPI: 0, LCK: 0, WIL: 0, CHA: 0,
});
