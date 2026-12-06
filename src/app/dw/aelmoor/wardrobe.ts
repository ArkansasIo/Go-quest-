/**
 * Wardrobe and dyes (docs/RPG_FEATURES.md): the hero's look (8 sprite styles, changeable at
 * any barber, i.e. the wardrobe menu in a town), a transmog that shows another weapon class
 * on the hero than the one in hand, and dyes that recolour the armour plate and the weapon's
 * glow on the map. Purely cosmetic.
 */

export interface Dye {
    id: string;
    name: string;
    rgb: [number, number, number];
    price: number;
}

export const DYES: Dye[] = [
    { id: 'none', name: 'NO DYE', rgb: [ 0, 0, 0 ], price: 0 },
    { id: 'crimson', name: 'CRIMSON', rgb: [ 0xc8, 0x30, 0x30 ], price: 60 },
    { id: 'royal', name: 'ROYAL BLUE', rgb: [ 0x34, 0x5c, 0xd8 ], price: 60 },
    { id: 'forest', name: 'FOREST GREEN', rgb: [ 0x2e, 0x8a, 0x3e ], price: 60 },
    { id: 'gold', name: 'GOLD', rgb: [ 0xe8, 0xb8, 0x40 ], price: 120 },
    { id: 'violet', name: 'VIOLET', rgb: [ 0x8a, 0x4c, 0xd0 ], price: 120 },
    { id: 'onyx', name: 'ONYX', rgb: [ 0x30, 0x30, 0x38 ], price: 120 },
    { id: 'snow', name: 'SNOW', rgb: [ 0xf0, 0xf4, 0xfa ], price: 120 },
    { id: 'ember', name: 'EMBER', rgb: [ 0xf0, 0x70, 0x20 ], price: 200 },
    { id: 'teal', name: 'TEAL', rgb: [ 0x20, 0xb0, 0xa8 ], price: 200 },
    { id: 'rose', name: 'ROSE', rgb: [ 0xe8, 0x80, 0xb0 ], price: 200 },
    { id: 'starlight', name: 'STARLIGHT', rgb: [ 0x9f, 0xe8, 0xff ], price: 400 },
];

export const getDye = (id: string | undefined): Dye | undefined => DYES.find((d) => d.id === id);

/** Weapon classes the wardrobe can show (the hero's real weapon still does the fighting). */
export const TRANSMOG_WEAPONS = [ 'Straight Sword', 'Greatsword', 'Katana', 'Dagger', 'Axe', 'Greataxe', 'Mace', 'Spear', 'Bow', 'Crossbow', 'Staff', 'Fist' ];

export const LOOK_CHANGE_PRICE = 50;

export type ArmorCosmeticSlot = 'helm' | 'armor' | 'gauntlets' | 'greaves' | 'cloak' | 'belt';

export interface WardrobeOutfit {
    name: string;
    heroLook: number;
    slotDyes: Partial<Record<ArmorCosmeticSlot, string>>;
    weaponDye?: string;
    weaponLook?: string;
    hideShield: boolean;
}

export const OUTFIT_PRESET_COUNT = 3;

export const createOutfitSlots = (): (WardrobeOutfit | undefined)[] => Array.from({ length: OUTFIT_PRESET_COUNT }, () => undefined);

/** Capture only cosmetic appearance. Equipment and combat values are never stored. */
export const saveOutfit = (wardrobe: WardrobeState, heroLook: number, name: string, slot: number): boolean => {
    if (!Number.isInteger(slot) || slot < 0 || slot >= OUTFIT_PRESET_COUNT || !Number.isInteger(heroLook) || heroLook < 0) {
        return false;
    }
    wardrobe.outfits ??= createOutfitSlots();
    wardrobe.outfits[slot] = {
        name: name.trim().slice(0, 18) || `OUTFIT ${slot + 1}`,
        heroLook,
        slotDyes: { ...(wardrobe.slotDyes ?? {}) },
        weaponDye: wardrobe.weaponDye,
        weaponLook: wardrobe.weaponLook,
        hideShield: wardrobe.hideShield ?? false,
    };
    return true;
};

/** Apply a cosmetic preset without touching equipped items, stats, gold or inventory. */
export const applyOutfit = (wardrobe: WardrobeState, slot: number): number | undefined => {
    const outfit = wardrobe.outfits?.[slot];
    if (!outfit || !Number.isInteger(slot) || slot < 0 || slot >= OUTFIT_PRESET_COUNT) {
        return undefined;
    }
    wardrobe.slotDyes = { ...outfit.slotDyes };
    wardrobe.armorDye = outfit.slotDyes.armor;
    wardrobe.weaponDye = outfit.weaponDye;
    wardrobe.weaponLook = outfit.weaponLook;
    wardrobe.hideShield = outfit.hideShield;
    return outfit.heroLook;
};

export interface WardrobeState {
    /** Three saved cosmetic outfit presets. */
    outfits?: (WardrobeOutfit | undefined)[];
    /** Dyes bought (can be applied freely afterwards). */
    dyes: string[];
    /** Legacy all-armour dye, used when a slot has no individual dye. */
    armorDye?: string;
    /** Per-slot armour dyes; cosmetic only and independent of equipped stats. */
    slotDyes?: Partial<Record<ArmorCosmeticSlot, string>>;
    weaponDye?: string;
    /** Weapon class shown instead of the real one. */
    weaponLook?: string;
    hideShield?: boolean;
}

export const createWardrobe = (): WardrobeState => ({ dyes: [ 'none' ] });

export const dyeColor = (id: string | undefined): string | undefined => {
    const d = getDye(id);
    return d && d.id !== 'none' ? `rgb(${d.rgb[0]},${d.rgb[1]},${d.rgb[2]})` : undefined;
};
