import { describe, expect, it } from 'vitest';
import { Direction } from '../Direction';
import { chooseNpcDirection, defaultBehaviorFor, directionToward, nextPatrolIndex, patrolRoute, wrappedDistance } from './npcTactics';

describe('NPC world tactics', () => {
    it('calculates shortest wrapped Manhattan distance', () => {
        expect(wrappedDistance({ row: 3, col: 0 }, { row: 3, col: 9 }, 10, 10)).toBe(1);
        expect(wrappedDistance({ row: 0, col: 0 }, { row: 4, col: 4 }, 10, 10)).toBe(8);
    });

    it('chooses cardinal movement toward and away from a target', () => {
        expect(directionToward({ row: 2, col: 2 }, { row: 2, col: 5 }, 10, 10)).toBe(Direction.EAST);
        expect(directionToward({ row: 2, col: 2 }, { row: 2, col: 5 }, 10, 10, true)).toBe(Direction.WEST);
        expect(directionToward({ row: 5, col: 2 }, { row: 2, col: 2 }, 10, 10)).toBe(Direction.NORTH);
    });

    it('has guards pursue detected heroes and return to their post', () => {
        const home = { row: 5, col: 5 };
        expect(chooseNpcDirection({
            behavior: 'guard', npc: home, hero: { row: 5, col: 8 }, home,
            detectionRadius: 4, mapWidth: 20, mapHeight: 20,
        })).toBe(Direction.EAST);
        expect(chooseNpcDirection({
            behavior: 'guard', npc: { row: 5, col: 7 }, hero: { row: 15, col: 15 }, home,
            detectionRadius: 4, mapWidth: 20, mapHeight: 20,
        })).toBe(Direction.WEST);
        expect(chooseNpcDirection({
            behavior: 'guard', npc: home, hero: { row: 15, col: 15 }, home,
            detectionRadius: 4, mapWidth: 20, mapHeight: 20,
        })).toBeUndefined();
    });

    it('keeps stationary NPCs still and makes fleeing NPCs retreat when threatened', () => {
        const home = { row: 5, col: 5 };
        expect(chooseNpcDirection({ behavior: 'stationary', npc: home, hero: { row: 5, col: 6 }, home,
            detectionRadius: 4, mapWidth: 20, mapHeight: 20 })).toBeUndefined();
        expect(chooseNpcDirection({ behavior: 'flee', npc: home, hero: home, home,
            detectionRadius: 4, mapWidth: 20, mapHeight: 20 })).toBeUndefined();
    });

    it('makes fleeing NPCs retreat when threatened and return home afterward', () => {
        expect(chooseNpcDirection({
            behavior: 'flee', npc: { row: 5, col: 5 }, hero: { row: 5, col: 7 }, home: { row: 5, col: 5 },
            detectionRadius: 3, mapWidth: 20, mapHeight: 20,
        })).toBe(Direction.WEST);
        expect(chooseNpcDirection({
            behavior: 'flee', npc: { row: 5, col: 8 }, hero: { row: 15, col: 15 }, home: { row: 5, col: 5 },
            detectionRadius: 3, mapWidth: 20, mapHeight: 20,
        })).toBe(Direction.WEST);
    });
});

describe('NPC behaviour profiles', () => {
    const home = { row: 5, col: 5 };
    const base = { home, detectionRadius: 4, mapWidth: 20, mapHeight: 20 };

    it('has guards only watch a welcome hero, and give up past their leash', () => {
        expect(chooseNpcDirection({ ...base, behavior: 'guard', npc: home, hero: { row: 5, col: 8 }, hostile: false })).toBeUndefined();
        expect(chooseNpcDirection({ ...base, behavior: 'guard', npc: { row: 5, col: 7 }, hero: { row: 5, col: 9 }, hostile: false })).toBe(Direction.WEST);
        expect(chooseNpcDirection({ ...base, behavior: 'guard', npc: home, hero: { row: 5, col: 8 }, hostile: true })).toBe(Direction.EAST);
        expect(chooseNpcDirection({ ...base, behavior: 'guard', npc: { row: 5, col: 13 }, hero: { row: 5, col: 15 }, hostile: true, leashRadius: 8 }))
            .toBe(Direction.WEST);
    });

    it('stops a guard next to the hero rather than on top of them', () => {
        expect(chooseNpcDirection({ ...base, behavior: 'guard', npc: { row: 5, col: 7 }, hero: { row: 5, col: 8 } })).toBeUndefined();
    });

    it('walks a patrol route around the post', () => {
        const route = patrolRoute(home, 3);
        expect(route).toEqual([ home, { row: 5, col: 8 }, { row: 8, col: 8 }, { row: 8, col: 5 } ]);
        expect(nextPatrolIndex({ row: 5, col: 8 }, route, 1)).toBe(2);
        expect(nextPatrolIndex({ row: 5, col: 6 }, route, 1)).toBe(1);
        expect(nextPatrolIndex(home, route, 0)).toBe(1);
        expect(chooseNpcDirection({ ...base, behavior: 'patrol', npc: home, hero: { row: 19, col: 19 }, patrolTarget: route[1] })).toBe(Direction.EAST);
    });

    it('investigates where the hero was seen, then goes home', () => {
        expect(chooseNpcDirection({ ...base, behavior: 'investigate', npc: home, hero: home, lastSeen: { row: 9, col: 5 } })).toBe(Direction.SOUTH);
        expect(chooseNpcDirection({ ...base, behavior: 'investigate', npc: { row: 8, col: 5 }, hero: home, lastSeen: { row: 9, col: 5 } })).toBeUndefined();
        expect(chooseNpcDirection({ ...base, behavior: 'investigate', npc: { row: 8, col: 5 }, hero: home })).toBe(Direction.NORTH);
    });

    it('picks defaults by sprite type', () => {
        expect(defaultBehaviorFor('SOLDIER_RED', true)).toBe('patrol');
        expect(defaultBehaviorFor('SOLDIER_GRAY', false)).toBe('stationary');
        expect(defaultBehaviorFor('CHILD', true)).toBe('investigate');
        expect(defaultBehaviorFor('MERCHANT_GREEN', true)).toBe('wander');
        expect(defaultBehaviorFor('KING', false)).toBe('stationary');
    });
});
