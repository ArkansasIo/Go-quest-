/**
 * The living world (docs/WORLD_SYSTEMS.md): scheduled regional world events and the daily
 * WANTED board.
 *
 * World events run on the in-game clock. Each in-game day has six 4-hour windows; most windows
 * bring an event to one region: an invasion, a rift storm, a caravan to protect, a treasure
 * rush or a blood moon. Every event has a shared goal (monsters slain or materials gathered in
 * that region). Reaching it pays everyone who took part; the more thou gavest, the more thou
 * gettest.
 *
 * The WANTED board lists three named elites each day, each prowling one region. Fights in that
 * region sometimes turn up the target; defeating it pays the bounty.
 *
 * Pure and seeded from the day, so the schedule is the same for every save on a given day.
 */
import { REGIONS } from '../systems/world';
import { hashString, pick, seededRng } from '../systems/rng';
import type { HuntState } from './worldHunts';

export const MINUTES_PER_WINDOW = 240;
export const WINDOWS_PER_DAY = 6;

export type EventObjective = 'kills' | 'gather';

export interface WorldEventDef {
    id: string;
    name: string;
    blurb: string;
    objective: EventObjective;
    goal: number;
    /** Monster strength in the region while the event runs. */
    scale: number;
    /** Encounter rate multiplier in the region (higher = more fights). */
    encounters: number;
    /** Reward multiplier on the payout. */
    reward: number;
    /** Only at night (hours 20-5). */
    nightOnly?: boolean;
}

export const WORLD_EVENTS: WorldEventDef[] = [
    { id: 'invasion', name: 'INVASION', blurb: 'Monsters pour out of the wilds.', objective: 'kills', goal: 15, scale: 1.3, encounters: 2, reward: 1.2 },
    { id: 'riftstorm', name: 'RIFT STORM', blurb: 'Rifts flicker open; foes are tougher and richer.', objective: 'kills', goal: 10, scale: 1.5, encounters: 1.5, reward: 1.5 },
    { id: 'caravan', name: 'CARAVAN', blurb: 'A merchant caravan needs the road cleared.', objective: 'kills', goal: 8, scale: 1, encounters: 1.5, reward: 1 },
    { id: 'treasure', name: 'TREASURE RUSH', blurb: 'Rich veins and herbs everywhere: gather!', objective: 'gather', goal: 6, scale: 1, encounters: 0.7, reward: 1 },
    { id: 'bloodmoon', name: 'BLOOD MOON', blurb: 'Under a red moon the dead walk.', objective: 'kills', goal: 12, scale: 1.6, encounters: 2, reward: 1.8, nightOnly: true },
];

export interface ActiveEvent {
    /** Unique per window: day:window. */
    key: string;
    def: WorldEventDef;
    region: string;
    /** In-game minute the event starts and ends. */
    start: number;
    end: number;
}

const windowStart = (day: number, w: number) => day * 1440 + w * MINUTES_PER_WINDOW;

/** The event (if any) for a window of a day. Two windows in three have one. */
export const eventForWindow = (day: number, w: number): ActiveEvent | undefined => {
    const rng = seededRng(hashString(`worldevent:${day}:${w}`));
    if (rng() < 1 / 3) {
        return undefined;
    }
    const night = w === 0 || w === 5; // 00-04 and 20-24
    const pool = WORLD_EVENTS.filter((e) => !e.nightOnly || night);
    const def = pick(rng, pool);
    const region = pick(rng, REGIONS).id;
    const start = windowStart(day, w);
    return { key: `${day}:${w}`, def, region, start, end: start + MINUTES_PER_WINDOW };
};

/** The event running at an in-game minute, if any. */
export const currentEvent = (clock: number): ActiveEvent | undefined => {
    const day = Math.floor(clock / 1440);
    const w = Math.floor((clock - day * 1440) / MINUTES_PER_WINDOW);
    return eventForWindow(day, Math.min(WINDOWS_PER_DAY - 1, Math.max(0, w)));
};

/** The next few events from now, for the schedule menu. */
export const upcomingEvents = (clock: number, count = 4): ActiveEvent[] => {
    const out: ActiveEvent[] = [];
    let day = Math.floor(clock / 1440);
    let w = Math.floor((clock - day * 1440) / MINUTES_PER_WINDOW) + 1;
    for (let guard = 0; out.length < count && guard < 40; guard++) {
        if (w >= WINDOWS_PER_DAY) {
            w = 0;
            day++;
        }
        const e = eventForWindow(day, w);
        if (e) {
            out.push(e);
        }
        w++;
    }
    return out;
};

export interface EventProgress {
    key: string;
    /** Shared progress (the hero plus the simulated townsfolk). */
    progress: number;
    /** The hero's own contribution. */
    mine: number;
    done: boolean;
    paid: boolean;
}

