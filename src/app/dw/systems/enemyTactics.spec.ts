import { describe, expect, it } from 'vitest';
import { chooseEnemyTactic } from './enemyTactics';

const ready = { hpRatio: 1, heroAsleep: false, heroStopped: false };

describe('elite and boss enemy tactics', () => {
    it('makes a damaged rift warden heal or silence before falling back to melee', () => {
        expect(chooseEnemyTactic('riftWarden', { ...ready, hpRatio: 0.2 }, 0.1)).toBe('healmore');
        expect(chooseEnemyTactic('riftWarden', ready, 0.2)).toBe('stopspell');
        expect(chooseEnemyTactic('riftWarden', { ...ready, heroStopped: true }, 0.9)).toBe('physical');
    });

    it('gives the void lich a low-health recovery and ranged spell rotation', () => {
        expect(chooseEnemyTactic('voidLich', { ...ready, hpRatio: 0.1 }, 0.2)).toBe('healmore');
        expect(chooseEnemyTactic('voidLich', ready, 0.7)).toBe('hurtmore');
        expect(chooseEnemyTactic('voidLich', ready, 0.95)).toBe('physical');
    });

    it('uses fire breath for the storm drake', () => {
        expect(chooseEnemyTactic('stormDrake', ready, 0.1)).toBe('fire');
        expect(chooseEnemyTactic('stormDrake', ready, 0.8)).toBe('physical');
    });

    it('does not waste sleep on an already sleeping target', () => {
        expect(chooseEnemyTactic('frostStalker', ready, 0.1)).toBe('sleep');
        expect(chooseEnemyTactic('frostStalker', { ...ready, heroAsleep: true }, 0.1)).toBe('hurt');
    });

    it('uses healing and silence conditions for the plague caller', () => {
        expect(chooseEnemyTactic('plagueCaller', { ...ready, hpRatio: 0.1 }, 0.2)).toBe('heal');
        expect(chooseEnemyTactic('plagueCaller', ready, 0.4)).toBe('stopspell');
        expect(chooseEnemyTactic('plagueCaller', ready, 0.6)).toBe('hurt');
    });

    it('clamps invalid rolls and hp ratios to safe deterministic values', () => {
        expect(chooseEnemyTactic('stormDrake', { ...ready, hpRatio: Number.NaN }, Number.NaN)).toBe('fire');
        expect(chooseEnemyTactic('stormDrake', ready, 1)).toBe('physical');
    });
});
