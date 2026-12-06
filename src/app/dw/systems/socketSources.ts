/**
 * More ways to get gems and runes (docs/GEMS_AND_SOCKETS.md, docs/RUNES_AND_FORGE.md):
 *
 * - **Jeweler:** a daily stock of gems and runes for gold, with tiers set by the hero's level.
 *   Each stock item can be bought once a day.
 * - **Rune pity:** every boss kill without a rune adds one to that boss's counter; at
 *   {@link RUNE_PITY} misses the next kill always drops one. A rune resets the counter.
 * - **Weekly raid chest:** the first kill of each raid boss in a week opens a chest with two
 *   gems and a rune one tier above the boss's normal drops.
 * - **Gathering:** a lucky gather finds a gem whose tier grows with the profession's skill
 *   (it was always tier 1), and mining can turn up a rune.
 */
import { Rng, hashString, pick, seededRng } from './rng';
import { GEM_FAMILIES, MAX_TIER, RUNE_FAMILIES, SocketKind, socketableId, tierForItemLevel } from './sockets';

/** Boss kills without a rune before one is guaranteed. */
export const RUNE_PITY = 4;

export interface JewelerItem {
    id: string;
    kind: SocketKind;
    socketable: string;
    price: number;
}

/** What a gem or rune of a tier costs at the jeweler (runes cost more). */
export const socketablePrice = (kind: SocketKind, tier: number): number =>
    Math.round((kind === 'gem' ? 120 : 200) * Math.pow(1.9, Math.max(0, tier - 1)));

/** Today's jeweler stock: four gems and two runes, around the tier the hero's level drops. */
export const jewelerStock = (heroLevel: number, day: number): JewelerItem[] => {
    const rng = seededRng(hashString(`jeweler:${day}`));
    const top = Math.max(1, Math.min(MAX_TIER, tierForItemLevel(heroLevel)));
    const out: JewelerItem[] = [];
    const add = (kind: SocketKind, i: number) => {
        const families = kind === 'gem' ? GEM_FAMILIES : RUNE_FAMILIES;
        const tier = Math.max(1, top - (rng() < 0.6 ? 1 : 0));
        const socketable = socketableId(families[Math.floor(rng() * families.length)].id, tier);
        out.push({ id: `jeweler:${day}:${kind}:${i}`, kind, socketable, price: socketablePrice(kind, tier) });
    };
    for (let i = 0; i < 4; i++) {
        add('gem', i);
    }
    for (let i = 0; i < 2; i++) {
        add('rune', i);
    }
    return out;
};

/**
 * Applies rune pity to a boss kill. Returns the extra rune to grant (when the counter is full
 * and the kill dropped none) and updates the counter. Mutates `pity`.
 */
export const applyRunePity = (pity: Record<string, number>, bossId: string, droppedRunes: number, rng: Rng, bossLevel: number,
    families: readonly string[] = RUNE_FAMILIES.map((f) => f.id)): string | undefined => {
    if (droppedRunes > 0) {
        pity[bossId] = 0;
        return undefined;
    }
    const misses = (pity[bossId] ?? 0) + 1;
    if (misses >= RUNE_PITY) {
        pity[bossId] = 0;
        return socketableId(pick(rng, families), tierForItemLevel(bossLevel));
    }
    pity[bossId] = misses;
    return undefined;
};

/** The weekly raid chest, or undefined if this raid boss's chest was already opened this week. Mutates `opened`. */
export const openRaidChest = (opened: Record<string, string>, bossId: string, week: string, rng: Rng, bossLevel: number): string[] | undefined => {
    if (opened[bossId] === week) {
        return undefined;
    }
    opened[bossId] = week;
    const tier = Math.min(MAX_TIER, tierForItemLevel(bossLevel) + 1);
    return [
        socketableId(pick(rng, GEM_FAMILIES).id, tier),
        socketableId(pick(rng, GEM_FAMILIES).id, tier),
        socketableId(pick(rng, RUNE_FAMILIES).id, tier),
    ];
};

/** The tier of a gem found while gathering: one tier per 50 skill, up to 6. */
export const gatherGemTier = (skill: number): number => Math.max(1, Math.min(6, 1 + Math.floor(skill / 50)));

/** Mining turns up a rune with this chance (on top of the lucky-gem bonus). */
export const MINING_RUNE_CHANCE = 0.02;
