/**
 * Group finder between connected players (docs/GROUP_FINDER.md): activities with role
 * requirements, the queue's role counts and an estimated wait, matching a full group, ready
 * checks, and an inbox of party invitations.
 *
 * Everything runs in the players' own games over the peer-to-peer link; there is no central
 * queue server. The player who queued first in a matched group leads it: they start the ready
 * check, and once everyone is ready they send the party invites, which ready players accept
 * automatically.
 */

export type GroupRole = 'tank' | 'healer' | 'dps';

export interface ActivityDef {
    id: string;
    name: string;
    size: number;
    /** Exact role counts; undefined means any mix. */
    roles?: Record<GroupRole, number>;
    minLevel: number;
    minItemLevel: number;
}

export const ACTIVITIES: ActivityDef[] = [
    { id: 'gauntlet', name: 'GAUNTLET', size: 3, roles: { tank: 1, healer: 1, dps: 1 }, minLevel: 10, minItemLevel: 0 },
    { id: 'worldq', name: 'WORLD QUESTS', size: 3, minLevel: 10, minItemLevel: 0 },
    { id: 'keystone', name: 'KEYSTONE', size: 5, roles: { tank: 1, healer: 1, dps: 3 }, minLevel: 30, minItemLevel: 20 },
    { id: 'battleground', name: 'BATTLEGROUND', size: 10, minLevel: 20, minItemLevel: 0 },
    { id: 'raid', name: 'RAID', size: 10, roles: { tank: 2, healer: 2, dps: 6 }, minLevel: 50, minItemLevel: 40 },
];

export const getActivity = (id: string): ActivityDef | undefined => ACTIVITIES.find((a) => a.id === id || a.name === id);

export interface QueueEntry {
    id: string;
    name: string;
    role: GroupRole;
    level: number;
    itemLevel: number;
    activity: string;
    /** When they joined the queue (ms). */
    since: number;
}

/** Why a character cannot queue, or undefined if they can. */
export const ineligibleReason = (a: ActivityDef, level: number, itemLevel: number): string | undefined => {
    if (level < a.minLevel) {
        return `${a.name} needs level ${a.minLevel}.`;
    }
    if (itemLevel < a.minItemLevel) {
        return `${a.name} needs item level ${a.minItemLevel}.`;
    }
    return undefined;
};

export const roleCounts = (entries: readonly QueueEntry[], activity: string): Record<GroupRole, number> => {
    const out: Record<GroupRole, number> = { tank: 0, healer: 0, dps: 0 };
    for (const e of entries) {
        if (e.activity === activity) {
            out[e.role]++;
        }
    }
    return out;
};

/** Players a group still needs, by role (or "any" for open activities). */
export const missing = (a: ActivityDef, counts: Record<GroupRole, number>): Partial<Record<GroupRole | 'any', number>> => {
    if (!a.roles) {
        const total = counts.tank + counts.healer + counts.dps;
        return total >= a.size ? {} : { any: a.size - total };
    }
    const out: Partial<Record<GroupRole, number>> = {};
    for (const role of [ 'tank', 'healer', 'dps' ] as GroupRole[]) {
        const short = a.roles[role] - counts[role];
        if (short > 0) {
            out[role] = short;
        }
    }
    return out;
};

/** Minutes per missing player, by role: healers and tanks are scarcer. */
const WAIT_PER: Record<GroupRole | 'any', number> = { tank: 4, healer: 3, dps: 1, any: 1 };

/** A rough wait in minutes from who is still missing (0 when a group is ready). */
export const waitEstimate = (need: Partial<Record<GroupRole | 'any', number>>): number =>
    (Object.entries(need) as [GroupRole | 'any', number][]).reduce((sum, [ role, n ]) => sum + WAIT_PER[role] * n, 0);

/**
 * Picks a full group for an activity from the queue, longest waiting first. The group must
 * include `selfId`. Returns the members in queue order, or undefined if none can be made.
 */
export const matchGroup = (a: ActivityDef, entries: readonly QueueEntry[], selfId: string): QueueEntry[] | undefined => {
    const pool = entries.filter((e) => e.activity === a.id).slice().sort((x, y) => x.since - y.since || (x.id < y.id ? -1 : 1));
    if (!pool.some((e) => e.id === selfId)) {
        return undefined;
    }
    const picked: QueueEntry[] = [];
    const taken: Record<GroupRole, number> = { tank: 0, healer: 0, dps: 0 };
    const self = pool.find((e) => e.id === selfId)!;
    const fits = (e: QueueEntry) => a.roles ? taken[e.role] < a.roles[e.role] : picked.length < a.size;
    if (!fits(self)) {
        return undefined;
    }
    picked.push(self);
    taken[self.role]++;
    for (const e of pool) {
        if (picked.length >= a.size) {
            break;
        }
        if (e.id !== selfId && fits(e)) {
            picked.push(e);
            taken[e.role]++;
        }
    }
    return picked.length === a.size ? picked.sort((x, y) => x.since - y.since || (x.id < y.id ? -1 : 1)) : undefined;
};

/** The leader of a matched group: whoever queued first. */
export const groupLeader = (group: readonly QueueEntry[]): QueueEntry => group[0];

// ---------------------------------------------------------------------------------- ready check

export const READY_SECONDS = 30;

export type ReadyAnswer = 'ready' | 'declined';

export interface ReadyCheck {
    id: string;
    activity: string;
    leader: string;
    members: string[];
    answers: Partial<Record<string, ReadyAnswer>>;
    /** When it runs out (ms). */
    deadline: number;
}

export const startReadyCheck = (id: string, activity: string, leader: string, members: string[], now: number): ReadyCheck =>
    ({ id, activity, leader, members, answers: { [leader]: 'ready' }, deadline: now + READY_SECONDS * 1000 });

/** waiting, ready (everyone said yes) or failed (someone declined, or time ran out). */
export const readyStatus = (c: ReadyCheck, now: number): 'waiting' | 'ready' | 'failed' => {
    if (c.members.some((m) => c.answers[m] === 'declined')) {
        return 'failed';
    }
    if (c.members.every((m) => c.answers[m] === 'ready')) {
        return 'ready';
    }
    return now > c.deadline ? 'failed' : 'waiting';
};

// ---------------------------------------------------------------------------------- invitations

export const INVITE_SECONDS = 120;

export interface Invitation {
    from: string;
    name: string;
    at: number;
    /** From the leader of a ready check we passed: accepted automatically. */
    fromReadyCheck?: boolean;
}

/** Invitations still open, newest first. */
export const openInvitations = (inbox: readonly Invitation[], now: number): Invitation[] =>
    inbox.filter((i) => now - i.at <= INVITE_SECONDS * 1000).sort((a, b) => b.at - a.at);
