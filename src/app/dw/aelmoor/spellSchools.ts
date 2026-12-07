/**
 * Spell schools (docs/SPELL_SCHOOLS.md): 90 schools of magic in 9 classes of 10.
 *
 * Every school has a CLASS (Elemental, Divine, Shadow, Nature, Arcane, Mind, Blood, Celestial,
 * Primal) and is itself the SUBCLASS within it. Its spells have a TYPE (damage, healing,
 * enhance, curse or control) and a SUBTYPE (bolt, blast, burn, drain; mend, renew, shield,
 * cleanse; empower, quicken, bless, fortify, focus; weaken, expose, slow, doom; stun, sleep,
 * fear, blind, silence). Each school also has a primary STAT (an attribute) and two SUBSTATS
 * it trains: the more thou castest from a school, the higher its level (1-30) and the more of
 * its substats thou gainest.
 *
 * Each school teaches three spells (NOVICE, ADEPT and MASTER ranks), unlocked at school levels
 * 1, 10 and 20: 270 spells in all. A hero attunes up to three schools at a time.
 */
import { StatMods, SubstatKey } from '../systems/stats';

export type SchoolClass = 'ELEMENTAL' | 'DIVINE' | 'SHADOW' | 'NATURE' | 'ARCANE' | 'MIND' | 'BLOOD' | 'CELESTIAL' | 'PRIMAL';
export const SCHOOL_CLASSES: SchoolClass[] = [ 'ELEMENTAL', 'DIVINE', 'SHADOW', 'NATURE', 'ARCANE', 'MIND', 'BLOOD', 'CELESTIAL', 'PRIMAL' ];

export type SpellType = 'DAMAGE' | 'HEALING' | 'ENHANCE' | 'CURSE' | 'CONTROL';

export type SpellSubtype =
    | 'BOLT' | 'BLAST' | 'BURN' | 'DRAIN'
    | 'MEND' | 'RENEW' | 'SHIELD' | 'CLEANSE'
    | 'EMPOWER' | 'QUICKEN' | 'BLESS' | 'FORTIFY' | 'FOCUS'
    | 'WEAKEN' | 'EXPOSE' | 'SLOW' | 'DOOM'
    | 'STUN' | 'SLEEP' | 'FEAR' | 'BLIND' | 'SILENCE';

export const SUBTYPES: Record<SpellType, SpellSubtype[]> = {
    DAMAGE: [ 'BOLT', 'BLAST', 'BURN', 'DRAIN' ],
    HEALING: [ 'MEND', 'RENEW', 'SHIELD', 'CLEANSE' ],
    ENHANCE: [ 'EMPOWER', 'QUICKEN', 'BLESS', 'FORTIFY', 'FOCUS' ],
    CURSE: [ 'WEAKEN', 'EXPOSE', 'SLOW', 'DOOM' ],
    CONTROL: [ 'STUN', 'SLEEP', 'FEAR', 'BLIND', 'SILENCE' ],
};

export const typeOf = (sub: SpellSubtype): SpellType => (Object.keys(SUBTYPES) as SpellType[]).find((t) => SUBTYPES[t].includes(sub))!;

export type Element = 'FIRE' | 'COLD' | 'LIGHTNING' | 'SHADOW' | 'HOLY' | 'ARCANE' | 'NATURE' | 'PHYSICAL';

/** The substat that adds to an element's damage. */
export const ELEMENT_SUBSTAT: Record<Element, SubstatKey> = {
    FIRE: 'fire', COLD: 'cold', LIGHTNING: 'lightning', SHADOW: 'necrotic', HOLY: 'radiant', ARCANE: 'dmg', NATURE: 'dmg', PHYSICAL: 'dmg',
};

/** Damage-over-time effect for each element's BURN spells. */
export const ELEMENT_DOT: Record<Element, string> = {
    FIRE: 'burning', COLD: 'frostbite', LIGHTNING: 'shocked', SHADOW: 'doomed', HOLY: 'burning', ARCANE: 'doomed', NATURE: 'venom', PHYSICAL: 'bleeding',
};

export type Attribute = 'STR' | 'DEX' | 'CON' | 'INT' | 'WIS' | 'CHA';

