/**
 * The Occultist, in the style of an ARPG's enchanter: rerolls one affix of a piece, and crafts
 * gems and runes.
 *
 * - **Enchanting:** pick one of a piece's affixes (its tempers, or its enchant) and pay to see two
 *   new affixes of the same tier; keep the old one or take a new one. After the first enchant
 *   only that same affix can be enchanted again, and each reroll costs more gold.
 * - **Gem and rune crafting:** three identical stones become one a tier higher, for a fee.
 *
 * Pure rules; Occultist.ts holds the menus.
 */
import { Rng } from '../systems/rng';
import { MAX_TIER, parseSocketable } from '../systems/sockets';
import { ENCHANTS, ForgeRoll, ItemForge, TEMPERS, getAffix, rollAffix } from './forge';
import type { EnchantCategory } from './crafting';

/** The enchant slot's index among a piece's affixes (after its tempers). */
export const ENCHANT_SLOT = -1;

export interface AffixSlot {
    /** Temper index, or ENCHANT_SLOT for the enchant. */
    index: number;
    roll: ForgeRoll;
}

/** The affixes of a piece that could be enchanted (all, until one is chosen; then only it). */
export const enchantableAffixes = (forge: ItemForge): AffixSlot[] => {
    const all: AffixSlot[] = [
        ...forge.tempers.map((roll, index) => roll ? { index, roll } : undefined).filter((a): a is AffixSlot => !!a),
        ...forge.enchant ? [ { index: ENCHANT_SLOT, roll: forge.enchant } ] : [],
    ];
    return forge.occult ? all.filter((a) => a.index === forge.occult!.lock) : all;
};

/** Gold for the next reroll of a piece's affix: grows with its tier and with every reroll. */
export const enchantCost = (tier: number, rerolls: number): number =>
    Math.round(60 * Math.pow(Math.max(1, tier), 1.5) * (1 + rerolls * 0.5));

/**
 * Two new affixes for a slot, of the same tier and gear category, different from each other and
 * from every affix already on the piece.
 */
export const rollEnchantOptions = (rng: Rng, forge: ItemForge, slot: AffixSlot, category: EnchantCategory): ForgeRoll[] => {
    const pool = (slot.index === ENCHANT_SLOT ? ENCHANTS : TEMPERS).filter((a) => a.category === category);
    const taken = new Set([ ...forge.tempers.map((t) => t?.id), forge.enchant?.id ].filter(Boolean));
    const choices = pool.filter((a) => !taken.has(a.id));
    const tier = slot.roll.tier ?? 1;
    const out: ForgeRoll[] = [];
    const left = [ ...choices ];
    while (out.length < 2 && left.length) {
        const affix = left.splice(Math.floor(rng() * left.length), 1)[0];
        out.push({ id: affix.id, value: rollAffix(rng, affix, tier), tier });
    }
    return out;
};

/** Puts a chosen affix (or keeps the old, with undefined) on the slot, locking it for later. */
export const applyEnchant = (forge: ItemForge, slot: AffixSlot, choice: ForgeRoll | undefined): void => {
    forge.occult = { lock: slot.index, rerolls: (forge.occult?.rerolls ?? 0) + 1 };
    if (!choice) {
        return;
    }
    if (slot.index === ENCHANT_SLOT) {
        forge.enchant = choice;
    } else {
        forge.tempers[slot.index] = choice;
    }
};

/** "BRUTALITY +12%" for an affix roll. */
export const affixText = (roll: ForgeRoll): string => {
    const a = getAffix(roll.id);
    return a ? `${a.name} +${roll.value}${a.flat ? '' : '%'}` : roll.id;
};

/** The Occultist's fee to craft three stones of a tier into one of the next. */
export const stoneCraftFee = (id: string): number | undefined => {
    const p = parseSocketable(id);
    return p && p.tier < MAX_TIER ? 25 * p.tier * p.tier : undefined;
};
