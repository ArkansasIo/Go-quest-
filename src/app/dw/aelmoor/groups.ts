/**
 * Group play (docs/PARTY_AND_GROUPS.md): 4-player dungeons, 6-player trials and towers,
 * 12-player raids, and an open-world party of up to eight.
 *
 * Aelmoor runs in the browser with no server, so the other adventurers in a group are
 * simulated: generated players with a name, class, role, level and item level, filled
 * through the Group Finder, plus the hero's hired companions. They act on their own
 * every round: tanks hold the foe's attention, healers mend the group, damage dealers
 * strike. Everything here is pure and seeded so it is easy to test.
 */
import { JOBS, Role, getJob } from '../systems/jobs';
import { Rng, hashString, pick, seededRng } from '../systems/rng';
import type { InstanceKind } from '../systems/instances';
import { playerHandle } from './trading';

// ------------------------------------------------------------------------------ formats

export type GroupSize = 4 | 6 | 12;

export interface GroupFormat {
    size: GroupSize;
    name: string;
    tanks: number;
    healers: number;
    dps: number;
}

const FORMAT_LIST: GroupFormat[] = [
    { size: 4, name: 'PARTY OF 4', tanks: 1, healers: 1, dps: 2 },
    { size: 6, name: 'PARTY OF 6', tanks: 1, healers: 2, dps: 3 },
    { size: 12, name: 'RAID OF 12', tanks: 2, healers: 3, dps: 7 },
];

export const GROUP_FORMATS = Object.fromEntries(FORMAT_LIST.map((f) => [ f.size, f ])) as Record<GroupSize, GroupFormat>;

/** Which group sizes each kind of instance allows; the first is the default. */
export const SIZES_FOR: Record<InstanceKind, GroupSize[]> = {
    dungeon: [ 4, 6 ],
    trial: [ 6, 4, 12 ],
    tower: [ 6, 4, 12 ],
    raid: [ 12, 6 ],
};

/** The open-world party: the hero plus up to seven remote or simulated members. */
export const OPEN_WORLD_MAX = 8;

// ------------------------------------------------------------------------------ members

export type MemberSource = 'finder' | 'companion' | 'friend';

export interface GroupMember {
    id: string;
    name: string;
    job: string;
    role: Role;
    level: number;
    itemLevel: number;
    /** Hero sprite row (0-7) used to draw them on the map. */
    look: number;
    source: MemberSource;
    hp: number;
    maxHp: number;
    /** 0-1: how well they play (dodging mechanics, uptime). */
    skill: number;
}

export interface GroupState {
    /** The open-world party (not counting the hero). */
    party: GroupMember[];
    /** Friends met in groups, who can be invited again. */
    friends: GroupMember[];
    /** Group content cleared, by size. */
    clears: Partial<Record<GroupSize, number>>;
    /** Day stamp and seed for the Group Finder board. */
    finderDay?: number;
    /** The group for the active instance run (hero not included). */
    runGroup?: GroupMember[];
    runSize?: GroupSize;
    /** Total group wipes. */
    wipes: number;
}

export const createGroupState = (): GroupState => ({ party: [], friends: [], clears: {}, wipes: 0 });

const jobsFor = (role: Role) => JOBS.filter((j) => j.role === role && j.id !== 'hero');

/** Max HP of a simulated member at a level (roughly the hero's curve). */
export const memberMaxHp = (level: number, role: Role): number => {
    const base = 15 + Math.min(level, 30) * 7 + Math.max(0, level - 30) * 1.2;
    return Math.round(base * (role === 'tank' ? 1.4 : role === 'healer' ? 0.95 : 1));
};

/** A generated adventurer for the Group Finder. */
export const generateMember = (rng: Rng, role: Role, level: number, itemLevel: number): GroupMember => {
    const job = pick(rng, jobsFor(role));
    const lvl = Math.max(1, Math.round(level + (rng() - 0.5) * 4));
    const maxHp = memberMaxHp(lvl, role);
    return {
        id: `p${Math.floor(rng() * 1e9).toString(36)}`,
        name: playerHandle(rng).toUpperCase().substring(0, 12),
        job: job.id,
        role,
        level: lvl,
        itemLevel: Math.max(1, Math.round(itemLevel * (0.9 + rng() * 0.25))),
        look: Math.floor(rng() * 8),
        source: 'finder',
        hp: maxHp,
        maxHp,
        skill: 0.55 + rng() * 0.45,
    };
};

/** A hired companion as a group member. */
export const companionMember = (id: string, name: string, job: string, level: number, itemLevel: number): GroupMember => {
    const role = getJob(job).role;
    const maxHp = memberMaxHp(level, role);
    return { id: `c_${id}`, name, job, role, level, itemLevel, look: hashString(id) % 8, source: 'companion', hp: maxHp, maxHp, skill: 0.8 };
};

/** Open slots per role once the hero (in their role) and any pre-made members are seated. */
export const openRoles = (format: GroupFormat, heroRole: Role, seated: GroupMember[]): Role[] => {
    const need: Record<Role, number> = { tank: format.tanks, healer: format.healers, dps: format.dps };
    need[heroRole]--;
    for (const m of seated) {
        need[m.role]--;
    }
    const out: Role[] = [];
    (Object.keys(need) as Role[]).forEach((role) => {
        for (let i = 0; i < need[role]; i++) {
            out.push(role);
        }
    });
    return out;
};