export interface SchoolDef {
    id: string;
    name: string;
    cls: SchoolClass;
    element: Element;
    /** Primary stat for the school. */
    stat: Attribute;
    /** Two substats the school trains. */
    substats: [SubstatKey, SubstatKey];
    /** The subtypes of its three spells (NOVICE, ADEPT, MASTER). */
    spells: [SpellSubtype, SpellSubtype, SpellSubtype];
    /** Word used to name its spells. */
    word: string;
    blurb: string;
}

type Row = [string, Element, Attribute, SubstatKey, SubstatKey, SpellSubtype, SpellSubtype, SpellSubtype, string, string];

const CLASS_ROWS: Record<SchoolClass, Row[]> = {
    ELEMENTAL: [
        [ 'PYROMANCY', 'FIRE', 'INT', 'fire', 'crit', 'BOLT', 'BURN', 'BLAST', 'FLAME', 'Raw fire, thrown and spread.' ],
        [ 'CRYOMANCY', 'COLD', 'INT', 'cold', 'resist', 'BOLT', 'SLOW', 'BLAST', 'FROST', 'Ice that bites and binds.' ],
        [ 'FULMINATION', 'LIGHTNING', 'INT', 'lightning', 'haste', 'BOLT', 'STUN', 'BLAST', 'SPARK', 'Lightning, quick and stunning.' ],
        [ 'GEOMANCY', 'PHYSICAL', 'CON', 'acb', 'hp', 'FORTIFY', 'BOLT', 'BLAST', 'STONE', 'The strength of the earth.' ],
        [ 'AEROMANCY', 'LIGHTNING', 'DEX', 'dodge', 'haste', 'QUICKEN', 'BOLT', 'BLAST', 'GALE', 'Wind at thy back and in their eyes.' ],
        [ 'HYDROMANCY', 'COLD', 'WIS', 'heal', 'cold', 'MEND', 'BOLT', 'RENEW', 'TIDE', 'Water that heals and drowns.' ],
        [ 'MAGMANCY', 'FIRE', 'CON', 'fire', 'acb', 'BURN', 'FORTIFY', 'BLAST', 'MAGMA', 'Molten rock: slow, unstoppable.' ],
        [ 'TEMPESTRY', 'LIGHTNING', 'WIS', 'lightning', 'crit', 'BURN', 'BOLT', 'BLAST', 'STORM', 'Storms called from a clear sky.' ],
        [ 'CRYSTALCRAFT', 'ARCANE', 'INT', 'resist', 'critdmg', 'SHIELD', 'BOLT', 'BLAST', 'PRISM', 'Light bent through living crystal.' ],
        [ 'ASHCALLING', 'FIRE', 'CHA', 'fire', 'necrotic', 'BLIND', 'BURN', 'BLAST', 'CINDER', 'Smoke and ash that choke and blind.' ],
    ],
    DIVINE: [
        [ 'RADIANCE', 'HOLY', 'WIS', 'radiant', 'crit', 'BOLT', 'BLIND', 'BLAST', 'HOLY', 'The lantern\'s light, made a weapon.' ],
        [ 'BENEDICTION', 'HOLY', 'WIS', 'heal', 'saves', 'MEND', 'BLESS', 'RENEW', 'GRACE', 'Blessings and gentle healing.' ],
        [ 'SANCTUARY', 'HOLY', 'WIS', 'resist', 'block', 'SHIELD', 'FORTIFY', 'SHIELD', 'WARD', 'Walls of light around the faithful.' ],
        [ 'JUDGMENT', 'HOLY', 'CHA', 'radiant', 'critdmg', 'BOLT', 'EXPOSE', 'BLAST', 'VERDICT', 'Sentences passed and carried out.' ],
        [ 'ABSOLUTION', 'HOLY', 'WIS', 'heal', 'resist', 'CLEANSE', 'MEND', 'RENEW', 'PURITY', 'Washing away curse and wound.' ],
        [ 'LITANY', 'HOLY', 'CHA', 'saves', 'heal', 'BLESS', 'MEND', 'SILENCE', 'HYMN', 'Sacred words that steady the soul.' ],
        [ 'MARTYRDOM', 'HOLY', 'CON', 'hp', 'radiant', 'DRAIN', 'FORTIFY', 'BLAST', 'SACRIFICE', 'Pain given freely becomes power.' ],
        [ 'ZEALOTRY', 'HOLY', 'STR', 'dmg', 'radiant', 'EMPOWER', 'BOLT', 'BLAST', 'ZEAL', 'Faith as fury.' ],
        [ 'HALO RITES', 'HOLY', 'WIS', 'heal', 'block', 'SHIELD', 'RENEW', 'CLEANSE', 'HALO', 'Rings of light that keep thee whole.' ],
        [ 'DAWNSONG', 'HOLY', 'CHA', 'radiant', 'haste', 'QUICKEN', 'BOLT', 'BLAST', 'DAWN', 'The first light of morning, sung.' ],
    ],
    SHADOW: [
        [ 'UMBRAMANCY', 'SHADOW', 'INT', 'necrotic', 'dodge', 'BOLT', 'BLIND', 'BLAST', 'SHADOW', 'Darkness given edges.' ],
        [ 'NECROMANCY', 'SHADOW', 'INT', 'necrotic', 'leech', 'DRAIN', 'DOOM', 'BLAST', 'GRAVE', 'The craft of death, and what follows it.' ],
        [ 'HEXCRAFT', 'SHADOW', 'CHA', 'necrotic', 'saves', 'WEAKEN', 'EXPOSE', 'DOOM', 'HEX', 'Curses that wither strength and will.' ],
        [ 'NIGHT VEIL', 'SHADOW', 'DEX', 'dodge', 'crit', 'BLIND', 'FOCUS', 'SLEEP', 'VEIL', 'Hiding in plain sight.' ],
        [ 'SOUL RENDING', 'SHADOW', 'INT', 'necrotic', 'critdmg', 'BOLT', 'DRAIN', 'BLAST', 'SOUL', 'Tearing at the spirit itself.' ],
        [ 'GLOOMWEAVING', 'SHADOW', 'WIS', 'necrotic', 'resist', 'SLOW', 'SHIELD', 'BURN', 'GLOOM', 'Threads of dark that slow and smother.' ],
        [ 'DREAD', 'SHADOW', 'CHA', 'necrotic', 'crit', 'FEAR', 'WEAKEN', 'BLAST', 'DREAD', 'Terror as a spell.' ],
        [ 'ECLIPSE RITES', 'SHADOW', 'WIS', 'necrotic', 'radiant', 'BLIND', 'BOLT', 'BLAST', 'ECLIPSE', 'Light and dark, devouring each other.' ],
        [ 'SHADE BINDING', 'SHADOW', 'CHA', 'necrotic', 'leech', 'SILENCE', 'DRAIN', 'STUN', 'BIND', 'Shadows that grip and hold.' ],
        [ 'GRAVE WHISPERS', 'SHADOW', 'WIS', 'necrotic', 'saves', 'FEAR', 'DOOM', 'DRAIN', 'WHISPER', 'What the dead tell, and what they take.' ],
    ],
    NATURE: [
        [ 'VERDANCY', 'NATURE', 'WIS', 'heal', 'hp', 'MEND', 'RENEW', 'CLEANSE', 'BLOOM', 'Green, growing life.' ],
        [ 'THORNWEAVING', 'NATURE', 'DEX', 'thorns', 'dmg', 'BURN', 'BOLT', 'SLOW', 'THORN', 'Brambles summoned to tear.' ],
        [ 'BEASTCALLING', 'PHYSICAL', 'WIS', 'dmg', 'crit', 'BOLT', 'EMPOWER', 'BLAST', 'BEAST', 'Calling on the wild for aid.' ],
        [ 'SPORECRAFT', 'NATURE', 'INT', 'dmg', 'resist', 'BURN', 'SLEEP', 'WEAKEN', 'SPORE', 'Clouds of spores: venom and slumber.' ],
        [ 'ROOTBINDING', 'NATURE', 'CON', 'acb', 'hp', 'SLOW', 'STUN', 'FORTIFY', 'ROOT', 'Roots that hold fast.' ],
        [ 'BLOOMSONG', 'NATURE', 'CHA', 'heal', 'haste', 'BLESS', 'MEND', 'RENEW', 'PETAL', 'Songs that coax flowers and hope.' ],
        [ 'MOONWILD', 'COLD', 'WIS', 'cold', 'dodge', 'BOLT', 'QUICKEN', 'BLAST', 'MOON', 'Wild magic under the moon.' ],
        [ 'SWARMCRAFT', 'NATURE', 'DEX', 'dmg', 'haste', 'BURN', 'BLIND', 'BLAST', 'SWARM', 'Stinging, biting, countless.' ],
        [ 'BARKSKIN RITES', 'NATURE', 'CON', 'acb', 'block', 'FORTIFY', 'SHIELD', 'RENEW', 'BARK', 'Skin like the oldest oak.' ],
        [ 'SEASONCRAFT', 'NATURE', 'WIS', 'cold', 'fire', 'BOLT', 'BURN', 'BLAST', 'SEASON', 'Summer heat and winter bite.' ],
    ],
    ARCANE: [
        [ 'EVOCATION', 'ARCANE', 'INT', 'dmg', 'critdmg', 'BOLT', 'BLAST', 'BLAST', 'FORCE', 'Pure magical force.' ],
        [ 'ABJURATION', 'ARCANE', 'INT', 'resist', 'saves', 'SHIELD', 'CLEANSE', 'SHIELD', 'AEGIS', 'Wards, counters and protections.' ],
        [ 'CONJURATION', 'ARCANE', 'INT', 'dmg', 'mp', 'BOLT', 'MEND', 'BLAST', 'SUMMON', 'Calling things from elsewhere.' ],
        [ 'TRANSMUTATION', 'ARCANE', 'INT', 'acb', 'dmg', 'EMPOWER', 'WEAKEN', 'FORTIFY', 'ALTER', 'Changing what things are.' ],
        [ 'DIVINATION', 'ARCANE', 'WIS', 'crit', 'hit', 'FOCUS', 'EXPOSE', 'FOCUS', 'OMEN', 'Seeing the blow before it lands.' ],
        [ 'ENCHANTMENT', 'ARCANE', 'CHA', 'saves', 'crit', 'SLEEP', 'WEAKEN', 'STUN', 'CHARM', 'Bending minds with a word.' ],
        [ 'CHRONOMANCY', 'ARCANE', 'INT', 'haste', 'dodge', 'QUICKEN', 'SLOW', 'STUN', 'TIME', 'Hurrying friends, freezing foes.' ],
        [ 'RUNEWEAVING', 'ARCANE', 'INT', 'dmg', 'resist', 'SHIELD', 'BOLT', 'BLAST', 'RUNE', 'Power written into the air.' ],
        [ 'SPATIAL WARP', 'ARCANE', 'DEX', 'dodge', 'critdmg', 'BOLT', 'BLIND', 'BLAST', 'WARP', 'Folding space around the foe.' ],
        [ 'LEYLINE TAPPING', 'ARCANE', 'WIS', 'mp', 'dmg', 'EMPOWER', 'DRAIN', 'BLAST', 'LEY', 'Drawing on the world\'s veins of power.' ],
    ],
    MIND: [
        [ 'PSIONICS', 'ARCANE', 'INT', 'dmg', 'crit', 'BOLT', 'STUN', 'BLAST', 'PSI', 'The mind as a fist.' ],
        [ 'ILLUSION', 'ARCANE', 'CHA', 'dodge', 'crit', 'BLIND', 'FOCUS', 'FEAR', 'PHANTASM', 'What they see is not what is.' ],
        [ 'DREAMWEAVING', 'ARCANE', 'WIS', 'heal', 'saves', 'SLEEP', 'RENEW', 'DOOM', 'DREAM', 'Sleep, and the things in it.' ],
        [ 'MESMERISM', 'ARCANE', 'CHA', 'saves', 'dodge', 'SLEEP', 'SLOW', 'STUN', 'TRANCE', 'Swaying eyes and stilled limbs.' ],
        [ 'TELEKINESIS', 'PHYSICAL', 'INT', 'dmg', 'hit', 'BOLT', 'STUN', 'BLAST', 'KINETIC', 'Moving things with a thought.' ],
        [ 'WILLBREAKING', 'ARCANE', 'CHA', 'saves', 'critdmg', 'WEAKEN', 'SILENCE', 'DOOM', 'WILL', 'Crushing the will to fight.' ],
        [ 'CLAIRVOYANCE', 'ARCANE', 'WIS', 'hit', 'crit', 'FOCUS', 'EXPOSE', 'BOLT', 'SIGHT', 'Seeing weak points from afar.' ],
        [ 'MINDSHIELD', 'ARCANE', 'WIS', 'resist', 'saves', 'SHIELD', 'CLEANSE', 'FORTIFY', 'MINDWALL', 'A mind no curse can enter.' ],
        [ 'ECHO ARTS', 'ARCANE', 'CHA', 'dmg', 'haste', 'BOLT', 'SILENCE', 'BLAST', 'ECHO', 'Sound turned back on itself.' ],
        [ 'FEARCRAFT', 'SHADOW', 'CHA', 'necrotic', 'crit', 'FEAR', 'EXPOSE', 'BLAST', 'TERROR', 'Making foes flinch at shadows.' ],
    ],
    BLOOD: [
        [ 'HEMOMANCY', 'SHADOW', 'CON', 'leech', 'necrotic', 'DRAIN', 'BOLT', 'BLAST', 'BLOOD', 'Blood, called out of the body.' ],
        [ 'VITAE DRAIN', 'SHADOW', 'CON', 'leech', 'hp', 'DRAIN', 'DRAIN', 'DRAIN', 'VITAE', 'Their life, made thine.' ],
        [ 'FLESHCRAFT', 'PHYSICAL', 'CON', 'hp', 'acb', 'MEND', 'FORTIFY', 'RENEW', 'FLESH', 'Knitting wounds, hardening skin.' ],
        [ 'BLOODRAGE', 'PHYSICAL', 'STR', 'dmg', 'critdmg', 'EMPOWER', 'BOLT', 'BLAST', 'RAGE', 'Blood boiling into strength.' ],
        [ 'CRIMSON WARD', 'SHADOW', 'CON', 'block', 'leech', 'SHIELD', 'DRAIN', 'SHIELD', 'CRIMSON', 'A shield of thine own blood.' ],
        [ 'VEIN HEX', 'SHADOW', 'CHA', 'necrotic', 'leech', 'BURN', 'WEAKEN', 'DOOM', 'VEIN', 'Curses that run in the blood.' ],
        [ 'SANGUINE PACT', 'SHADOW', 'CHA', 'leech', 'dmg', 'DRAIN', 'EMPOWER', 'BLAST', 'PACT', 'Power, paid for in blood.' ],
        [ 'BONE SCULPTING', 'PHYSICAL', 'CON', 'acb', 'thorns', 'FORTIFY', 'BOLT', 'BLAST', 'BONE', 'Shaping bone into blade and wall.' ],
        [ 'PULSE ARTS', 'PHYSICAL', 'DEX', 'haste', 'heal', 'QUICKEN', 'MEND', 'STUN', 'PULSE', 'The rhythm of the heart, controlled.' ],
        [ 'HEARTFIRE', 'FIRE', 'CON', 'fire', 'hp', 'BURN', 'RENEW', 'BLAST', 'HEARTFIRE', 'The fire every heart carries.' ],
    ],
    CELESTIAL: [
        [ 'ASTROMANCY', 'ARCANE', 'INT', 'dmg', 'crit', 'BOLT', 'FOCUS', 'BLAST', 'ASTRAL', 'Reading and wielding the stars.' ],
        [ 'STARFALL', 'FIRE', 'INT', 'fire', 'critdmg', 'BOLT', 'BURN', 'BLAST', 'STAR', 'Pulling stars down from the sky.' ],
        [ 'LUNAR RITES', 'COLD', 'WIS', 'cold', 'heal', 'MEND', 'SLEEP', 'BLAST', 'LUNAR', 'The cool silver of the moon.' ],
        [ 'SOLAR FLARE', 'HOLY', 'CHA', 'radiant', 'fire', 'BLIND', 'BURN', 'BLAST', 'SOLAR', 'A piece of the sun, unleashed.' ],
        [ 'COSMIC WEAVE', 'ARCANE', 'WIS', 'resist', 'dmg', 'SHIELD', 'BOLT', 'BLAST', 'COSMIC', 'The fabric of the night sky.' ],
        [ 'COMET CALLING', 'FIRE', 'INT', 'fire', 'hit', 'BOLT', 'STUN', 'BLAST', 'COMET', 'A comet, aimed.' ],
        [ 'AURORA SONG', 'HOLY', 'CHA', 'heal', 'radiant', 'RENEW', 'BLESS', 'MEND', 'AURORA', 'Northern lights that soothe and shine.' ],
        [ 'GRAVITY WELL', 'PHYSICAL', 'INT', 'dmg', 'acb', 'SLOW', 'STUN', 'BLAST', 'GRAVITY', 'Weight beyond bearing.' ],
        [ 'VOID GAZING', 'SHADOW', 'WIS', 'necrotic', 'critdmg', 'FEAR', 'DOOM', 'BLAST', 'VOID', 'Staring into what lies between stars.' ],
        [ 'CONSTELLATION', 'ARCANE', 'WIS', 'crit', 'saves', 'BLESS', 'FOCUS', 'EMPOWER', 'SIGIL', 'The patterns of heroes in the sky.' ],
    ],
    PRIMAL: [
        [ 'SHAMANISM', 'LIGHTNING', 'WIS', 'lightning', 'heal', 'BOLT', 'MEND', 'BLAST', 'SPIRIT', 'Speaking with the spirits of the land.' ],
        [ 'TOTEMCRAFT', 'NATURE', 'WIS', 'heal', 'dmg', 'EMPOWER', 'RENEW', 'FORTIFY', 'TOTEM', 'Totems that guard and inspire.' ],
        [ 'ANCESTOR CALLS', 'HOLY', 'CHA', 'saves', 'radiant', 'BLESS', 'SHIELD', 'BOLT', 'ANCESTOR', 'The old ones answer.' ],
        [ 'WARCHANT', 'PHYSICAL', 'CHA', 'dmg', 'haste', 'EMPOWER', 'QUICKEN', 'FEAR', 'WARCRY', 'A chant that drives the blood to battle.' ],
        [ 'EARTHSHAKER', 'PHYSICAL', 'STR', 'dmg', 'acb', 'STUN', 'BOLT', 'BLAST', 'QUAKE', 'The ground itself rises up.' ],
        [ 'SPIRIT WALK', 'ARCANE', 'WIS', 'dodge', 'resist', 'FOCUS', 'CLEANSE', 'DRAIN', 'WALK', 'Stepping half into the spirit world.' ],
        [ 'STORMDRUM', 'LIGHTNING', 'CON', 'lightning', 'haste', 'BURN', 'STUN', 'BLAST', 'THUNDER', 'Drums that call the thunder.' ],
        [ 'WILD FURY', 'PHYSICAL', 'STR', 'dmg', 'crit', 'EMPOWER', 'BOLT', 'BLAST', 'FURY', 'The beast inside, let loose.' ],
        [ 'BONEDANCE', 'SHADOW', 'DEX', 'necrotic', 'dodge', 'DRAIN', 'FEAR', 'BLAST', 'BONEDANCE', 'A dance with the bones of the fallen.' ],
        [ 'SKYHUNTER', 'LIGHTNING', 'DEX', 'hit', 'crit', 'BOLT', 'EXPOSE', 'BLAST', 'TALON', 'Hunting from the high winds.' ],
    ],
};

