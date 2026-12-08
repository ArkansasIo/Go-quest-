/**
 * World bosses: one boss for each overworld zone, and an arch-boss for each of
 * the original and frontier biomes.
 *
 * - A zone boss stands in its zone until beaten, then returns each in-game day. After the
 *   first kill it scales up to the hero's level, so every zone stays worth a visit.
 * - An original arch-boss wakes once every original zone boss of its biome has fallen;
 *   frontier arch-bosses require the zone bosses of their own biome. Biomes with no original
 *   zones (badlands, coast, crystal) keep
 *   their arch-boss in the rifts: it is the guardian of rifts of that biome. Elsewhere rift
 *   guardians are echoes of the biome's arch-boss.
 */
import { ZONES, ZoneDef, LEGACY_ZONE_COUNT, getBiome } from '../systems/world';
import { paragonGrowth } from '../systems/progression';

/** Boss art by biome, weakest to strongest. */
const BIOME_BASES: Record<string, string[]> = {
    grassland: [ 'Wolf', 'Wolflord', 'Werewolf', 'AxeKnight', 'Knight', 'ArmoredKnight' ],
    forest: [ 'BriarHound', 'ThornSprite', 'Druin', 'Druinlord', 'VineHorror' ],
    hills: [ 'CragGoblin', 'Droll', 'Drollmagi', 'Golem', 'Stoneman' ],
    mountain: [ 'Golem', 'Wyvern', 'FrostTroll', 'Stoneman', 'Starwyvern' ],
    desert: [ 'Scorpion', 'DuneStinger', 'RogueScorpion', 'Mummy', 'Metal Scorpion' ],
    badlands: [ 'AshHound', 'FlameStinger', 'Wrecker', 'Salamander' ],
    swamp: [ 'BogOoze', 'MireWisp', 'FenHag', 'Magiwyvern', 'GreenDragon' ],
    coast: [ 'Deckhand', 'TideOoze', 'SaltShade', 'Wrecker', 'CoralSerpent' ],
    volcanic: [ 'MagmaOoze', 'Salamander', 'EmberSmith', 'ForgeGolem', 'RedDragon' ],
    tundra: [ 'FrostWolf', 'SnowWraith', 'IceWarden', 'SnowSerpent', 'WinterWyrm' ],
    jungle: [ 'JungleOoze', 'Raptor', 'TempleStinger', 'IdolGuard', 'VineHorror' ],
    blight: [ 'GraveHound', 'BarrowWight', 'CryptKnight', 'LichAcolyte', 'BoneColossus' ],
    crystal: [ 'CrystalOoze', 'Glassfang', 'StormWisp', 'MirrorKnight', 'PrismWyrm' ],
    dusk: [ 'DuskHound', 'DuskOoze', 'NightKnight', 'WraithKnight', 'Gloomlord' ],
    lanternwood: [ 'Druin', 'BriarHound' ],
    siltsong: [ 'BogOoze', 'FenHag' ],
    mirrorglass: [ 'MirrorKnight', 'PrismWyrm' ],
};

const BIOME_TITLES: Record<string, string[]> = {
    grassland: [ 'Stampeder', 'Plains Reaver', 'Fieldlord', 'Hornking' ],
    forest: [ 'Mossback', 'Thornfather', 'Briar Matron', 'Old Bark' ],
    hills: [ 'Cairnbreaker', 'Barrow Lord', 'Hill Giant', 'Stonejaw' ],
    mountain: [ 'Peakstalker', 'Avalanche', 'Crag King', 'Skyrender' ],
    desert: [ 'Dune Tyrant', 'Sandreaper', 'Sun Warden', 'Glass Stinger' ],
    badlands: [ 'Mesa Brute', 'Red Ravager', 'Canyon Howler', 'Dust Lord' ],
    swamp: [ 'Bog Mother', 'Fenlurker', 'Mire Hag', 'Reedwyrm' ],
    coast: [ 'Tidebreaker', 'Reef Lord', 'Saltjaw', 'Wave Herald' ],
    volcanic: [ 'Cinderjaw', 'Ashmaw', 'Magma Lord', 'Flamecaller' ],
    tundra: [ 'Frostfang', 'Rime Stalker', 'Snow King', 'Icebreaker' ],
    jungle: [ 'Canopy Terror', 'Vine Lord', 'Idol Wrath', 'Temple Fang' ],
    blight: [ 'Gravecaller', 'Rotking', 'Bone Herald', 'Barrow Wraith' ],
    crystal: [ 'Prism Fang', 'Shardlord', 'Mirror Warden', 'Glass Tyrant' ],
    dusk: [ 'Nightfang', 'Gloom Reaver', 'Shadow Herald', 'Starless One' ],
    lanternwood: [ 'Oathkeeper', 'Lantern Thorn' ],
    siltsong: [ 'Reedcaller', 'Fen Singer' ],
    mirrorglass: [ 'Shard Warden', 'Mirror Sentinel' ],
};

