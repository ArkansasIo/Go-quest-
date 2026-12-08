/**
 * Nine-slot talisman/charm system. Talismans are independent of armour and relic slots,
 * persist in ExtSave, and contribute their stat rolls to the normal derived-stat pipeline.
 */
import { StatMods, SubstatKey, addMods, describeMods } from './stats';
import { Sockets, socketableMods } from './sockets';

export const TALISMAN_SLOT_COUNT = 9;
export const TALISMAN_SLOTS = [
    'CHARM I', 'CHARM II', 'CHARM III', 'CHARM IV', 'CHARM V',
    'CHARM VI', 'CHARM VII', 'CHARM VIII', 'CHARM IX',
] as const;
export type TalismanSlot = typeof TALISMAN_SLOTS[number];
export type TalismanRarity = 'MAGIC' | 'RARE' | 'LEGENDARY' | 'MYTHIC';

export interface TalismanAttributeScores {
    str: number;
    agi: number;
    int: number;
    wil: number;
    sta: number;
    fai: number;
}

export interface TalismanEffect {
    id: string;
    name: string;
    description: string;
    mods: StatMods;
}

export interface Talisman {
    id: string;
    name: string;
    rarity: TalismanRarity;
    itemLevel: number;
    combatPower: number;
    /** Blacksmith upgrade rank; legacy saves default to zero. */
    enhancementLevel?: number;
    /** One socket below item level 360; two from item level 360 onward. */
    gemSockets?: Sockets;
    primaryStats: StatMods;
    subStats: StatMods;
    attributes: TalismanAttributeScores;
    subAttributes: StatMods;
    effect: TalismanEffect;
    createdAt: number;
}

export type TalismanLoadout = Partial<Record<TalismanSlot, string>>;

export interface TalismanPreset {
    name: string;
    equipped: TalismanLoadout;
}

export interface TalismanState {
    inventory: Talisman[];
    equipped: TalismanLoadout;
    /** Optional named snapshots; absent in older saves. */
    presets?: TalismanPreset[];
}

export const createTalismanState = (): TalismanState => ({ inventory: [], equipped: {}, presets: [] });

const clampLevel = (level: number): number => Math.max(1, Math.min(720, Math.floor(level || 1)));
const round = (n: number): number => Math.round(n * 10) / 10;

const ATTRIBUTE_KEYS: (keyof TalismanAttributeScores)[] = [ 'str', 'agi', 'int', 'wil', 'sta', 'fai' ];
const PRIMARY_POOL: SubstatKey[] = [ 'hit', 'acb', 'hp', 'mp', 'dmg', 'resist', 'crit', 'critdmg', 'dodge', 'block' ];
const SUBSTAT_POOL: SubstatKey[] = [
    'mastery', 'versatility', 'overpower', 'overpowerDmg', 'vulnDmg', 'ccDmg', 'eliteDmg',
    'bossDmg', 'physical', 'poison', 'armorPen', 'luckyHit', 'cdr', 'resourceGen', 'spellPower',
    'parry', 'drClose', 'drDistant', 'drElite', 'fortify', 'barrier', 'tenacity', 'regen',
    'resFire', 'resCold', 'resShock', 'resShadow', 'resHoly', 'resPoison', 'leech', 'haste',
    'thorns', 'mf', 'gf', 'xp', 'heal', 'saves',
];

const EFFECTS: TalismanEffect[] = [
    { id: 'astral_resonance', name: 'Astral Resonance', description: 'Gain bonus spell power and cooldown recovery.', mods: { spellPower: 8, cdr: 2 } },
    { id: 'blood_oath', name: 'Blood Oath', description: 'Gain damage and life steal while in combat.', mods: { dmg: 6, leech: 1.5 } },
    { id: 'stone_ward', name: 'Stone Ward', description: 'Increase armour and close-range mitigation.', mods: { acb: 12, drClose: 3 } },
    { id: 'hunters_instinct', name: "Hunter's Instinct", description: 'Improve critical strikes and damage against elites.', mods: { crit: 2, eliteDmg: 5 } },
    { id: 'phoenix_heart', name: 'Phoenix Heart', description: 'Increase maximum health and regeneration.', mods: { hp: 80, regen: 1 } },
    { id: 'fortune_thread', name: 'Fortune Thread', description: 'Improve experience and magic find.', mods: { xp: 4, mf: 5 } },
    { id: 'storm_circuit', name: 'Storm Circuit', description: 'Increase lightning damage and lucky hit.', mods: { lightning: 7, luckyHit: 2 } },
    { id: 'unyielding_mind', name: 'Unyielding Mind', description: 'Increase tenacity and all resistance.', mods: { tenacity: 4, resist: 3 } },
    { id: 'void_hunger', name: 'Void Hunger', description: 'Increase shadow damage and damage against bosses.', mods: { necrotic: 7, bossDmg: 4 } },
];

