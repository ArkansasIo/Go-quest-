/**
 * Combat, progression and item systems from the backlog (docs/BACKLOG_SYSTEMS.md, part 1):
 * the skill bar, weapon swap, the paragon board and glyphs, legendary aspects, item traits,
 * world tiers, class mechanics, elixirs and incense, and hardcore rules. Pure and testable.
 */
import { StatMods, SubstatKey, addMods } from '../systems/stats';
import { Rng, hashString, pick, seededRng } from '../systems/rng';

// ------------------------------------------------------------------------------ skill bar

/** A skill on the bar: a job/racial ability (by name), a school spell (id) or a classic spell (name). */
export interface BarSlot {
    kind: 'ability' | 'school' | 'classic';
    ref: string;
}

export const BAR_SLOTS = 8;
export const MAX_SKILL_RANK = 5;

/** Uses needed to reach each skill rank (rank 1 is free). */
export const RANK_USES = [ 0, 0, 10, 30, 70, 150 ];

export const skillRank = (uses: number): number => {
    let r = 1;
    while (r < MAX_SKILL_RANK && uses >= RANK_USES[r + 1]) {
        r++;
    }
    return r;
};

/** Power multiplier of a skill rank: +8% per rank above 1. */
export const rankPower = (rank: number): number => 1 + (Math.max(1, Math.min(MAX_SKILL_RANK, rank)) - 1) * 0.08;

// ------------------------------------------------------------------------------ weapon swap

/** What each weapon family adds while held (full) or carried as the swap weapon (half). */
export const FAMILY_BONUS: Record<string, StatMods> = {
    blade: { crit: 4, hit: 1 },
    heavy: { dmg: 8, critdmg: 10 },
    brute: { dmg: 6, block: 2 },
    polearm: { hit: 2, dmg: 4 },
    exotic: { haste: 4, dodge: 2 },
    ranged: { crit: 3, haste: 3 },
    arcane: { mp: 8, fire: 6, lightning: 6 },
};

const half = (m: StatMods): StatMods => Object.fromEntries(Object.entries(m).map(([ k, v ]) => [ k, Math.floor(v / 2) ])) as StatMods;

/** Combined weapon-family bonus for the held weapon and the swap weapon. */
export const swapMods = (mainFamily: string | undefined, altFamily: string | undefined): StatMods =>
    addMods(mainFamily ? FAMILY_BONUS[mainFamily] ?? {} : {}, altFamily && altFamily !== mainFamily ? half(FAMILY_BONUS[altFamily] ?? {}) : {});

/** Swapping weapons in battle readies a combo: the next hit deals this much more. */
export const SWAP_COMBO = 1.3;

// ------------------------------------------------------------------------------ paragon board

export type NodeKind = 'normal' | 'magic' | 'rare' | 'legendary';

export interface ParagonNode {
    kind: NodeKind;
    key: SubstatKey;
    amount: number;
}

export interface ParagonBoard {
    id: string;
    name: string;
    nodes: ParagonNode[];
    /** Node index after which the board's glyph socket opens. */
    socketAt: number;
}

const N = (kind: NodeKind, key: SubstatKey, amount: number): ParagonNode => ({ kind, key, amount });

const board = (id: string, name: string, normal: SubstatKey, magic: SubstatKey, rare: SubstatKey, legendary: StatMods): ParagonBoard => {
    const nodes: ParagonNode[] = [];
    for (let i = 0; i < 20; i++) {
        if (i === 19) {
            const [ key, amount ] = Object.entries(legendary)[0] as [SubstatKey, number];
            nodes.push(N('legendary', key, amount));
        } else if (i === 9 || i === 14) {
            nodes.push(N('rare', rare, rare === 'hp' ? 40 : 5));
        } else if (i % 4 === 3) {
            nodes.push(N('magic', magic, magic === 'hp' ? 20 : 3));
        } else {
            nodes.push(N('normal', normal, normal === 'hp' ? 8 : 1));
        }
    }
    return { id, name, nodes, socketAt: 9 };
};

export const PARAGON_BOARDS: ParagonBoard[] = [
    board('start', 'STARTING BOARD', 'hp', 'dmg', 'crit', { critdmg: 20 }),
    board('brawler', 'BRAWLER', 'dmg', 'critdmg', 'crit', { dmg: 15 }),
    board('arcanist', 'ARCANIST', 'mp', 'fire', 'lightning', { cold: 30 }),
    board('warden', 'WARDEN', 'hp', 'resist', 'block', { hp: 200 }),
    board('fortune', 'FORTUNE', 'gf', 'mf', 'xp', { mf: 25 }),
];