export const SCHOOLS: SchoolDef[] = SCHOOL_CLASSES.flatMap((cls) => CLASS_ROWS[cls].map((r) => ({
    id: r[0].toLowerCase().replace(/ /g, '_'), name: r[0], cls, element: r[1], stat: r[2], substats: [ r[3], r[4] ],
    spells: [ r[5], r[6], r[7] ], word: r[8], blurb: r[9],
})));

export const getSchool = (id: string): SchoolDef | undefined => SCHOOLS.find((s) => s.id === id);
export const schoolsOf = (cls: SchoolClass): SchoolDef[] => SCHOOLS.filter((s) => s.cls === cls);

// ------------------------------------------------------------------------------ spells

export const RANKS = [ 'NOVICE', 'ADEPT', 'MASTER' ] as const;
/** School level needed for each rank. */
export const RANK_LEVELS = [ 1, 10, 20 ];

export const NOUNS: Record<SpellSubtype, [string, string, string]> = {
    BOLT: [ 'BOLT', 'LANCE', 'SPEAR' ], BLAST: [ 'BURST', 'NOVA', 'CATACLYSM' ], BURN: [ 'BRAND', 'SCOURGE', 'BLIGHT' ], DRAIN: [ 'SIPHON', 'LEECH', 'FEAST' ],
    MEND: [ 'MEND', 'RESTORE', 'MIRACLE' ], RENEW: [ 'RENEW', 'REBIRTH', 'EVERBLOOM' ], SHIELD: [ 'WARD', 'BULWARK', 'AEGIS' ], CLEANSE: [ 'CLEANSE', 'PURGE', 'ABSOLVE' ],
    EMPOWER: [ 'MIGHT', 'POWER', 'ASCENDANCE' ], QUICKEN: [ 'HASTE', 'SURGE', 'TIMESTEP' ], BLESS: [ 'BLESSING', 'BOON', 'GLORY' ], FORTIFY: [ 'SKIN', 'BASTION', 'CITADEL' ],
    FOCUS: [ 'FOCUS', 'CLARITY', 'TRUESIGHT' ],
    WEAKEN: [ 'SAP', 'WITHER', 'RUIN' ], EXPOSE: [ 'MARK', 'SUNDER', 'UNMAKING' ], SLOW: [ 'SNARE', 'MIRE', 'STASIS' ], DOOM: [ 'OMEN', 'DOOM', 'REQUIEM' ],
    STUN: [ 'JOLT', 'SHOCKWAVE', 'SHATTER' ], SLEEP: [ 'LULL', 'SLUMBER', 'OBLIVION' ], FEAR: [ 'FRIGHT', 'HORROR', 'NIGHTMARE' ], BLIND: [ 'FLASH', 'GLARE', 'DARKNESS' ],
    SILENCE: [ 'HUSH', 'MUTE', 'STILLNESS' ],
};

