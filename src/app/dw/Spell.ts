import { Utils } from 'gtp';
import { Hero } from '@/app/dw/Hero';
import { Enemy } from '@/app/dw/Enemy';
import { ConversationSegmentArgs } from '@/app/dw/ConversationSegment';

export type SpellTarget = Hero | Enemy;

export interface SpellResult {
    conversationSegments?: ConversationSegmentArgs[] | undefined;
}

export interface Spell {
    name: string;
    cost: number;
    /** Hero level at which the spell is learned. */
    level?: number;
    /** Usable in battle / on the field. Default: both. */
    battle?: boolean;
    field?: boolean;
    /** One-line description for menus. */
    description?: string;
    cast(caster: SpellTarget, target?: SpellTarget): SpellResult;
}

const healSpell: Spell = {
    name: 'HEAL',
    cost: 4,
    level: 1,
    description: 'Restores 10-17 HP.',
    cast(caster: SpellTarget, target?: SpellTarget): SpellResult {
        const healAmount = Utils.randomInt(10, 18);
        caster.hp = Math.min(caster.hp + healAmount, caster.maxHp);
        return {};
    },
};

const hurtSpell: Spell = {
    name: 'HURT',
    cost: 2,
    level: 1,
    field: false,
    description: 'Strikes a foe with fire for 5-12.',
    cast(caster: SpellTarget, target?: SpellTarget): SpellResult {
        // Player casts Hurt outside of battle
        if (!target) {
            return {
                conversationSegments: [
                    {
                        text: 'But nothing happened.',
                    },
                ],
            };
        }

        let damage = 0;
        let targetDescription = 'Thy';
        if (target instanceof Hero) {
            let min: number;
            let max: number;

            if (target.armor?.name === 'magicArmor' || target.armor?.name === 'erdricksArmor') {
                min = 2;
                max = 6;
            } else {
                min = 3;
                max = 10;
            }
            damage = Utils.randomInt(min, max + 1);
        } else {
            damage = Utils.randomInt(5, 13);
            targetDescription = `The ${target.name}'s`;
        }
        target.takeDamage(damage);

        return {
            conversationSegments: [
                {
                    text: `${targetDescription} Hit Points have been reduced by ${damage}.`,
                },
            ],
        };
    },
};

/** Damage spell helper (HURTMORE, EMBER NOVA). */
const damageSpell = (name: string, cost: number, level: number, min: number, max: number, description: string): Spell => ({
    name, cost, level, field: false, description,
    cast(caster: SpellTarget, target?: SpellTarget): SpellResult {
        if (!target) {
            return { conversationSegments: [ { text: 'But nothing happened.' } ] };
        }
        const damage = Utils.randomInt(min, max + 1);
        target.takeDamage(damage);
        const who = target instanceof Hero ? 'Thy' : `The ${target.name}'s`;
        return { conversationSegments: [ { text: `${who} Hit Points have been reduced by ${damage}.` } ] };
    },
});

/** Healing spell helper (HEALMORE, DAWNLIGHT). */
const healingSpell = (name: string, cost: number, level: number, min: number, max: number, description: string): Spell => ({
    name, cost, level, description,
    cast(caster: SpellTarget): SpellResult {
        const amount = Utils.randomInt(min, max + 1);
        caster.hp = Math.min(caster.hp + amount, caster.maxHp);
        return {};
    },
});

/**
 * Spells whose effect depends on the game state (sleeping a foe, leaving a dungeon...).
 * BattleState and RoamingState carry them out by name; cast() itself does nothing.
 */
const effectSpell = (name: string, cost: number, level: number, battle: boolean, field: boolean, description: string): Spell => ({
    name, cost, level, battle, field, description,
    cast(): SpellResult {
        return {};
    },
});

const sleepSpell = effectSpell('SLEEP', 2, 5, true, false, 'Puts a foe to sleep.');
const glowSpell = effectSpell('GLOW', 3, 7, false, true, 'Lights dark places for a long while.');
const silenceSpell = effectSpell('SILENCE', 2, 9, true, false, 'Stops a foe casting spells.');
const escapeSpell = effectSpell('ESCAPE', 6, 10, false, true, 'Leads thee out of a dungeon.');
const homewardSpell = effectSpell('HOMEWARD', 8, 12, false, true, 'Returns thee to the last lantern lit.');
const wardSpell = effectSpell('WARD', 2, 14, false, true, 'Keeps weak monsters away.');
const healmoreSpell = healingSpell('HEALMORE', 10, 16, 85, 100, 'Restores 85-100 HP.');
const hurtmoreSpell = damageSpell('HURTMORE', 5, 18, 58, 65, 'Strikes a foe with fire for 58-65.');
const emberNovaSpell = damageSpell('EMBER NOVA', 12, 24, 110, 140, 'The Codex\'s fire, for 110-140.');
const dawnlightSpell = healingSpell('DAWNLIGHT', 20, 30, 999, 999, 'Restores all HP.');

/** Every spell, in the order they are learned. */
export const ALL_SPELLS: Spell[] = [
    healSpell, hurtSpell, sleepSpell, glowSpell, silenceSpell, escapeSpell, homewardSpell, wardSpell,
    healmoreSpell, hurtmoreSpell, emberNovaSpell, dawnlightSpell,
];

/** Spells known at a hero level. */
export const spellsForLevel = (level: number): Spell[] => ALL_SPELLS.filter((s) => (s.level ?? 1) <= level);

/** Spells newly learned when going from one level to another. */
export const spellsLearned = (oldLevel: number, newLevel: number): Spell[] =>
    ALL_SPELLS.filter((s) => (s.level ?? 1) > oldLevel && (s.level ?? 1) <= newLevel);

export { healSpell, hurtSpell, sleepSpell, silenceSpell, glowSpell, escapeSpell, homewardSpell, wardSpell, healmoreSpell, hurtmoreSpell };
