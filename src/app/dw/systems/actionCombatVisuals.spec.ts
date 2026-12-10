import { describe, expect, it } from 'vitest';
import { drawHostileTelegraph, drawImpactBurst, drawWeaponTrail } from './actionCombatVisuals';

const context = () => {
    const calls: string[] = [];
    const ctx = new Proxy({
        save: () => calls.push('save'), restore: () => calls.push('restore'),
        translate: () => {}, rotate: () => {}, beginPath: () => {}, arc: () => {},
        stroke: () => calls.push('stroke'), fill: () => calls.push('fill'), fillRect: () => {},
    } as unknown as CanvasRenderingContext2D, {
        set(target, key, value) {
            calls.push(String(key));
            return Reflect.set(target, key, value);
        },
    });
    return { ctx, calls };
};

describe('action combat visual helpers', () => {
    it('draws a directional weapon trail and restores canvas state', () => {
        const { ctx, calls } = context();
        drawWeaponTrail(ctx, 10, 12, 16, 1, 0, 0.4, true);
        expect(calls).toContain('stroke');
        expect(calls[0]).toBe('save');
        expect(calls[calls.length - 1]).toBe('restore');
    });
    it('draws elemental impact bursts and hostile ground telegraphs', () => {
        const { ctx, calls } = context();
        drawImpactBurst(ctx, 10, 10, 20, 'lightning', 0.3);
        drawHostileTelegraph(ctx, 10, 10, 30, 0.7);
        expect(calls.filter((x) => x === 'stroke').length).toBeGreaterThanOrEqual(2);
        expect(calls.filter((x) => x === 'restore')).toHaveLength(2);
    });
});
