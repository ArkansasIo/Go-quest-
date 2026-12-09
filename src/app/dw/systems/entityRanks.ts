/**
 * Monster and NPC ranks/titles for Lanterns of Aelmoor.
 *
 * Rank is a gameplay classification, not an item rarity. Monster rank is derived from
 * threat score unless explicitly authored; NPC rank is derived from authority/renown.
 * Titles are presentation metadata and never change stats by themselves.
 */

export const ENTITY_RANKS = [ 'F', 'E', 'D', 'C', 'B', 'A', 'S', 'SS', 'SSS' ] as const;
export type EntityRank = typeof ENTITY_RANKS[number];

export interface RankBand {
    rank: EntityRank;
    minScore: number;
    stars: number;
    title: string;
    colour: string;
}

export const ENTITY_RANK_BANDS: readonly RankBand[] = [
    { rank: 'F', minScore: 0, stars: 1, title: 'Common', colour: '#a8a8a8' },
    { rank: 'E', minScore: 10, stars: 2, title: 'Uncommon', colour: '#65b96e' },
    { rank: 'D', minScore: 20, stars: 3, title: 'Veteran', colour: '#58a8d8' },
    { rank: 'C', minScore: 35, stars: 4, title: 'Elite', colour: '#8a78d8' },
    { rank: 'B', minScore: 55, stars: 5, title: 'Champion', colour: '#d58a42' },
    { rank: 'A', minScore: 80, stars: 6, title: 'Overlord', colour: '#d85c55' },
    { rank: 'S', minScore: 115, stars: 8, title: 'Mythic', colour: '#d7b84d' },
    { rank: 'SS', minScore: 160, stars: 10, title: 'Legendary', colour: '#e18bd1' },
    { rank: 'SSS', minScore: 220, stars: 12, title: 'Apex', colour: '#f2eee0' },
] as const;

export type MonsterKind = 'normal' | 'elite' | 'rare' | 'champion' | 'boss' | 'worldBoss' | 'raidBoss' | 'apex';
export interface MonsterRankInput {
    level: number;
    hp?: number;
    damage?: number;
    defence?: number;
    kind?: MonsterKind;
    threatScore?: number;
    rank?: EntityRank;
    title?: string;
    name?: string;
}

export interface RankedMonster {
    rank: EntityRank;
    stars: number;
    title: string;
    displayName: string;
    threatScore: number;
    kind: MonsterKind;
}

const KIND_BONUS: Record<MonsterKind, number> = {
    normal: 0, elite: 12, rare: 18, champion: 28, boss: 48, worldBoss: 75, raidBoss: 105, apex: 145,
};

const clampLevel = (level: number): number => Math.max(1, Math.min(720, Math.floor(Number.isFinite(level) ? level : 1)));

export const monsterThreatScore = (input: MonsterRankInput): number => {
    if (Number.isFinite(input.threatScore)) return Math.max(0, input.threatScore!);
    const level = clampLevel(input.level);
    const hp = Math.max(0, input.hp ?? 0);
    const damage = Math.max(0, input.damage ?? 0);
    const defence = Math.max(0, input.defence ?? 0);
    return Math.round(level * 0.55 + Math.log2(hp + 1) * 2.2 + damage * 0.22 + defence * 0.12 + KIND_BONUS[input.kind ?? 'normal']);
};

export const rankForScore = (score: number): RankBand => {
    const safe = Math.max(0, Number.isFinite(score) ? score : 0);
    let band = ENTITY_RANK_BANDS[0];
    for (const candidate of ENTITY_RANK_BANDS) {
        if (safe >= candidate.minScore) band = candidate;
        else break;
    }
    return band;
};

const MONSTER_KIND_TITLES: Record<MonsterKind, string> = {
    normal: 'the Wildborn', elite: 'the Hardened', rare: 'the Uncommon', champion: 'the Champion',
    boss: 'the Dreadlord', worldBoss: 'the Worldbreaker', raidBoss: 'the Cataclysm', apex: 'the Apex Horror',
};

export const rankMonster = (input: MonsterRankInput): RankedMonster => {
    const kind = input.kind ?? 'normal';
    const threatScore = monsterThreatScore(input);
    const band = input.rank ? ENTITY_RANK_BANDS.find((item) => item.rank === input.rank) ?? rankForScore(threatScore) : rankForScore(threatScore);
    const customTitle = input.title?.trim();
    const title = customTitle ? customTitle : kind === 'normal' ? band.title : MONSTER_KIND_TITLES[kind];
    const customName = input.name?.trim();
    const name = customName ? customName : 'Unknown Creature';
    return { rank: band.rank, stars: band.stars, title, displayName: `${name}, ${title}`, threatScore, kind };
};

export type NpcRole = 'citizen' | 'merchant' | 'craftsman' | 'healer' | 'scholar' | 'scout' | 'guard' | 'captain' | 'commander' | 'noble' | 'guildmaster' | 'highPriest' | 'royal' | 'legend';
export type NpcFaction = 'none' | 'Aelmoor Crown' | 'Lantern Order' | 'Dawn Covenant' | 'Ashen Court' | 'Free Companies' | 'Veil Syndicate';

export interface NpcRankInput {
    name: string;
    role: NpcRole;
    faction?: NpcFaction;
    authority?: number;
    renown?: number;
    title?: string;
    rank?: EntityRank;
}

export interface RankedNpc {
    rank: EntityRank;
    title: string;
    faction: NpcFaction;
    displayName: string;
    authorityScore: number;
}

const ROLE_AUTHORITY: Record<NpcRole, number> = {
    citizen: 0, merchant: 5, craftsman: 7, healer: 8, scholar: 10, scout: 12,
    guard: 15, captain: 35, commander: 55, noble: 60, guildmaster: 65,
    highPriest: 72, royal: 90, legend: 125,
};

export const npcAuthorityScore = (input: NpcRankInput): number =>
    Math.max(0, Math.round((ROLE_AUTHORITY[input.role] ?? 0) + (input.authority ?? 0) + (input.renown ?? 0) * 0.25));

const ROLE_TITLES: Record<NpcRole, string> = {
    citizen: 'Commoner', merchant: 'Merchant', craftsman: 'Master Artisan', healer: 'Healer',
    scholar: 'Lorekeeper', scout: 'Pathfinder', guard: 'Sentinel', captain: 'Captain',
    commander: 'Commander', noble: 'Lord', guildmaster: 'Guildmaster', highPriest: 'High Priest',
    royal: 'Royal Highness', legend: 'Living Legend',
};

export const rankNpc = (input: NpcRankInput): RankedNpc => {
    const authorityScore = npcAuthorityScore(input);
    const band = input.rank ? ENTITY_RANK_BANDS.find(item => item.rank === input.rank) ?? rankForScore(authorityScore) : rankForScore(authorityScore);
    const faction = input.faction ?? 'none';
    const customTitle = input.title?.trim();
    const title = customTitle ? customTitle : ROLE_TITLES[input.role];
    const factionSuffix = faction === 'none' ? '' : ` of the ${faction}`;
    return { rank: band.rank, title, faction, displayName: `${title} ${input.name.trim()}${factionSuffix}`, authorityScore };
};

/** Compact overhead nameplate text for NPCs and monsters. */
export const entityNameplate = (entity: RankedMonster | RankedNpc): string =>
    `[${entity.rank}]${'stars' in entity ? ` ★${entity.stars}` : ''} ${entity.displayName}`;
