import { describe, expect, it } from 'vitest';
import { BATTLE_MODES, EMBER_BURST, GAUGE_MILLIS, STANCE_MODS, createCombatSettings, normalizeBattleMode, foeDebuff, furyGain, gaugeGain, gaugeSpeed } from './combat';
import { EFFECTS } from './effects';

describe('combat systems', () => {
    it('defaults to action combat and migrates every legacy mode, balanced', () => {
        expect(createCombatSettings()).toEqual({ mode: 'action', speed: 2, auto: false, stance: 'balanced' });
        expect(createCombatSettings().mode).toBe('action');
        expect(BATTLE_MODES).toEqual([ 'action' ]);
        expect(normalizeBattleMode('turn')).toBe('action');
        expect(normalizeBattleMode('realtime')).toBe('action');
        expect(normalizeBattleMode('action')).toBe('action');
        expect(STANCE_MODS.aggressive.dmg).toBeGreaterThan(0);
        expect(STANCE_MODS.defensive.resist).toBeGreaterThan(0);
    });

    it('fills real-time gauges faster for quicker combatants and faster settings', () => {
        expect(gaugeGain(GAUGE_MILLIS[2], 2, 1)).toBeCloseTo(100);
        expect(gaugeGain(1000, 3, 1)).toBeGreaterThan(gaugeGain(1000, 1, 1));
        expect(gaugeSpeed(100, 50)).toBeGreaterThan(gaugeSpeed(50, 100));
        expect(gaugeSpeed(100, 100, 50)).toBeGreaterThan(gaugeSpeed(100, 100));
        expect(gaugeSpeed(1000, 1)).toBe(2);
    });

    it('builds fury from damage and offers a strong burst', () => {
        expect(furyGain(50, 100, 0, 100)).toBe(30);
        expect(furyGain(0, 100, 50, 100)).toBe(45);
        expect(EMBER_BURST.effect.strike).toBe(3);
    });

    it('matches monsters to debuffs that exist', () => {
        expect(foeDebuff('Salamander')).toBe('burning');
        expect(foeDebuff('SnowWraith')).toBe('frostbite');
        expect(foeDebuff('Slime')).toBe('venom');
        expect(foeDebuff('Knight')).toBeUndefined();
        [ 'burning', 'venom', 'frostbite', 'bleeding', 'weakened', 'shocked' ].forEach((id) => {
            expect(EFFECTS[id]).toBeDefined();
        });
    });
});
