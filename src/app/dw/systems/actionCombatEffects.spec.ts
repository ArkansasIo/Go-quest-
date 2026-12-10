import { describe, expect, it } from 'vitest';
import { applyCombatStatus, containsPoint, createAreaEffect, stepAreaEffect, stepCombatStatuses, CombatTarget } from './actionCombatEffects';

const target = (over: Partial<CombatTarget> = {}): CombatTarget => ({
    id: 'foe-1', side: 'enemy', x: 2, y: 0, hp: 100, statuses: [], ...over,
});

describe('action combat area effects', () => {
    it('supports circle, ring, line and directional cone hit geometry', () => {
        expect(containsPoint({ kind: 'circle', x: 0, y: 0, radius: 2 }, 1, 1)).toBe(true);
        expect(containsPoint({ kind: 'ring', x: 0, y: 0, innerRadius: 1, outerRadius: 3 }, 0.5, 0)).toBe(false);
        expect(containsPoint({ kind: 'line', x: 0, y: 0, endX: 4, endY: 0, width: 1 }, 2, 0.4)).toBe(true);
        expect(containsPoint({ kind: 'cone', x: 0, y: 0, directionX: 1, directionY: 0, range: 3, halfAngleRadians: Math.PI / 4 }, 2, 0)).toBe(true);
        expect(containsPoint({ kind: 'cone', x: 0, y: 0, directionX: 1, directionY: 0, range: 3, halfAngleRadians: Math.PI / 4 }, -2, 0)).toBe(false);
    });

    it('hits multiple enemies in an AoE on timed ticks and can hit allies when configured', () => {
        const effect = createAreaEffect({ id: 'meteor', owner: 'hero', shape: { kind: 'circle', x: 0, y: 0, radius: 3 }, affects: [ 'enemy', 'ally' ], damage: 40, damageType: 'fire', duration: 1, tickInterval: 0.25 });
        const targets = [ target({ id: 'a', x: 1, y: 0 }), target({ id: 'b', x: 2, y: 0 }), target({ id: 'party', side: 'ally', x: 0, y: 1 }) ];
        expect(stepAreaEffect(effect, 0.25, targets)).toHaveLength(3);
        expect(stepAreaEffect(effect, 0.25, targets)).toHaveLength(3);
    });

    it('prevents friendly fire by default and supports one-shot burst effects', () => {
        const effect = createAreaEffect({ id: 'nova', owner: 'hero', shape: { kind: 'circle', x: 0, y: 0, radius: 3 }, damage: 20, damageType: 'arcane', duration: 0.3, hitOnce: true });
        expect(stepAreaEffect(effect, 0.25, [ target() ])).toHaveLength(1);
        expect(stepAreaEffect(effect, 0.25, [ target() ])).toHaveLength(0);
    });

    it('applies burning and refreshes the same status instead of duplicating it', () => {
        const foe = target();
        applyCombatStatus(foe, { id: 'burn', duration: 4, damagePerSecond: 5 });
        applyCombatStatus(foe, { id: 'burn', duration: 2, damagePerSecond: 8 });
        expect(foe.statuses).toHaveLength(1);
        expect(foe.statuses[0].duration).toBe(4);
        expect(stepCombatStatuses(foe, 1)).toBe(8);
    });

    it('absorbs shield damage before producing the hit packet', () => {
        const foe = target({ statuses: [ { id: 'shield', duration: 5, absorb: 12 } ] });
        const effect = createAreaEffect({ id: 'blast', owner: 'hero', shape: { kind: 'circle', x: 0, y: 0, radius: 3 }, damage: 20, damageType: 'lightning', duration: 1, hitOnce: true });
        expect(stepAreaEffect(effect, 0.25, [ foe ])[0].damage).toBe(8);
    });
});
