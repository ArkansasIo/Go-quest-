/**
 * World items of Yggdrasil (docs/WORLD_ITEMS.md). The world tree's thirteen branches each cradle
 * a world, and each world hides six world items (the 78 original items of
 * src/data/overlord_world_items.ts). Like the world-class items of an MMO legend, each one is
 * unique on a realm: only one hero on that realm may hold it, it carries a world-class power,
 * and if its holder falls for good it returns to the world for someone else to claim.
 * Pure and testable; storage goes through a KeyStore.
 */
import { StatMods } from '../systems/stats';
import { OVERLORD_WORLD_ITEMS, OverlordWorldItem } from '../../../data/overlord_world_items';
import { KeyStore } from './accounts';

export type WorldItem = OverlordWorldItem;
export const WORLD_ITEMS: WorldItem[] = OVERLORD_WORLD_ITEMS;

/** The thirteen worlds on Yggdrasil's branches, in the order they open. */
export const WORLDS: string[] = [ ...new Set(WORLD_ITEMS.map((i) => i.world)) ];

export const worldIndex = (world: string): number => WORLDS.indexOf(world);

/** Hero level at which a world's branch opens (10, 14, ... 58). */
export const worldUnlockLevel = (world: string): number => 10 + Math.max(0, worldIndex(world)) * 4;

export const getWorldItem = (id: string): WorldItem | undefined => WORLD_ITEMS.find((i) => i.id === id);

const RARITY_STEP: Record<WorldItem['rarity'], number> = { epic: 1, legendary: 1.5, mythic: 2.2 };

/** Strength of an item's passives: grows with its world and rarity. */
export const itemTier = (item: WorldItem): number => (1 + worldIndex(item.world) * 0.25) * RARITY_STEP[item.rarity];

/** The passive bonuses a world item gives while attuned. Every world item also wards its holder (+saves). */
export const worldItemMods = (item: WorldItem): StatMods => {
    const t = itemTier(item);
    const r = (n: number) => Math.round(n * t);
    const ward: StatMods = { saves: r(4) };
    switch (item.category) {
        case 'weapon':
            return { ...ward, dmg: r(6), crit: r(2), critdmg: r(8) };
        case 'armor':
            return { ...ward, hp: r(60), resist: r(3), block: r(2) };
        case 'accessory':
            return { ...ward, haste: r(3), dodge: r(2), mf: r(6) };
        case 'relic':
            return { ...ward, dmg: r(4), mp: r(20), radiant: r(8), necrotic: r(8) };
        case 'consumable':
            return { ...ward, heal: r(6), hp: r(30) };
        case 'crafting':
            return { ...ward, gf: r(10), mf: r(8), xp: r(4) };
    }
};

export interface WorldPower {
    name: string;
    blurb: string;
    /** In battle: 'strike' (x times a normal hit), 'barrier' (% of max HP), 'stun' (turns), 'erase' (foes; % of a boss's max HP), 'renew' (full heal), or out of battle: 'transmute'. */
    kind: 'strike' | 'barrier' | 'stun' | 'erase' | 'renew' | 'transmute';
    amount: number;
    /** Consumable world items are spent when their power is used. */
    consumed: boolean;
}

export const worldPower = (item: WorldItem): WorldPower => {
    const step = item.rarity === 'mythic' ? 2 : item.rarity === 'legendary' ? 1 : 0;
    switch (item.category) {
        case 'weapon':
            return { name: 'WORLD STRIKE', kind: 'strike', amount: [ 5, 8, 12 ][step], consumed: false, blurb: `Strike for ${[ 5, 8, 12 ][step]}x a normal blow.` };
        case 'armor':
            return { name: 'WORLD AEGIS', kind: 'barrier', amount: [ 30, 45, 60 ][step], consumed: false, blurb: `A barrier of ${[ 30, 45, 60 ][step]}% of thy max HP.` };
        case 'accessory':
            return { name: 'WORLD BIND', kind: 'stun', amount: [ 2, 2, 3 ][step], consumed: false, blurb: `The foe is bound for ${[ 2, 2, 3 ][step]} turns.` };
        case 'relic':
            return { name: 'WORLD ERASURE', kind: 'erase', amount: [ 10, 20, 30 ][step], consumed: false,
                blurb: `Erases a lesser foe outright; a boss loses ${[ 10, 20, 30 ][step]}% of its max HP.` };
        case 'consumable':
            return { name: 'WORLD RENEWAL', kind: 'renew', amount: 100, consumed: true, blurb: 'Fully restores HP and MP and cleanses thee. The item is spent and returns to the world.' };
        case 'crafting':
            return { name: 'WORLD TRANSMUTATION', kind: 'transmute', amount: 7, consumed: false, blurb: 'Once a day, forge a Mythic (rarity 7) piece of gear from nothing.' };
    }
};

