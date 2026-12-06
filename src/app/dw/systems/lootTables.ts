/**
 * Loot tables for dungeons, raids, world bosses and arch-bosses (docs/LOOT_TABLES.md).
 *
 * Every victory that has a loot source rolls that source's table: guaranteed drops first,
 * then a number of weighted rolls. A drop is gear (with a rolled rarity), gold, a consumable,
 * a gem or a rune. The tables live in data/lootTables.json, which the realm server reads too
 * (server/loot.cjs), so a server-authoritative realm rolls exactly the same tables.
 */
import tablesJson from '../data/lootTables.json';
import type { BattleOptions } from '../BattleState';
import { EquipmentTables, rollLoot } from '../aelmoor/gearSystem';
import { rollRarity } from '../aelmoor/rarity';
import { DUNGEONS } from '../aelmoor/regions';
import { BossCategory, toBossScale } from './bosses';
import { InstanceKind } from './instances';
import { Rng } from './rng';
import { socketableId, tierForItemLevel } from './sockets';

export const LOOT_SOURCES = [ 'dungeonMob', 'raidMob', 'elite', 'dungeonBoss', 'raidBoss', 'raidFinal', 'worldBoss', 'archBoss' ] as const;
export type LootSourceId = typeof LOOT_SOURCES[number];

export type LootKind = 'nothing' | 'gear' | 'gold' | 'item' | 'gem' | 'rune';

export interface LootTableEntry {
    kind: LootKind;
    weight: number;
}

export interface LootSourceTable {
    label: string;
    /** Pushes gear rarity up (see rollRarity). */
    rarityBonus: number;
    /** Chance that a gear drop is a set piece. */
    setBias: number;
    /** Gear tiers above the content level. */
    tierBonus: number;
    /** Gold drop as a fraction range of a level's base purse. */
    gold: [number, number];
    guaranteed: LootKind[];
    rolls: number;
    /** One extra roll for every this many players in the group (raids). */
    partyRollsPer?: number;
    table: LootTableEntry[];
}

export interface LootTablesData {
    version: number;
    goldBase: { flat: number; perLevelSquared: number };
    itemPools: Record<string, { maxLevel: number; items: string[] }>;
    /** Copies of the game's rarity weights and gear table names, for the server's roller. */
    rarityWeights: number[];
    gearTables: string[];
    gemFamilies: string[];
    runeFamilies: string[];
    sources: Record<LootSourceId, LootSourceTable>;
}

export const LOOT_TABLES = tablesJson as unknown as LootTablesData;

export type LootDrop =
    | { kind: 'gear'; key: string; rarity: number }
    | { kind: 'gold'; amount: number }
    | { kind: 'item'; name: string }
    | { kind: 'gem' | 'rune'; id: string };

export interface LootContext {
    rng: Rng;
    /** Content level on the hero's scale (1-30 classic, paragon beyond). */
    level: number;
    eq?: EquipmentTables;
    /** Magic find as a fraction (0.25 = +25%). */
    magicFind?: number;
    /** Paragon growth factor of the foe; raises rarity. */
    paragon?: number;
    /** Armour set this place favours. */
    set?: string;
    /** Raises the table's set bias. */
    setBias?: number;
    /** At least this many guaranteed gear drops. */
    minGear?: number;
    partySize?: number;
    /** Leave gems and runes out (catalogue bosses already drop them). */
    skipSocketables?: boolean;
}

const pickWeighted = (rng: Rng, table: LootTableEntry[]): LootKind => {
    const total = table.reduce((sum, e) => sum + e.weight, 0);
    let roll = rng() * total;
    for (const e of table) {
        roll -= e.weight;
        if (roll <= 0) {
            return e.kind;
        }
    }
    return table[table.length - 1].kind;
};

/** The base gold purse for a level, before a source's fraction. */
export const baseGold = (level: number): number => {
    const l = Math.min(30, Math.max(1, level));
    return LOOT_TABLES.goldBase.flat + l * l * LOOT_TABLES.goldBase.perLevelSquared;
};

export const itemPoolFor = (level: number): string[] =>
    Object.values(LOOT_TABLES.itemPools).sort((a, b) => a.maxLevel - b.maxLevel).find((p) => level <= p.maxLevel)!.items;

/**
 * Rolls a source's loot. Gear needs the equipment tables; without them gear drops are skipped.
 */
