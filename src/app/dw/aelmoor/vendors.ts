/**
 * Town vendors: the weaponsmith, the armourer (armour, shields and trinkets) and the item
 * merchant.
 *
 * - **Stock:** each in-game day the weaponsmith and armourer roll fresh stock for their town's
 *   tier. It is mostly Common to Rare, with the odd Epic, and its price is set by base cost,
 *   item level and rarity.
 * - **Selling:** vendors buy any gear for a quarter of its price, and can take every Poor piece
 *   in one go.
 * - **Buyback:** recently sold pieces can be bought back at the price paid.
 */
import { hashString, seededRng } from '../systems/rng';
import { EquipmentTables, GearPieceData, GearSlot, gearTable } from './gearSystem';
import { RARITY_PRICE, clampRarity, rarityFloor, rollRarity } from './rarity';

export type VendorKind = 'weapons' | 'armor' | 'items';

export interface VendorGear {
    id: string;
    slot: GearSlot;
    key: string;
    rarity: number;
    price: number;
}

const VENDOR_SLOTS: Record<Exclude<VendorKind, 'items'>, GearSlot[]> = {
    weapons: [ 'weapon' ],
    armor: [ 'armor', 'helm', 'gauntlets', 'greaves', 'shield', 'cloak', 'belt', 'ring', 'amulet' ],
};

/** What a piece costs at a rarity: its base cost (or a price from its tier) times the rarity multiplier. */
export const gearPrice = (piece: GearPieceData | undefined, rarity: number): number => {
    const base = piece?.baseCost ?? 20 + (piece?.tier ?? 1) * 40;
    return Math.max(5, Math.round(base * RARITY_PRICE[clampRarity(rarity) - 1]));
};

/** Vendors buy for a quarter of the price. */
export const sellPrice = (piece: GearPieceData | undefined, rarity: number): number => Math.max(1, Math.floor(gearPrice(piece, rarity) / 4));

/** Today's gear stock for a shop. */
export const vendorStock = (eq: EquipmentTables, kind: Exclude<VendorKind, 'items'>, tier: number, shopId: string, day: number): VendorGear[] => {
    const rng = seededRng(hashString(`vendor:${shopId}:${kind}:${day}`));
    const candidates: { slot: GearSlot; key: string; piece: GearPieceData }[] = [];
    for (const slot of VENDOR_SLOTS[kind]) {
        for (const [ key, piece ] of Object.entries(gearTable(eq, slot))) {
            if (!piece.legendary && (piece.tier ?? 0) >= tier - 2 && (piece.tier ?? 0) <= tier + 1) {
                candidates.push({ slot, key, piece });
            }
        }
    }
    const out: VendorGear[] = [];
    const count = Math.min(candidates.length, kind === 'weapons' ? 8 : 10);
    for (let i = 0; i < count; i++) {
        const c = candidates.splice(Math.floor(rng() * candidates.length), 1)[0];
        const rarity = Math.min(5, rollRarity(rng, 0.4, Math.max(2, rarityFloor(c.piece))));
        out.push({ id: `${shopId}:${day}:${i}`, slot: c.slot, key: c.key, rarity, price: gearPrice(c.piece, rarity) });
    }
    return out.sort((a, b) => a.price - b.price);
};
