/**
 * Guilds (docs/WORLD_SYSTEMS.md): found a guild, recruit (simulated) adventurers, promote
 * them through five ranks, level the guild up to 25 for perks, keep a guild bank, and work
 * on three weekly guild goals together. Guildmates also play while thou art away and add
 * guild experience each day.
 */
import { Rng, hashString, pick, seededRng } from '../systems/rng';
import { StatMods } from '../systems/stats';
import { playerHandle } from './trading';

export const GUILD_RANKS = [ 'INITIATE', 'MEMBER', 'VETERAN', 'OFFICER', 'GUILD MASTER' ] as const;
export type GuildRank = typeof GUILD_RANKS[number];

export const MAX_GUILD_LEVEL = 25;
export const MAX_GUILD_MEMBERS = 40;
export const GUILD_FOUND_COST = 500;

export interface GuildMember {
    id: string;
    name: string;
    rank: GuildRank;
    level: number;
    /** Guild XP this member brings each day. */
    activity: number;
    joinedDay: number;
}

export type GuildGoalKind = 'kills' | 'instances' | 'events' | 'crafts' | 'bounties';

export interface GuildGoal {
    kind: GuildGoalKind;
    goal: number;
    progress: number;
    claimed: boolean;
}

export interface GuildState {
    name: string;
    tag: string;
    level: number;
    xp: number;
    motd: string;
    members: GuildMember[];
    bankGold: number;
    /** Day of the last daily activity tick. */
    lastTick: number;
    weekly?: { week: string; goals: GuildGoal[] };
    log: string[];
    /** Guild operations (aelmoor/guildOps.ts): the current war, the war record and bought upgrades. */
    war?: import('./guildOps').GuildWar;
    warRecord?: { won: number; lost: number };
    upgrades?: Record<string, number | undefined>;
    /** Guild hall level, bank tabs, rank permissions and the bank audit log (guildBank.ts). */
    bank?: import('./guildBank').GuildBankState;
}

/** Guild XP needed to go from a level to the next. */
export const guildXpFor = (level: number): number => Math.round(400 * level ** 1.5);

export interface GuildPerk {
    level: number;
    name: string;
    mods: StatMods;
}

/** Perks unlock as the guild levels; all unlocked perks apply. */
export const GUILD_PERKS: GuildPerk[] = [
    { level: 2, name: 'FAST LEARNERS (+5% XP)', mods: { xp: 5 } },
    { level: 4, name: 'CASH FLOW (+5% gold)', mods: { gf: 5 } },
    { level: 6, name: 'SHARP EYES (+5% magic find)', mods: { mf: 5 } },
    { level: 8, name: 'HARDY (+3% resist all)', mods: { resist: 3 } },
    { level: 10, name: 'FAST LEARNERS II (+5% XP)', mods: { xp: 5 } },
    { level: 12, name: 'BLOODLUST (+5% damage)', mods: { dmg: 5 } },
    { level: 14, name: 'CASH FLOW II (+5% gold)', mods: { gf: 5 } },
    { level: 16, name: 'FIELD MEDICS (+10% healing)', mods: { heal: 10 } },
    { level: 18, name: 'SHARP EYES II (+10% magic find)', mods: { mf: 10 } },
    { level: 20, name: 'BANNER OF WAR (+5% damage, +3% crit)', mods: { dmg: 5, crit: 3 } },
    { level: 22, name: 'FAST LEARNERS III (+10% XP)', mods: { xp: 10 } },
    { level: 25, name: 'LEGENDARY GUILD (+5% to all damage and resist)', mods: { dmg: 5, resist: 5 } },
];

export const guildMods = (g: GuildState | undefined): StatMods => {
    const out: StatMods = {};
    if (!g) {
        return out;
    }
    for (const p of GUILD_PERKS.filter((x) => x.level <= g.level)) {
        for (const [ k, v ] of Object.entries(p.mods) as [keyof StatMods, number][]) {
            out[k] = (out[k] ?? 0) + v;
        }
    }
    return out;
};

const clean = (s: string, max: number) => s.toUpperCase().replace(/[^A-Z0-9 ]/g, '').trim().substring(0, max);

export const foundGuild = (name: string, heroName: string, day: number): GuildState => {
    const n = clean(name, 18) || 'LANTERN BEARERS';
    const tag = n.split(' ').map((w) => w[0]).join('').substring(0, 4) || 'LB';
    return {
        name: n, tag, level: 1, xp: 0, motd: 'Welcome! Light the way.',
        members: [], bankGold: 0, lastTick: day, log: [ `Day ${day}: ${heroName.toUpperCase()} founded ${n}.` ],
    };
};

