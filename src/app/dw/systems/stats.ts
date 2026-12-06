/**
 * Substats contributed by gear, gems, runes, sets, buffs, jobs, races, companions and
 * paragon mastery. See docs/COMBAT_EFFECTS.md.
 *
 * How each key maps onto Dragon Warrior's combat:
 * - hit: flat attack power      - acb: flat defense power   - hp: flat max HP
 * - dmg: % damage dealt         - resist: % damage taken reduction
 * - crit: % chance of an excellent move  - critdmg: % extra damage on an excellent move
 * - dodge: % chance to dodge an enemy attack  - block: % chance to halve an enemy hit
 * - leech: % of damage dealt healed  - haste: % chance of a second attack
 * - thorns: flat damage dealt back to attackers
 * - mf / gf / xp: % magic find / gold find / experience bonus
 * - heal: % more healing received  - saves: % chance to resist enemy spells
 * - fire / cold / lightning / necrotic / radiant: % bonus elemental damage (added to dmg)
 * - str / agi / int / wil / sta / fai: primary attributes, turned into sub-attributes by attributes.ts
 * - the rest (mastery, overpower, conditional damage, defence and resistances): docs/STATS_AND_EFFECTS.md
 */
export const SUBSTAT_KEYS = [
    'hit', 'acb', 'hp', 'mp', 'dmg', 'resist', 'crit', 'critdmg', 'dodge', 'block',
    'leech', 'haste', 'thorns', 'mf', 'gf', 'xp', 'heal', 'saves',
    'fire', 'cold', 'lightning', 'necrotic', 'radiant',
    // primary attributes (see attributes.ts): each point grants sub-attributes
    'str', 'agi', 'int', 'wil', 'sta', 'fai',
    // offense: secondary ratings and conditional damage buckets
    'mastery', 'versatility', 'overpower', 'overpowerDmg', 'vulnDmg', 'ccDmg', 'injuredDmg',
    'healthyDmg', 'eliteDmg', 'bossDmg', 'closeDmg', 'distantDmg', 'dotDmg', 'physical', 'poison',
    'armorPen', 'luckyHit', 'cdr', 'resourceGen', 'spellPower',
    // defense
    'parry', 'drClose', 'drDistant', 'drElite', 'fortify', 'barrier', 'tenacity', 'regen', 'hpOnKill',
    // resistances by element
    'resFire', 'resCold', 'resShock', 'resShadow', 'resHoly', 'resPoison',
] as const;

export type SubstatKey = typeof SUBSTAT_KEYS[number];

export type StatMods = Partial<Record<SubstatKey, number>>;

/** Families shown on the character's stat sheet. */
export const STAT_CATEGORIES = [ 'ATTRIBUTES', 'OFFENSE', 'CONDITIONAL', 'DEFENSE', 'RESISTANCE', 'UTILITY' ] as const;
export type StatCategory = typeof STAT_CATEGORIES[number];

export interface SubstatInfo {
    name: string;
    unit: '%' | 'flat';
    cap: number;
    category: StatCategory;
    /** One line on what the stat does. */
    description: string;
}

const info = (name: string, unit: '%' | 'flat', cap: number, category: StatCategory, description: string): SubstatInfo =>
    ({ name, unit, cap, category, description });