export const rollLootTable = (sourceId: LootSourceId, ctx: LootContext): LootDrop[] => {
    const source = LOOT_TABLES.sources[sourceId];
    const { rng } = ctx;
    const level = Math.max(1, ctx.level);
    const rarityBonus = source.rarityBonus + (ctx.magicFind ?? 0) + (ctx.paragon && ctx.paragon > 1 ? Math.log2(ctx.paragon) : 0);
    const setBias = Math.min(1, Math.max(source.setBias, ctx.setBias ?? 0));
    const gearLevel = Math.min(30, level) + source.tierBonus * 2.5;
    const socketTier = tierForItemLevel(toBossScale(level));
    const drops: LootDrop[] = [];

    const roll = (kind: LootKind) => {
        switch (kind) {
            case 'gear': {
                const gear = ctx.eq ? rollLoot(ctx.eq, rng, gearLevel, setBias, ctx.set) : undefined;
                if (gear) {
                    drops.push({ kind: 'gear', key: gear.key, rarity: rollRarity(rng, rarityBonus) });
                }
                break;
            }
            case 'gold': {
                const [ lo, hi ] = source.gold;
                drops.push({ kind: 'gold', amount: Math.max(1, Math.round(baseGold(level) * (lo + rng() * (hi - lo)))) });
                break;
            }
            case 'item': {
                const pool = itemPoolFor(level);
                drops.push({ kind: 'item', name: pool[Math.floor(rng() * pool.length)] });
                break;
            }
            case 'gem':
            case 'rune': {
                if (!ctx.skipSocketables) {
                    const families = kind === 'gem' ? LOOT_TABLES.gemFamilies : LOOT_TABLES.runeFamilies;
                    drops.push({ kind, id: socketableId(families[Math.floor(rng() * families.length)], socketTier) });
                }
                break;
            }
            case 'nothing':
                break;
        }
    };

    const guaranteed = [ ...source.guaranteed ];
    const gearCount = guaranteed.filter((k) => k === 'gear').length;
    for (let i = gearCount; i < (ctx.minGear ?? 0); i++) {
        guaranteed.push('gear');
    }
    guaranteed.forEach(roll);
    const partyRolls = source.partyRollsPer && ctx.partySize ? Math.floor(Math.max(0, ctx.partySize - 1) / source.partyRollsPer) : 0;
    for (let i = 0; i < source.rolls + partyRolls; i++) {
        roll(pickWeighted(rng, source.table));
    }
    // gold drops merge into one purse
    const gold = drops.filter((d): d is { kind: 'gold'; amount: number } => d.kind === 'gold').reduce((sum, d) => sum + d.amount, 0);
    const rest = drops.filter((d) => d.kind !== 'gold');
    return gold ? [ { kind: 'gold', amount: gold }, ...rest ] : rest;
};

const REGION_DUNGEON = new RegExp(`^(${DUNGEONS.map((d) => d.prefix).join('|')})\\d+$`);

/** Whether a map is part of a dungeon or a raid, for trash loot. */
export const instanceKindForMap = (mapName: string | undefined): 'dungeon' | 'raid' | undefined => {
    if (!mapName) {
        return undefined;
    }
    if (mapName.startsWith('gate_raid_') || /^zoneactivity_.*_raid$/.test(mapName)) {
        return 'raid';
    }
    if (/^gate_(dungeon|trial)_/.test(mapName) || /^zoneactivity_.*_dungeon$/.test(mapName) || REGION_DUNGEON.test(mapName)) {
        return 'dungeon';
    }
    return undefined;
};

export interface LootSourceContext {
    mapName?: string;
    /** Category of a catalogue boss (options.bossId). */
    bossCategory?: BossCategory;
    /** Kind of the menu instance run in progress. */
    runKind?: InstanceKind;
}

/**
 * Which loot table a victory rolls, or undefined for none (ordinary overworld fights keep
 * dropping only their gold and experience).
 */
export const lootSourceFor = (o: BattleOptions, ctx: LootSourceContext = {}): LootSourceId | undefined => {
    if (o.arena) {
        return undefined;
    }
    if (o.archBoss) {
        return 'archBoss';
    }
    if (o.zoneBoss) {
        return 'worldBoss';
    }
    if (o.flag && (/:c\d+$/.test(o.flag) || o.flag.endsWith(':champion') || o.flag.startsWith('zoneTrash:'))) {
        return 'elite';
    }
    if (o.raidFinal) {
        return 'raidFinal';
    }
    if (o.raid && (o.bossName || o.name || o.zoneEncounterId || o.flag)) {
        return 'raidBoss';
    }
    if (o.zoneEncounterId || o.pageId || o.flag?.startsWith('inst:')) {
        return 'dungeonBoss';
    }
    switch (ctx.bossCategory) {
        case 'raid': return o.instance ? 'raidFinal' : 'raidBoss';
        case 'arc': return 'archBoss';
        case 'world': return 'worldBoss';
        case 'dungeon': case 'trial': case 'tower': return 'dungeonBoss';
        default: break;
    }
    if (o.instance) {
        return ctx.runKind === 'raid' ? 'raidMob' : 'dungeonMob';
    }
    const mapKind = instanceKindForMap(ctx.mapName);
    if (mapKind) {
        return mapKind === 'raid' ? 'raidMob' : 'dungeonMob';
    }
    // other guardians that promised gear (tower sentinels, site keepers) roll as elites
    return o.loot ? 'elite' : undefined;
};
