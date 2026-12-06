import { WEAPON_FAMILY } from './aelmoor/mastery';
import { RARITY_TINT, clampRarity } from './aelmoor/rarity';

/**
 * Paper-doll overlays: draws the worn weapon, armour and shield on top of the
 * 16x16 hero sprite, so the hero on the map shows what they carry.
 * Everything is drawn as pixel art on the sprite's own 16x16 grid.
 */

export type Facing = 'south' | 'north' | 'east' | 'west';

export interface WornLook {
    /** Weapon class, e.g. "Greatsword" (undefined = bare hands). */
    weaponClass?: string;
    weaponRarity?: number;
    /** Armour tier 0-13 (undefined = no armour). */
    armorTier?: number;
    armorRarity?: number;
    shield?: boolean;
    shieldRarity?: number;
    /** Wardrobe dyes: colour of the armour plate and of the weapon's glow. */
    plateColor?: string;
    glowColor?: string;
    /** Independent cosmetic colours for visible armour layers. */
    slotColors?: Partial<Record<'helm' | 'armor' | 'gauntlets' | 'greaves' | 'cloak' | 'belt', string>>;
}

/** One pixel: [x, y, colour key]. o = outline, m = metal, h = handle/wood, g = rarity glow. */
type Px = [number, number, 'o' | 'm' | 'h' | 'g'];

const line = (x: number, y0: number, y1: number, c: Px[2]): Px[] => {
    const out: Px[] = [];
    for (let y = y0; y <= y1; y++) {
        out.push([ x, y, c ]);
    }
    return out;
};

/** Weapon shapes, held upright, with the grip at (0, 0) and the tip toward negative y. */
const WEAPON_SHAPES: Record<string, Px[]> = {
    blade: [ ...line(0, -6, -2, 'm'), [ -1, -1, 'o' ], [ 0, -1, 'g' ], [ 1, -1, 'o' ], [ 0, 0, 'h' ] ],
    heavy: [ ...line(0, -8, -2, 'm'), ...line(1, -7, -2, 'm'), [ -1, -1, 'g' ], [ 0, -1, 'g' ], [ 1, -1, 'g' ], [ 2, -1, 'g' ], [ 0, 0, 'h' ], [ 1, 0, 'h' ] ],
    brute: [ ...line(0, -4, 0, 'h'), [ -1, -6, 'm' ], [ 0, -6, 'm' ], [ 1, -6, 'm' ], [ -1, -5, 'm' ], [ 0, -5, 'g' ], [ 1, -5, 'm' ] ],
    polearm: [ ...line(0, -6, 2, 'h'), [ 0, -9, 'm' ], [ 0, -8, 'm' ], [ -1, -7, 'm' ], [ 0, -7, 'g' ], [ 1, -7, 'm' ] ],
    exotic: [ [ 0, 0, 'h' ], [ -1, -1, 'm' ], [ 0, -1, 'm' ], [ 1, -1, 'm' ], [ -1, -2, 'g' ], [ 1, -2, 'g' ] ],
    ranged: [ [ 0, -4, 'h' ], [ 1, -3, 'h' ], [ 1, -2, 'h' ], [ 1, -1, 'h' ], [ 1, 0, 'h' ], [ 1, 1, 'h' ], [ 1, 2, 'h' ], [ 0, 3, 'h' ], ...line(0, -3, 2, 'g') ],
    arcane: [ ...line(0, -5, 3, 'h'), [ 0, -7, 'g' ], [ -1, -6, 'g' ], [ 0, -6, 'g' ], [ 1, -6, 'g' ] ],
};

/** Family for a weapon class (unknown classes count as blades). */
export const weaponShapeFor = (weaponClass: string | undefined): string | undefined =>
    weaponClass === undefined ? undefined : WEAPON_FAMILY[weaponClass] ?? 'blade';

const rgb = (c: [number, number, number], k = 1) => `rgb(${Math.round(c[0] * k)},${Math.round(c[1] * k)},${Math.round(c[2] * k)})`;

/** Metal colour by armour tier: iron, steel, silver, gold, then star-metal. */
export const metalForTier = (tier: number): [number, number, number] => {
    if (tier >= 11) {
        return [ 0x9f, 0xe8, 0xff ];
    } else if (tier >= 8) {
        return [ 0xf0, 0xc8, 0x50 ];
    } else if (tier >= 5) {
        return [ 0xd8, 0xdc, 0xe8 ];
    } else if (tier >= 2) {
        return [ 0xa8, 0xb0, 0xbc ];
    }
    return [ 0x8a, 0x70, 0x58 ];
};

/** Where the weapon hand and shield arm sit for each facing, on the 16x16 grid. */
const HANDS: Record<Facing, { weapon?: [number, number]; mirror: boolean; shield?: [number, number]; weaponBehind: boolean }> = {
    south: { weapon: [ 2, 11 ], mirror: false, shield: [ 11, 8 ], weaponBehind: false },
    north: { weapon: [ 13, 11 ], mirror: true, shield: [ 1, 8 ], weaponBehind: true },
    east: { weapon: [ 10, 11 ], mirror: false, shield: undefined, weaponBehind: false },
    west: { weapon: [ 5, 11 ], mirror: true, shield: [ 6, 8 ], weaponBehind: false },
};

