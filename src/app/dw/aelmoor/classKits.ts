/**
 * Class kits: every class and advanced job casts its own **spells** and uses its own **abilities**
 * in battle, eight of each. Four of each are known from level 1; the rest come at levels 10, 20,
 * 30 and 40.
 *
 * - **Spells** cost MP and use the hero's spell power. Each class casts in its element (FIRE for
 *   a MAGE, HOLY for a PALADIN...), along a ladder that fits its role: damage dealers bolt, burn
 *   and blast; tanks ward, fortify and drain; healers mend, renew and bless.
 * - **Abilities** cost nothing and recharge over a few turns, also by role.
 *
 * In battle they are under SPELL > CLASS SPELLS and under SKILL. Pure data and rules.
 */
import { AbilityEffect, getJob } from '../systems/jobs';
import { SubstatKey } from '../systems/stats';
import { Attribute, Element, NOUNS, SchoolDef, SchoolSpell, SpellSubtype, spellEffect, typeOf } from './spellSchools';
import { CLASS_TREES } from './classTrees';

/** The level each of the eight spells and abilities is learned at. */
export const KIT_LEVELS = [ 1, 1, 1, 1, 10, 20, 30, 40 ];

type Role = 'tank' | 'healer' | 'dps';

/** A class's element (classTrees.ts) as a spell element. */
const ELEMENT_OF: Partial<Record<SubstatKey, Element>> = {
    fire: 'FIRE', cold: 'COLD', lightning: 'LIGHTNING', necrotic: 'SHADOW', radiant: 'HOLY', poison: 'NATURE', physical: 'ARCANE',
};

/** The word spells of an element are named with. */
const ELEMENT_WORD: Record<Element, string> = {
    FIRE: 'FLAME', COLD: 'FROST', LIGHTNING: 'STORM', SHADOW: 'SHADOW', HOLY: 'HOLY', ARCANE: 'ARCANE', NATURE: 'THORN', PHYSICAL: 'IRON',
};

/** Each role's eight spells: subtype and rank (0-2), weakest first. */
const SPELL_LADDER: Record<Role, [ SpellSubtype, number ][]> = {
    dps: [ [ 'BOLT', 0 ], [ 'BURN', 0 ], [ 'SLOW', 0 ], [ 'EXPOSE', 0 ], [ 'BLAST', 1 ], [ 'DRAIN', 1 ], [ 'STUN', 2 ], [ 'BLAST', 2 ] ],
    tank: [ [ 'SHIELD', 0 ], [ 'BOLT', 0 ], [ 'WEAKEN', 0 ], [ 'FORTIFY', 0 ], [ 'DRAIN', 1 ], [ 'STUN', 1 ], [ 'SHIELD', 2 ], [ 'BLAST', 2 ] ],
    healer: [ [ 'MEND', 0 ], [ 'BOLT', 0 ], [ 'RENEW', 0 ], [ 'BLESS', 0 ], [ 'CLEANSE', 1 ], [ 'SHIELD', 1 ], [ 'MEND', 2 ], [ 'BLAST', 2 ] ],
};

const SPELL_COST: Record<string, number> = { DAMAGE: 4, HEALING: 4, ENHANCE: 3, CURSE: 3, CONTROL: 5 };

export interface KitAbility {
    id: string;
    name: string;
    level: number;
    /** Turns before it can be used again. */
    cooldown: number;
    effect: AbilityEffect;
}

type AbilityRow = [ string, number, AbilityEffect ];

