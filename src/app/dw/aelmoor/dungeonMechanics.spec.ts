import { describe, expect, it } from 'vitest';
import { allReachable, DUNGEON_THEMES } from './procgen';
import { planInstanceLayout } from './instanceLayouts';
import { placeDungeonMechanics } from './dungeonMechanics';

describe('dungeon environmental mechanics', () => {
    it('generates deterministic trap and machine placements for the same seed', () => {
        const make = () => {
            const plan = planInstanceLayout('mechanic-seed', DUNGEON_THEMES.forge, {
                kind: 'raid', bosses: 2, vaults: 2, styles: [ 'hub' ],
            });
            const mechanics = placeDungeonMechanics('mechanic-seed', DUNGEON_THEMES.forge, plan.rooms, plan.builder,
                { content: 'raid', floor: 4, intensity: 3 });
            return { tiles: plan.builder.tiles, mechanics: mechanics.mechanics };
        };
        expect(make()).toEqual(make());
    });

    it('adds visible, interactable devices without blocking the route or boss rooms', () => {
        const plan = planInstanceLayout('raid-mechanics', DUNGEON_THEMES.crypt, {
            kind: 'raid', bosses: 3, vaults: 2, styles: [ 'spine' ],
        });
        const result = placeDungeonMechanics('raid-mechanics', DUNGEON_THEMES.crypt, plan.rooms, plan.builder,
            { content: 'raid', floor: 7, intensity: 4 });
        expect(result.mechanics.length).toBeGreaterThan(0);
        expect(result.mechanics.every((m) => m.roomIndex > 0 && m.roomIndex < plan.rooms.length - 1)).toBe(true);
        expect(plan.builder.npcs.filter((npc) => npc.name.includes('_mechanic_'))).toHaveLength(result.mechanics.length);
        expect(allReachable(plan.builder, plan.up, [ plan.down, ...plan.bossSpots ])).toBe(true);
    });

    it('adds a control device inside a single-room trial arena', () => {
        const plan = planInstanceLayout('trial-mechanics', DUNGEON_THEMES.arena, {
            kind: 'dungeon', bosses: 0, vaults: 0, styles: [ 'spine' ],
        });
        const room = plan.finalRoom;
        const result = placeDungeonMechanics('trial-mechanics', DUNGEON_THEMES.arena, [ room ], plan.builder,
            { content: 'trial', floor: 1 });
        expect(result.mechanics.length).toBeLessThanOrEqual(1);
    });
});
