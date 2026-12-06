/**
 * Primary attributes and the sub-attributes they grant. See docs/STATS_AND_EFFECTS.md.
 *
 * Attribute points come from gear (weapons, armour, rings, necks, artifacts and relics, through
 * slot implicits, affixes and enhancement), legendary powers and buffs. The hero's base stats
 * stay the classic ones, so a fresh hero is exactly as in Dragon Warrior. They ride along with every other stat in
 * {@link StatMods} under the keys str, agi, int, wil, sta and fai; {@link withAttributes}
 * turns each point into its sub-attributes so combat only has to read the sub-stats.
 *
 * Dragon Warrior's own strength and agility are left alone: they still drive the classic
 * damage and turn-order formulas. These attributes are bonus points on top.
 */
import { StatMods, SubstatKey, addMods, scaleMods } from './stats';

export const ATTRIBUTE_KEYS = [ 'str', 'agi', 'int', 'wil', 'sta', 'fai' ] as const;
export type AttributeKey = typeof ATTRIBUTE_KEYS[number];

export interface AttributeDef {
    key: AttributeKey;
    name: string;
    short: string;
    description: string;
    /** Sub-attributes granted per point. */
    perPoint: StatMods;
    /** Classes that lean on this attribute (their main stat). */
    primaryFor: string[];
}

export const ATTRIBUTES: Record<AttributeKey, AttributeDef> = {
    str: {
        key: 'str', name: 'STRENGTH', short: 'STR',
        description: 'Raw might. Heavy weapons, plate and shields.',
        perPoint: { hit: 0.1, acb: 0.05, physical: 0.2 },
        primaryFor: [ 'hero', 'warden', 'berserker', 'vanguard', 'runeblade', 'wyrmlancer', 'dreadknight', 'puppeteer' ],
    },
    agi: {
        key: 'agi', name: 'AGILITY', short: 'AGI',
        description: 'Speed and precision. Blades, bows and leather.',
        perPoint: { crit: 0.04, dodge: 0.03, haste: 0.03 },
        primaryFor: [ 'strider', 'shade', 'ascetic', 'ronin', 'shinobi', 'bladedancer', 'corsair', 'voidhunter', 'beastcaller' ],
    },
    int: {
        key: 'int', name: 'INTELLECT', short: 'INT',
        description: 'Arcane learning. Spell power, mana and wards.',
        perPoint: { spellPower: 0.2, mp: 0.5, resist: 0.02 },
        primaryFor: [ 'arcanist', 'pactbound', 'necromancer', 'summoner', 'artificer', 'stormcaller' ],
    },
    wil: {
        key: 'wil', name: 'WILLPOWER', short: 'WIL',
        description: 'Inner resolve. Healing, overpower and resource.',
        perPoint: { heal: 0.15, overpowerDmg: 0.25, resourceGen: 0.1, regen: 0.005 },
        primaryFor: [ 'cantor', 'verdant', 'wildblood', 'scalesage', 'bladedancer' ],
    },
    sta: {
        key: 'sta', name: 'STAMINA', short: 'STA',
        description: 'Endurance. Health and staying power.',
        perPoint: { hp: 2, fortify: 0.1 },
        primaryFor: [],
    },
    fai: {
        key: 'fai', name: 'FAITH', short: 'FAI',
        description: 'Devotion. Holy damage, saves and tenacity.',
        perPoint: { radiant: 0.2, saves: 0.05, tenacity: 0.05 },
        primaryFor: [ 'chaplain', 'sunwarden', 'runeblade' ],
    },
};

/** Sub-attributes granted by the attribute points in a set of modifiers. */
export const attributeMods = (mods: StatMods): StatMods =>
    addMods(...ATTRIBUTE_KEYS.map((key) => {
        const points = mods[key] ?? 0;
        return points ? scaleMods(ATTRIBUTES[key].perPoint, points) : undefined;
    }));

/** The modifiers plus the sub-attributes their attribute points grant (attribute points are kept). */
export const withAttributes = (mods: StatMods): StatMods => addMods(mods, attributeMods(mods));

/** "+0.1 ACCURACY" style lines for what one point of an attribute grants. */
export const attributeBreakdown = (key: AttributeKey): [SubstatKey, number][] =>
    Object.entries(ATTRIBUTES[key].perPoint) as [SubstatKey, number][];

/** The attributes a job leans on (its main stats). */
export const mainAttributesFor = (job: string | undefined): AttributeKey[] =>
    job ? ATTRIBUTE_KEYS.filter((key) => ATTRIBUTES[key].primaryFor.includes(job)) : [];