/** What a spell does when cast (the battle reads these). */
export interface SpellEffect {
    /** Magic damage, as a multiple of the hero's spell power. */
    damage?: number;
    /** Heal as % of max HP. */
    healPct?: number;
    /** Effect on the caster: id, turns, optional pool. */
    self?: { id: string; turns: number; pool?: number };
    /** Effect on the foe. */
    foe?: { id: string; turns: number; stacks?: number };
    /** Remove the caster's debuffs. */
    cleanse?: boolean;
}

export interface SchoolSpell {
    id: string;
    name: string;
    school: string;
    rank: number;
    type: SpellType;
    subtype: SpellSubtype;
    cost: number;
    effect: SpellEffect;
}

const SUBTYPE_COST: Record<SpellType, number> = { DAMAGE: 4, HEALING: 4, ENHANCE: 3, CURSE: 3, CONTROL: 5 };

/** The effect of a subtype at a rank (0-2) for an element. */
export const spellEffect = (sub: SpellSubtype, rank: number, element: Element): SpellEffect => {
    const p = [ 1, 1.6, 2.4 ][rank];
    const t = 2 + rank;
    switch (sub) {
        case 'BOLT': return { damage: 1.4 * p };
        case 'BLAST': return { damage: 2 * p };
        case 'BURN': return { damage: 0.7 * p, foe: { id: ELEMENT_DOT[element], turns: t + 1, stacks: 1 + rank } };
        case 'DRAIN': return { damage: 1.1 * p, healPct: 8 + rank * 6 };
        case 'MEND': return { healPct: 25 + rank * 15 };
        case 'RENEW': return { healPct: 10, self: { id: 'regen', turns: t + 2 } };
        case 'SHIELD': return { self: { id: 'barrier', turns: t + 2, pool: 20 + rank * 25 } };
        case 'CLEANSE': return { healPct: 12 + rank * 8, cleanse: true };
        case 'EMPOWER': return { self: { id: 'might', turns: t + 1 } };
        case 'QUICKEN': return { self: { id: 'haste', turns: t + 1 } };
        case 'BLESS': return { self: { id: 'bless', turns: t + 2 } };
        case 'FORTIFY': return { self: { id: 'fortify', turns: t } };
        case 'FOCUS': return { self: { id: 'focus', turns: t + 1 } };
        case 'WEAKEN': return { foe: { id: 'weakened', turns: t + 1 } };
        case 'EXPOSE': return { foe: { id: 'vulnerable', turns: t + 1 } };
        case 'SLOW': return { damage: 0.4 * p, foe: { id: 'slowed', turns: t + 1 } };
        case 'DOOM': return { foe: { id: 'doomed', turns: t + 2, stacks: 1 + rank } };
        case 'STUN': return { damage: 0.5 * p, foe: { id: 'stunned', turns: 1 } };
        case 'SLEEP': return { foe: { id: 'asleep', turns: t } };
        case 'FEAR': return { foe: { id: 'frightened', turns: t } };
        case 'BLIND': return { damage: 0.4 * p, foe: { id: 'blinded', turns: t } };
        case 'SILENCE': return { foe: { id: 'silenced', turns: t + 1 } };
    }
};

