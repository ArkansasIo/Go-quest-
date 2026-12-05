/**
 * Guild operations (docs/REMAINING_SYSTEMS.md): war declarations against rival guilds, a weekly
 * calendar of scheduled guild events, and guild upgrades bought from the guild bank. Every
 * action is written to the guild log, which serves as the audit history. Pure and testable.
 */
import { StatMods } from '../systems/stats';
import { hashString, seededRng } from '../systems/rng';

// ------------------------------------------------------------------------------ wars

export interface RivalGuild {
    id: string;
    name: string;
    tag: string;
    /** War score the rival earns a day. */
    strength: number;
}

export const RIVAL_GUILDS: RivalGuild[] = [
    { id: 'crimson', name: 'THE CRIMSON OATH', tag: 'CRO', strength: 40 },
    { id: 'saltiron', name: 'SALT AND IRON', tag: 'SAI', strength: 55 },
    { id: 'lastlantern', name: 'THE LAST LANTERNS', tag: 'LLN', strength: 70 },
    { id: 'duskborn', name: 'DUSKBORN', tag: 'DSK', strength: 90 },
    { id: 'starwatch', name: 'STARWATCH', tag: 'STW', strength: 120 },
];

export interface GuildWar {
    rival: string;
    /** Day the war was declared; wars last WAR_DAYS days. */
    started: number;
    ours: number;
    theirs: number;
}

export const WAR_DAYS = 3;
export const WAR_COST = 500;

/** War score for the hero's deeds (kills, bosses, battlegrounds) during a war. */
export const WAR_POINTS: Record<string, number> = { kill: 1, boss: 15, battleground: 25, siege: 60, keystone: 20 };

/** The rival's score after some days: its strength, give or take a seeded swing. */
export const rivalScore = (rival: RivalGuild, days: number, seed: string): number => {
    const rng = seededRng(hashString(`war:${seed}`));
    let total = 0;
    for (let d = 0; d < days; d++) {
        total += Math.round(rival.strength * (0.7 + rng() * 0.6));
    }
    return total;
};

/** Thy guildmates' share each day: grows with members and guild level. */
export const guildDailyWarScore = (members: number, level: number): number => members * 3 + level * 8;

export const warOver = (w: GuildWar, day: number): boolean => day >= w.started + WAR_DAYS;

export const warSpoils = (won: boolean, rival: RivalGuild): { guildXp: number; gold: number } =>
    won ? { guildXp: 400 + rival.strength * 6, gold: 300 + rival.strength * 10 } : { guildXp: 100, gold: 0 };

// ------------------------------------------------------------------------------ scheduled events

export interface GuildEvent {
    id: string;
    name: string;
    /** Day of week (0 = Sunday) and the local hours it runs. */
    weekday: number;
    from: number;
    to: number;
    mods: StatMods;
    blurb: string;
}

export const GUILD_EVENTS: GuildEvent[] = [
    { id: 'raid_night', name: 'RAID NIGHT', weekday: 3, from: 19, to: 23, mods: { dmg: 8, mf: 15 }, blurb: 'Wednesday evenings: the guild raids together.' },
    { id: 'crafting_circle', name: 'CRAFTING CIRCLE', weekday: 2, from: 18, to: 22, mods: { gf: 15, xp: 5 }, blurb: 'Tuesday evenings: shared forges and recipes.' },
    { id: 'hunt', name: 'GRAND HUNT', weekday: 6, from: 12, to: 18, mods: { xp: 15, mf: 10 }, blurb: 'Saturday afternoons: the guild hunts the wilds.' },
    { id: 'tourney', name: 'GUILD TOURNEY', weekday: 0, from: 14, to: 20, mods: { crit: 4, haste: 4 }, blurb: 'Sunday: duels and glory.' },
    { id: 'muster', name: 'WAR MUSTER', weekday: 5, from: 20, to: 24, mods: { hp: 80, resist: 4 }, blurb: 'Friday nights: drill for war.' },
];

export const activeGuildEvents = (date: Date): GuildEvent[] =>
    GUILD_EVENTS.filter((e) => date.getDay() === e.weekday && date.getHours() >= e.from && date.getHours() < e.to);

export const nextGuildEvent = (date: Date): { event: GuildEvent; inHours: number } => {
    const now = date.getDay() * 24 + date.getHours();
    const list = GUILD_EVENTS.map((e) => {
        let start = e.weekday * 24 + e.from - now;
        if (start <= -(e.to - e.from)) {
            start += 7 * 24;
        }
        return { event: e, inHours: Math.max(0, start) };
    }).sort((a, b) => a.inHours - b.inHours);
    return list[0];
};

// ------------------------------------------------------------------------------ upgrades

export interface GuildUpgrade {
    id: string;
    name: string;
    max: number;
    /** Bank gold for the next rank. */
    cost: (rank: number) => number;
    perRank: StatMods;
}

export const GUILD_UPGRADES: GuildUpgrade[] = [
    { id: 'armory', name: 'GUILD ARMORY', max: 5, cost: (r) => 1000 * (r + 1) ** 2, perRank: { dmg: 2 } },
    { id: 'infirmary', name: 'INFIRMARY', max: 5, cost: (r) => 1000 * (r + 1) ** 2, perRank: { hp: 25, heal: 2 } },
    { id: 'treasury', name: 'TREASURY', max: 5, cost: (r) => 1200 * (r + 1) ** 2, perRank: { gf: 4 } },
    { id: 'library', name: 'LIBRARY', max: 5, cost: (r) => 1200 * (r + 1) ** 2, perRank: { xp: 3 } },
    { id: 'watchtower', name: 'WATCHTOWER', max: 5, cost: (r) => 1500 * (r + 1) ** 2, perRank: { resist: 1, dodge: 1 } },
];

export const upgradeMods = (ranks: Record<string, number | undefined>): StatMods => {
    const out: StatMods = {};
    for (const u of GUILD_UPGRADES) {
        const r = ranks[u.id] ?? 0;
        for (const [ k, v ] of Object.entries(u.perRank) as [keyof StatMods, number][]) {
            out[k] = (out[k] ?? 0) + v * r;
        }
    }
    return out;
};
