/**
 * WoW-style professions for Aelmoor: eight primary crafting professions (a hero may know two
 * at a time) and three gathering professions everyone can use.
 *
 * Skill, perks and materials reuse the shared profession engine in systems/professions.ts
 * (skill 1-720, perk trees, the 90 materials). Each profession here maps onto one of its
 * profession states, so skill earned before this system existed carries over.
 */
import {
    MATERIALS, MATERIAL_TIER_STARTS, MAX_SKILL, MaterialBag, MaterialFamily, ProfessionState, SupplyId, getMaterial, perkValue, tierLevel,
} from '../systems/professions';
import { Rng, chance, rollInt } from '../systems/rng';
import { getClassMaterial } from './materialClasses';
import { GearSlot } from './gearSystem';

export type CraftKind = 'primary' | 'gathering';

export interface CraftProfession {
    id: string;
    /** Key into the shared profession state (ExtSave.professions). */
    stateId: string;
    name: string;
    kind: CraftKind;
    text: string;
    /** Gathering: the material family gathered, and a family sometimes found alongside it. */
    family?: MaterialFamily;
    bonusFamily?: MaterialFamily;
}

export const PRIMARY_PROFESSIONS: CraftProfession[] = [
    { id: 'weaponsmithing', stateId: 'weaponsmithing', name: 'WEAPONSMITHING', kind: 'primary', text: 'Forges weapons and starsteel ingots.' },
    { id: 'armorsmithing', stateId: 'armorsmithing', name: 'ARMORSMITHING', kind: 'primary', text: 'Forges plate, chain and shields, and starsteel ingots.' },
    { id: 'leatherworking', stateId: 'leatherwork', name: 'LEATHERWORKING', kind: 'primary', text: 'Crafts leather armour and armour kits.' },
    { id: 'tailoring', stateId: 'tailoring', name: 'TAILORING', kind: 'primary', text: 'Sews cloth armour, cloaks, belts and bandages.' },
    { id: 'alchemy', stateId: 'alchemy', name: 'ALCHEMY', kind: 'primary', text: 'Brews elixirs and battle oils.' },
    { id: 'enchanting', stateId: 'enchanting', name: 'ENCHANTING', kind: 'primary', text: 'Enchants worn gear; disenchants gear into dust.' },
    { id: 'jewelcrafting', stateId: 'jewelcrafting', name: 'JEWELCRAFTING', kind: 'primary', text: 'Cuts gems and crafts rings and amulets.' },
    { id: 'runecarving', stateId: 'runecarving', name: 'RUNECARVING', kind: 'primary', text: 'Carves runes and inscribes boonstones.' },
];

export const GATHERING_PROFESSIONS: CraftProfession[] = [
    { id: 'mining', stateId: 'mining', name: 'MINING', kind: 'gathering', family: 'ORE', bonusFamily: 'RELIC', text: 'Ore, and now and then a gem shard.' },
    { id: 'herbalism', stateId: 'herbalism', name: 'HERBALISM', kind: 'gathering', family: 'HERB', bonusFamily: 'FIBER', text: 'Herbs, and flax for cloth.' },
    { id: 'skinning', stateId: 'hidecraft', name: 'SKINNING', kind: 'gathering', family: 'HIDE', bonusFamily: 'BEAST', text: 'Hides, and monster parts.' },
];

export const ALL_CRAFT_PROFESSIONS = [ ...PRIMARY_PROFESSIONS, ...GATHERING_PROFESSIONS ];

/** Primary professions a hero may know at once. */
export const MAX_PRIMARY = 2;

export const getCraftProfession = (id: string): CraftProfession | undefined => ALL_CRAFT_PROFESSIONS.find((p) => p.id === id);

