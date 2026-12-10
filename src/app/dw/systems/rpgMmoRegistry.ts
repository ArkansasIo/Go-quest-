/**
 * Canonical data registry imported from RPG_MMO_Framework_Template v1.1.0.
 * Source: data/stats/master-stat-registry.csv, data/derived_stats.csv,
 * data/equipment_slots.csv and data/attributes.csv.
 *
 * This registry is data-only. Existing combat formulas remain authoritative until
 * a separately tested adapter connects each stat to live gameplay.
 */

export type RegistryStatType = 'float' | 'percent';
export interface RegistryStat {
    id: string;
    category: string;
    type: RegistryStatType;
    minimum: number;
    softCap?: number;
    hardCap?: number;
}

export const MASTER_STAT_REGISTRY: readonly RegistryStat[] = [
    { id: 'str', category: 'primary', type: 'float', minimum: 0 },
    { id: 'dex', category: 'primary', type: 'float', minimum: 0 },
    { id: 'con', category: 'primary', type: 'float', minimum: 0 },
    { id: 'int', category: 'primary', type: 'float', minimum: 0 },
    { id: 'wis', category: 'primary', type: 'float', minimum: 0 },
    { id: 'vit', category: 'primary', type: 'float', minimum: 0 },
    { id: 'spi', category: 'primary', type: 'float', minimum: 0 },
    { id: 'lck', category: 'primary', type: 'float', minimum: 0 },
    { id: 'wil', category: 'primary', type: 'float', minimum: 0 },
    { id: 'cha', category: 'primary', type: 'float', minimum: 0 },
    { id: 'physical_power', category: 'offense', type: 'float', minimum: 0 },
    { id: 'spell_power', category: 'offense', type: 'float', minimum: 0 },
    { id: 'accuracy', category: 'precision', type: 'float', minimum: 0 },
    { id: 'evasion', category: 'precision', type: 'float', minimum: 0 },
    { id: 'crit_chance', category: 'precision', type: 'percent', minimum: 0, softCap: 1, hardCap: 1 },
    { id: 'crit_damage', category: 'precision', type: 'percent', minimum: 0 },
    { id: 'armor', category: 'defense', type: 'float', minimum: 0 },
    { id: 'magic_resist', category: 'defense', type: 'float', minimum: 0 },
    { id: 'damage_reduction', category: 'defense', type: 'percent', minimum: 0, hardCap: 0.70 },
    { id: 'block', category: 'defense', type: 'percent', minimum: 0 },
    { id: 'parry', category: 'defense', type: 'percent', minimum: 0 },
    { id: 'dodge', category: 'defense', type: 'percent', minimum: 0 },
    { id: 'tenacity', category: 'defense', type: 'percent', minimum: 0 },
    { id: 'resilience', category: 'defense', type: 'percent', minimum: 0 },
    { id: 'armor_pen', category: 'penetration', type: 'float', minimum: 0 },
    { id: 'magic_pen', category: 'penetration', type: 'float', minimum: 0 },
    { id: 'attack_speed', category: 'tempo', type: 'float', minimum: 0 },
    { id: 'cast_speed', category: 'tempo', type: 'float', minimum: 0 },
    { id: 'cdr', category: 'tempo', type: 'percent', minimum: 0 },
    { id: 'move_speed', category: 'tempo', type: 'float', minimum: 0 },
    { id: 'hp', category: 'recovery', type: 'float', minimum: 0 },
    { id: 'mp', category: 'recovery', type: 'float', minimum: 0 },
    { id: 'hp_regen', category: 'recovery', type: 'float', minimum: 0 },
    { id: 'healing_power', category: 'recovery', type: 'float', minimum: 0 },
    { id: 'luck', category: 'utility', type: 'float', minimum: 0 },
    { id: 'status_resist', category: 'utility', type: 'percent', minimum: 0 },
    { id: 'cc_resist', category: 'utility', type: 'percent', minimum: 0 },
    { id: 'threat', category: 'utility', type: 'float', minimum: 0 },
];

