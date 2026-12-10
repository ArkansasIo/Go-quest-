import { describe, expect, it } from 'vitest';
import { EffectSet } from './effects';
import { seededRng } from './rng';

describe('real-time status effects', () => {
    it('accumulates frame time before ticking duration and damage-over-time', () => {
        const effects = new EffectSet();
        effects.apply('burning', 2);
        expect(effects.tickRealtime(100, seededRng(1), 1).damage).toBe(0);
        expect(effects.list()[0]?.turns).toBe(2);
        const tick = effects.tickRealtime(100, seededRng(1), 0.5);
        expect(tick.damage).toBeGreaterThan(0);
        expect(effects.list()[0]?.turns).toBe(1);
    });
    it('returns expired effects after their real-time duration elapses', () => {
        const effects = new EffectSet();
        effects.apply('might', 1);
        expect(effects.tickRealtime(100, seededRng(2), 1.49).expired).toEqual([]);
        expect(effects.tickRealtime(100, seededRng(2), 0.01).expired).toEqual([ 'might' ]);
        expect(effects.has('might')).toBe(false);
    });
});