export const SUBSTATS: Record<SubstatKey, SubstatInfo> = {
    hit: info('ACCURACY', 'flat', 30, 'OFFENSE', 'Flat attack power added to every blow.'),
    acb: info('ARMOUR', 'flat', 30, 'DEFENSE', 'Flat defence power.'),
    hp: info('MAX HP', 'flat', 99999, 'DEFENSE', 'Flat maximum health.'),
    mp: info('MAX MP', 'flat', 9999, 'UTILITY', 'Flat maximum mana.'),
    dmg: info('DAMAGE', '%', 500, 'OFFENSE', 'All damage dealt.'),
    resist: info('RESIST ALL', '%', 60, 'DEFENSE', 'Less damage taken from every source.'),
    crit: info('CRIT CHANCE', '%', 50, 'OFFENSE', 'Chance of an excellent move.'),
    critdmg: info('CRIT DAMAGE', '%', 300, 'OFFENSE', 'Extra damage on an excellent move.'),
    dodge: info('DODGE', '%', 40, 'DEFENSE', 'Chance to avoid a physical attack.'),
    block: info('BLOCK', '%', 40, 'DEFENSE', 'Chance to halve a physical hit.'),
    leech: info('LIFESTEAL', '%', 20, 'OFFENSE', 'Share of damage dealt healed.'),
    haste: info('HASTE', '%', 50, 'OFFENSE', 'Chance of a second strike; faster time gauge.'),
    thorns: info('THORNS', 'flat', 9999, 'DEFENSE', 'Damage dealt back to attackers.'),
    mf: info('MAGIC FIND', '%', 400, 'UTILITY', 'Better loot rarity.'),
    gf: info('GOLD FIND', '%', 400, 'UTILITY', 'More gold from foes.'),
    xp: info('XP BONUS', '%', 200, 'UTILITY', 'More experience.'),
    heal: info('HEALING', '%', 200, 'UTILITY', 'More healing received.'),
    saves: info('SAVES', '%', 50, 'DEFENSE', 'Chance to resist enemy spells.'),
    fire: info('FIRE DMG', '%', 300, 'OFFENSE', 'Bonus fire damage.'),
    cold: info('COLD DMG', '%', 300, 'OFFENSE', 'Bonus cold damage.'),
    lightning: info('SHOCK DMG', '%', 300, 'OFFENSE', 'Bonus lightning damage.'),
    necrotic: info('SHADOW DMG', '%', 300, 'OFFENSE', 'Bonus shadow damage.'),
    radiant: info('HOLY DMG', '%', 300, 'OFFENSE', 'Bonus holy damage.'),

    str: info('STRENGTH', 'flat', 2000, 'ATTRIBUTES', 'Attack power, armour and physical damage.'),
    agi: info('AGILITY', 'flat', 2000, 'ATTRIBUTES', 'Crit chance, dodge and haste.'),
    int: info('INTELLECT', 'flat', 2000, 'ATTRIBUTES', 'Spell power, mana and resist all.'),
    wil: info('WILLPOWER', 'flat', 2000, 'ATTRIBUTES', 'Healing, overpower, resource and regen.'),
    sta: info('STAMINA', 'flat', 2000, 'ATTRIBUTES', 'Max HP and fortify.'),
    fai: info('FAITH', 'flat', 2000, 'ATTRIBUTES', 'Holy damage, saves and tenacity.'),

    mastery: info('MASTERY', '%', 60, 'OFFENSE', 'Amplifies every damage % bonus.'),
    versatility: info('VERSATILITY', '%', 40, 'OFFENSE', 'More damage dealt; half as much less taken.'),
    overpower: info('OVERPOWER', '%', 30, 'OFFENSE', 'Chance a hit overpowers for +50% damage.'),
    overpowerDmg: info('OVERPOWER DMG', '%', 300, 'OFFENSE', 'Extra damage on an overpowering hit.'),
    vulnDmg: info('VULNERABLE DMG', '%', 200, 'CONDITIONAL', 'Damage to vulnerable foes.'),
    ccDmg: info('CONTROL DMG', '%', 200, 'CONDITIONAL', 'Damage to stunned, frozen or held foes.'),
    injuredDmg: info('INJURED DMG', '%', 200, 'CONDITIONAL', 'Damage to foes under 35% health.'),
    healthyDmg: info('HEALTHY DMG', '%', 200, 'CONDITIONAL', 'Damage while above 80% health.'),
    eliteDmg: info('ELITE DMG', '%', 200, 'CONDITIONAL', 'Damage to elites and champions.'),
    bossDmg: info('BOSS DMG', '%', 200, 'CONDITIONAL', 'Damage to bosses and tyrants.'),
    closeDmg: info('CLOSE DMG', '%', 200, 'CONDITIONAL', 'Damage with melee weapons.'),
    distantDmg: info('DISTANT DMG', '%', 200, 'CONDITIONAL', 'Damage with bows, guns and staves.'),
    dotDmg: info('DOT DMG', '%', 300, 'CONDITIONAL', 'Damage of burns, bleeds and poisons dealt.'),
    physical: info('PHYSICAL DMG', '%', 300, 'OFFENSE', 'Bonus physical damage.'),
    poison: info('POISON DMG', '%', 300, 'OFFENSE', 'Bonus poison damage.'),
    armorPen: info('ARMOUR PEN', '%', 75, 'OFFENSE', 'Ignores this share of a foe\'s armour.'),
    luckyHit: info('LUCKY HIT', '%', 40, 'OFFENSE', 'Chance a hit leaves the foe vulnerable.'),
    cdr: info('COOLDOWN RED', '%', 40, 'UTILITY', 'Spells cost less mana.'),
    resourceGen: info('RESOURCE GEN', '%', 200, 'UTILITY', 'Faster fury and mana regeneration.'),
    spellPower: info('SPELL POWER', '%', 300, 'OFFENSE', 'Damage and healing of spells.'),

    parry: info('PARRY', '%', 25, 'DEFENSE', 'Chance to turn aside a physical hit.'),
    drClose: info('DR CLOSE', '%', 40, 'DEFENSE', 'Less damage from physical attacks.'),
    drDistant: info('DR DISTANT', '%', 40, 'DEFENSE', 'Less damage from spells and breath.'),
    drElite: info('DR ELITE', '%', 40, 'DEFENSE', 'Less damage from bosses and elites.'),
    fortify: info('FORTIFY', '%', 100, 'DEFENSE', '15% less damage while health is at or under this %.'),
    barrier: info('BARRIER', '%', 50, 'DEFENSE', 'Start each battle shielded by this % of max HP.'),
    tenacity: info('TENACITY', '%', 60, 'DEFENSE', 'Shorter and resisted crowd control.'),
    regen: info('REGENERATION', '%', 10, 'DEFENSE', 'Heals this % of max HP each turn.'),
    hpOnKill: info('HP ON KILL', 'flat', 9999, 'DEFENSE', 'Health restored when a foe falls.'),

    resFire: info('FIRE RES', '%', 70, 'RESISTANCE', 'Less fire damage taken.'),
    resCold: info('COLD RES', '%', 70, 'RESISTANCE', 'Less cold damage taken.'),
    resShock: info('SHOCK RES', '%', 70, 'RESISTANCE', 'Less lightning damage taken.'),
    resShadow: info('SHADOW RES', '%', 70, 'RESISTANCE', 'Less shadow damage taken.'),
    resHoly: info('HOLY RES', '%', 70, 'RESISTANCE', 'Less holy damage taken.'),
    resPoison: info('POISON RES', '%', 70, 'RESISTANCE', 'Less poison damage taken.'),
};

