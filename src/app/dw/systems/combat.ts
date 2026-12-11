/**
 * Combat mode and shared battle modifiers.
 *
 * All encounters use continuous top-down action combat. The legacy turn and active-time
 * values remain in the save schema only; normalization upgrades them to ACTION so older
 * campaigns keep their characters, equipment, progression and rewards.
 */
import { StatMods } from './stats';
import { JobAbility } from './jobs';

export type BattleMode = 'turn' | 'realtime' | 'action';
export const BATTLE_MODES: BattleMode[] = [ 'action' ];
export const BATTLE_MODE_LABEL: Record<BattleMode, string> = {
    turn: 'TOP-DOWN ACTION', realtime: 'TOP-DOWN ACTION', action: 'TOP-DOWN ACTION',
};
export const BATTLE_MODE_TEXT: Record<BattleMode, string> = {
    turn: 'Legacy turn-based save upgraded to top-down action combat.',
    realtime: 'Legacy gauge save upgraded to top-down action combat.',
    action: 'Move freely, aim attacks, dodge, guard and use combat arts in real time.',
};
export const nextBattleMode = (mode: BattleMode): BattleMode => { void mode; return 'action'; };
export type Stance = 'balanced' | 'aggressive' | 'defensive';

export interface CombatSettings {
    mode: BattleMode;
    /** Retained for compatibility with existing saves and settings screens. */
    speed: number;
    auto: boolean;
    stance: Stance;
}
export const createCombatSettings = (): CombatSettings => ({ mode: 'action', speed: 2, auto: false, stance: 'balanced' });
export const normalizeBattleMode = (mode: BattleMode | undefined): 'action' => { void mode; return 'action'; };

export const STANCE_MODS: Record<Stance, StatMods> = {
    balanced: {},
    aggressive: { dmg: 15, resist: -15 },
    defensive: { dmg: -15, resist: 20 },
};
export const STANCE_TEXT: Record<Stance, string> = {
    balanced: 'No bonus or penalty.',
    aggressive: '+15% damage dealt, 15% less resistance.',
    defensive: '-15% damage dealt, +20% resistance.',
};

/** Retained for old save compatibility; action combat uses per-action cooldowns. */
export const GAUGE_MILLIS = [ 0, 4000, 2600, 1600 ];
export const gaugeSpeed = (agility: number, otherAgility: number, hastePct = 0): number => {
    const ratio = (agility + 10) / (otherAgility + 10);
    return Math.max(0.5, Math.min(2, Math.sqrt(ratio) * (1 + hastePct / 200)));
};
export const gaugeGain = (delta: number, speedSetting: number, speedFactor: number): number =>
    delta / (GAUGE_MILLIS[Math.max(1, Math.min(3, speedSetting))] ?? 2600) * 100 * speedFactor;

export const furyGain = (dealt: number, enemyMaxHp: number, taken: number, heroMaxHp: number): number =>
    Math.round(dealt / Math.max(1, enemyMaxHp) * 60 + taken / Math.max(1, heroMaxHp) * 90);
export const FURY_MAX = 100;
export const EMBER_BURST: JobAbility = {
    name: 'EMBER BURST',
    level: 1,
    effect: { strike: 3, enemyEffect: { id: 'vulnerable', turns: 2 }, selfEffect: { id: 'might', turns: 2 } },
};

const FOE_DEBUFFS: [RegExp, string][] = [
    [ /fire|flame|ember|magma|salamander|red ?dragon|pyr|cinder|ash|forge/i, 'burning' ],
    [ /scorp|sting|venom|serpent|ooze|slime|bog|spider/i, 'venom' ],
    [ /frost|ice|snow|rime|winter|glacier/i, 'frostbite' ],
    [ /wolf|hound|raptor|fang|claw|werewolf|beast|troll/i, 'bleeding' ],
    [ /wraith|ghost|specter|shade|lich|\\bnight|gloom|dusk|wight|skeleton/i, 'weakened' ],
    [ /storm|wisp|lightning|thunder/i, 'shocked' ],
];
export const foeDebuff = (enemyName: string): string | undefined => FOE_DEBUFFS.find(([ re ]) => re.test(enemyName))?.[1];
export const FOE_DEBUFF_CHANCE = 0.2;