const spellName = (school: SchoolDef, sub: SpellSubtype, rank: number): string => `${school.word} ${NOUNS[sub][rank]}`;

export const schoolSpells = (school: SchoolDef): SchoolSpell[] => school.spells.map((sub, rank) => ({
    id: `${school.id}:${rank}`,
    name: spellName(school, sub, rank),
    school: school.id,
    rank,
    type: typeOf(sub),
    subtype: sub,
    cost: Math.round(SUBTYPE_COST[typeOf(sub)] * [ 1, 2.2, 4 ][rank]),
    effect: spellEffect(sub, rank, school.element),
}));

export const ALL_SPELLS: SchoolSpell[] = SCHOOLS.flatMap(schoolSpells);

// ------------------------------------------------------------------------------ progress

export const MAX_SCHOOL_LEVEL = 30;
export const MAX_ATTUNED = 3;

export interface Spellbook {
    attuned: string[];
    /** School experience by school id. */
    xp: Record<string, number>;
}

export const createSpellbook = (): Spellbook => ({ attuned: [], xp: {} });

/** XP to reach a school level from 1. */
export const xpForSchoolLevel = (level: number): number => Math.round(20 * (level - 1) ** 1.6);

export const schoolLevel = (xp: number): number => {
    let lvl = 1;
    while (lvl < MAX_SCHOOL_LEVEL && xp >= xpForSchoolLevel(lvl + 1)) {
        lvl++;
    }
    return lvl;
};