/** Seats that cannot be filled because too many of a role are already seated. */
export const overfilledRoles = (format: GroupFormat, heroRole: Role, seated: GroupMember[]): Role[] => {
    const need: Record<Role, number> = { tank: format.tanks, healer: format.healers, dps: format.dps };
    need[heroRole]--;
    seated.forEach((m) => need[m.role]--);
    return (Object.keys(need) as Role[]).filter((r) => need[r] < 0);
};

/**
 * The Group Finder: fills every open seat with generated adventurers near the hero's
 * level and item level. Pre-made members (party, companions) keep their seats if they fit.
 */
export const findGroup = (size: GroupSize, heroRole: Role, heroLevel: number, heroItemLevel: number,
    premade: GroupMember[], seed: number, skip?: (name: string) => boolean): GroupMember[] => {
    const format = GROUP_FORMATS[size];
    const seated: GroupMember[] = [];
    for (const m of premade) {
        if (seated.length < size - 1 && openRoles(format, heroRole, seated).includes(m.role)) {
            seated.push({ ...m, hp: m.maxHp });
        }
    }
    const rng = seededRng(seed);
    for (const role of openRoles(format, heroRole, seated)) {
        let m = generateMember(rng, role, heroLevel, heroItemLevel);
        // someone thou hast ignored is never matched with thee
        for (let tries = 0; tries < 8 && skip?.(m.name); tries++) {
            m = generateMember(rng, role, heroLevel, heroItemLevel);
        }
        seated.push(m);
    }
    return seated;
};

/** Average item level of the group including the hero. */
export const groupItemLevel = (members: GroupMember[], heroItemLevel: number): number =>
    Math.round((members.reduce((s, m) => s + m.itemLevel, 0) + heroItemLevel) / (members.length + 1));

/** Ready check: members below 80% of the needed item level may decline. */
export const readyCheck = (members: GroupMember[], requiredItemLevel: number): { ready: boolean; notReady: string[] } => {
    const notReady = members.filter((m) => m.itemLevel < requiredItemLevel * 0.8).map((m) => m.name);
    return { ready: notReady.length === 0, notReady };
};

// ------------------------------------------------------------------------------ battle

/** Enemy HP scale for a group: each extra member adds most of a hero's worth. */
export const groupHpScale = (groupCount: number, boss: boolean): number =>
    groupCount <= 0 ? 1 : 1 + groupCount * (boss ? 0.85 : 0.6);

/** Share of enemy attacks aimed at the hero: tanks soak almost everything. */
export const heroAggroShare = (heroRole: Role, members: GroupMember[]): number => {
    const tanksUp = members.filter((m) => m.role === 'tank' && m.hp > 0).length;
    if (heroRole === 'tank') {
        return 0.85;
    }
    if (tanksUp > 0) {
        return 0.1;
    }
    const alive = members.filter((m) => m.hp > 0).length;
    return 1 / (alive + 1);
};

export interface RoundInput {
    /** The hero's damage per hit against this foe (before the role factor). */
    heroHit: number;
    heroItemLevel: number;
    heroHpRatio: number;
    heroMaxHp: number;
    enemyStrength: number;
    boss: boolean;
    /** Whether the foe also attacks the group this round. */
    enemyActs?: boolean;
}

export interface RoundResult {
    damage: number;
    heroHeal: number;
    /** Damage each member took (by id). */
    hurt: Record<string, number>;
    downed: string[];
    lines: string[];
}

/**
 * The foe attacks the group instead of the hero: the tank takes the blow (or a random
 * member if no tank stands); bosses sometimes cleave everyone who misses the mechanic.
 */
export const foeStrikesGroup = (members: GroupMember[], strength: number, boss: boolean, rng: Rng):
    { hurt: Record<string, number>; downed: string[]; lines: string[]; target?: string } => {
    const out = { hurt: {} as Record<string, number>, downed: [] as string[], lines: [] as string[], target: undefined as string | undefined };
    const alive = members.filter((m) => m.hp > 0);
    if (!alive.length) {
        return out;
    }
    const hit = Math.max(1, Math.round(strength * (0.7 + rng() * 0.6)));
    const first = alive.find((m) => m.role === 'tank') ?? pick(rng, alive);
    const victims = [ first ];
    out.target = first.name;
    if (boss && rng() < 0.35) {
        alive.forEach((m) => {
            if (m !== first && rng() > m.skill) {
                victims.push(m);
            }
        });
        if (victims.length > 1) {
            out.lines.push(`A sweeping blow strikes ${victims.length} of the group!`);
        }
    }
    for (const v of victims) {
        const taken = Math.round(hit * (v.role === 'tank' ? 0.55 : 1));
        v.hp = Math.max(0, v.hp - taken);
        out.hurt[v.id] = (out.hurt[v.id] ?? 0) + taken;
        if (v.hp === 0) {
            out.downed.push(v.name);
        }
    }
    if (out.downed.length) {
        out.lines.push(`${out.downed.join(', ')} ${out.downed.length > 1 ? 'are' : 'is'} knocked out!`);
    }
    return out;
};

