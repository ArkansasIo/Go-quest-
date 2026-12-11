/* eslint-disable @typescript-eslint/no-confusing-void-expression */
import { describe, expect, it } from 'vitest';
import { BATTLE_MODES, EMBER_BURST, STANCE_MODS, createCombatSettings, normalizeBattleMode, foeDebuff, furyGain } from './combat';
import { EFFECTS } from './effects';

describe('combat systems', () => {
    it('defaults to top-down action combat and upgrades every legacy mode', () => {
        expect(createCombatSettings()).toEqual({ mode: 'action', speed: 2, auto: false, stance: 'balanced' });
        expect(BATTLE_MODES).toEqual([ 'action' ]);
        expect(normalizeBattleMode('action')).toBe('action');
        expect(normalizeBattleMode('realtime')).toBe('action');
        expect(normalizeBattleMode('turn')).toBe('action');
        expect(STANCE_MODS.aggressive.dmg).toBeGreaterThan(0);
        expect(STANCE_MODS.defensive.resist).toBeGreaterThan(0);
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
        [ 'burning', 'venom', 'frostbite', 'bleeding', 'weakened', 'shocked' ].forEach((id) => expect(EFFECTS[id]).toBeDefined());
    });
});