/** Adds guild XP, levelling up as needed. Returns the levels gained. */
export const addGuildXp = (g: GuildState, amount: number): number => {
    let gained = 0;
    g.xp += Math.max(0, Math.round(amount));
    while (g.level < MAX_GUILD_LEVEL && g.xp >= guildXpFor(g.level)) {
        g.xp -= guildXpFor(g.level);
        g.level++;
        gained++;
    }
    if (g.level >= MAX_GUILD_LEVEL) {
        g.xp = 0;
    }
    return gained;
};

/** Adventurers who would join today. */
export const recruitBoard = (day: number, heroLevel: number, count = 6): GuildMember[] => {
    const rng = seededRng(hashString(`guildrecruits:${day}`));
    return Array.from({ length: count }, () => recruit(rng, heroLevel, day));
};

const recruit = (rng: Rng, heroLevel: number, day: number): GuildMember => ({
    id: `g${Math.floor(rng() * 1e9).toString(36)}`,
    name: playerHandle(rng).toUpperCase().substring(0, 12),
    rank: 'INITIATE',
    level: Math.max(1, Math.round(heroLevel + (rng() - 0.4) * 10)),
    activity: 5 + Math.floor(rng() * 20),
    joinedDay: day,
});

export const promote = (m: GuildMember): boolean => {
    const i = GUILD_RANKS.indexOf(m.rank);
    if (i >= GUILD_RANKS.length - 2) {
        return false; // officers cannot become guild master
    }
    m.rank = GUILD_RANKS[i + 1];
    return true;
};

export const demote = (m: GuildMember): boolean => {
    const i = GUILD_RANKS.indexOf(m.rank);
    if (i <= 0 || m.rank === 'GUILD MASTER') {
        return false;
    }
    m.rank = GUILD_RANKS[i - 1];
    return true;
};

/**
 * Daily guild activity for each day passed since the last tick (at most 7): members add
 * guild XP and sometimes a little gold to the bank; officers count double.
 */
export const dailyTick = (g: GuildState, day: number): { xp: number; gold: number; days: number } => {
    const days = Math.min(7, Math.max(0, day - g.lastTick));
    if (days === 0) {
        return { xp: 0, gold: 0, days: 0 };
    }
    g.lastTick = day;
    let xp = 0;
    for (const m of g.members) {
        xp += m.activity * (m.rank === 'OFFICER' ? 2 : 1) * days;
    }
    const gold = Math.round(g.members.length * 4 * days);
    addGuildXp(g, xp);
    g.bankGold += gold;
    return { xp, gold, days };
};

const GOAL_TEMPLATES: { kind: GuildGoalKind; base: number }[] = [
    { kind: 'kills', base: 120 }, { kind: 'instances', base: 4 }, { kind: 'events', base: 3 }, { kind: 'crafts', base: 15 }, { kind: 'bounties', base: 3 },
];

export const GOAL_NAMES: Record<GuildGoalKind, string> = {
    kills: 'SLAY MONSTERS', instances: 'CLEAR INSTANCES', events: 'COMPLETE WORLD EVENTS', crafts: 'CRAFT ITEMS', bounties: 'COLLECT BOUNTIES',
};

/** Three goals for the week, bigger for bigger guilds. */
export const weeklyGoals = (week: string, memberCount: number): GuildGoal[] => {
    const rng = seededRng(hashString(`guildweek:${week}`));
    const pool = [ ...GOAL_TEMPLATES ];
    const out: GuildGoal[] = [];
    const size = 1 + Math.min(1.5, memberCount / 20);
    while (out.length < 3) {
        const t = pool.splice(Math.floor(rng() * pool.length), 1)[0];
        out.push({ kind: t.kind, goal: Math.round(t.base * size), progress: 0, claimed: false });
    }
    return out;
};

/** The hero's deed counts toward a guild goal; guildmates add a share on top. */
export const goalProgress = (g: GuildState, kind: GuildGoalKind, amount: number, rng: Rng): void => {
    const goal = g.weekly?.goals.find((x) => x.kind === kind);
    if (goal && !goal.claimed) {
        const help = g.members.length && rng() < Math.min(0.8, g.members.length / 20) ? 1 : 0;
        goal.progress = Math.min(goal.goal, goal.progress + amount + help * amount);
    }
};

export const goalReward = (g: GuildState): { guildXp: number; gold: number } => ({ guildXp: 300 + g.level * 60, gold: 150 + g.level * 40 });

export const randomMotd = (rng: Rng): string => pick(rng, [
    'Raid night is Friday. Bring potions!', 'Welcome to all our new initiates!', 'Help each other out.', 'Guild bank is for repairs, not hats.',
    'Weekly goals reset on Monday.', 'Who keeps standing in the fire?',
]);
