/**
 * Turn-based combat settings.
 *
 * All encounters use the classic command-and-response battle flow. Legacy real-time
 * gauge and action-combat saves are migrated to TURN so existing characters keep
 * their progress without retaining an obsolete combat mode.
 */
import { StatMods } from './stats';
import { JobAbility } from './jobs';

export type BattleMode = 'turn' | 'realtime' | 'action';
export const BATTLE_MODES: BattleMode[] = [ 'turn' ];
export const BATTLE_MODE_LABEL: Record<BattleMode, string> = { turn: 'TURN-BASED', realtime: 'TURN-BASED', action: 'TURN-BASED' };
export const BATTLE_MODE_TEXT: Record<BattleMode, string> = {
    turn: 'Choose ATTACK, SKILL, SPELL, ITEM or DEFEND. The foe responds after thy turn.',
    realtime: 'Legacy real-time setting migrated to turn-based combat.',
    action: 'Legacy action-combat setting migrated to turn-based combat.',
};
export const nextBattleMode = (mode: BattleMode): BattleMode => BATTLE_MODES[(BATTLE_MODES.indexOf(mode) + 1) % BATTLE_MODES.length] ?? 'turn';
export type Stance = 'balanced' | 'aggressive' | 'defensive';

export interface CombatSettings {
    mode: BattleMode;
    /** Retained for save compatibility; turn-based combat does not use a gauge speed. */
    speed: number;
    auto: boolean;
    stance: Stance;
}
export const createCombatSettings = (): CombatSettings => ({ mode: 'turn', speed: 2, auto: false, stance: 'balanced' });
export const normalizeBattleMode = (mode: BattleMode | undefined): 'turn' => {
    if (mode === 'turn') return mode;
    return 'turn';
};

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

/** Retained for compatibility with existing combat calculations and saves. */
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