const rarityScale: Record<TalismanRarity, number> = { MAGIC: 1, RARE: 1.35, LEGENDARY: 1.8, MYTHIC: 2.4 };
const rarityAffixes: Record<TalismanRarity, number> = { MAGIC: 2, RARE: 3, LEGENDARY: 4, MYTHIC: 5 };
const statWeight: Partial<Record<SubstatKey, number>> = {
    hp: 0.035, mp: 0.05, hit: 1.8, acb: 1.5, crit: 2.4, critdmg: 0.7,
    dmg: 2.2, resist: 1.8, str: 2, agi: 2, int: 2, wil: 2, sta: 2, fai: 2,
    xp: 0.8, mf: 0.7, gf: 0.5, haste: 1.8, cdr: 2.1, spellPower: 1.5,
};

const powerOf = (mods: StatMods): number => {
    const statPower = Object.entries(mods).reduce((sum, [ key, value ]) =>
        sum + Math.abs(value ?? 0) * (statWeight[key as SubstatKey] ?? 1), 0);
    return Math.max(1, Math.round(statPower));
};

export const talismanMods = (talisman: Talisman): StatMods =>
    addMods(talisman.primaryStats, talisman.subStats, talisman.subAttributes, talisman.effect.mods,
        Object.fromEntries(ATTRIBUTE_KEYS.map((key) => [ key, talisman.attributes[key] ])),
        ...(talisman.gemSockets ?? []).filter((id): id is string => !!id).map(socketableMods));

export const equippedTalismanMods = (state: TalismanState): StatMods => {
    const byId = new Map(state.inventory.map((item) => [ item.id, item ]));
    return addMods(...TALISMAN_SLOTS.map((slot) => {
        const id = state.equipped[slot];
        const talisman = id ? byId.get(id) : undefined;
        return talisman ? talismanMods(talisman) : {};
    }));
};

export const talismanDisplay = (t: Talisman): string =>
    `${t.rarity} ${t.name} · iLvl ${t.itemLevel} · ${t.combatPower.toLocaleString()} CP`;

export const describeTalisman = (t: Talisman): string[] => [
    `ITEM LEVEL ${t.itemLevel}  |  COMBAT POWER ${t.combatPower.toLocaleString()}  |  TEMPER +${t.enhancementLevel ?? 0}`,
    `GEM SOCKETS: ${(t.gemSockets ?? []).map((id) => id ? id.toUpperCase() : 'EMPTY').join(', ') || 'NONE'}`,
    `RARITY: ${t.rarity}`,
    `PRIMARY: ${describeMods(t.primaryStats) || '—'}`,
    `SUB-STATS: ${describeMods(t.subStats) || '—'}`,
    `ATTRIBUTES: ${ATTRIBUTE_KEYS.map((key) => `+${t.attributes[key]} ${key.toUpperCase()}`).join(', ')}`,
    `SUB-ATTRIBUTES: ${describeMods(t.subAttributes) || '—'}`,
    `POWER: ${t.effect.name} — ${t.effect.description}`,
    `POWER BONUS: ${describeMods(t.effect.mods) || '—'}`,
];