/** Paragon points: one per 4 levels past 60 (165 at level 720). */
export const paragonPoints = (level: number): number => Math.floor(Math.max(0, level - 60) / 4);

export interface GlyphDef {
    id: string;
    name: string;
    key: SubstatKey;
    /** Bonus at glyph level 1 with a full board; grows 10% per level. */
    base: number;
}

export const GLYPHS: GlyphDef[] = [
    { id: 'ire', name: 'IRE', key: 'dmg', base: 6 },
    { id: 'precision', name: 'PRECISION', key: 'crit', base: 3 },
    { id: 'tears', name: 'TEARS', key: 'critdmg', base: 10 },
    { id: 'bastion', name: 'BASTION', key: 'resist', base: 3 },
    { id: 'colossus', name: 'COLOSSUS', key: 'hp', base: 60 },
    { id: 'pyre', name: 'PYRE', key: 'fire', base: 10 },
    { id: 'tempest', name: 'TEMPEST', key: 'lightning', base: 10 },
    { id: 'rime', name: 'RIME', key: 'cold', base: 10 },
    { id: 'greed', name: 'GREED', key: 'gf', base: 10 },
    { id: 'seeker', name: 'SEEKER', key: 'mf', base: 10 },
];

export const MAX_GLYPH_LEVEL = 21;

export interface ParagonState {
    /** Nodes allocated on each board (in order). */
    allocated: Record<string, number | undefined>;
    /** Glyph socketed on each board. */
    glyphs: Record<string, string | undefined>;
    /** Glyph levels (glyphs are found, then levelled in timed dungeons). */
    glyphLevels: Record<string, number | undefined>;
}

export const createParagon = (): ParagonState => ({ allocated: {}, glyphs: {}, glyphLevels: {} });

export const paragonSpent = (p: ParagonState): number => Object.values(p.allocated).reduce<number>((n, v) => n + (v ?? 0), 0);

export const allocateNode = (p: ParagonState, boardId: string, level: number): boolean => {
    const b = PARAGON_BOARDS.find((x) => x.id === boardId);
    const have = p.allocated[boardId] ?? 0;
    // boards past the first open once the starting board is half done
    if (!b || have >= b.nodes.length || paragonSpent(p) >= paragonPoints(level)) {
        return false;
    }
    if (boardId !== 'start' && (p.allocated.start ?? 0) < 10) {
        return false;
    }
    p.allocated[boardId] = have + 1;
    return true;
};

export const paragonMods = (p: ParagonState | undefined): StatMods => {
    const out: StatMods = {};
    if (!p) {
        return out;
    }
    for (const b of PARAGON_BOARDS) {
        const n = p.allocated[b.id] ?? 0;
        b.nodes.slice(0, n).forEach((node) => {
            out[node.key] = (out[node.key] ?? 0) + node.amount;
        });
        const glyph = GLYPHS.find((g) => g.id === p.glyphs[b.id]);
        if (glyph && n > b.socketAt) {
            const lvl = p.glyphLevels[glyph.id] ?? 1;
            out[glyph.key] = (out[glyph.key] ?? 0) + Math.round(glyph.base * (1 + (lvl - 1) * 0.1) * (n / b.nodes.length));
        }
    }
    return out;
};

// ------------------------------------------------------------------------------ legendary aspects

export type AspectSlot = 'weapon' | 'armor' | 'helm' | 'gauntlets' | 'greaves' | 'ring' | 'amulet';

export interface AspectDef {
    id: string;
    name: string;
    slot: AspectSlot;
    mods: StatMods;
}

const A = (id: string, name: string, slot: AspectSlot, mods: StatMods): AspectDef => ({ id, name, slot, mods });