/** The stat keys of one family, in sheet order. */
export const statsInCategory = (category: StatCategory): SubstatKey[] =>
    SUBSTAT_KEYS.filter((key) => SUBSTATS[key].category === category);

/** Temporary combat effects may push these keys past their gear cap, up to these values. */
export const COMBAT_CAPS: StatMods = { crit: 75, dodge: 60, haste: 75, resist: 75, overpower: 50, tenacity: 80, parry: 40 };

/**
 * Adds any number of modifier sets together into a new object.
 */
export const addMods = (...mods: (StatMods | undefined)[]): StatMods => {
    const result: StatMods = {};
    for (const m of mods) {
        if (!m) {
            continue;
        }
        for (const key of Object.keys(m) as SubstatKey[]) {
            const value = m[key] ?? 0;
            if (value !== 0) {
                result[key] = (result[key] ?? 0) + value;
            }
        }
    }
    return result;
};

/** Multiplies every value in a modifier set. */
export const scaleMods = (mods: StatMods, factor: number): StatMods => {
    const result: StatMods = {};
    for (const key of Object.keys(mods) as SubstatKey[]) {
        result[key] = (mods[key] ?? 0) * factor;
    }
    return result;
};

/**
 * Clamps each value to its gear cap (or combat cap when <code>combat</code> is true).
 */
export const capMods = (mods: StatMods, combat = false): StatMods => {
    const result: StatMods = {};
    for (const key of Object.keys(mods) as SubstatKey[]) {
        const cap = combat ? COMBAT_CAPS[key] ?? SUBSTATS[key].cap : SUBSTATS[key].cap;
        result[key] = Math.min(mods[key] ?? 0, cap);
    }
    return result;
};

export const getMod = (mods: StatMods, key: SubstatKey): number => mods[key] ?? 0;

/** Total elemental bonus, which is folded into damage dealt. */
export const elementalBonus = (mods: StatMods): number =>
    getMod(mods, 'fire') + getMod(mods, 'cold') + getMod(mods, 'lightning') +
    getMod(mods, 'necrotic') + getMod(mods, 'radiant');

/** A short human readable string such as "+3 ACCURACY, +5% DAMAGE". */
export const describeMods = (mods: StatMods): string => {
    return (Object.keys(mods) as SubstatKey[])
        .filter((key) => (mods[key] ?? 0) !== 0)
        .map((key) => {
            const info = SUBSTATS[key];
            const value = Math.round((mods[key] ?? 0) * 10) / 10;
            return `+${value}${info.unit === '%' ? '%' : ''} ${info.name}`;
        })
        .join(', ');
};