/** Generate a deterministic-shape item; callers inject the game's RNG. */
export const createTalisman = (
    level: number,
    rarity: TalismanRarity,
    random: () => number = Math.random,
    now = Date.now(),
): Talisman => {
    const itemLevel = clampLevel(level);
    const scale = Math.max(1, itemLevel / 10) * rarityScale[rarity];
    const take = <T>(pool: T[], count: number): T[] => {
        const copy = [ ...pool ];
        const result: T[] = [];
        while (copy.length && result.length < count) {
            const index = Math.min(copy.length - 1, Math.floor(random() * copy.length));
            result.push(copy.splice(index, 1)[0]);
        }
        return result;
    };
    const roll = (key: SubstatKey, factor: number): number => {
        const percent = [ 'dmg', 'resist', 'crit', 'critdmg', 'dodge', 'block', 'mastery', 'versatility',
            'overpower', 'overpowerDmg', 'cdr', 'haste', 'spellPower', 'mf', 'gf', 'xp', 'leech',
            'fortify', 'barrier', 'tenacity', 'regen', 'parry', 'fire', 'cold', 'lightning', 'necrotic', 'radiant',
            'physical', 'poison', 'armorPen', 'luckyHit', 'drClose', 'drDistant', 'drElite', 'resFire', 'resCold',
            'resShock', 'resShadow', 'resHoly', 'resPoison', 'overpower', 'overpowerDmg', 'vulnDmg', 'ccDmg',
            'injuredDmg', 'healthyDmg', 'eliteDmg', 'bossDmg', 'closeDmg', 'distantDmg', 'dotDmg', 'resourceGen', 'saves' ].includes(key);
        return round((1 + random() * 2.5) * scale * factor * (percent ? 0.1 : 1));
    };
    const primaryStats: StatMods = {};
    const subStats: StatMods = {};
    const subAttributes: StatMods = {};
    for (const key of take(PRIMARY_POOL, 2)) primaryStats[key] = roll(key, 1.5);
    for (const key of take(SUBSTAT_POOL, rarityAffixes[rarity])) subStats[key] = roll(key, 0.85);
    for (const key of take(ATTRIBUTE_KEYS, 2)) subAttributes[key] = round(scale * (0.2 + random() * 0.35));
    const attributes: TalismanAttributeScores = { str: 0, agi: 0, int: 0, wil: 0, sta: 0, fai: 0 };
    for (const key of take(ATTRIBUTE_KEYS, 2)) attributes[key] = Math.max(1, Math.round(scale * (0.25 + random() * 0.5)));
    const effect = EFFECTS[Math.min(EFFECTS.length - 1, Math.floor(random() * EFFECTS.length))];
    const id = `talisman-${now.toString(36)}-${Math.floor(random() * 0xffffff).toString(36)}`;
    const draft: Talisman = {
        id, enhancementLevel: 0, name: `${[ 'Ashen', 'Astral', 'Runebound', 'Eclipse', 'Dawnforged', 'Umbral' ][Math.floor(random() * 6)]} ${[ 'Charm', 'Sigil', 'Talisman', 'Seal', 'Idol' ][Math.floor(random() * 5)]}`,
        rarity, itemLevel, combatPower: 0, primaryStats, subStats, attributes, subAttributes,
        effect: { ...effect, mods: { ...effect.mods } }, createdAt: now,
    };
    draft.combatPower = powerOf(talismanMods(draft));
    return draft;
};


/** Recalculate displayed power after a stat mutation. */
export const refreshTalismanPower = (t: Talisman): Talisman => ({ ...t, combatPower: powerOf(talismanMods(t)) });

/** Temper a charm. Each rank strengthens its rolled stats by 5%; item level is unchanged. */
export const upgradeTalismanItem = (t: Talisman): Talisman => {
    const nextRank = (t.enhancementLevel ?? 0) + 1;
    const factor = 1.05;
    const scaleMods = (mods: StatMods): StatMods => Object.fromEntries(
        Object.entries(mods).map(([ key, value ]) => [ key, round((value ?? 0) * factor) ]),
    );
    const attributes = { ...t.attributes };
    for (const key of ATTRIBUTE_KEYS) if (attributes[key] > 0) attributes[key] += Math.max(1, Math.round(attributes[key] * 0.05));
    return refreshTalismanPower({
        ...t, enhancementLevel: nextRank, attributes,
        primaryStats: scaleMods(t.primaryStats), subStats: scaleMods(t.subStats),
        subAttributes: scaleMods(t.subAttributes),
        effect: { ...t.effect, mods: scaleMods(t.effect.mods) },
    });
};

/** Add one new secondary affix, up to three bonus enchantments beyond the rarity baseline. */
export const enchantTalismanItem = (t: Talisman, random: () => number = Math.random): Talisman | undefined => {
    const current = Object.keys(t.subStats) as SubstatKey[];
    if (current.length >= rarityAffixes[t.rarity] + 3) return undefined;
    const available = SUBSTAT_POOL.filter((key) => !current.includes(key));
    if (!available.length) return undefined;
    const key = available[Math.min(available.length - 1, Math.floor(random() * available.length))];
    const percent = [ 'dmg','resist','crit','critdmg','dodge','block','mastery','versatility','overpower','overpowerDmg','cdr','haste','spellPower','mf','gf','xp','leech','fortify','barrier','tenacity','regen','parry','fire','cold','lightning','necrotic','radiant','physical','poison','armorPen','luckyHit','drClose','drDistant','drElite','resFire','resCold','resShock','resShadow','resHoly','resPoison','vulnDmg','ccDmg','eliteDmg','bossDmg','resourceGen','saves' ].includes(key);
    const value = round((1 + random() * 2) * Math.max(1, t.itemLevel / 10) * rarityScale[t.rarity] * (percent ? 0.1 : 0.65));
    return refreshTalismanPower({ ...t, subStats: { ...t.subStats, [key]: value } });
};

/** Reroll one existing secondary affix without changing its identity. */
export const rerollTalismanItem = (t: Talisman, random: () => number = Math.random): Talisman | undefined => {
    const keys = Object.keys(t.subStats) as SubstatKey[];
    if (!keys.length) return undefined;
    const key = keys[Math.min(keys.length - 1, Math.floor(random() * keys.length))];
    const old = t.subStats[key] ?? 0;
    const next = round(Math.max(0.1, old * (0.7 + random() * 0.7)));
    return refreshTalismanPower({ ...t, subStats: { ...t.subStats, [key]: next } });
};

