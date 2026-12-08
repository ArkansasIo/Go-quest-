/**
 * Item rarity, grades 1-9: Poor, Common, Uncommon, Rare, Epic, Legendary, Mythic, Exalted and
 * Divine.
 *
 * - **Per piece:** every owned or worn gear piece carries its own rarity. Drops, crafts and
 *   vendor stock roll it, and the source (bosses, rift tiers, magic find) pushes it up.
 * - **Floors:** set pieces are at least Rare and legendaries at least Legendary.
 * - **Stats:** rarity multiplies a piece's base power or defense and its accessory bonuses,
 *   from x0.9 for Poor to x1.8 for Divine.
 * - **Item level and price:** rarity adds item level, and sets a vendor price multiplier.
 * - **Display:** each grade has its own font colour (font variants r1-r9, set up in
 *   LoadingState).
 */
import { Rng } from '../systems/rng';
import { GearPieceData } from './gearSystem';

export const RARITY_NAMES = [ 'POOR', 'COMMON', 'UNCOMMON', 'RARE', 'EPIC', 'LEGENDARY', 'MYTHIC', 'EXALTED', 'DIVINE' ];
export const MAX_RARITY = 9;

/** Font tint per grade (r, g, b), used to build the r1-r9 font variants. */
export const RARITY_TINT: [number, number, number][] = [
    [ 0x9a, 0x9a, 0x9a ], [ 0xff, 0xff, 0xff ], [ 0x60, 0xff, 0x60 ], [ 0x60, 0xa8, 0xff ], [ 0xc0, 0x70, 0xff ],
    [ 0xff, 0xa0, 0x30 ], [ 0xff, 0x50, 0x50 ], [ 0xff, 0xe0, 0x50 ], [ 0x70, 0xff, 0xf0 ],
];

/** Stat multiplier on base power/defense and accessory bonuses. */
export const RARITY_STAT = [ 0.9, 1, 1.08, 1.16, 1.25, 1.35, 1.5, 1.65, 1.8 ];

/** Vendor price multiplier. */
export const RARITY_PRICE = [ 0.5, 1, 1.5, 2.5, 4, 7, 12, 20, 35 ];

/** Drop weights for grades 1-9 before any bonus. */
export const RARITY_BASE_WEIGHTS = [ 12, 45, 25, 11, 5, 1.6, 0.3, 0.08, 0.02 ];

export const clampRarity = (r: number): number => Math.max(1, Math.min(MAX_RARITY, Math.round(r)));

export const rarityName = (r: number | undefined): string => RARITY_NAMES[clampRarity(r ?? 2) - 1];

/** Font variant for a grade ('r1'-'r9'). */
export const rarityColor = (r: number | undefined): string => `r${clampRarity(r ?? 2)}`;

/** The lowest grade a piece can be: Legendary for legendaries, Rare for set pieces, else Poor. */
export const rarityFloor = (piece: GearPieceData | undefined): number => piece?.legendary ? 6 : piece?.set ? 4 : 1;

/** The grade a piece has when nothing rolled it (old saves, quest rewards). */
export const defaultRarity = (piece: GearPieceData | undefined): number => Math.max(2, rarityFloor(piece));

/**
 * Rolls a grade. `bonus` (0-4ish) shifts weight from low to high grades: +1 for bosses, more
 * for raids, rift tiers and magic find.
 */
export const rollRarity = (rng: Rng, bonus = 0, floor = 1): number => {
    const weights = RARITY_BASE_WEIGHTS.map((w, i) => w * Math.pow(1 + Math.max(0, bonus) * 0.6, i - 1));
    const total = weights.reduce((a, b) => a + b, 0);
    let roll = rng() * total;
    let grade = 1;
    for (let i = 0; i < weights.length; i++) {
        roll -= weights[i];
        if (roll <= 0) {
            grade = i + 1;
            break;
        }
    }
    return Math.max(floor, grade);
};

/** Item level a grade adds (Poor takes 10 away). */
export const rarityItemLevel = (r: number): number => clampRarity(r) === 1 ? -10 : (clampRarity(r) - 2) * 15;

/** "LEGENDARY Ashen Blade" */
export const rarityLabel = (name: string, r: number | undefined): string => `${rarityName(r).substring(0, 4)} ${name}`;