export interface ZoneBoss {
    id: string;
    zone: ZoneDef;
    name: string;
    base: string;
    level: number;
    row: number;
    col: number;
}

export interface ArchBoss {
    biome: string;
    name: string;
    base: string;
    title: string;
}

export const ARCH_BOSSES: ArchBoss[] = [
    { biome: 'grassland', name: 'The Meadow Sovereign', base: 'ArmoredKnight', title: 'Crowned in wildflowers and iron.' },
    { biome: 'forest', name: 'The Greenwood Ancient', base: 'VineHorror', title: 'Older than the first lantern.' },
    { biome: 'hills', name: 'The Barrow Titan', base: 'Stoneman', title: 'Every cairn in the hills is one of its bones.' },
    { biome: 'mountain', name: 'Skyrend the Peakwyrm', base: 'Starwyvern', title: 'Its wings cast the mountains in shadow.' },
    { biome: 'desert', name: 'The Sand Pharaoh', base: 'Mummy', title: 'It still rules a kingdom of dust.' },
    { biome: 'badlands', name: 'Cinderhide Matriarch', base: 'Salamander', title: 'Mother of every red mesa beast.' },
    { biome: 'swamp', name: 'The Mire Mother', base: 'FenHag', title: 'The fens breathe when she does.' },
    { biome: 'coast', name: 'Leviathan of the Reef', base: 'CoralSerpent', title: 'Ships vanish where it surfaces.' },
    { biome: 'volcanic', name: 'Magmaw the Undying', base: 'RedDragon', title: 'Slain thrice; reborn from the lava thrice.' },
    { biome: 'tundra', name: 'The Rime Sovereign', base: 'WinterWyrm', title: 'Its breath is the winter.' },
    { biome: 'jungle', name: 'The Idol Colossus', base: 'IdolGuard', title: 'A god nobody worships any more.' },
    { biome: 'blight', name: 'The Bone Choir', base: 'BoneColossus', title: 'A thousand dead singing in one body.' },
    { biome: 'crystal', name: 'The Prismatic Queen', base: 'PrismWyrm', title: 'She splits light into blades.' },
    { biome: 'dusk', name: 'The Gloom Herald', base: 'Gloomlord', title: 'It announced the long night.' },
    { biome: 'lanternwood', name: 'The Oathroot Keeper', base: 'VineHorror', title: 'The oldest pact still burns within its roots.' },
    { biome: 'siltsong', name: 'The Drowned Cantor', base: 'FenHag', title: 'Its song carries the voices lost beneath the fen.' },
    { biome: 'mirrorglass', name: 'The Shardbound Regent', base: 'PrismWyrm', title: 'A crown of glass conceals a thousand faces.' },
];

export const getArchBoss = (biome: string): ArchBoss | undefined => ARCH_BOSSES.find((a) => a.biome === biome);

const titleCase = (s: string): string => s.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase());

