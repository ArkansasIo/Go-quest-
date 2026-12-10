/**
 * Combat settings and systems on top of the classic battle:
 *
 * - **Battle mode:** TURN-BASED (the classic: thou actest, then the foe), REAL-TIME (active
 *   time battle) or ACTION. In real time, both sides fill a time gauge at their own speed, set by
 *   agility, haste and slows. Each side acts when its gauge is full, and the foe does not wait
 *   for thee. Gauges pause while text is on screen. ACTION is an ARPG-style arena fight: move,
 *   attack, dodge and use combat arts on cooldowns against a pack (systems/actionCombat.ts).
 * - **Speed:** slow, normal or fast gauges.
 * - **Auto-battle:** in real time, the hero attacks whenever the gauge fills.
 * - **Stances:** Balanced; Aggressive (+15% damage, 15% less resist); Defensive (-15% damage,
 *   +20% resist).
 * - **Fury:** fills from damage dealt and taken. When full, the SKILL menu offers EMBER BURST:
 *   a triple-strength blow that leaves the foe vulnerable, empowers the hero and cleanses
 *   every debuff.
 * - **Foe debuffs:** monsters can inflict a debuff that suits them: burning, venom, frostbite,
 *   bleeding, weakness or shock.
 */
import { StatMods } from './stats';
import { JobAbility } from './jobs';

/** 'turn' is accepted only to migrate old saved settings; runtime normalizes it to action. */
export type BattleMode = 'turn' | 'realtime' | 'action';

export const BATTLE_MODES: BattleMode[] = [ 'action', 'realtime' ];

export const BATTLE_MODE_LABEL: Record<BattleMode, string> = { turn: 'ACTION (LEGACY SAVE)', realtime: 'REAL-TIME', action: 'ACTION' };

export const BATTLE_MODE_TEXT: Record<BattleMode, string> = {
    turn: 'ACTION: legacy saved setting; migrated to real-time action combat.',
    realtime: 'REAL-TIME: both sides fill a time gauge; the foe acts when its gauge fills, without waiting for thee.',
    action: 'ACTION: fight in real time in an arena. Move with the arrows or WASD, Z attacks, X dodges, 1-4 use thy combat arts, H drinks a potion. Leave the red circles!',
};

/** The next battle mode in the settings menu. */
export const nextBattleMode = (mode: BattleMode): BattleMode => BATTLE_MODES[(BATTLE_MODES.indexOf(mode) + 1) % BATTLE_MODES.length];
export type Stance = 'balanced' | 'aggressive' | 'defensive';

export interface CombatSettings {
    mode: BattleMode;
    /** 1 slow, 2 normal, 3 fast. */
    speed: number;
    auto: boolean;
    stance: Stance;
}

export const createCombatSettings = (): CombatSettings => ({ mode: 'action', speed: 2, auto: false, stance: 'balanced' });

/** Old saves may contain mode='turn'; migrate them without requiring a save reset. */
export const normalizeBattleMode = (mode: BattleMode | string | undefined): Exclude<BattleMode, 'turn'> =>
    mode === 'realtime' ? 'realtime' : 'action';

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

/** Milliseconds for an average combatant to fill the gauge, by speed setting. */
export const GAUGE_MILLIS = [ 0, 4000, 2600, 1600 ];

/**
 * How fast a combatant's gauge fills relative to the average (0.5-2): agility against the
 * other side's, haste up, slows down.
 */
export const gaugeSpeed = (agility: number, otherAgility: number, hastePct = 0): number => {
    const ratio = (agility + 10) / (otherAgility + 10);
    return Math.max(0.5, Math.min(2, Math.sqrt(ratio) * (1 + hastePct / 200)));
};

/** Gauge points (0-100) gained over `delta` ms. */
export const gaugeGain = (delta: number, speedSetting: number, speedFactor: number): number =>
    delta / (GAUGE_MILLIS[Math.max(1, Math.min(3, speedSetting))] ?? 2600) * 100 * speedFactor;

/** Fury gained from damage dealt (vs the foe's max HP) and taken (vs the hero's). */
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
    [ /wraith|ghost|specter|shade|lich|\bnight|gloom|dusk|wight|skeleton/i, 'weakened' ],
    [ /storm|wisp|lightning|thunder/i, 'shocked' ],
];

/** The debuff a monster can inflict, if any. */
export const foeDebuff = (enemyName: string): string | undefined => FOE_DEBUFFS.find(([ re ]) => re.test(enemyName))?.[1];

/** Chance a hit inflicts the monster's debuff. */
export const FOE_DEBUFF_CHANCE = 0.2;
