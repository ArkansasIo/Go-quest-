import { Direction } from '../Direction';

export type NpcBehavior = 'stationary' | 'wander' | 'guard' | 'patrol' | 'flee' | 'investigate';

export interface NpcPosition {
    row: number;
    col: number;
}

export interface NpcTacticInput {
    behavior: NpcBehavior;
    npc: NpcPosition;
    hero: NpcPosition;
    home: NpcPosition;
    detectionRadius: number;
    mapWidth: number;
    mapHeight: number;
    /**
     * Whether the hero is unwelcome here (hostile standing with the local faction, or war mode in
     * a hostile zone). Guards only chase unwelcome heroes; others they just watch. Unset means
     * unwelcome, the old behaviour.
     */
    hostile?: boolean;
    /** How far a guard follows from its post before giving up (default twice its detection). */
    leashRadius?: number;
    /** Where an investigating NPC last saw the hero. */
    lastSeen?: NpcPosition;
    /** The next waypoint of a patrol route. */
    patrolTarget?: NpcPosition;
}

/** A square patrol loop around a post: post, then east, south-east and south corners. */
export const patrolRoute = (home: NpcPosition, size = 3): NpcPosition[] => [
    home,
    { row: home.row, col: home.col + size },
    { row: home.row + size, col: home.col + size },
    { row: home.row + size, col: home.col },
];

/** The route index to head for next: moves on once the NPC stands on the current waypoint. */
export const nextPatrolIndex = (npc: NpcPosition, route: NpcPosition[], index: number): number => {
    const target = route[index % route.length];
    return target.row === npc.row && target.col === npc.col ? (index + 1) % route.length : index % route.length;
};

const same = (a: NpcPosition, b: NpcPosition): boolean => a.row === b.row && a.col === b.col;

/** Default behaviour of an NPC that has none set in its map, by sprite type. */
export const defaultBehaviorFor = (type: string, wanders: boolean): NpcBehavior => {
    if (/^SOLDIER|GATEKEEPER/.test(type)) {
        return wanders ? 'patrol' : 'stationary';
    }
    if (type === 'CHILD' && wanders) {
        return 'investigate';
    }
    return wanders ? 'wander' : 'stationary';
};

/** Manhattan distance on the wrapping tile map. */
export const wrappedDistance = (a: NpcPosition, b: NpcPosition, width: number, height: number): number => {
    const dx = Math.abs(a.col - b.col);
    const dy = Math.abs(a.row - b.row);
    return Math.min(dx, Math.max(0, width - dx)) + Math.min(dy, Math.max(0, height - dy));
};

/** Pick the dominant axis toward/away from a target; ties prefer horizontal movement. */
export const directionToward = (from: NpcPosition, to: NpcPosition, width: number, height: number, away = false): number => {
    const dx = to.col - from.col;
    const dy = to.row - from.row;
    const wrappedDx = Math.abs(dx) > width / 2 ? dx - Math.sign(dx) * width : dx;
    const wrappedDy = Math.abs(dy) > height / 2 ? dy - Math.sign(dy) * height : dy;
    const sign = away ? -1 : 1;

    if (Math.abs(wrappedDx) >= Math.abs(wrappedDy) && wrappedDx !== 0) {
        return wrappedDx * sign > 0 ? Direction.EAST : Direction.WEST;
    }
    if (wrappedDy !== 0) {
        return wrappedDy * sign > 0 ? Direction.SOUTH : Direction.NORTH;
    }
    return Direction.SOUTH;
};

/**
 * Returns a movement intent for a town/world NPC. Guards pursue only while the
 * hero is inside their detection radius and otherwise return to their post.
 * Fleeing NPCs retreat when approached and resume their homeward route later.
 */
export const chooseNpcDirection = (input: NpcTacticInput): number | undefined => {
    const { behavior, npc, hero, home, detectionRadius, mapWidth, mapHeight } = input;
    const distance = wrappedDistance(npc, hero, mapWidth, mapHeight);
    if (behavior === 'stationary') {
        return undefined;
    }
    if (behavior === 'guard') {
        const leash = input.leashRadius ?? detectionRadius * 2;
        const fromHome = wrappedDistance(npc, home, mapWidth, mapHeight);
        const chase = input.hostile !== false && distance <= detectionRadius && fromHome < leash;
        if (chase) {
            return distance <= 1 ? undefined : directionToward(npc, hero, mapWidth, mapHeight);
        }
        return same(npc, home) ? undefined : directionToward(npc, home, mapWidth, mapHeight);
    }
    if (behavior === 'patrol' && input.patrolTarget) {
        return same(npc, input.patrolTarget) ? undefined : directionToward(npc, input.patrolTarget, mapWidth, mapHeight);
    }
    if (behavior === 'investigate') {
        // walk up to where the hero was seen, look around, then go home
        if (input.lastSeen && wrappedDistance(npc, input.lastSeen, mapWidth, mapHeight) > 1) {
            return directionToward(npc, input.lastSeen, mapWidth, mapHeight);
        }
        if (!input.lastSeen && !same(npc, home)) {
            return directionToward(npc, home, mapWidth, mapHeight);
        }
        return undefined;
    }
    if (behavior === 'flee' && distance <= detectionRadius) {
        return distance === 0 ? undefined : directionToward(npc, hero, mapWidth, mapHeight, true);
    }
    if (behavior === 'flee' && (npc.row !== home.row || npc.col !== home.col)) {
        return directionToward(npc, home, mapWidth, mapHeight);
    }
    return undefined;
};
