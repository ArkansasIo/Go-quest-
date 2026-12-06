/**
 * Combat arts (docs/REMAINING_SYSTEMS.md): 36 techniques, 18 physical and 18 casting, that unlock from
 * level 1 to 100. A hero equips up to 4; in battle they sit in the SKILL list (and on the skill
 * bar) and recharge over a few turns instead of being once per battle. Which arts a hero can
 * learn depends on the job's art groups. Pure and testable.
 */
import { AbilityEffect } from '../systems/jobs';

export type ArtGroup = 'blade' | 'brute' | 'agile' | 'arcane' | 'divine' | 'primal' | 'shadow';

export interface CombatArt {
    id: string;
    name: string;
    kind: 'physical' | 'casting';
    group: ArtGroup;
    level: number;
    /** Turns before it can be used again. */
    cooldown: number;
    effect: AbilityEffect;
    /** Extra rules: double damage below half health, heal a share of the damage, heal the party. */
    execute?: boolean;
    drainPct?: number;
    nova?: boolean;
    blurb: string;
}

const A = (id: string, name: string, kind: CombatArt['kind'], group: ArtGroup, level: number, cooldown: number, effect: AbilityEffect, blurb: string,
    extra: Partial<Pick<CombatArt, 'execute' | 'drainPct' | 'nova'>> = {}): CombatArt => ({ id, name, kind, group, level, cooldown, effect, blurb, ...extra });

export const COMBAT_ARTS: CombatArt[] = [
    // physical (18)
    A('cleave', 'CLEAVE', 'physical', 'blade', 1, 2, { strike: 1.4 }, 'A wide cut for 140%.'),
    A('rend', 'REND', 'physical', 'blade', 6, 3, { strike: 1.1, enemyEffect: { id: 'bleeding', turns: 3 } }, 'A ragged slash that bleeds.'),
    A('riposte', 'RIPOSTE', 'physical', 'blade', 15, 3, { strike: 1.2, selfEffect: { id: 'fortify', turns: 2 } }, 'Strike and guard.'),
    A('execution', 'EXECUTION', 'physical', 'blade', 40, 5, { strike: 1.6 }, '160%, doubled below half health.', { execute: true }),
    A('skullcrack', 'SKULLCRACK', 'physical', 'brute', 1, 4, { strike: 1.2, enemyEffect: { id: 'stunned', turns: 1 } }, 'A blow that stuns.'),
    A('sunder', 'SUNDER', 'physical', 'brute', 10, 3, { strike: 1.1, enemyEffect: { id: 'sundered', turns: 3 } }, 'Breaks armour.'),
    A('earthshaker', 'EARTHSHAKER', 'physical', 'brute', 30, 4, { strike: 1.8, enemyEffect: { id: 'slowed', turns: 2 } }, 'A ground slam for 180%.'),
    A('warcry', 'WARCRY', 'physical', 'brute', 20, 5, { selfEffect: { id: 'might', turns: 3 } }, 'A roar that grants might.'),
    A('flurry', 'FLURRY', 'physical', 'agile', 1, 2, { strike: 1.3 }, 'A quick double cut.'),
    A('hamstring', 'HAMSTRING', 'physical', 'agile', 8, 3, { strike: 1.0, enemyEffect: { id: 'slowed', turns: 3 } }, 'Slows the foe.'),
    A('venom_edge', 'VENOM EDGE', 'physical', 'agile', 18, 3, { strike: 1.1, enemyEffect: { id: 'venom', turns: 4 } }, 'A poisoned strike.'),
    A('death_blossom', 'DEATH BLOSSOM', 'physical', 'agile', 55, 5, { strike: 2.2 }, 'A whirling 220% storm of blades.'),
    A('maul', 'MAUL', 'physical', 'primal', 4, 2, { strike: 1.35 }, 'A savage maul.'),
    A('gore', 'GORE', 'physical', 'primal', 25, 4, { strike: 1.5, enemyEffect: { id: 'bleeding', turns: 3 } }, 'Gore and bleed.'),
    A('backstab', 'BACKSTAB', 'physical', 'shadow', 5, 3, { strike: 1.6 }, 'From the shadows, 160%.'),
    A('blind_powder', 'BLIND POWDER', 'physical', 'shadow', 12, 4, { strike: 0.8, enemyEffect: { id: 'blinded', turns: 2 } }, 'A blinding throw.'),
    A('shadow_rend', 'SHADOW REND', 'physical', 'shadow', 70, 5, { strike: 2.0 }, '200%, doubled below half health.', { execute: true }),
    A('smite', 'SMITE', 'physical', 'divine', 2, 2, { strike: 1.3, enemyEffect: { id: 'marked', turns: 2 } }, 'A holy blow that marks.'),
    // casting (18)
    A('firebolt', 'FIREBOLT', 'casting', 'arcane', 1, 2, { strike: 1.4, enemyEffect: { id: 'burning', turns: 2 } }, 'A bolt of fire that burns.'),
    A('frost_lance', 'FROST LANCE', 'casting', 'arcane', 7, 3, { strike: 1.3, enemyEffect: { id: 'frostbite', turns: 2 } }, 'Ice that chills.'),
    A('chain_shock', 'CHAIN SHOCK', 'casting', 'arcane', 16, 3, { strike: 1.5, enemyEffect: { id: 'shocked', turns: 2 } }, 'Arcing lightning.'),
    A('meteor', 'METEOR', 'casting', 'arcane', 60, 6, { strike: 2.6, enemyEffect: { id: 'burning', turns: 3 } }, 'A falling star for 260%.'),
    A('arcane_ward', 'ARCANE WARD', 'casting', 'arcane', 22, 5, { selfEffect: { id: 'barrier', turns: 4, pool: 80 } }, 'A shield of force.'),
    A('mend', 'MEND', 'casting', 'divine', 1, 3, { healPct: 25 }, 'Heal 25%.'),
    A('radiance', 'RADIANCE', 'casting', 'divine', 14, 4, { healPct: 20 }, 'Heal 20% and thy party.', { nova: true }),
    A('judgement', 'JUDGEMENT', 'casting', 'divine', 35, 4, { strike: 1.8, enemyEffect: { id: 'vulnerable', turns: 2 } }, 'Holy judgement.'),
    A('sanctuary', 'SANCTUARY', 'casting', 'divine', 80, 7, { healPct: 50, selfEffect: { id: 'bless', turns: 3 } }, 'Heal 50% and bless.', { nova: true }),
    A('thornlash', 'THORNLASH', 'casting', 'primal', 2, 2, { strike: 1.2, enemyEffect: { id: 'bleeding', turns: 2 } }, 'Lashing vines.'),
    A('entangle', 'ENTANGLE', 'casting', 'primal', 11, 4, { strike: 0.6, enemyEffect: { id: 'paralyzed', turns: 1 } }, 'Roots hold the foe.'),
    A('stormcall', 'STORMCALL', 'casting', 'primal', 45, 5, { strike: 2.1, enemyEffect: { id: 'shocked', turns: 2 } }, 'Call down the storm.'),
    A('rejuvenate', 'REJUVENATE', 'casting', 'primal', 9, 4, { selfEffect: { id: 'regen', turns: 4 } }, 'Regenerate over time.'),
    A('soul_drain', 'SOUL DRAIN', 'casting', 'shadow', 3, 3, { strike: 1.2 }, 'Heal half the damage dealt.', { drainPct: 50 }),
    A('hex', 'HEX', 'casting', 'shadow', 13, 4, { strike: 0.5, enemyEffect: { id: 'cursed', turns: 3 } }, 'A withering curse.'),
    A('doom', 'DOOM', 'casting', 'shadow', 50, 6, { strike: 1.0, enemyEffect: { id: 'doomed', turns: 3 } }, 'The foe is doomed.'),
    A('void_bolt', 'VOID BOLT', 'casting', 'shadow', 90, 6, { strike: 2.8 }, '280%, healing thee for a third.', { drainPct: 33 }),
    A('starfall', 'STARFALL', 'casting', 'arcane', 100, 7, { strike: 3.0, enemyEffect: { id: 'stunned', turns: 1 } }, 'The sky itself falls: 300%.'),
];

