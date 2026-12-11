/**
 * Combat mode and shared battle modifiers.
 *
 * Turn-based command combat is the default encounter system. Legacy realtime and action
 * values remain readable for old saves, but normalize to turn-based combat.
 */
import { StatMods } from './stats';
import { JobAbility } from './jobs';

export type BattleMode = 'turn' | 'realtime' | 'action';
export const BATTLE_MODES: BattleMode[] = [ 'turn' ];
export const BATTLE_MODE_LABEL: Record<BattleMode, string> = {
    turn: 'TURN-BASED', realtime: 'TURN-BASED', action: 'TURN-BASED',
};
export const BATTLE_MODE_TEXT: Record<BattleMode, string> = {
    turn: 'Choose a command, resolve the action, then respond to the enemy turn.',
    realtime: 'Legacy real-time save upgraded to turn-based combat.',
    action: 'Legacy action-combat save upgraded to turn-based combat.',
};
export const nextBattleMode = (mode: BattleMode): BattleMode => { void mode; return 'turn'; };
export type Stance = 'balanced' | 'aggressive' | 'defensive';

export interface CombatSettings {
    mode: BattleMode;
    /** Retained for compatibility with existing saves and settings screens. */
    speed: number;
    auto: boolean;
    stance: Stance;
}
export const createCombatSettings = (): CombatSettings => ({ mode: 'turn', speed: 2, auto: false, stance: 'balanced' });
export const normalizeBattleMode = (mode: BattleMode | undefined): 'turn' => { void mode; return 'turn'; };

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

/** Legacy gauge helpers remain exported for save and plugin compatibility. */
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
