/**
 * Gear tiers, rank stars and gear numbers (docs/REMAINING_SYSTEMS.md). A piece's tier comes
 * from its item level (23 tiers over item levels 1-720). Each tier adds always-on implicit
 * stats, and weapons and armour carry a tier power or guard that can trigger in battle. On top
 * of that every worn slot can be enhanced with rank stars (12 per rank band, F to SSS).
 * Pure and testable.
 */
import { StatMods, SubstatKey } from '../systems/stats';

export interface GearTier {
    tier: number;
    name: string;
    minLevel: number;
}

const T = (tier: number, name: string, minLevel: number): GearTier => ({ tier, name, minLevel });

export const GEAR_TIERS: GearTier[] = [
    T(1, 'CRUDE', 1), T(2, 'IRONBOUND', 5), T(3, 'STEEL', 10), T(4, 'TEMPERED', 15), T(5, 'SILVERED', 20), T(6, 'DUSKSTEEL', 30),
    T(7, 'RUNEFORGED', 40), T(8, 'MOONSILVER', 50), T(9, 'EMBERSTEEL', 65), T(10, 'STORMFORGED', 80), T(11, 'STARMETAL', 100),
    T(12, 'DRAGONBONE', 125), T(13, 'ADAMANT', 150), T(14, 'ASTRAL', 180), T(15, 'ABYSSAL', 215), T(16, 'CELESTIAL', 255),
    T(17, 'PRIMORDIAL', 300), T(18, 'ETERNAL', 350), T(19, 'MYTHFORGED', 405), T(20, 'WORLDSTONE', 465), T(21, 'GODSTEEL', 530),
    T(22, 'AETHERIC', 600), T(23, 'DAWNFORGED', 670),
];

export const tierFor = (itemLevel: number): GearTier => [ ...GEAR_TIERS ].reverse().find((t) => itemLevel >= t.minLevel) ?? GEAR_TIERS[0];

export type SlotKind = 'weapon' | 'armor' | 'trinket';

export const slotKind = (slot: string): SlotKind =>
    slot === 'weapon' ? 'weapon' : [ 'ring', 'amulet', 'relic', 'artifact' ].includes(slot) ? 'trinket' : 'armor';

/** Always-on stats a tier gives a piece; later stats join at higher tiers. */
export const tierImplicit = (kind: SlotKind, tier: number): StatMods => {
    const out: StatMods = {};
    const add = (key: SubstatKey, from: number, per: number) => {
        const v = Math.round((tier - from + 1) * per);
        if (tier >= from && v) {
            out[key] = v;
        }
    };
    if (kind === 'weapon') {
        add('dmg', 1, 1);
        add('crit', 4, 0.25);
        add('critdmg', 10, 1);
        add('hit', 16, 0.25);
    } else if (kind === 'armor') {
        add('hp', 1, 3);
        add('resist', 3, 0.15);
        add('block', 8, 0.2);
        add('thorns', 14, 1);
    } else {
        add('heal', 1, 0.5);
        add('xp', 3, 0.25);
        add('haste', 6, 0.2);
        add('mf', 12, 0.5);
    }
    return out;
};

/** The effect a weapon's tier can inflict when the hero deals damage (one per tier). */
export const TIER_POWERS: { name: string; effect: string; turns: number }[] = [
    { name: 'NICK', effect: 'bleeding', turns: 2 }, { name: 'DENT', effect: 'sundered', turns: 2 }, { name: 'BITE', effect: 'bleeding', turns: 2 },
    { name: 'TEMPER', effect: 'weakened', turns: 2 }, { name: 'GLINT', effect: 'blinded', turns: 1 }, { name: 'DUSK', effect: 'cursed', turns: 2 },
    { name: 'RUNE', effect: 'marked', turns: 3 }, { name: 'MOONCHILL', effect: 'frostbite', turns: 2 }, { name: 'EMBER', effect: 'burning', turns: 3 },
    { name: 'STORM', effect: 'shocked', turns: 2 }, { name: 'STAR', effect: 'vulnerable', turns: 2 }, { name: 'DRAGONFIRE', effect: 'burning', turns: 3 },
    { name: 'ADAMANT', effect: 'sundered', turns: 3 }, { name: 'ASTRAL', effect: 'slowed', turns: 2 }, { name: 'ABYSS', effect: 'frightened', turns: 2 },
    { name: 'CELESTIAL', effect: 'marked', turns: 3 }, { name: 'PRIMAL', effect: 'venom', turns: 3 }, { name: 'ETERNAL', effect: 'weakened', turns: 3 },
    { name: 'MYTH', effect: 'vulnerable', turns: 3 }, { name: 'WORLDSTONE', effect: 'stunned', turns: 1 }, { name: 'GODSTEEL', effect: 'doomed', turns: 2 },
    { name: 'AETHER', effect: 'paralyzed', turns: 1 }, { name: 'DAWN', effect: 'stunned', turns: 1 },
];

/** The buff armour can grant when the hero is struck. */
export const TIER_GUARDS = [ 'fortify', 'regen', 'thornskin', 'barrier', 'bless' ];

export const powerChance = (tier: number): number => 0.08 + tier * 0.006;
export const guardChance = (tier: number): number => 0.06 + tier * 0.005;

export const guardFor = (tier: number): string => TIER_GUARDS[Math.min(TIER_GUARDS.length - 1, Math.floor((tier - 1) / 5))];

// ------------------------------------------------------------------------------ rank stars

export const RANKS = [ 'F', 'E', 'D', 'C', 'B', 'A', 'S', 'SS', 'SSS' ];
const RANK_LEVELS = [ 1, 41, 81, 121, 201, 301, 421, 541, 641 ];
export const MAX_STARS = 12;

/** The rank band of an item level (the same bands as boss ranks). */
export const rankFor = (itemLevel: number): string => RANKS[RANK_LEVELS.filter((l) => itemLevel >= l).length - 1] ?? 'F';

/** Gold for the next star, and the chance it takes. Stars 1-5 never fail; past that a failure can cost a star. */
export const starCost = (stars: number, itemLevel: number): { gold: number; chance: number; risky: boolean } => ({
    gold: Math.round((50 + itemLevel * 4) * (stars + 1) ** 1.6),
    chance: stars < 5 ? 1 : Math.max(0.25, 0.9 - (stars - 5) * 0.09),
    risky: stars >= 6,
});

/** What each star adds to a piece. */
export const starMods = (kind: SlotKind, stars: number): StatMods => {
    if (stars <= 0) {
        return {};
    }
    return kind === 'weapon' ? { dmg: stars * 2, critdmg: stars } : kind === 'armor' ? { hp: stars * 10, resist: Math.floor(stars / 3) } : { mf: stars * 2, xp: stars };
};

export const starLabel = (itemLevel: number, stars: number): string => `${rankFor(itemLevel)} ${'*'.repeat(Math.min(stars, MAX_STARS))}${stars ? '' : '-'}`;

/** Display numbers: a 4-digit gear level and a 6-digit power level. */
export const gearLevel = (itemLevel: number, stars: number): string => String(Math.min(9999, itemLevel * 13 + stars * 7)).padStart(4, '0');

export const powerLevel = (itemLevel: number, rarity: number, stars: number): string =>
    String(Math.min(999_999, Math.round(itemLevel * 120 * (1 + rarity * 0.15) * (1 + stars * 0.05)))).padStart(6, '0');
