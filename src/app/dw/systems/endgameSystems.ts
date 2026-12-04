/**
 * Original endgame and guild systems drawing on modern ARPG/MMORPG design patterns.
 * Pure data/rules module: rendering, persistence and server authority remain separate.
 */
export type DungeonAffix = 'volatile' | 'warded' | 'blood-price' | 'stormbound' | 'echoing' | 'hunters';
export interface RiftKey {
    id: string;
    tier: number;
    level: number;
    affixes: DungeonAffix[];
    sealed: boolean;
}
export const DUNGEON_AFFIXES: readonly DungeonAffix[] = [
    'volatile', 'warded', 'blood-price', 'stormbound', 'echoing', 'hunters',
];
const AFFIX_LIMIT = 3;
export const createRiftKey = (id: string, tier: number, level: number, affixes: DungeonAffix[] = []): RiftKey => ({
    id, tier: Math.max(1, Math.min(100, Math.floor(tier))),
    level: Math.max(1, Math.min(720, Math.floor(level))),
    affixes: [ ...new Set(affixes.filter((a) => DUNGEON_AFFIXES.includes(a))) ].slice(0, AFFIX_LIMIT),
    sealed: true,
});
export const riftKeyRewardMultiplier = (key: RiftKey): number =>
    Math.round((1 + key.tier * 0.035 + key.affixes.length * 0.08) * 100) / 100;
export const riftKeyMonsterPower = (key: RiftKey, basePower: number): number =>
    Math.round(Math.max(1, basePower) * (1 + key.tier * 0.025 + key.affixes.length * 0.12));

export interface ParagonGlyph {
    id: string;
    name: string;
    radius: 1 | 2 | 3;
    level: number;
    bonusPerNode: number;
}
export interface ParagonBoardState {
    pointsSpent: number;
    glyphs: Record<string, ParagonGlyph>;
    unlockedBoards: string[];
}
export const createParagonBoardState = (): ParagonBoardState => ({ pointsSpent: 0, glyphs: {}, unlockedBoards: [ 'origin' ] });
export const glyphRadius = (glyph: ParagonGlyph): number => Math.min(3, glyph.radius + (glyph.level >= 15 ? 1 : 0));
export const glyphBonus = (glyph: ParagonGlyph, matchingNodes: number): number =>
    Math.max(0, Math.floor(matchingNodes)) * glyph.bonusPerNode * (1 + Math.floor(Math.max(0, glyph.level) / 10) * 0.1);
export const spendParagonPoint = (state: ParagonBoardState, cost = 1): ParagonBoardState | undefined => {
    if (!Number.isInteger(cost) || cost < 1 || state.pointsSpent + cost > 1000) return undefined;
    return { ...state, pointsSpent: state.pointsSpent + cost };
};

export interface SeasonTrack {
    seasonId: string;
    tier: number;
    favor: number;
    claimed: number[];
    premium: boolean;
}
export const createSeasonTrack = (seasonId: string, premium = false): SeasonTrack =>
    ({ seasonId, tier: 1, favor: 0, claimed: [], premium });
export const SEASON_FAVOR_PER_TIER = 100;
export const SEASON_MAX_TIER = 100;
export const addSeasonFavor = (track: SeasonTrack, amount: number): SeasonTrack => {
    const favor = Math.max(0, track.favor + Math.floor(amount));
    const gained = Math.floor(favor / SEASON_FAVOR_PER_TIER);
    return { ...track, favor: favor % SEASON_FAVOR_PER_TIER, tier: Math.min(SEASON_MAX_TIER, track.tier + gained) };
};
export const claimSeasonTier = (track: SeasonTrack, tier: number): SeasonTrack | undefined => {
    if (!Number.isInteger(tier) || tier < 1 || tier > track.tier || tier > SEASON_MAX_TIER || track.claimed.includes(tier)) return undefined;
    return { ...track, claimed: [ ...track.claimed, tier ].sort((a, b) => a - b) };
};

export type OpenWorldEventKind = 'invasion' | 'world-boss' | 'convoy' | 'rift-surge' | 'fortress-siege';
export interface OpenWorldEvent {
    id: string;
    kind: OpenWorldEventKind;
    zoneId: string;
    recommendedLevel: number;
    startsAt: number;
    endsAt: number;
    participants: number;
    progress: number;
    goal: number;
    completed: boolean;
}
export const eventIsActive = (event: OpenWorldEvent, now: number): boolean =>
    !event.completed && now >= event.startsAt && now < event.endsAt;
export const contributeToEvent = (event: OpenWorldEvent, amount: number): OpenWorldEvent => {
    if (event.completed || !Number.isFinite(amount) || amount <= 0) return event;
    const progress = Math.min(Math.max(1, event.goal), event.progress + Math.floor(amount));
    return { ...event, progress, completed: progress >= Math.max(1, event.goal) };
};

export interface TerritoryStone {
    id: string;
    zoneId: string;
    ownerGuildId?: string;
    challengerGuildIds: string[];
    influence: Record<string, number>;
    siegeAt?: number;
}
export const addTerritoryInfluence = (stone: TerritoryStone, guildId: string, amount: number): TerritoryStone => {
    if (!guildId || !Number.isFinite(amount) || amount <= 0) return stone;
    return { ...stone, influence: { ...stone.influence, [guildId]: Math.min(10000, (stone.influence[guildId] ?? 0) + Math.floor(amount)) } };
};
export const leadingTerritoryGuild = (stone: TerritoryStone): string | undefined => {
    const ranked = Object.entries(stone.influence).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    if (!ranked.length || ranked[0][1] <= 0 || ranked[0][1] === ranked[1]?.[1]) return undefined;
    return ranked[0][0];
};
export const canScheduleSiege = (stone: TerritoryStone, now: number, cooldownMs = 7 * 86400000): boolean =>
    Number.isFinite(now) && (stone.siegeAt === undefined || now - stone.siegeAt >= cooldownMs);

export interface WeaponMastery {
    weaponType: string;
    experience: number;
    rank: number;
}
export const masteryXpForRank = (rank: number): number => Math.max(100, Math.floor(100 * Math.max(0, rank) ** 1.35));
export const addWeaponMasteryXp = (mastery: WeaponMastery, amount: number): WeaponMastery => {
    let experience = Math.max(0, mastery.experience + Math.floor(Math.max(0, amount)));
    let rank = Math.max(0, mastery.rank);
    while (rank < 100 && experience >= masteryXpForRank(rank + 1)) {
        experience -= masteryXpForRank(rank + 1);
        rank++;
    }
    return { ...mastery, experience, rank };
};
