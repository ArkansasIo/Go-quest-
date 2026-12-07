/**
 * Capstone dungeons: the eight trials that stand between the world tiers.
 *
 * Each capstone is a hard dungeon run, four guarded halls then a boss, with two affixes that make
 * it tougher than an ordinary dungeon. Clearing capstone N, on world tier N or higher, unlocks
 * world tier N + 1. So the first capstone opens HARD, and the eighth opens APOCALYPSE.
 *
 * The first clear of each pays a large chest and a guaranteed Legendary (grade 6) piece of gear.
 */
import { InstanceDef, heroContentLevel, worldTierUnlockLevel } from './instances';

export type CapstoneAffix = 'fortified' | 'tyrannical' | 'bolstering' | 'raging' | 'volcanic' | 'necrotic' | 'shrouded' | 'savage';

export interface AffixDef {
    name: string;
    blurb: string;
    /** Extra strength on ordinary foes and on the boss (0.2 = 20%). */
    foe: number;
    boss: number;
}

export const CAPSTONE_AFFIXES: Record<CapstoneAffix, AffixDef> = {
    fortified: { name: 'FORTIFIED', blurb: 'Ordinary foes are much sturdier.', foe: 0.3, boss: 0 },
    tyrannical: { name: 'TYRANNICAL', blurb: 'The boss is far stronger.', foe: 0, boss: 0.35 },
    bolstering: { name: 'BOLSTERING', blurb: 'Each hall\'s foes are tougher than the last.', foe: 0.15, boss: 0.1 },
    raging: { name: 'RAGING', blurb: 'Foes hit harder as the run goes on.', foe: 0.2, boss: 0.1 },
    volcanic: { name: 'VOLCANIC', blurb: 'The ground burns; every fight is fiercer.', foe: 0.15, boss: 0.15 },
    necrotic: { name: 'NECROTIC', blurb: 'Wounds fester; the boss feeds on them.', foe: 0.1, boss: 0.25 },
    shrouded: { name: 'SHROUDED', blurb: 'Shadow-touched foes lurk in every hall.', foe: 0.25, boss: 0.05 },
    savage: { name: 'SAVAGE', blurb: 'Everything strikes with savage force.', foe: 0.2, boss: 0.2 },
};

export interface CapstoneDef extends InstanceDef {
    /** 1-8. */
    index: number;
    /** World tier the hero must be on (or above) to enter. */
    requiresTier: number;
    /** World tier the first clear unlocks. */
    unlocksTier: number;
    minLevel: number;
    bossName: string;
    blurb: string;
    affixes: [ CapstoneAffix, CapstoneAffix ];
}

const OUTLINES: { name: string; boss: string; blurb: string; affixes: [ CapstoneAffix, CapstoneAffix ] }[] = [
    { name: 'THE GATE OF ASH', boss: 'Warden Cindral', blurb: 'A burned fortress gate that only the worthy may pass.', affixes: [ 'fortified', 'volcanic' ] },
    { name: 'THE HOLLOW CATHEDRAL', boss: 'The Faceless Abbot', blurb: 'A cathedral whose congregation never left.', affixes: [ 'tyrannical', 'necrotic' ] },
    { name: 'THE DROWNED VAULT', boss: 'Leviathan Mother', blurb: 'A sunken treasury, guarded by what the sea kept.', affixes: [ 'bolstering', 'shrouded' ] },
    { name: 'FROSTFANG BASTION', boss: 'Jarl Vintergrim', blurb: 'A glacier keep where the cold itself stands guard.', affixes: [ 'fortified', 'raging' ] },
    { name: 'THE EMBER FORGE', boss: 'Forgemaster Pyrrhel', blurb: 'The first forge, still burning after a thousand years.', affixes: [ 'volcanic', 'tyrannical' ] },
    { name: 'THE WITHERED CROWN', boss: 'The Rot Queen', blurb: 'A palace overgrown by a blight with a will of its own.', affixes: [ 'necrotic', 'bolstering' ] },
    { name: 'THE STARLESS SPIRE', boss: 'The Hollow Star', blurb: 'A tower that climbs into a sky with no stars.', affixes: [ 'shrouded', 'savage' ] },
    { name: 'THE ENDLESS NIGHT', boss: 'Nocturne, the Last Shadow', blurb: 'Where the long night was born, and still waits.', affixes: [ 'savage', 'raging' ] },
];

export const CAPSTONE_STAGES = 4;

export const CAPSTONES: CapstoneDef[] = OUTLINES.map((o, i) => {
    const index = i + 1;
    const minLevel = worldTierUnlockLevel(index + 1);
    return {
        id: `capstone_${index}`,
        name: o.name,
        kind: 'dungeon',
        country: '',
        level: Math.round(heroContentLevel(minLevel)),
        stages: CAPSTONE_STAGES,
        bossCategory: 'raid',
        index,
        requiresTier: index,
        unlocksTier: index + 1,
        minLevel,
        bossName: o.boss.toUpperCase(),
        blurb: o.blurb,
        affixes: o.affixes,
    };
});

export const getCapstone = (id: string): CapstoneDef | undefined => CAPSTONES.find((c) => c.id === id);

/** The capstone that unlocks a world tier (tiers 2-9). */
export const capstoneForTier = (tier: number): CapstoneDef | undefined => CAPSTONES.find((c) => c.unlocksTier === tier);

/** Whether a world tier is open: tier 1 always; others once the capstone below has been cleared. */
export const tierUnlocked = (cleared: readonly string[], tier: number): boolean => {
    const capstone = capstoneForTier(tier);
    return tier <= 1 || !capstone || cleared.includes(capstone.id);
};

/** Why a capstone can't be entered yet, or undefined if it can. */
export const capstoneLock = (c: CapstoneDef, heroLevel: number, worldTier: number): string | undefined => {
    if (heroLevel < c.minLevel) {
        return `Reach level ${c.minLevel} first.`;
    }
    if (worldTier < c.requiresTier) {
        return `Set the world tier to ${c.requiresTier} or higher first.`;
    }
    return undefined;
};

/**
 * How much stronger a capstone's foes are: a base for the trial, rising with its place in the
 * chain, plus its affixes. The boss also gets its affixes' boss bonus.
 */
export const capstoneScale = (c: CapstoneDef, boss: boolean): number => {
    const affix = c.affixes.reduce((sum, a) => sum + (boss ? CAPSTONE_AFFIXES[a].boss : CAPSTONE_AFFIXES[a].foe), 0);
    return Math.round((1.3 + c.index * 0.1 + affix) * 100) / 100;
};

/** First-clear chest gold: rises steeply with the tier it unlocks. */
export const capstoneChestGold = (c: CapstoneDef): number => 1000 * c.unlocksTier * c.unlocksTier;

/** Rarity of the guaranteed first-clear piece (Legendary). */
export const CAPSTONE_REWARD_RARITY = 6;

/** Capstones already behind a save that reached a world tier before capstones existed. */
export const grandfatheredCapstones = (worldTier: number): string[] => CAPSTONES.filter((c) => c.unlocksTier <= worldTier).map((c) => c.id);