/** The art groups of each job (every job reaches at least two). */
const JOB_GROUPS: Record<string, ArtGroup[]> = {
    hero: [ 'blade', 'divine' ], warden: [ 'blade', 'brute' ], berserker: [ 'brute', 'primal' ], vanguard: [ 'blade', 'brute' ],
    strider: [ 'agile', 'primal' ], shade: [ 'agile', 'shadow' ], ascetic: [ 'agile', 'divine' ], arcanist: [ 'arcane', 'shadow' ],
    wildblood: [ 'primal', 'brute' ], pactbound: [ 'shadow', 'arcane' ], cantor: [ 'divine', 'arcane' ], chaplain: [ 'divine', 'brute' ],
    verdant: [ 'primal', 'divine' ], necromancer: [ 'shadow', 'arcane' ], summoner: [ 'arcane', 'primal' ], sunwarden: [ 'divine', 'blade' ],
    runeblade: [ 'blade', 'arcane' ], artificer: [ 'arcane', 'agile' ], ronin: [ 'blade', 'agile' ], shinobi: [ 'agile', 'shadow' ],
    bladedancer: [ 'agile', 'divine' ], wyrmlancer: [ 'brute', 'primal' ], corsair: [ 'agile', 'blade' ], beastcaller: [ 'primal', 'brute' ],
    puppeteer: [ 'arcane', 'agile' ], dreadknight: [ 'brute', 'shadow' ], voidhunter: [ 'agile', 'shadow' ], scalesage: [ 'divine', 'primal' ],
    stormcaller: [ 'arcane', 'primal' ],
};

export const artGroupsFor = (job: string): ArtGroup[] => JOB_GROUPS[job] ?? [ 'blade', 'arcane' ];

export const artsFor = (job: string, level: number): CombatArt[] => {
    const groups = artGroupsFor(job);
    return COMBAT_ARTS.filter((a) => groups.includes(a.group) && a.level <= level);
};

export const getArt = (id: string): CombatArt | undefined => COMBAT_ARTS.find((a) => a.id === id);
export const getArtByName = (name: string): CombatArt | undefined => COMBAT_ARTS.find((a) => a.name === name);

export const MAX_ARTS = 4;

/** Damage multiplier for an art against a foe at some health. */
export const artMultiplier = (art: CombatArt, foeHpPct: number): number => art.execute && foeHpPct < 50 ? 2 : 1;