/** Can the hero learn this primary profession? */
export const canLearnPrimary = (known: readonly string[], id: string): { ok: boolean; reason: string } => {
    const prof = PRIMARY_PROFESSIONS.find((p) => p.id === id);
    if (!prof) {
        return { ok: false, reason: 'No such profession.' };
    }
    if (known.includes(id)) {
        return { ok: false, reason: `Thou already knowest ${prof.name}.` };
    }
    if (known.length >= MAX_PRIMARY) {
        return { ok: false, reason: `Thou mayest know only ${MAX_PRIMARY} primary professions. Unlearn one first.` };
    }
    return { ok: true, reason: `Thou hast learned ${prof.name}!` };
};

// ------------------------------------------------------------------------------- materials

/** Materials outside the 90 gathered ones. */
export const SPECIAL_MATERIALS: Record<string, { name: string; text: string }> = {
    riftshard: { name: 'Rift Shard', text: 'Torn from a rift. Masterworking and runecarving.' },
    starsteel: { name: 'Starsteel Ingot', text: 'Smelted by smiths. Masterwork ranks 5-12.' },
    archember: { name: 'Arch Ember', text: 'The heart-fire of an arch-boss. Masterwork ranks 9-12.' },
};

export const materialName = (id: string): string => SPECIAL_MATERIALS[id]?.name ?? getMaterial(id)?.name ?? getClassMaterial(id)?.name ?? id;

export const materialId = (family: MaterialFamily, slot: number): string => `${family.toLowerCase()}_${Math.max(0, Math.min(9, slot))}`;

/** The best material slot (0-9) for a content level on the 720 scale. */
export const materialSlotForLevel = (level: number): number => {
    let slot = 0;
    MATERIAL_TIER_STARTS.forEach((tier, i) => {
        if (tierLevel(tier) <= level) {
            slot = i;
        }
    });
    return slot;
};

/** Gear tier (1-12) crafted from a material slot (0-9). */
export const gearTierForSlot = (slot: number): number => Math.min(12, 1 + Math.round(slot * 11 / 9));

/** Material slot (0-9) a gear tier salvages into. */
export const slotForGearTier = (tier: number): number => Math.max(0, Math.min(9, Math.round((Math.max(1, tier) - 1) * 9 / 11)));

// ---------------------------------------------------------------------------------- recipes

export type EnchantCategory = 'weapon' | 'armor' | 'jewelry';

export type CraftOutput =
    | { type: 'gear'; slots: GearSlot[]; armorClass?: string[] }
    | { type: 'supply'; supply: SupplyId }
    | { type: 'gem' }
    | { type: 'rune' }
    | { type: 'material'; id: string; count: number }
    | { type: 'boonstone' }
    | { type: 'enchant'; category: EnchantCategory };

export interface CraftRecipe {
    id: string;
    name: string;
    profession: string;
    /** Material slot 0-9 the recipe works in (sets its tier). */
    slot: number;
    skill: number;
    materials: { id: string; count: number }[];
    output: CraftOutput;
}

const ARMOR_PIECES: GearSlot[] = [ 'helm', 'armor', 'gauntlets', 'greaves' ];

interface Blueprint {
    profession: string;
    label: string;
    output: CraftOutput;
    mats: [MaterialFamily, number][];
    /** Fixed recipes exist once, at this slot. */
    fixedSlot?: number;
    extra?: { id: string; count: number }[];
}