const ROLE_DAMAGE: Record<Role, number> = { tank: 0.45, healer: 0.2, dps: 0.9 };

/**
 * One round of group action: damage dealers strike, the foe lashes out at the group
 * (tanks first), healers mend whoever is hurt most. Members can be knocked out.
 */
export const groupRound = (members: GroupMember[], input: RoundInput, rng: Rng): RoundResult => {
    const result: RoundResult = { damage: 0, heroHeal: 0, hurt: {}, downed: [], lines: [] };
    const alive = members.filter((m) => m.hp > 0);
    if (!alive.length) {
        return result;
    }

    // strikes
    let damage = 0;
    for (const m of alive) {
        const gear = Math.max(0.4, Math.min(1.6, m.itemLevel / Math.max(1, input.heroItemLevel)));
        const crit = rng() < 0.12 ? 1.6 : 1;
        damage += input.heroHit * ROLE_DAMAGE[m.role] * gear * (0.75 + m.skill * 0.4) * crit;
    }
    result.damage = Math.max(alive.length, Math.round(damage));

    // the foe's own attacks on the group (when it does not go for the hero)
    if (input.enemyActs) {
        const strike = foeStrikesGroup(members, input.enemyStrength, input.boss, rng);
        result.hurt = strike.hurt;
        result.downed.push(...strike.downed);
        result.lines.push(...strike.lines.filter((l) => !l.includes('knocked out')));
    }

    // healing: each healer mends the most hurt member, or the hero if they are lower
    for (const healer of alive.filter((m) => m.role === 'healer' && m.hp > 0)) {
        const target = members.filter((m) => m.hp > 0).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0] as GroupMember | undefined;
        const targetRatio = target ? target.hp / target.maxHp : 1;
        if (input.heroHpRatio < targetRatio && input.heroHpRatio < 0.75) {
            const amount = Math.round(input.heroMaxHp * (0.18 + healer.skill * 0.1));
            result.heroHeal += amount;
        } else if (target && targetRatio < 0.9) {
            target.hp = Math.min(target.maxHp, target.hp + Math.round(target.maxHp * (0.25 + healer.skill * 0.15)));
        }
    }
    if (result.downed.length) {
        result.lines.push(`${result.downed.join(', ')} ${result.downed.length > 1 ? 'are' : 'is'} knocked out!`);
    }
    return result;
};

/** A party wipes when every member is down (the hero still fights on alone). */
export const groupWiped = (members: GroupMember[]): boolean => members.length > 0 && members.every((m) => m.hp <= 0);

/** After a fight everyone stands back up; knocked-out members return at half health. */
export const reviveGroup = (members: GroupMember[]): void => {
    members.forEach((m) => {
        m.hp = m.hp <= 0 ? Math.ceil(m.maxHp / 2) : Math.min(m.maxHp, m.hp + Math.ceil(m.maxHp * 0.3));
    });
};

/** One-line summary of the group's health for the battle HUD. */
export const groupHealthLine = (members: GroupMember[]): string => {
    const up = members.filter((m) => m.hp > 0).length;
    const pct = Math.round(members.reduce((s, m) => s + m.hp / m.maxHp, 0) / Math.max(1, members.length) * 100);
    return `GROUP ${up}/${members.length} UP ${pct}%`;
};

// ------------------------------------------------------------------------------ rewards

/** Open-world party XP bonus: +10% per member. */
export const partyXpBonus = (partyCount: number): number => Math.min(OPEN_WORLD_MAX - 1, partyCount) * 0.1;

/** Valor for clearing group content of a size. */
export const groupValor = (size: GroupSize, boss: boolean): number => (boss ? 10 : 2) * (size === 12 ? 3 : size === 6 ? 2 : 1);

export interface LootRoll {
    name: string;
    roll: number;
    need: boolean;
}

/**
 * Need/greed roll on a boss drop. The hero needs it if their role matches the drop;
 * members only need on their own role. Highest need wins, else highest greed.
 */
export const lootRoll = (members: GroupMember[], heroName: string, dropRole: Role, heroRole: Role, rng: Rng): { rolls: LootRoll[]; winner: string } => {
    const rolls: LootRoll[] = [ { name: heroName, roll: 1 + Math.floor(rng() * 100), need: heroRole === dropRole } ];
    members.forEach((m) => rolls.push({ name: m.name, roll: 1 + Math.floor(rng() * 100), need: m.role === dropRole }));
    const best = [ ...rolls ].sort((a, b) => Number(b.need) - Number(a.need) || b.roll - a.roll)[0];
    return { rolls, winner: best.name };
};

/** Bonus personal-loot rarity per group size (bigger content, better drops). */
export const groupRarityBonus = (size: GroupSize): number => size === 12 ? 2 : size === 6 ? 1 : 0;

/** Today's Group Finder seed. */
export const finderSeed = (day: number, salt: string): number => hashString(`finder:${day}:${salt}`);