export interface WorldState {
    event?: EventProgress;
    /** Event keys whose start has been announced. */
    announced?: string;
    bounties?: { day: number; list: Bounty[] };
    /** World bosses, the weekly target and rare elites (aelmoor/worldHunts.ts). */
    hunts?: HuntState;
    eventsCompleted: number;
    bountiesClaimed: number;
}

export const createWorldState = (): WorldState => ({ eventsCompleted: 0, bountiesClaimed: 0 });

/** Progress for the running event (resets when a new event begins). */
export const progressFor = (state: WorldState, event: ActiveEvent): EventProgress => {
    if (state.event?.key !== event.key) {
        state.event = { key: event.key, progress: 0, mine: 0, done: false, paid: false };
    }
    return state.event;
};

/**
 * The hero's deed counts toward the event; the world pitches in too (other adventurers).
 * Returns whether this deed completed the event.
 */
export const contribute = (state: WorldState, event: ActiveEvent, amount: number, worldHelp: number): boolean => {
    const p = progressFor(state, event);
    if (p.done) {
        return false;
    }
    p.mine += amount;
    p.progress = Math.min(event.def.goal, p.progress + amount + worldHelp);
    if (p.progress >= event.def.goal) {
        p.done = true;
        return true;
    }
    return false;
};

/** Payout tier by share of the goal the hero did: GOLD 50%+, SILVER 25%+, BRONZE otherwise. */
export const contributionTier = (mine: number, goal: number): 'GOLD' | 'SILVER' | 'BRONZE' =>
    mine >= goal * 0.5 ? 'GOLD' : mine >= goal * 0.25 ? 'SILVER' : 'BRONZE';

export const eventPayout = (event: ActiveEvent, mine: number, heroLevel: number): { gold: number; xp: number; valor: number; tier: string } => {
    const tier = contributionTier(mine, event.def.goal);
    const t = tier === 'GOLD' ? 1.5 : tier === 'SILVER' ? 1 : 0.6;
    const base = 60 + heroLevel * 25;
    return {
        gold: Math.round(base * t * event.def.reward),
        xp: Math.round(base * 1.4 * t * event.def.reward),
        valor: Math.round(10 * t * event.def.reward),
        tier,
    };
};

// ------------------------------------------------------------------------------ WANTED board

export interface Bounty {
    id: string;
    name: string;
    title: string;
    region: string;
    /** Base monster (art and stats) the target is built on. */
    enemy: string;
    scale: number;
    gold: number;
    xp: number;
    found: boolean;
    claimed: boolean;
}

const BOUNTY_NAMES = [ 'GRIMFANG', 'MAWRUK', 'SKARVA', 'OLD TOOTH', 'VEX', 'THRASK', 'MORDA', 'KELGRIM', 'SABLEHIDE', 'IRONJAW', 'NIGHTCREEP',
    'BRAMBLEMAW', 'CINDERCLAW', 'FROSTGUT', 'GLOOMWING', 'RATTLEBONE' ];
const BOUNTY_TITLES = [ 'THE RAVAGER', 'THE CRUEL', 'THE UNSEEN', 'WIDOWMAKER', 'THE HUNGRY', 'THE OLD', 'OF THE MIRE', 'THE BUTCHER' ];

/**
 * Today's three bounties: named elites near the hero's level.
 * @param enemies candidate base monsters, weakest first.
 */
export const dailyBounties = (day: number, heroLevel: number, enemies: string[]): Bounty[] => {
    const rng = seededRng(hashString(`wanted:${day}`));
    const names = [ ...BOUNTY_NAMES ];
    const reachable = REGIONS.filter((r) => r.levels[0] <= Math.max(3, heroLevel + 3));
    const out: Bounty[] = [];
    for (let i = 0; i < 3; i++) {
        const name = names.splice(Math.floor(rng() * names.length), 1)[0];
        const region = pick(rng, reachable.length ? reachable : REGIONS);
        const idx = Math.min(enemies.length - 1, Math.max(0, Math.floor(region.levels[1] / 30 * (enemies.length - 1)) + Math.floor(rng() * 3) - 1));
        out.push({
            id: `w${day}_${i}`,
            name,
            title: pick(rng, BOUNTY_TITLES),
            region: region.id,
            enemy: enemies[idx] ?? enemies[0],
            scale: 1.8 + i * 0.3,
            gold: Math.round((120 + heroLevel * 30) * (1 + i * 0.4)),
            xp: Math.round((200 + heroLevel * 45) * (1 + i * 0.4)),
            found: false,
            claimed: false,
        });
    }
    return out;
};

/** Chance a fight in the bounty's region turns up the target. */
export const BOUNTY_FIND_CHANCE = 0.1;

export const bountyFlag = (b: Bounty): string => `wanted:${b.id}`;