export const addTalisman = (state: TalismanState, talisman: Talisman): TalismanState => ({
    ...state,
    inventory: [ ...state.inventory.filter((item) => item.id !== talisman.id), talisman ],
});

export const equipTalisman = (state: TalismanState, slot: TalismanSlot, id: string): TalismanState => {
    if (!state.inventory.some((item) => item.id === id)) return state;
    // A physical charm can occupy only one of the nine slots at a time.
    // Moving it clears its previous slot before assigning the new one.
    const equipped = Object.fromEntries(
        Object.entries(state.equipped).filter(([ equippedSlot, equippedId ]) =>
            equippedSlot === slot || equippedId !== id),
    ) as TalismanLoadout;
    return { ...state, equipped: { ...equipped, [slot]: id } };
};

export const unequipTalisman = (state: TalismanState, slot: TalismanSlot): TalismanState => {
    const { [slot]: _removed, ...equipped } = state.equipped;
    return { ...state, equipped };
};

/** Save a named snapshot of the current nine-slot setup, replacing a same-name preset. */
export const saveTalismanPreset = (state: TalismanState, name: string): TalismanState => {
    const normalized = name.trim().slice(0, 24);
    if (!normalized) return state;
    const presets = (state.presets ?? []).filter((preset) => preset.name.toLowerCase() !== normalized.toLowerCase());
    return { ...state, presets: [ ...presets, { name: normalized, equipped: { ...state.equipped } } ].slice(-8) };
};

/** Restore only charms still owned, and never place one physical charm in two slots. */
export const applyTalismanPreset = (state: TalismanState, name: string): TalismanState => {
    const preset = (state.presets ?? []).find((entry) => entry.name === name);
    if (!preset) return state;
    const owned = new Set(state.inventory.map((item) => item.id));
    const equipped: TalismanLoadout = {};
    const used = new Set<string>();
    for (const slot of TALISMAN_SLOTS) {
        const id = preset.equipped[slot];
        if (id && owned.has(id) && !used.has(id)) {
            equipped[slot] = id;
            used.add(id);
        }
    }
    return { ...state, equipped };
};

export const deleteTalismanPreset = (state: TalismanState, name: string): TalismanState => ({
    ...state,
    presets: (state.presets ?? []).filter((preset) => preset.name !== name),
});


/** Matching talisman powers form a set: two, four and six equipped copies unlock bonuses. */
export const talismanSetMods = (state: TalismanState): StatMods => {
    const byId = new Map(state.inventory.map((item) => [ item.id, item ]));
    const counts = new Map<string, number>();
    for (const slot of TALISMAN_SLOTS) {
        const id = state.equipped[slot];
        const item = id ? byId.get(id) : undefined;
        if (item) counts.set(item.effect.id, (counts.get(item.effect.id) ?? 0) + 1);
    }
    const bonuses: StatMods[] = [];
    for (const [ effectId, count ] of counts) {
        const effect = state.inventory.find((item) => item.effect.id === effectId)?.effect;
        if (!effect) continue;
        if (count >= 2) bonuses.push(Object.fromEntries(Object.entries(effect.mods).map(([ k, v ]) => [ k, (v ?? 0) * 0.2 ])));
        if (count >= 4) bonuses.push(Object.fromEntries(Object.entries(effect.mods).map(([ k, v ]) => [ k, (v ?? 0) * 0.3 ])));
        if (count >= 6) bonuses.push(Object.fromEntries(Object.entries(effect.mods).map(([ k, v ]) => [ k, (v ?? 0) * 0.5 ])));
    }
    return addMods(...bonuses);
};

/** Collection milestones reward unique talisman power families discovered in the inventory. */
export const talismanCollectionMods = (state: TalismanState): StatMods => {
    const count = new Set(state.inventory.map((item) => item.effect.id)).size;
    const bonuses: StatMods[] = [];
    if (count >= 3) bonuses.push({ hp: 50, resist: 2 });
    if (count >= 6) bonuses.push({ dmg: 2, crit: 1 });
    if (count >= 9) bonuses.push({ hp: 100, dmg: 3, resist: 3, crit: 1 });
    return addMods(...bonuses);
};

export const talismanCollectionCount = (state: TalismanState): number =>
    new Set(state.inventory.map((item) => item.effect.id)).size;

export const totalTalismanPower = (state: TalismanState): number => {
    const byId = new Map(state.inventory.map((item) => [ item.id, item ]));
    return TALISMAN_SLOTS.reduce((sum, slot) => {
        const id = state.equipped[slot];
        return sum + (id ? byId.get(id)?.combatPower ?? 0 : 0);
    }, 0);
};
