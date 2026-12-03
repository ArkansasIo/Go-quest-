import { describe, expect, it } from 'vitest';
import { Direction } from '../Direction';
import { chooseNpcDirection, directionToward, wrappedDistance } from './npcTactics';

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