export const ASPECTS: AspectDef[] = [
    A('edgemaster', 'EDGEMASTER', 'weapon', { dmg: 12 }), A('executioner', 'EXECUTIONER', 'weapon', { critdmg: 30 }),
    A('quickblade', 'QUICKBLADE', 'weapon', { haste: 8 }), A('bloodfeast', 'BLOOD FEAST', 'weapon', { leech: 3 }),
    A('flamebrand', 'FLAMEBRAND', 'weapon', { fire: 25 }), A('stormbrand', 'STORMBRAND', 'weapon', { lightning: 25 }),
    A('frostbrand', 'FROSTBRAND', 'weapon', { cold: 25 }), A('dawnbrand', 'DAWNBRAND', 'weapon', { radiant: 25 }),
    A('bulwark', 'BULWARK', 'armor', { hp: 80, resist: 4 }), A('thornmail', 'THORNMAIL', 'armor', { thorns: 20 }),
    A('evasion', 'EVASION', 'armor', { dodge: 6 }), A('bastion', 'BASTION', 'armor', { block: 8 }),
    A('clarity', 'CLARITY', 'helm', { mp: 30 }), A('foresight', 'FORESIGHT', 'helm', { saves: 10 }), A('focus', 'FOCUS', 'helm', { crit: 5 }),
    A('grip', 'IRON GRIP', 'gauntlets', { hit: 3, dmg: 5 }), A('furyhands', 'FURY HANDS', 'gauntlets', { critdmg: 20 }),
    A('swiftfoot', 'SWIFTFOOT', 'greaves', { haste: 5, dodge: 3 }), A('mender', 'MENDER', 'greaves', { heal: 15 }),
    A('fortune', 'FORTUNE', 'ring', { gf: 20 }), A('treasure', 'TREASURE HUNTER', 'ring', { mf: 20 }), A('ruin', 'RUIN', 'ring', { dmg: 8, crit: 3 }),
    A('scholar', 'SCHOLAR', 'amulet', { xp: 10 }), A('warding', 'WARDING', 'amulet', { resist: 8 }), A('vampire', 'VAMPIRE', 'amulet', { leech: 4 }),
];

export interface AspectState {
    /** Aspects in the codex (unlocked). */
    codex: string[];
    /** Aspect imprinted on each gear slot. */
    imprints: Partial<Record<AspectSlot, string>>;
}

export const createAspects = (): AspectState => ({ codex: [], imprints: {} });

/** Salvaging legendary-or-better gear (rarity 6+) extracts an aspect for that slot not yet known, if any. */
export const extractAspect = (s: AspectState, slot: AspectSlot, rarity: number, rng: Rng): string | undefined => {
    if (rarity < 6) {
        return undefined;
    }
    const pool = ASPECTS.filter((a) => a.slot === slot && !s.codex.includes(a.id));
    if (!pool.length) {
        return undefined;
    }
    const a = pick(rng, pool);
    s.codex.push(a.id);
    return a.id;
};

export const IMPRINT_COST = 400;

export const imprint = (s: AspectState, aspectId: string): boolean => {
    const a = ASPECTS.find((x) => x.id === aspectId);
    if (!a || !s.codex.includes(aspectId)) {
        return false;
    }
    s.imprints[a.slot] = aspectId;
    return true;
};

/** Mods from imprinted aspects on slots that hold gear. */
export const aspectMods = (s: AspectState | undefined, wornSlots: string[]): StatMods => {
    let out: StatMods = {};
    for (const [ slot, id ] of Object.entries(s?.imprints ?? {})) {
        const a = ASPECTS.find((x) => x.id === id);
        if (a && wornSlots.includes(slot)) {
            out = addMods(out, a.mods);
        }
    }
    return out;
};

// ------------------------------------------------------------------------------ item traits

export const MAX_TRAIT = 5;

/** The trait each slot unlocks, per trait level. */
export const SLOT_TRAITS: Record<string, { key: SubstatKey; per: number; name: string }> = {
    weapon: { key: 'crit', per: 1, name: 'KEEN' }, armor: { key: 'hp', per: 15, name: 'STALWART' }, shield: { key: 'block', per: 1, name: 'STEADY' },
    helm: { key: 'resist', per: 1, name: 'WARDED' }, gauntlets: { key: 'hit', per: 1, name: 'SURE' }, greaves: { key: 'dodge', per: 1, name: 'NIMBLE' },
    ring: { key: 'mf', per: 3, name: 'LUCKY' }, amulet: { key: 'xp', per: 2, name: 'WISE' }, cloak: { key: 'haste', per: 1, name: 'SWIFT' },
    belt: { key: 'mp', per: 6, name: 'DEEP' },
};