const BLUEPRINTS: Blueprint[] = [
    { profession: 'weaponsmithing', label: 'FORGE WEAPON', output: { type: 'gear', slots: [ 'weapon' ] }, mats: [ [ 'ORE', 3 ], [ 'WOOD', 1 ] ] },
    { profession: 'weaponsmithing', label: 'STARSTEEL INGOT', output: { type: 'material', id: 'starsteel', count: 1 }, mats: [ [ 'ORE', 4 ] ],
        fixedSlot: 5, extra: [ { id: 'riftshard', count: 2 } ] },
    { profession: 'armorsmithing', label: 'FORGE PLATE', output: { type: 'gear', slots: ARMOR_PIECES, armorClass: [ 'plate' ] }, mats: [ [ 'ORE', 3 ], [ 'HIDE', 1 ] ] },
    { profession: 'armorsmithing', label: 'FORGE CHAIN', output: { type: 'gear', slots: ARMOR_PIECES, armorClass: [ 'chain' ] }, mats: [ [ 'ORE', 2 ], [ 'FIBER', 1 ] ] },
    { profession: 'armorsmithing', label: 'FORGE SHIELD', output: { type: 'gear', slots: [ 'shield' ] }, mats: [ [ 'ORE', 3 ], [ 'WOOD', 1 ] ] },
    { profession: 'armorsmithing', label: 'STARSTEEL INGOT', output: { type: 'material', id: 'starsteel', count: 1 }, mats: [ [ 'ORE', 4 ] ],
        fixedSlot: 5, extra: [ { id: 'riftshard', count: 2 } ] },
    { profession: 'leatherworking', label: 'CRAFT LEATHER', output: { type: 'gear', slots: ARMOR_PIECES, armorClass: [ 'leather' ] }, mats: [ [ 'HIDE', 3 ], [ 'FIBER', 1 ] ] },
    { profession: 'leatherworking', label: 'ARMOR KIT', output: { type: 'supply', supply: 'armorKit' }, mats: [ [ 'HIDE', 2 ], [ 'HERB', 1 ] ], fixedSlot: 0 },
    { profession: 'tailoring', label: 'SEW CLOTH', output: { type: 'gear', slots: ARMOR_PIECES, armorClass: [ 'cloth' ] }, mats: [ [ 'FIBER', 3 ], [ 'HERB', 1 ] ] },
    { profession: 'tailoring', label: 'SEW CLOAK/BELT', output: { type: 'gear', slots: [ 'cloak', 'belt' ] }, mats: [ [ 'FIBER', 2 ], [ 'HIDE', 1 ] ] },
    { profession: 'tailoring', label: 'BANDAGE', output: { type: 'supply', supply: 'bandage' }, mats: [ [ 'FIBER', 2 ] ], fixedSlot: 0 },
    { profession: 'tailoring', label: 'WARD SHAWL', output: { type: 'supply', supply: 'wardShawl' }, mats: [ [ 'FIBER', 2 ], [ 'RELIC', 1 ] ], fixedSlot: 1 },
    { profession: 'alchemy', label: 'ELIXIR', output: { type: 'supply', supply: 'elixir' }, mats: [ [ 'HERB', 2 ], [ 'BEAST', 1 ] ], fixedSlot: 0 },
    { profession: 'alchemy', label: 'RUNE OIL', output: { type: 'supply', supply: 'runeOil' }, mats: [ [ 'HERB', 2 ], [ 'ORE', 1 ] ], fixedSlot: 1 },
    { profession: 'alchemy', label: 'FEAST', output: { type: 'supply', supply: 'feast' }, mats: [ [ 'HERB', 3 ], [ 'BEAST', 1 ] ], fixedSlot: 2 },
    { profession: 'enchanting', label: 'ENCHANT WEAPON', output: { type: 'enchant', category: 'weapon' }, mats: [ [ 'RELIC', 2 ], [ 'BEAST', 1 ] ] },
    { profession: 'enchanting', label: 'ENCHANT ARMOR', output: { type: 'enchant', category: 'armor' }, mats: [ [ 'RELIC', 2 ], [ 'HERB', 1 ] ] },
    { profession: 'enchanting', label: 'ENCHANT JEWELRY', output: { type: 'enchant', category: 'jewelry' }, mats: [ [ 'RELIC', 2 ], [ 'FIBER', 1 ] ] },
    { profession: 'jewelcrafting', label: 'CUT GEM', output: { type: 'gem' }, mats: [ [ 'ORE', 1 ], [ 'RELIC', 2 ] ] },
    { profession: 'jewelcrafting', label: 'CRAFT RING/AMULET', output: { type: 'gear', slots: [ 'ring', 'amulet' ] }, mats: [ [ 'ORE', 2 ], [ 'RELIC', 1 ] ] },
    { profession: 'runecarving', label: 'CARVE RUNE', output: { type: 'rune' }, mats: [ [ 'RELIC', 2 ], [ 'ORE', 1 ] ] },
    { profession: 'runecarving', label: 'INSCRIBE BOONSTONE', output: { type: 'boonstone' }, mats: [ [ 'RELIC', 3 ] ],
        fixedSlot: 3, extra: [ { id: 'riftshard', count: 8 } ] },
    { profession: 'runecarving', label: 'LUCKY CHARM', output: { type: 'supply', supply: 'luckyCharm' }, mats: [ [ 'RELIC', 1 ], [ 'HERB', 1 ] ], fixedSlot: 0 },
];

