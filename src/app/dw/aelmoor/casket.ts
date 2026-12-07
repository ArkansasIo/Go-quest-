/**
 * The Aether Casket: a transmuting chest, in the spirit of the old ARPG cubes. Put up to twelve
 * things in, TRANSMUTE, and a recipe turns them into something better; what comes out waits in
 * the casket until it is taken.
 *
 * Recipes:
 * - **Gem upgrade:** 3 identical gems -> 1 gem a tier higher.
 * - **Rune upgrade:** 3 identical runes -> 1 rune a tier higher.
 * - **Gem prism:** 3 gems of different families, same tier -> 1 random gem a tier higher.
 * - **Material refining:** 6 of one material -> 1 of the next grade of its family.
 * - **Gear ascension:** 3 gear pieces of the same rarity -> 1 random piece a rarity higher, of one
 *   of their slots.
 * - **Gear reforging:** 1 gear piece + 3 gems of tier 3 or more -> a new piece for the same slot,
 *   same rarity.
 *
 * Pure: the game supplies how to roll a gear piece (Casket.ts).
 */
import { MATERIAL_NAMES, getMaterial } from '../systems/professions';
import { MAX_TIER, parseSocketable, socketableId, getFamilies } from '../systems/sockets';
import { Rng } from '../systems/rng';
import type { GearSlot } from './gearSystem';

export const CASKET_SLOTS = 12;
export const MAX_RARITY = 9;
export const REFORGE_GEM_TIER = 3;
export const REFINE_COUNT = 6;

export type CasketItem =
    | { kind: 'gem' | 'rune' | 'material'; id: string }
    | { kind: 'gear'; slot: GearSlot; key: string; rarity: number };

export interface RecipeDef {
    id: string;
    name: string;
    blurb: string;
}

export const RECIPES: RecipeDef[] = [
    { id: 'gem_upgrade', name: 'GEM UPGRADE', blurb: '3 identical gems make 1 gem a tier higher.' },
    { id: 'rune_upgrade', name: 'RUNE UPGRADE', blurb: '3 identical runes make 1 rune a tier higher.' },
    { id: 'gem_prism', name: 'GEM PRISM', blurb: '3 gems of different kinds, same tier, make 1 random gem a tier higher.' },
    { id: 'refine', name: 'MATERIAL REFINING', blurb: `${REFINE_COUNT} of one material make 1 of the next grade of its kind.` },
    { id: 'ascend', name: 'GEAR ASCENSION', blurb: '3 gear pieces of the same rarity make 1 random piece a rarity higher.' },
    { id: 'reforge', name: 'GEAR REFORGING', blurb: `1 gear piece and 3 gems of tier ${REFORGE_GEM_TIER}+ make a new piece for its slot, same rarity.` },
];

/** How the game rolls a gear piece for a slot (one of `slots`) at a rarity. */
export type RollGear = (rarity: number, slots: GearSlot[], exceptKey?: string) => CasketItem | undefined;

const nextMaterial = (id: string): string | undefined => {
    const m = getMaterial(id);
    if (!m) {
        return undefined;
    }
    const names = MATERIAL_NAMES[m.family];
    return m.slot + 1 < names.length ? `${m.family.toLowerCase()}_${m.slot + 1}` : undefined;
};

const sameIds = (items: CasketItem[]): boolean => items.every((i) => 'id' in i && 'id' in items[0] && i.id === items[0].id);

/** The recipe the casket's contents make, if any. */
export const matchRecipe = (contents: CasketItem[]): RecipeDef | undefined => {
    const gems = contents.filter((i) => i.kind === 'gem');
    const runes = contents.filter((i) => i.kind === 'rune');
    const mats = contents.filter((i) => i.kind === 'material');
    const gear = contents.filter((i) => i.kind === 'gear');
    const find = (id: string) => RECIPES.find((r) => r.id === id);
    const only = (n: number) => contents.length === n;
    if (only(3) && gems.length === 3 && sameIds(gems) && (parseSocketable((gems[0] as { id: string }).id)?.tier ?? MAX_TIER) < MAX_TIER) {
        return find('gem_upgrade');
    }
    if (only(3) && runes.length === 3 && sameIds(runes) && (parseSocketable((runes[0] as { id: string }).id)?.tier ?? MAX_TIER) < MAX_TIER) {
        return find('rune_upgrade');
    }
    if (only(3) && gems.length === 3) {
        const parsed = gems.map((g) => parseSocketable((g as { id: string }).id));
        if (parsed.every((p) => p?.tier === parsed[0]?.tier && p !== undefined && p.tier < MAX_TIER) && new Set(parsed.map((p) => p!.family.id)).size === 3) {
            return find('gem_prism');
        }
    }
    if (only(REFINE_COUNT) && mats.length === REFINE_COUNT && sameIds(mats) && nextMaterial((mats[0] as { id: string }).id)) {
        return find('refine');
    }
    if (only(3) && gear.length === 3) {
        const r = (gear[0] as { rarity: number }).rarity;
        if (gear.every((g) => (g as { rarity: number }).rarity === r) && r < MAX_RARITY) {
            return find('ascend');
        }
    }
    if (only(4) && gear.length === 1 && gems.length === 3 &&
        gems.every((g) => (parseSocketable((g as { id: string }).id)?.tier ?? 0) >= REFORGE_GEM_TIER)) {
        return find('reforge');
    }
    return undefined;
};

export type TransmuteResult = { ok: true; recipe: RecipeDef; contents: CasketItem[]; message: string } | { ok: false; message: string };

/** Transmutes the contents: the inputs are used up and the result is left in the casket. */
export const transmute = (contents: CasketItem[], rng: Rng, rollGear: RollGear): TransmuteResult => {
    const recipe = matchRecipe(contents);
    if (!recipe) {
        return { ok: false, message: 'Nothing happens. These things make no recipe (see RECIPE BOOK).' };
    }
    const first = contents[0];
    const done = (out: CasketItem, what: string): TransmuteResult => ({ ok: true, recipe, contents: [ out ], message: `${recipe.name}: ${what}.` });
    switch (recipe.id) {
        case 'gem_upgrade':
        case 'rune_upgrade': {
            const p = parseSocketable((first as { id: string }).id)!;
            const id = socketableId(p.family.id, p.tier + 1);
            return done({ kind: first.kind as 'gem' | 'rune', id }, `a tier ${p.tier + 1} stone`);
        }
        case 'gem_prism': {
            const tier = parseSocketable((first as { id: string }).id)!.tier + 1;
            const families = getFamilies('gem');
            const family = families[Math.floor(rng() * families.length)];
            return done({ kind: 'gem', id: socketableId(family.id, tier) }, `a tier ${tier} gem`);
        }
        case 'refine': {
            const id = nextMaterial((first as { id: string }).id)!;
            return done({ kind: 'material', id }, getMaterial(id)?.name ?? id);
        }
        case 'ascend': {
            const gear = contents.filter((i): i is Extract<CasketItem, { kind: 'gear' }> => i.kind === 'gear');
            const out = rollGear(gear[0].rarity + 1, [ ...new Set(gear.map((g) => g.slot)) ]);
            return out ? done(out, 'a finer piece') : { ok: false, message: 'The casket could not find a finer piece for those slots.' };
        }
        case 'reforge': {
            const piece = contents.find((i) => i.kind === 'gear')!;
            const out = rollGear(piece.rarity, [ piece.slot ], piece.key);
            return out ? done(out, 'a new piece for the same slot') : { ok: false, message: 'The casket found no other piece for that slot.' };
        }
        default:
            return { ok: false, message: 'Nothing happens.' };
    }
};