/** Duplicates needed for the next trait level (1, 1, 2, 2, 3). */
export const traitCost = (level: number): number => [ 1, 1, 2, 2, 3 ][Math.max(0, Math.min(MAX_TRAIT - 1, level))];

export const traitMods = (traits: Record<string, number | undefined> | undefined, wornSlots: string[]): StatMods => {
    const out: StatMods = {};
    for (const [ slot, lvl ] of Object.entries(traits ?? {})) {
        const t = SLOT_TRAITS[slot] as typeof SLOT_TRAITS[string] | undefined;
        if (t && lvl && wornSlots.includes(slot)) {
            out[t.key] = (out[t.key] ?? 0) + t.per * lvl;
        }
    }
    return out;
};

// ------------------------------------------------------------------------------ world tiers

export interface WorldTier {
    id: number;
    name: string;
    unlockLevel: number;
    /** Monster health and strength. */
    scale: number;
    mods: StatMods;
    /** Added to loot rarity rolls. */
    rarityBonus: number;
}

export const WORLD_TIERS: WorldTier[] = [
    { id: 1, name: 'ADVENTURER', unlockLevel: 1, scale: 1, mods: {}, rarityBonus: 0 },
    { id: 2, name: 'VETERAN', unlockLevel: 20, scale: 1.4, mods: { xp: 20, gf: 20, mf: 10 }, rarityBonus: 0.5 },
    { id: 3, name: 'NIGHTMARE', unlockLevel: 60, scale: 2, mods: { xp: 50, gf: 50, mf: 25 }, rarityBonus: 1 },
    { id: 4, name: 'TORMENT I', unlockLevel: 200, scale: 3, mods: { xp: 100, gf: 100, mf: 50 }, rarityBonus: 1.5 },
    { id: 5, name: 'TORMENT II', unlockLevel: 400, scale: 4.5, mods: { xp: 150, gf: 150, mf: 75 }, rarityBonus: 2 },
    { id: 6, name: 'TORMENT III', unlockLevel: 600, scale: 6.5, mods: { xp: 200, gf: 200, mf: 100 }, rarityBonus: 2.5 },
];

export const worldTier = (id: number | undefined): WorldTier => WORLD_TIERS.find((t) => t.id === id) ?? WORLD_TIERS[0];

// ------------------------------------------------------------------------------ class mechanics

export interface ClassMechanic {
    id: string;
    name: string;
    /** Charges built per action; at max the mechanic fires. */
    max: number;
    blurb: string;
    /** What happens at full: damage multiple of a normal hit, heal %, or a self buff. */
    burst: { damage?: number; healPct?: number; self?: string };
}

export const CLASS_MECHANICS: ClassMechanic[] = [
    { id: 'combo', name: 'COMBO POINTS', max: 5, blurb: 'Each action adds a combo point; at 5, a FINISHER strikes for 3x.', burst: { damage: 3 } },
    { id: 'rage', name: 'BATTLE RAGE', max: 4, blurb: 'Build rage; at 4 thou goest BERSERK (might).', burst: { self: 'might', damage: 1.5 } },
    { id: 'minions', name: 'BOOK OF THE DEAD', max: 3, blurb: 'Every 3 actions thy risen minions strike (2x).', burst: { damage: 2 } },
    { id: 'charges', name: 'ARCANE CHARGES', max: 4, blurb: 'Charges build; at 4 they discharge (2.5x).', burst: { damage: 2.5 } },
    { id: 'holy', name: 'HOLY POWER', max: 3, blurb: 'At 3 holy power: a WORD OF GLORY heals 30% and blesses.', burst: { healPct: 30, self: 'bless' } },
    { id: 'spirit', name: 'SPIRIT BOONS', max: 4, blurb: 'Animal spirits gather; at 4 they grant haste and strike (1.5x).', burst: { self: 'haste', damage: 1.5 } },
    { id: 'bulwark', name: 'BULWARK', max: 4, blurb: 'Every 4 actions thy guard hardens (barrier).', burst: { self: 'fortify' } },
    { id: 'focus', name: 'HUNTER FOCUS', max: 4, blurb: 'Focus builds; at 4 a MARKED SHOT hits for 2.5x.', burst: { damage: 2.5 } },
];