const ROMAN_TIERS = [ 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X' ];

/** Every recipe of the eight primary professions. */
export const CRAFT_RECIPES: CraftRecipe[] = BLUEPRINTS.flatMap((bp) => {
    const slots = bp.fixedSlot !== undefined ? [ bp.fixedSlot ] : MATERIAL_TIER_STARTS.map((u, i) => i);
    return slots.map((slot) => ({
        id: `${bp.profession}:${bp.label.toLowerCase().replace(/[^a-z]+/g, '_')}:${slot}`,
        name: bp.fixedSlot !== undefined ? bp.label : `${bp.label} ${ROMAN_TIERS[slot]}`,
        profession: bp.profession,
        slot,
        skill: tierLevel(MATERIAL_TIER_STARTS[slot]),
        materials: [ ...bp.mats.map(([ family, count ]) => ({ id: materialId(family, slot), count })), ...bp.extra ?? [] ],
        output: bp.output,
    }));
});

export const craftRecipesFor = (profession: string): CraftRecipe[] => CRAFT_RECIPES.filter((r) => r.profession === profession);

export const hasCraftMaterials = (bag: MaterialBag, recipe: CraftRecipe): boolean =>
    recipe.materials.every((m) => (bag[m.id] ?? 0) >= m.count);

export interface CraftAttempt {
    ok: boolean;
    reason?: string;
    count: number;
    skillUp: boolean;
    saved: boolean;
}

/** Skill-up chance falls off once skill passes the recipe's level. */
const skillUpChance = (skill: number, level: number, bonus: number): number =>
    Math.min(1, Math.max(0.1, 1 - (skill - level) / 150) + bonus / 100);

/**
 * Checks skill and materials, consumes the materials (unless a THRIFT perk saves them),
 * and rolls extra outputs and a skill-up. The caller makes the output.
 */
export const attemptCraft = (rng: Rng, recipe: CraftRecipe, state: ProfessionState, bag: MaterialBag): CraftAttempt => {
    if (state.skill < recipe.skill && recipe.skill > 1) {
        return { ok: false, reason: `Needs ${recipe.skill} skill.`, count: 0, skillUp: false, saved: false };
    }
    if (!hasCraftMaterials(bag, recipe)) {
        return { ok: false, reason: 'Not enough materials.', count: 0, skillUp: false, saved: false };
    }
    const saved = chance(rng, perkValue(state, 'crafting', 'save') / 100);
    if (!saved) {
        for (const m of recipe.materials) {
            bag[m.id] -= m.count;
        }
    }
    // gear and enchants are always one; consumables can come out doubled
    const single = recipe.output.type === 'gear' || recipe.output.type === 'enchant' || recipe.output.type === 'boonstone';
    let count = 1;
    if (!single && chance(rng, perkValue(state, 'crafting', 'double') / 100)) {
        count++;
    }
    const skillUp = state.skill < MAX_SKILL && chance(rng, skillUpChance(state.skill, recipe.skill, perkValue(state, 'crafting', 'xp')));
    if (skillUp) {
        state.skill = Math.min(MAX_SKILL, state.skill + rollInt(rng, 1, 3));
    }
    return { ok: true, count, skillUp, saved };
};

/** Every material family a gathering profession can yield, for the help text. */
export const gatheringYield = (prof: CraftProfession): string =>
    [ prof.family, prof.bonusFamily ].filter(Boolean).map((f) => MATERIALS.find((m) => m.family === f)?.name ?? f).join(', ');
