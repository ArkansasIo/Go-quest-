/**
 * The hero's bags and backpacks, and the vault's, as Diablo-style grids (aelmoor/gridInventory.ts).
 *
 * The armory (carried gear) and the vault list stay the source of truth; this keeps a layout of
 * where each item sits and answers "is there room?". Layouts are synced every time they are read,
 * so items added or removed anywhere else in the game just appear or disappear.
 */
import type { DwGame } from './DwGame';
import { createBank, VaultEntry } from './aelmoor/bank';
import { OwnedGear, findGear } from './aelmoor/gearSystem';
import {
    BACKPACK_SLOTS, BAG_SLOTS, ContainerKind, GridItem, GridLayout, addContainer, bagsToFit, createLayout, hasRoom, removeContainer, shapeFor,
    sortLayout, syncLayout,
} from './aelmoor/gridInventory';

/** What a new bag or backpack costs: each one doubles the last. */
export const BAG_BASE_PRICE = 400;
export const BACKPACK_BASE_PRICE = 2500;

export const containerPrice = (kind: ContainerKind, owned: number): number =>
    (kind === 'bag' ? BAG_BASE_PRICE : BACKPACK_BASE_PRICE) * Math.pow(2, Math.max(0, kind === 'bag' ? owned - 1 : owned));

export const gearItemId = (slot: string, key: string, rarity: number): string => `gear:${slot}:${key}:${rarity}`;

export type Store = 'pack' | 'vault';

export class GridInventory {

    constructor(private readonly game: DwGame) {}

    private hasStory(): boolean {
        return !!(this.game.story as Partial<typeof this.game.story> | undefined)?.flags;
    }

    /** Carried gear as grid items. */
    packItems(): GridItem[] {
        return this.game.armory.map((g) => ({ id: gearItemId(g.slot, g.key, this.game.rarityOf(g)), ...shapeFor(g.slot) }));
    }

    /** Vault entries as grid items: gear keeps its shape, stacks take one square. */
    vaultItems(): GridItem[] {
        const vault = this.game.story.bank?.vault ?? [];
        return vault.map((v) => this.vaultItem(v));
    }

    private vaultItem(v: VaultEntry): GridItem {
        if (v.kind !== 'gear') {
            return { id: `${v.kind}:${v.ref}`, w: 1, h: 1 };
        }
        const slot = this.gearSlot(v.ref);
        return { id: gearItemId(slot ?? 'item', v.ref, v.rarity ?? 2), ...shapeFor(slot) };
    }

    private gearSlot(key: string): string | undefined {
        try {
            return findGear(this.game.getEquipment(), key)?.slot;
        } catch {
            return undefined;
        }
    }

    /** The synced layout of a store (made for old saves with enough bags to hold everything). */
    layout(store: Store = 'pack'): GridLayout {
        const story = this.game.story;
        const items = store === 'pack' ? this.packItems() : this.vaultItems();
        let current = store === 'pack' ? story.inventory : story.vaultGrid;
        if (!current) {
            // a new hero starts with one bag and one backpack; older saves get enough to hold their gear
            const bonus = store === 'pack' ? Math.floor((story.bank?.packBonus ?? 0) / 10) : 0;
            const backpacks = store === 'pack' ? 1 : Math.max(1, story.bank?.tabs ?? 1);
            current = bagsToFit(createLayout(1 + bonus, backpacks), items);
        }
        const synced = syncLayout(current, items).layout;
        if (store === 'pack') {
            story.inventory = synced;
        } else {
            story.vaultGrid = synced;
        }
        return synced;
    }

    /** Items held that have no square (only possible when containers were full before). */
    overflow(store: Store = 'pack'): GridItem[] {
        const items = store === 'pack' ? this.packItems() : this.vaultItems();
        return syncLayout(this.layout(store), items).overflow;
    }

    /** Whether a gear piece would fit in the bags. */
    packHasRoomFor(owned: Pick<OwnedGear, 'slot'>): boolean {
        if (!this.hasStory()) {
            return true;
        }
        const shape = shapeFor(owned.slot);
        return hasRoom(this.layout('pack'), shape.w, shape.h);
    }

    /** Whether a vault entry would fit in the vault (stacking onto an existing stack always fits). */
    vaultHasRoomFor(entry: VaultEntry): boolean {
        if (!this.hasStory()) {
            return true;
        }
        const item = this.vaultItem(entry);
        return hasRoom(this.layout('vault'), item.w, item.h);
    }

    /** Re-packs a store, biggest items first. */
    sort(store: Store) {
        const sorted = sortLayout(this.layout(store)).layout;
        if (store === 'pack') {
            this.game.story.inventory = sorted;
        } else {
            this.game.story.vaultGrid = sorted;
        }
    }

    /** Buys and equips one more bag or backpack. Returns a message. */
    buyContainer(store: Store, kind: ContainerKind): string {
        const layout = this.layout(store);
        const owned = kind === 'bag' ? layout.bags : layout.backpacks;
        if (owned >= (kind === 'bag' ? BAG_SLOTS : BACKPACK_SLOTS)) {
            return `All ${kind === 'bag' ? BAG_SLOTS : BACKPACK_SLOTS} ${kind} slots are full.`;
        }
        const price = containerPrice(kind, owned);
        const party = this.game.party;
        if (party.gold < price) {
            return `A ${kind} costs ${price} gold.`;
        }
        party.gold -= price;
        addContainer(layout, kind);
        this.game.story.bank ??= createBank();
        return `${kind === 'bag' ? 'A bag (5x8)' : 'A backpack (10x8)'} is now equipped${store === 'vault' ? ' in thy vault' : ''}.`;
    }

    /** Takes off the last bag or backpack if it is empty. */
    removeContainer(store: Store, kind: ContainerKind): string {
        return removeContainer(this.layout(store), kind) ? `Thou takest off a ${kind}.` : `Empty the last ${kind} first (and keep at least one).`;
    }
}
