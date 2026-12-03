import { Direction } from '../Direction';

export type NpcBehavior = 'stationary' | 'wander' | 'guard' | 'patrol' | 'flee';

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
}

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
        if (distance <= detectionRadius) {
            return distance === 0 ? undefined : directionToward(npc, hero, mapWidth, mapHeight);
        }
        return npc.row === home.row && npc.col === home.col
            ? undefined
            : directionToward(npc, home, mapWidth, mapHeight);
    }
    if (behavior === 'flee' && distance <= detectionRadius) {
        return distance === 0 ? undefined : directionToward(npc, hero, mapWidth, mapHeight, true);
    }
    if (behavior === 'flee' && (npc.row !== home.row || npc.col !== home.col)) {
        return directionToward(npc, home, mapWidth, mapHeight);
    }
    return undefined;
};
