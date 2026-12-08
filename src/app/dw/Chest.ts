import { LocationString } from './LocationString';

/** gold: an amount; magicKey: the Magic Key; item: an item name; gear: an equipment key. */
export type ChestContentType = 'gold' | 'magicKey' | 'item' | 'gear';

/**
 * Denotes a treasure chest on the map. This is pulled from the "npcLayer" in the Tiled map data,
 * but is stored directly in the "DwMap" for simplicity.
 */
export interface Chest {
    id: string;
    contentType: ChestContentType;
    /** Gold amount, or the item name / equipment key. */
    contents: number | string | (() => number);
    location: LocationString;
}