/** Up to this many world items are attuned at once (their passives apply). */
export const MAX_ATTUNED = 3;

// ------------------------------------------------------------------------------ the hunt (quests)

export type HuntStage = 'investigate' | 'challenge' | 'return' | 'done';

export interface HuntProgress {
    stage: HuntStage;
    /** Battles won while investigating. */
    signs: number;
}

/** Victories needed to find the signs of a world item. */
export const SIGNS_NEEDED = 5;

export const advanceHunt = (p: HuntProgress, event: 'victory' | 'guardian' | 'return'): HuntProgress => {
    if (p.stage === 'investigate' && event === 'victory') {
        const signs = p.signs + 1;
        return signs >= SIGNS_NEEDED ? { stage: 'challenge', signs } : { ...p, signs };
    }
    if (p.stage === 'challenge' && event === 'guardian') {
        return { ...p, stage: 'return' };
    }
    if (p.stage === 'return' && event === 'return') {
        return { ...p, stage: 'done' };
    }
    return p;
};

/** The guardian fight's strength for an item. */
export const guardianScale = (item: WorldItem): number => (1.3 + worldIndex(item.world) * 0.15) * (item.rarity === 'mythic' ? 1.6 : item.rarity === 'legendary' ? 1.25 : 1);

const GUARDIAN_ART: Record<WorldItem['category'], string> = {
    weapon: 'DemonKnight', armor: 'Stoneman', accessory: 'Wizard', relic: 'Dragonlord', consumable: 'Specter', crafting: 'Golem',
};

export const guardianFor = (item: WorldItem): { enemy: string; name: string } =>
    ({ enemy: GUARDIAN_ART[item.category], name: `Guardian of the ${item.name}`.substring(0, 34) });

// ------------------------------------------------------------------------------ one per realm

export const REGISTRY_KEY = 'aelmoor.worlditems';

export interface Holder {
    save: string;
    hero: string;
    since: string;
}

export type Registry = Record<string, Record<string, Holder | undefined> | undefined>;

export const loadRegistry = (store: KeyStore): Registry => {
    try {
        const raw = store.getItem(REGISTRY_KEY);
        return raw ? JSON.parse(raw) as Registry : {};
    } catch {
        return {};
    }
};

const saveRegistry = (store: KeyStore, r: Registry) => {
    store.setItem(REGISTRY_KEY, JSON.stringify(r));
};

/**
 * Who holds an item on a realm, if anyone. A holder whose save no longer exists (deleted) has
 * released it; `saveExists` checks.
 */
export const holderOf = (store: KeyStore, realm: string, item: string, saveExists: (id: string) => boolean): Holder | undefined => {
    const h = loadRegistry(store)[realm]?.[item];
    return h && saveExists(h.save) ? h : undefined;
};

/** Claims an item for a save. Fails if another living save on the realm holds it. */
export const claimItem = (store: KeyStore, realm: string, item: string, save: string, hero: string, saveExists: (id: string) => boolean): { ok: true } | { ok: false; holder: Holder } => {
    const current = holderOf(store, realm, item, saveExists);
    if (current && current.save !== save) {
        return { ok: false, holder: current };
    }
    const r = loadRegistry(store);
    r[realm] = { ...r[realm] ?? {}, [item]: { save, hero, since: new Date().toISOString() } };
    saveRegistry(store, r);
    return { ok: true };
};

/** Returns items to the world (a spent consumable, or every item of a fallen hardcore hero). */
export const releaseItems = (store: KeyStore, realm: string, save: string, items?: string[]): number => {
    const r = loadRegistry(store);
    const realmItems = r[realm];
    if (!realmItems) {
        return 0;
    }
    let n = 0;
    for (const [ id, h ] of Object.entries(realmItems)) {
        if (h?.save === save && (!items || items.includes(id))) {
            realmItems[id] = undefined;
            n++;
        }
    }
    saveRegistry(store, r);
    return n;
};

/** How many of the 78 are held on a realm. */
export const heldCount = (store: KeyStore, realm: string, saveExists: (id: string) => boolean): number =>
    WORLD_ITEMS.filter((i) => holderOf(store, realm, i.id, saveExists)).length;