/** The zone bosses (built from the loaded world). */
export const zoneBosses = (): ZoneBoss[] => {
    const byBiome = new Map<string, ZoneDef[]>();
    for (const z of ZONES.filter((zone) => zone.index < LEGACY_ZONE_COUNT)) {
        byBiome.set(z.biome, [ ...byBiome.get(z.biome) ?? [], z ]);
    }
    return ZONES.filter((z) => z.row !== undefined && z.col !== undefined).map((zone) => {
        const peers = [ ...byBiome.get(zone.biome) ?? [] ];
        if (zone.index >= LEGACY_ZONE_COUNT) {
            peers.push(zone);
        }
        peers.sort((a, b) => a.maxLevel - b.maxLevel || a.index - b.index);
        const rank = peers.indexOf(zone) / Math.max(1, peers.length - 1);
        const bases = BIOME_BASES[zone.biome] ?? BIOME_BASES.grassland;
        const titles = BIOME_TITLES[zone.biome] ?? BIOME_TITLES.grassland;
        const spot = zone.subZones[1] ?? zone.subZones[0];
        return {
            id: `zb${zone.index}`,
            zone,
            name: `${titleCase(zone.name)} ${titles[zone.index % titles.length]}`,
            base: bases[Math.min(bases.length - 1, Math.round(rank * (bases.length - 1)))],
            level: zone.maxLevel + 2,
            row: spot?.row ?? zone.row!,
            col: spot?.col ?? zone.col!,
        };
    });
};

const archBossZones = (biome: string): ZoneDef[] => ZONES.filter((zone) =>
    zone.biome === biome && (getBiome(biome)?.areaDefined ? zone.index >= LEGACY_ZONE_COUNT : zone.index < LEGACY_ZONE_COUNT));

/** Where an arch-boss stands: its biome's highest eligible zone (undefined for rift-only biomes). */
export const archBossZone = (biome: string): ZoneDef | undefined =>
    archBossZones(biome).filter((z) => z.row !== undefined && z.col !== undefined)
        .sort((a, b) => b.maxLevel - a.maxLevel || b.index - a.index)[0];

export const archBossLevel = (biome: string, fallback = 30): number => {
    const zones = archBossZones(biome);
    return zones.length ? Math.max(...zones.map((z) => z.maxLevel)) + 8 : fallback;
};

/** Biomes whose arch-boss lives only in the rifts. */
export const riftOnlyBiomes = (): string[] => ARCH_BOSSES.map((boss) => boss.biome)
    .filter((id) => !getBiome(id)?.areaDefined && !archBossZone(id));

export const zoneBossDayFlag = (id: string, day: number): string => `zoneboss:${id}:${day}`;
export const zoneBossFirstFlag = (id: string): string => `zoneboss:${id}`;
export const archBossDayFlag = (biome: string, day: number): string => `archboss:${biome}:${day}`;
export const archBossFirstFlag = (biome: string): string => `archboss:${biome}`;

/** Has every required zone boss of a biome fallen at least once? */
export const archBossAwake = (flags: readonly string[], biome: string): boolean => {
    const eligible = new Set(archBossZones(biome).map((zone) => zone.index));
    const bosses = zoneBosses().filter((b) => eligible.has(b.zone.index));
    return bosses.length > 0 && bosses.every((b) => flags.includes(zoneBossFirstFlag(b.id)));
};

/**
 * Level a boss fights at: its own until first beaten, then the hero's level if higher.
 * The paragon factor follows the hero growth curve.
 */
export const bossFightLevel = (bossLevel: number, heroLevel: number, beatenBefore: boolean): number =>
    beatenBefore ? Math.max(bossLevel, heroLevel) : bossLevel;

export const bossParagon = (fightLevel: number): number => paragonGrowth(fightLevel);

export interface BossStats {
    hp: number;
    str: number;
    agility: number;
    xp: number;
    gp: number;
}

/**
 * Base stats of a world boss or rift guardian at a level (1-30; paragon levels add the
 * paragon factor on top). Bosses borrow a monster's art, not its stats, so a wolf-shaped
 * boss of a starting zone and one of a level-30 zone each fight at their own level.
 */
export const bossBaseStats = (level: number): BossStats => {
    const l = Math.max(1, Math.min(30, level));
    return {
        hp: Math.round(10 + l * 4),
        str: Math.round(6 + l * 3.2),
        agility: Math.round(6 + l * 3),
        xp: Math.round(5 + l * l * 0.3),
        gp: Math.round(10 + l * 6),
    };
};
