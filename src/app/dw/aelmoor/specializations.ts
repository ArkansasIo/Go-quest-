/**
 * Job specializations (docs/REMAINING_SYSTEMS.md): every one of the 29 jobs has two, chosen from
 * level 10. A specialization is a passive bonus plus a signature: combat arts of one group hit
 * harder. Switching is free in a town. Pure and testable.
 */
import { StatMods } from '../systems/stats';
import { ArtGroup } from './combatArts';

export interface Specialization {
    id: string;
    job: string;
    name: string;
    mods: StatMods;
    /** Combat arts of this group deal this much more (%). */
    signature: { group: ArtGroup; pct: number };
    blurb: string;
}

export const SPEC_LEVEL = 10;

const S = (job: string, key: string, name: string, mods: StatMods, group: ArtGroup, blurb: string): Specialization =>
    ({ id: `${job}:${key}`, job, name, mods, signature: { group, pct: 20 }, blurb });

export const SPECIALIZATIONS: Specialization[] = [
    S('hero', 'champion', 'CHAMPION', { dmg: 6, crit: 2 }, 'blade', 'A blade for every fight.'),
    S('hero', 'paragon', 'PARAGON', { hp: 60, heal: 8 }, 'divine', 'Light that endures.'),
    S('warden', 'bulwark', 'BULWARK', { block: 6, hp: 80 }, 'brute', 'The wall that does not break.'),
    S('warden', 'tactician', 'TACTICIAN', { hit: 3, crit: 3 }, 'blade', 'Every blow placed with care.'),
    S('berserker', 'frenzy', 'FRENZY', { haste: 6, dmg: 6 }, 'brute', 'Faster and angrier.'),
    S('berserker', 'totem', 'TOTEM', { leech: 2, hp: 60 }, 'primal', 'Ancestral spirits feed thy rage.'),
    S('vanguard', 'bastion', 'BASTION', { resist: 5, block: 4 }, 'brute', 'Hold the line.'),
    S('vanguard', 'spearhead', 'SPEARHEAD', { dmg: 7, hit: 2 }, 'blade', 'Lead the charge.'),
    S('strider', 'marksman', 'MARKSMAN', { crit: 4, critdmg: 12 }, 'agile', 'One arrow, one end.'),
    S('strider', 'pathfinder', 'PATHFINDER', { dodge: 5, gf: 10 }, 'primal', 'Wild roads and wilder finds.'),
    S('shade', 'assassin', 'ASSASSIN', { critdmg: 20, crit: 2 }, 'shadow', 'Strike unseen.'),
    S('shade', 'trickster', 'TRICKSTER', { dodge: 6, mf: 10 }, 'agile', 'Never where they look.'),
    S('ascetic', 'open_palm', 'OPEN PALM', { haste: 5, dodge: 4 }, 'agile', 'Flowing like water.'),
    S('ascetic', 'iron_soul', 'IRON SOUL', { resist: 4, heal: 8 }, 'divine', 'Unmoved by pain.'),
    S('arcanist', 'evoker', 'EVOKER', { fire: 15, lightning: 15 }, 'arcane', 'Fire and storm on command.'),
    S('arcanist', 'abjurer', 'ABJURER', { resist: 6, mp: 40 }, 'arcane', 'Wards upon wards.'),
    S('wildblood', 'rampager', 'RAMPAGER', { dmg: 8, hp: 40 }, 'primal', 'Unchained fury.'),
    S('wildblood', 'skinwalker', 'SKINWALKER', { dodge: 4, haste: 4 }, 'brute', 'Shape and sinew.'),
    S('pactbound', 'hexer', 'HEXER', { necrotic: 15, crit: 2 }, 'shadow', 'Curses kept close.'),
    S('pactbound', 'archfey', 'ARCHFEY', { dodge: 5, mp: 30 }, 'arcane', 'A patron of glamour.'),
    S('cantor', 'hymnist', 'HYMNIST', { heal: 12, mp: 30 }, 'divine', 'Songs that mend.'),
    S('cantor', 'skald', 'SKALD', { dmg: 5, haste: 4 }, 'arcane', 'Songs that wound.'),
    S('chaplain', 'zealot', 'ZEALOT', { radiant: 15, dmg: 4 }, 'divine', 'Burning faith.'),
    S('chaplain', 'shepherd', 'SHEPHERD', { heal: 12, hp: 50 }, 'divine', 'Keeper of the flock.'),
    S('verdant', 'bloomwarden', 'BLOOMWARDEN', { heal: 12, resist: 3 }, 'primal', 'Life from every root.'),
    S('verdant', 'stormroot', 'STORMROOT', { lightning: 15, dmg: 4 }, 'primal', 'The forest strikes back.'),
    S('necromancer', 'reaper', 'REAPER', { necrotic: 18, leech: 2 }, 'shadow', 'Death in thy hands.'),
    S('necromancer', 'boneweaver', 'BONEWEAVER', { hp: 70, block: 3 }, 'arcane', 'A body of bone.'),
    S('summoner', 'conjurer', 'CONJURER', { dmg: 6, mp: 30 }, 'arcane', 'Many hands make light work.'),
    S('summoner', 'beastbinder', 'BEASTBINDER', { hp: 50, dmg: 4 }, 'primal', 'Wild things answer thee.'),
    S('sunwarden', 'dawnblade', 'DAWNBLADE', { radiant: 15, crit: 2 }, 'blade', 'The sword of morning.'),
    S('sunwarden', 'lightbringer', 'LIGHTBRINGER', { heal: 14, resist: 3 }, 'divine', 'The sun restores.'),
    S('runeblade', 'spellsword', 'SPELLSWORD', { dmg: 5, fire: 10 }, 'blade', 'Steel and spell as one.'),
    S('runeblade', 'runekeeper', 'RUNEKEEPER', { resist: 4, mp: 40 }, 'arcane', 'Every rune a shield.'),
    S('artificer', 'gunsmith', 'GUNSMITH', { crit: 4, critdmg: 10 }, 'agile', 'Powder and precision.'),
    S('artificer', 'alchemist', 'ALCHEMIST', { heal: 10, gf: 10 }, 'arcane', 'Elixirs for everything.'),
    S('ronin', 'kensei', 'KENSEI', { crit: 4, hit: 2 }, 'blade', 'One perfect cut.'),
    S('ronin', 'wanderer', 'WANDERER', { dodge: 5, xp: 6 }, 'agile', 'No master but the road.'),
    S('shinobi', 'shadowstep', 'SHADOWSTEP', { dodge: 6, critdmg: 10 }, 'shadow', 'Gone before they blink.'),
    S('shinobi', 'venomfang', 'VENOMFANG', { dmg: 5, crit: 3 }, 'agile', 'Poison in every strike.'),
    S('bladedancer', 'whirlwind', 'WHIRLWIND', { haste: 6, dmg: 4 }, 'agile', 'A storm of steel.'),
    S('bladedancer', 'dawnsinger', 'DAWNSINGER', { heal: 10, dodge: 3 }, 'divine', 'A dance that heals.'),
    S('wyrmlancer', 'dragoon', 'DRAGOON', { dmg: 7, critdmg: 10 }, 'brute', 'Leap and lance.'),
    S('wyrmlancer', 'wyrmblood', 'WYRMBLOOD', { fire: 15, hp: 50 }, 'primal', 'Dragon in the veins.'),
    S('corsair', 'buccaneer', 'BUCCANEER', { gf: 15, dmg: 4 }, 'agile', 'Plunder first, ask later.'),
    S('corsair', 'duelist', 'DUELIST', { crit: 4, dodge: 3 }, 'blade', 'A gentleman\'s blade.'),
    S('beastcaller', 'packleader', 'PACKLEADER', { hp: 60, block: 3 }, 'primal', 'The pack protects.'),
    S('beastcaller', 'tamer', 'TAMER', { dmg: 5, mf: 10 }, 'brute', 'Every beast a friend.'),
    S('puppeteer', 'marionettist', 'MARIONETTIST', { block: 5, hp: 50 }, 'arcane', 'Strings that guard.'),
    S('puppeteer', 'dollmaker', 'DOLLMAKER', { dmg: 5, crit: 3 }, 'agile', 'Strings that cut.'),
    S('dreadknight', 'oathbreaker', 'OATHBREAKER', { necrotic: 15, dmg: 4 }, 'shadow', 'Power in broken vows.'),
    S('dreadknight', 'deathguard', 'DEATHGUARD', { hp: 80, leech: 2 }, 'brute', 'Too stubborn to die.'),
    S('voidhunter', 'riftstalker', 'RIFTSTALKER', { crit: 4, critdmg: 12 }, 'shadow', 'Hunting between worlds.'),
    S('voidhunter', 'nullblade', 'NULLBLADE', { resist: 5, dmg: 4 }, 'agile', 'Magic breaks on thee.'),
    S('scalesage', 'chronicler', 'CHRONICLER', { heal: 10, xp: 8 }, 'divine', 'Memory is medicine.'),
    S('scalesage', 'drakespeaker', 'DRAKESPEAKER', { fire: 12, cold: 12 }, 'primal', 'Words of the old wyrms.'),
    S('stormcaller', 'tempest', 'TEMPEST', { lightning: 20, haste: 3 }, 'arcane', 'The storm made flesh.'),
    S('stormcaller', 'rainbringer', 'RAINBRINGER', { heal: 12, resist: 3 }, 'primal', 'Rain that heals.'),
];

export const specsForJob = (job: string): Specialization[] => SPECIALIZATIONS.filter((s) => s.job === job);
export const getSpec = (id: string | undefined): Specialization | undefined => SPECIALIZATIONS.find((s) => s.id === id);