export interface DerivedStatDefinition {
    id: string;
    name: string;
    category: string;
}

export const DERIVED_STAT_REGISTRY: readonly DerivedStatDefinition[] = [
    { id: 'ATK', name: 'Attack Power', category: 'Offense' },
    { id: 'AP', name: 'Ability Power', category: 'Offense' },
    { id: 'CRIT_CHANCE', name: 'Critical Chance', category: 'Offense' },
    { id: 'CRIT_DAMAGE', name: 'Critical Damage', category: 'Offense' },
    { id: 'ARMOR', name: 'Armor', category: 'Defense' },
    { id: 'RESIST', name: 'Resistance', category: 'Defense' },
    { id: 'ACCURACY', name: 'Accuracy', category: 'Offense' },
    { id: 'EVASION', name: 'Evasion', category: 'Defense' },
    { id: 'HASTE', name: 'Haste', category: 'Tempo' },
    { id: 'CDR', name: 'Cooldown Reduction', category: 'Tempo' },
    { id: 'MOVE_SPEED', name: 'Movement Speed', category: 'Utility' },
    { id: 'TENACITY', name: 'Tenacity', category: 'Defense' },
    { id: 'THREAT', name: 'Threat', category: 'Utility' },
];

export interface EquipmentSlotDefinition {
    id: string;
    name: string;
    category: 'Weapon' | 'Armor' | 'Accessory';
}

export const EQUIPMENT_SLOT_REGISTRY: readonly EquipmentSlotDefinition[] = [
    { id: 'MAIN_HAND', name: 'Main Hand', category: 'Weapon' },
    { id: 'OFF_HAND', name: 'Off Hand', category: 'Weapon' },
    { id: 'HEAD', name: 'Head', category: 'Armor' },
    { id: 'CHEST', name: 'Chest', category: 'Armor' },
    { id: 'LEGS', name: 'Legs', category: 'Armor' },
    { id: 'HANDS', name: 'Hands', category: 'Armor' },
    { id: 'FEET', name: 'Feet', category: 'Armor' },
    { id: 'RING', name: 'Ring', category: 'Accessory' },
    { id: 'NECK', name: 'Neck', category: 'Accessory' },
    { id: 'BACK', name: 'Back', category: 'Accessory' },
    { id: 'TRINKET', name: 'Trinket', category: 'Accessory' },
];

export const REGISTRY_VALIDATION = {
    uniqueIds: (items: readonly { id: string }[]): boolean =>
        new Set(items.map((item) => item.id)).size === items.length,
    validBounds: (items: readonly RegistryStat[]): boolean =>
        items.every((item) =>
            Number.isFinite(item.minimum)
            && (item.softCap === undefined || Number.isFinite(item.softCap))
            && (item.hardCap === undefined || Number.isFinite(item.hardCap))
            && (item.softCap === undefined || item.softCap >= item.minimum)
            && (item.hardCap === undefined || item.hardCap >= item.minimum)
            && (item.softCap === undefined || item.hardCap === undefined || item.hardCap >= item.softCap),
        ),
};

export const validateMasterRegistry = (): { valid: boolean; errors: string[] } => {
    const errors: string[] = [];
    if (!REGISTRY_VALIDATION.uniqueIds(MASTER_STAT_REGISTRY)) {
        errors.push('Master stat registry contains duplicate IDs.');
    }
    if (!REGISTRY_VALIDATION.uniqueIds(DERIVED_STAT_REGISTRY)) {
        errors.push('Derived stat registry contains duplicate IDs.');
    }
    if (!REGISTRY_VALIDATION.uniqueIds(EQUIPMENT_SLOT_REGISTRY)) {
        errors.push('Equipment slot registry contains duplicate IDs.');
    }
    if (!REGISTRY_VALIDATION.validBounds(MASTER_STAT_REGISTRY)) {
        errors.push('Master stat registry contains invalid minimum/soft-cap/hard-cap bounds.');
    }
    return { valid: errors.length === 0, errors };
};