/** Each role's eight abilities: name, recharge turns and effect, weakest first. */
const ABILITY_LADDER: Record<Role, AbilityRow[]> = {
    dps: [
        [ 'POWER STRIKE', 2, { strike: 1.4 } ],
        [ 'RENDING BLOW', 3, { strike: 1.0, enemyEffect: { id: 'bleeding', turns: 3 } } ],
        [ 'HAMSTRING', 3, { strike: 0.9, enemyEffect: { id: 'slowed', turns: 3 } } ],
        [ 'STEADY AIM', 4, { selfEffect: { id: 'focus', turns: 3 } } ],
        [ 'EXECUTE', 4, { strike: 1.8 } ],
        [ 'DEEP WOUND', 4, { strike: 1.2, enemyEffect: { id: 'bleeding', turns: 4, stacks: 2 } } ],
        [ 'BATTLE FURY', 5, { selfEffect: { id: 'might', turns: 4 } } ],
        [ 'DEATH BLOW', 6, { strike: 2.4 } ],
    ],
    tank: [
        [ 'SHIELD BASH', 4, { strike: 1.0, enemyEffect: { id: 'stunned', turns: 1 } } ],
        [ 'BULWARK', 4, { selfEffect: { id: 'fortify', turns: 3 } } ],
        [ 'TAUNTING ROAR', 4, { enemyEffect: { id: 'weakened', turns: 3 } } ],
        [ 'SECOND WIND', 5, { healPct: 25 } ],
        [ 'CRUSHING BLOW', 3, { strike: 1.5 } ],
        [ 'IRON WALL', 5, { selfEffect: { id: 'barrier', turns: 5, pool: 40 } } ],
        [ 'SUNDER ARMOR', 3, { strike: 1.1, enemyEffect: { id: 'sundered', turns: 3 } } ],
        [ 'LAST STAND', 7, { healPct: 40, selfEffect: { id: 'fortify', turns: 3 } } ],
    ],
    healer: [
        [ 'SMITE', 2, { strike: 1.2, enemyEffect: { id: 'marked', turns: 2 } } ],
        [ 'QUICK MEND', 3, { healPct: 18 } ],
        [ 'GUARDING LIGHT', 4, { selfEffect: { id: 'barrier', turns: 4, pool: 30 } } ],
        [ 'BENEDICTION', 4, { selfEffect: { id: 'bless', turns: 4 } } ],
        [ 'DIVINE STRIKE', 3, { strike: 1.5 } ],
        [ 'RENEWAL', 5, { healPct: 10, selfEffect: { id: 'regen', turns: 4 } } ],
        [ 'SANCTUM', 5, { selfEffect: { id: 'fortify', turns: 4 } } ],
        [ 'MIRACLE', 7, { healPct: 50 } ],
    ],
};

const roleOf = (job: string): Role => getJob(job).role;

/** The element a class casts in. */
export const kitElement = (job: string): Element => ELEMENT_OF[(CLASS_TREES[job] ?? CLASS_TREES.hero).element] ?? 'ARCANE';

/**
 * The class's spellcasting as a school, so the battle's school-spell code can cast its spells:
 * its id starts with "class:" and it never gains school levels.
 */
export const kitSchool = (job: string): SchoolDef => {
    const element = kitElement(job);
    const primary = (getJob(job) as { primary?: Attribute }).primary;
    const stat: Attribute = primary ?? (roleOf(job) === 'healer' ? 'WIS' : roleOf(job) === 'tank' ? 'CON' : 'INT');
    return {
        id: `class:${job}`, name: `${getJob(job).name} SPELLS`, cls: 'ARCANE', element, stat,
        substats: [ 'spellPower', 'mp' ], spells: [ 'BOLT', 'BOLT', 'BOLT' ], word: ELEMENT_WORD[element],
    } as SchoolDef;
};

export const isKitSchool = (schoolId: string): boolean => schoolId.startsWith('class:');

/** All eight of a class's spells, learned or not. */
export const kitSpells = (job: string): (SchoolSpell & { level: number })[] => {
    const school = kitSchool(job);
    const seen = new Set<string>();
    return SPELL_LADDER[roleOf(job)].map(([ sub, rank ], i) => {
        let name = `${school.word} ${NOUNS[sub][rank]}`;
        // two rungs can share a word and noun (a rank 2 BLAST after a rank 1): keep names apart
        if (seen.has(name)) {
            name = `${name} II`;
        }
        seen.add(name);
        return {
            id: `${school.id}:${i}`, name, school: school.id, rank, type: typeOf(sub), subtype: sub,
            cost: Math.round(SPELL_COST[typeOf(sub)] * [ 1, 2.2, 4 ][rank]), effect: spellEffect(sub, rank, school.element), level: KIT_LEVELS[i],
        };
    });
};

/** All eight of a class's abilities, learned or not. */
export const kitAbilities = (job: string): KitAbility[] =>
    ABILITY_LADDER[roleOf(job)].map(([ name, cooldown, effect ], i) => ({ id: `kit:${job}:${i}`, name, level: KIT_LEVELS[i], cooldown, effect }));

/** The spells a hero of this class and level knows. */
export const knownKitSpells = (job: string, level: number): (SchoolSpell & { level: number })[] => kitSpells(job).filter((s) => s.level <= level);

/** The abilities a hero of this class and level knows. */
export const knownKitAbilities = (job: string, level: number): KitAbility[] => kitAbilities(job).filter((a) => a.level <= level);