/** Pixels to draw for this look and facing; exported for tests. */
export function gearPixels(look: WornLook, facing: Facing, step: number): { x: number; y: number; color: string; behind: boolean }[] {
    const out: { x: number; y: number; color: string; behind: boolean }[] = [];
    const bob = step % 2;
    const hands = HANDS[facing];

    // Cloak is drawn behind the hero body so its silhouette remains readable.
    if (look.armorTier !== undefined && behind) {
        const cloak = look.slotColors?.cloak;
        if (cloak) {
            for (let y = 7; y <= 13; y++) {
                const half = y < 9 ? 1 : y < 12 ? 2 : 1;
                for (let x = 8 - half; x <= 8 + half; x++) {
                    out.push({ x, y: y + bob, color: cloak, behind: true });
                }
            }
        }
    }

    // Armour: chest, shoulders, helm, gloves, legs and belt each accept their own dye.
    if (look.armorTier !== undefined && !behind) {
        const metal = metalForTier(look.armorTier);
        const trim = RARITY_TINT[clampRarity(look.armorRarity ?? 2) - 1];
        const plate = look.slotColors?.armor ?? look.plateColor ?? rgb(metal);
        const shade = look.slotColors?.armor ?? look.plateColor ?? rgb(metal, 0.7);
        const [ x0, x1 ] = facing === 'east' || facing === 'west' ? [ 6, 9 ] : [ 5, 10 ];
        for (let x = x0; x <= x1; x++) {
            out.push({ x, y: 9, color: plate, behind: false });
            out.push({ x, y: 10, color: x === x0 || x === x1 ? shade : plate, behind: false });
        }
        // rarity trim across the belt line
        for (let x = x0; x <= x1; x++) {
            out.push({ x, y: 11, color: rgb(trim), behind: false });
        }
        if (look.armorTier >= 6) {
            const shoulders = look.slotColors?.gauntlets ?? plate;
            out.push({ x: x0 - 1, y: 8, color: shoulders, behind: false }, { x: x0, y: 8, color: shoulders, behind: false });
            out.push({ x: x1, y: 8, color: shoulders, behind: false }, { x: x1 + 1, y: 8, color: shoulders, behind: false });
        }
        if (look.armorTier >= 10) {
            const helm = look.slotColors?.helm ?? rgb(trim);
            out.push({ x: 7, y: 0, color: helm, behind: false }, { x: 8, y: 0, color: helm, behind: false },
                { x: 6, y: 1, color: helm, behind: false }, { x: 9, y: 1, color: helm, behind: false });
        }
        const gloves = look.slotColors?.gauntlets;
        if (gloves) {
            for (const x of [ 3, 12 ]) {
                out.push({ x, y: 12 + bob, color: gloves, behind: false }, { x, y: 13 + bob, color: gloves, behind: false });
            }
        }
        const legs = look.slotColors?.greaves;
        if (legs) {
            for (const x of [ 6, 7, 8, 9 ]) {
                out.push({ x, y: 12 + bob, color: legs, behind: false }, { x, y: 13 + bob, color: legs, behind: false });
            }
        }
        const belt = look.slotColors?.belt;
        if (belt) {
            for (let x = x0; x <= x1; x++) {
                out.push({ x, y: 11, color: belt, behind: false });
            }
        }
    }

    // Shield on the off arm (hidden when it would be behind the body)
    if (look.shield && hands.shield) {
        const face = rgb(RARITY_TINT[clampRarity(look.shieldRarity ?? 2) - 1], 0.85);
        const rim = '#2a2a33';
        const [ sx, sy ] = hands.shield;
        const behind = facing === 'north';
        for (let dy = 0; dy < 5; dy++) {
            const w = dy === 4 ? 1 : 3;
            const start = dy === 4 ? 1 : 0;
            for (let dx = start; dx < start + w; dx++) {
                const edge = dy === 0 || dx === start || dx === start + w - 1 || dy === 4;
                out.push({ x: sx + dx, y: sy + dy + bob, color: edge ? rim : face, behind });
            }
        }
    }

    // Weapon in the main hand
    const family = weaponShapeFor(look.weaponClass);
    if (family && hands.weapon) {
        const glow = look.glowColor ?? rgb(RARITY_TINT[clampRarity(look.weaponRarity ?? 2) - 1]);
        const palette = { o: '#1e1e26', m: '#e4e8f0', h: '#7a4a24', g: glow };
        const [ hx, hy ] = hands.weapon;
        for (const [ dx, dy, c ] of WEAPON_SHAPES[family]) {
            out.push({ x: hx + (hands.mirror ? -dx : dx), y: hy + dy + bob, color: palette[c], behind: hands.weaponBehind });
        }
    }
    return out.filter((p) => p.x >= 0 && p.x < 16 && p.y >= 0 && p.y < 16);
}

/**
 * Paints the gear layers. Call with behind=true before drawing the hero sprite
 * and behind=false after it. `size` is the drawn sprite size in pixels.
 */
export function paintGear(ctx: CanvasRenderingContext2D, x: number, y: number, size: number,
    look: WornLook, facing: Facing, step: number, behind: boolean) {
    const px = size / 16;
    for (const p of gearPixels(look, facing, step)) {
        if (p.behind === behind) {
            ctx.fillStyle = p.color;
            ctx.fillRect(Math.floor(x + p.x * px), Math.floor(y + p.y * px), Math.ceil(px), Math.ceil(px));
        }
    }
}