const JOB_MECHANIC: Record<string, string> = {
    hero: 'combo', warden: 'bulwark', berserker: 'rage', vanguard: 'bulwark', strider: 'focus', shade: 'combo', ascetic: 'combo',
    arcanist: 'charges', wildblood: 'spirit', pactbound: 'charges', cantor: 'holy', chaplain: 'holy', verdant: 'spirit', necromancer: 'minions',
    summoner: 'minions', sunwarden: 'holy', runeblade: 'charges', artificer: 'charges', ronin: 'combo', shinobi: 'combo', bladedancer: 'spirit',
    wyrmlancer: 'rage', corsair: 'focus', beastcaller: 'spirit', puppeteer: 'minions', dreadknight: 'rage', voidhunter: 'focus',
    scalesage: 'holy', stormcaller: 'charges',
};

export const mechanicFor = (job: string): ClassMechanic =>
    CLASS_MECHANICS.find((m) => m.id === (JOB_MECHANIC[job] ?? 'combo')) ?? CLASS_MECHANICS[0];

// ------------------------------------------------------------------------------ elixirs and incense

export interface Consumable {
    id: string;
    name: string;
    kind: 'elixir' | 'incense';
    mods: StatMods;
    fights: number;
    price: number;
}

export const CONSUMABLES: Consumable[] = [
    { id: 'power', name: 'ELIXIR OF POWER', kind: 'elixir', mods: { dmg: 10 }, fights: 30, price: 150 },
    { id: 'precision', name: 'ELIXIR OF PRECISION', kind: 'elixir', mods: { crit: 6 }, fights: 30, price: 150 },
    { id: 'fortitude', name: 'ELIXIR OF FORTITUDE', kind: 'elixir', mods: { hp: 60, resist: 4 }, fights: 30, price: 150 },
    { id: 'wisdom', name: 'ELIXIR OF WISDOM', kind: 'elixir', mods: { xp: 15 }, fights: 40, price: 200 },
    { id: 'avarice', name: 'INCENSE OF AVARICE', kind: 'incense', mods: { gf: 20, mf: 10 }, fights: 40, price: 180 },
    { id: 'warding', name: 'INCENSE OF WARDING', kind: 'incense', mods: { resist: 6, saves: 8 }, fights: 40, price: 160 },
    { id: 'haste', name: 'INCENSE OF THE WIND', kind: 'incense', mods: { haste: 6 }, fights: 40, price: 160 },
];

export interface ActiveConsumables {
    elixir?: { id: string; fights: number };
    incense?: { id: string; fights: number };
}

export const consumableMods = (a: ActiveConsumables | undefined): StatMods => {
    let out: StatMods = {};
    for (const slot of [ a?.elixir, a?.incense ]) {
        const def = slot ? CONSUMABLES.find((c) => c.id === slot.id) : undefined;
        if (def && slot && slot.fights > 0) {
            out = addMods(out, def.mods);
        }
    }
    return out;
};

/** One fight passes: both buffs tick down and expire at 0. */
export const tickConsumables = (a: ActiveConsumables): string[] => {
    const out: string[] = [];
    for (const key of [ 'elixir', 'incense' ] as const) {
        const s = a[key];
        if (s) {
            s.fights--;
            if (s.fights <= 0) {
                out.push(`${CONSUMABLES.find((c) => c.id === s.id)?.name ?? 'A buff'} wears off.`);
                a[key] = undefined;
            }
        }
    }
    return out;
};

// ------------------------------------------------------------------------------ glyph finds

/** A glyph not yet owned (or XP for one owned), from a timed dungeon of a key level. */
export const glyphReward = (p: ParagonState, keyLevel: number, seed: string): { glyph: string; levels: number; isNew: boolean } => {
    const rng = seededRng(hashString(`glyph:${seed}`));
    const owned = Object.keys(p.glyphLevels);
    const missing = GLYPHS.filter((g) => !owned.includes(g.id));
    if (missing.length && rng() < 0.5) {
        const g = pick(rng, missing);
        p.glyphLevels[g.id] = 1;
        return { glyph: g.id, levels: 1, isNew: true };
    }
    const g = owned.length ? pick(rng, owned) : pick(rng, GLYPHS).id;
    const levels = 1 + Math.floor(keyLevel / 5);
    p.glyphLevels[g] = Math.min(MAX_GLYPH_LEVEL, (p.glyphLevels[g] ?? 0) + levels);
    return { glyph: g, levels, isNew: !owned.includes(g) };
};
