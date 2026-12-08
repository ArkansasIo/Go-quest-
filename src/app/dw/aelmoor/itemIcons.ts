/**
 * Item pictures for the bag grid (public/res/items/*.png, drawn by tools/items/gen_item_icons.py).
 * Each picture is 16 pixels per grid square, so it matches its item's shape.
 */

const WEAPON_CLASSES = [
    'straight_sword', 'curved_sword', 'katana', 'greatsword', 'colossal_sword', 'thrusting_sword', 'twinblade', 'dagger', 'axe', 'greataxe',
    'hammer', 'great_hammer', 'flail', 'spear', 'halberd', 'reaper', 'staff', 'sacred_seal', 'whip', 'fist', 'claw', 'bow', 'crossbow',
];
const ARMOR_WEIGHTS = [ 'cloth', 'leather', 'chain', 'plate' ];
const WEIGHTED_SLOTS = [ 'armor', 'helm', 'gauntlets', 'greaves' ];
const PLAIN = [ 'shield', 'cloak', 'belt', 'amulet', 'ring', 'material', 'gem', 'rune', 'boonstone', 'supply' ];

/** Every picture's id (its file is public/res/items/<id>.png). */
export const ITEM_ICON_IDS: string[] = [
    ...WEAPON_CLASSES.map((c) => `weapon_${c}`),
    ...WEIGHTED_SLOTS.flatMap((slot) => ARMOR_WEIGHTS.map((w) => `${slot}_${w}`)),
    ...PLAIN,
];

const ICONS = new Set(ITEM_ICON_IDS);

/** "Straight Sword" -> "straight_sword". */
const snake = (s: string): string => s.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/(^_|_$)/g, '');

/**
 * The picture for a gear piece: weapons by class, armour by weight (cloth, leather, chain,
 * plate), everything else by slot.
 */
export const gearIcon = (slot: string, data?: { class?: string; armorClass?: string }): string => {
    if (slot === 'weapon') {
        const id = `weapon_${snake(data?.class ?? '')}`;
        return ICONS.has(id) ? id : 'weapon_straight_sword';
    }
    if (WEIGHTED_SLOTS.includes(slot)) {
        const id = `${slot}_${snake(data?.armorClass ?? '')}`;
        return ICONS.has(id) ? id : `${slot}_leather`;
    }
    return ICONS.has(slot) ? slot : 'material';
};

/** The picture for a vault stack by its kind. */
export const stackIcon = (kind: string): string => ICONS.has(kind) ? kind : 'material';

/** Asset key the game loads a picture under. */
export const iconAsset = (id: string): string => `item_${id}`;