export const attune = (book: Spellbook, id: string): { ok: boolean; message: string } => {
    const school = getSchool(id);
    if (!school) {
        return { ok: false, message: 'No such school.' };
    }
    if (book.attuned.includes(id)) {
        return { ok: false, message: `Thou art already attuned to ${school.name}.` };
    }
    if (book.attuned.length >= MAX_ATTUNED) {
        return { ok: false, message: `Thou mayest attune only ${MAX_ATTUNED} schools. Release one first.` };
    }
    book.attuned.push(id);
    return { ok: true, message: `Thou art attuned to ${school.name}.` };
};

export const release = (book: Spellbook, id: string): void => {
    book.attuned = book.attuned.filter((s) => s !== id);
};

/** Spells the hero can cast: every unlocked rank of every attuned school. */
export const castableSpells = (book: Spellbook): SchoolSpell[] => book.attuned.flatMap((id) => {
    const school = getSchool(id);
    if (!school) {
        return [];
    }
    const lvl = schoolLevel(book.xp[id] ?? 0);
    return schoolSpells(school).filter((sp) => lvl >= RANK_LEVELS[sp.rank]);
});

/** School XP for casting: more for higher ranks. Returns whether the school levelled up. */
export const gainSchoolXp = (book: Spellbook, id: string, rank: number): boolean => {
    const before = schoolLevel(book.xp[id] ?? 0);
    book.xp[id] = (book.xp[id] ?? 0) + 4 + rank * 3;
    return schoolLevel(book.xp[id]) > before;
};

/**
 * Passive substats from every school studied (attuned or not): each school gives a third of
 * its level as % to each of its two substats (flat substats like hp and acb scale differently).
 */
export const schoolMods = (book: Spellbook | undefined): StatMods => {
    const out: StatMods = {};
    if (!book) {
        return out;
    }
    for (const [ id, xp ] of Object.entries(book.xp)) {
        const school = getSchool(id);
        const lvl = schoolLevel(xp);
        if (!school || lvl < 2) {
            continue;
        }
        for (const key of school.substats) {
            const amount = key === 'hp' ? lvl * 2 : key === 'mp' ? lvl : key === 'acb' || key === 'hit' ? Math.floor(lvl / 6) : key === 'thorns' ? lvl : Math.floor(lvl / 3);
            if (amount > 0) {
                out[key] = (out[key] ?? 0) + amount;
            }
        }
    }
    return out;
};

/** Spell power: the base magic damage before the spell's multiplier. */
export const spellPower = (heroLevel: number, maxMp: number, statMod: number, schoolLvl: number): number =>
    Math.round((5 + heroLevel * 2.2 + maxMp * 0.12) * (1 + statMod * 0.06) * (1 + schoolLvl * 0.02));
