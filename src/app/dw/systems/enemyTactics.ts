/**
 * Deterministic tactical selection for elite and boss enemy profiles.
 *
 * This module selects intent only. EnemyAI resolves the selected intent into the
 * existing battle result type, so damage, saves, effects and animations remain
 * handled by the established battle runtime.
 */
export type EnemyTactic = 'physical' | 'hurt' | 'hurtmore' | 'fire' | 'sleep' | 'stopspell' | 'heal' | 'healmore';
export type EnemyTacticProfile = 'riftWarden' | 'voidLich' | 'stormDrake' | 'frostStalker' | 'plagueCaller';

export interface EnemyTacticState {
    /** Current HP divided by max HP, clamped to 0..1. */
    hpRatio: number;
    heroAsleep: boolean;
    heroStopped: boolean;
}

/** Choose one action from a normalized 0..1 roll. Boundaries are intentionally stable for tests. */
export const chooseEnemyTactic = (
    profile: EnemyTacticProfile,
    state: EnemyTacticState,
    roll: number,
): EnemyTactic => {
    const r = Math.max(0, Math.min(0.999999, Number.isFinite(roll) ? roll : 0));
    const hp = Math.max(0, Math.min(1, Number.isFinite(state.hpRatio) ? state.hpRatio : 1));

    switch (profile) {
        case 'riftWarden':
            if (hp <= 0.3 && r < 0.45) {
                return 'healmore';
            }
            if (!state.heroStopped && r < 0.58) {
                return 'stopspell';
            }
            return 'physical';
        case 'voidLich':
            if (hp <= 0.25 && r < 0.35) {
                return 'healmore';
            }
            if (!state.heroStopped && r < 0.55) {
                return 'stopspell';
            }
            return r < 0.82 ? 'hurtmore' : 'physical';
        case 'stormDrake':
            return r < 0.4 ? 'fire' : 'physical';
        case 'frostStalker':
            if (!state.heroAsleep && r < 0.25) {
                return 'sleep';
            }
            return r < 0.7 ? 'hurt' : 'physical';
        case 'plagueCaller':
            if (hp <= 0.2 && r < 0.3) {
                return 'heal';
            }
            if (!state.heroStopped && r < 0.48) {
                return 'stopspell';
            }
            return r < 0.78 ? 'hurt' : 'physical';
    }
};
