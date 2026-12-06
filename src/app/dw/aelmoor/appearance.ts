/**
 * Appearance collection and transmog: every piece of gear the hero has owned unlocks its look
 * for good. A slot can show any collected look of the same slot, whole outfits (looks plus dyes)
 * can be saved and put on at once, and collecting looks earns titles and gold. Purely cosmetic;
 * the dyes, weapon class and barber live in wardrobe.ts.
 */
import type { GearSlot } from './gearSystem';

/** "slot:key", e.g. "helm:Iron Helm". */
export type LookKey = string;

export const lookKey = (slot: GearSlot, key: string): LookKey => `${slot}:${key}`;

export const parseLookKey = (look: LookKey): { slot: GearSlot; key: string } => {
    const i = look.indexOf(':');
    return { slot: look.substring(0, i) as GearSlot, key: look.substring(i + 1) };
};

/** Gold to change one slot's look (in a town). Taking a look off is free. */
export const TRANSMOG_PRICE = 25;
export const MAX_OUTFITS = 4;

export interface CollectionMilestone {
    count: number;
    title: string;
    gold: number;
}

export const COLLECTION_MILESTONES: CollectionMilestone[] = [
    { count: 10, title: 'THE FASHIONABLE', gold: 100 },
    { count: 25, title: 'COLLECTOR OF LOOKS', gold: 250 },
    { count: 50, title: 'WARDROBE KEEPER', gold: 600 },
    { count: 100, title: 'MASTER OF GLAMOUR', gold: 1500 },
    { count: 200, title: 'THE LIVING MANNEQUIN', gold: 4000 },
];

export interface Outfit {
    name: string;
    looks: Partial<Record<GearSlot, string>>;
    armorDye?: string;
    weaponDye?: string;
    weaponLook?: string;
}

export interface AppearanceState {
    collected: LookKey[];
    /** Look shown per slot (gear key), when it differs from what is worn. */
    transmog: Partial<Record<GearSlot, string>>;
    outfits: Outfit[];
    /** Milestone counts already claimed. */
    claimed: number[];
}

export const createAppearanceState = (): AppearanceState => ({ collected: [], transmog: {}, outfits: [], claimed: [] });

/** Adds looks to the collection; returns the ones that are new. */
export const collectLooks = (state: AppearanceState, looks: LookKey[]): LookKey[] => {
    const have = new Set(state.collected);
    const fresh = looks.filter((l) => {
        if (have.has(l)) {
            return false;
        }
        have.add(l);
        return true;
    });
    state.collected.push(...fresh);
    return fresh;
};

export const hasLook = (state: AppearanceState, slot: GearSlot, key: string): boolean => state.collected.includes(lookKey(slot, key));

export const looksForSlot = (state: AppearanceState, slot: GearSlot): string[] =>
    state.collected.map(parseLookKey).filter((l) => l.slot === slot).map((l) => l.key).sort();

/** Milestones reached but not yet claimed. */
export const claimableMilestones = (state: AppearanceState): CollectionMilestone[] =>
    COLLECTION_MILESTONES.filter((m) => state.collected.length >= m.count && !state.claimed.includes(m.count));

export const nextMilestone = (state: AppearanceState): CollectionMilestone | undefined =>
    COLLECTION_MILESTONES.find((m) => state.collected.length < m.count);

/** Saves the current looks and dyes as an outfit (replacing one of the same name). */
export const saveOutfit = (state: AppearanceState, outfit: Outfit): { ok: boolean; message: string } => {
    const i = state.outfits.findIndex((o) => o.name === outfit.name);
    if (i < 0 && state.outfits.length >= MAX_OUTFITS) {
        return { ok: false, message: `Thou canst keep ${MAX_OUTFITS} outfits. Delete one first.` };
    }
    const copy: Outfit = { ...outfit, looks: { ...outfit.looks } };
    if (i >= 0) {
        state.outfits[i] = copy;
    } else {
        state.outfits.push(copy);
    }
    return { ok: true, message: `Outfit "${outfit.name}" saved.` };
};

/** Looks in an outfit that are no longer collected (cannot be shown). */
export const missingLooks = (state: AppearanceState, outfit: Outfit): string[] =>
    (Object.entries(outfit.looks) as [ GearSlot, string | undefined ][]).filter(([ slot, key ]) => !!key && !hasLook(state, slot, key)).map(([ , key ]) => key ?? '');
