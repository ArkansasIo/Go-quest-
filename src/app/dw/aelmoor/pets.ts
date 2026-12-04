/**
 * Pets (docs/RPG_FEATURES.md): 40 collectible companions. Each is a small version of a monster,
 * with a rarity, a passive bonus that grows as it levels (1-25), and it follows the hero on the
 * map. Pets come from fights (a rare drop, rarer for rarer pets) and from eggs sold by
 * merchants; one is summoned at a time.
 */
import { Rng, hashString, seededRng } from '../systems/rng';
import { StatMods, SubstatKey } from '../systems/stats';

export interface PetDef {
    id: string;
    name: string;
    /** Monster whose sprite the pet uses (shrunk). */
    sprite: string;
    rarity: 1 | 2 | 3 | 4;
    key: SubstatKey;
    /** Bonus at level 1 and level 25. */
    min: number;
    max: number;
}

export const PET_RARITY_NAMES = [ '', 'COMMON', 'RARE', 'EPIC', 'LEGENDARY' ];

const P = (id: string, name: string, sprite: string, rarity: PetDef['rarity'], key: SubstatKey, min: number, max: number): PetDef =>
    ({ id, name, sprite, rarity, key, min, max });

/** Sprites are monster keys from res/enemies.json. */
export const PETS: PetDef[] = [
    P('jelly', 'JELLY', 'Slime', 1, 'hp', 2, 20), P('rosy', 'ROSY', 'RedSlime', 1, 'fire', 1, 8), P('flapper', 'FLAPPER', 'Drakee', 1, 'dodge', 1, 4),
    P('boo', 'BOO', 'Ghost', 1, 'necrotic', 1, 8), P('sprout', 'SPROUT', 'Magician', 1, 'mp', 1, 10), P('nibbles', 'NIBBLES', 'Scorpion', 1, 'thorns', 1, 8),
    P('wisp', 'WISP', 'Magidrakee', 1, 'mf', 1, 8), P('pebble', 'PEBBLE', 'Skeleton', 1, 'acb', 1, 3), P('coin', 'COIN', 'Druin', 1, 'gf', 1, 8),
    P('mossy', 'MOSSY', 'Poltergeist', 1, 'heal', 1, 8), P('tiny', 'TINY', 'Droll', 1, 'hp', 3, 24), P('rusty', 'RUSTY', 'Drakeema', 1, 'dmg', 1, 5),
    P('pip', 'PIP', 'Warlock', 1, 'xp', 1, 6), P('fuzz', 'FUZZ', 'Metal Scorpion', 1, 'block', 1, 4), P('nightling', 'NIGHTLING', 'Wolf', 1, 'crit', 1, 3),
    P('ember', 'EMBER', 'Wraith', 2, 'fire', 2, 14), P('sparky', 'SPARKY', 'MetalSlime', 2, 'lightning', 2, 14), P('frosty', 'FROSTY', 'Specter', 2, 'cold', 2, 14),
    P('howler', 'HOWLER', 'Wolflord', 2, 'critdmg', 2, 15), P('glimmer', 'GLIMMER', 'Druinlord', 2, 'mf', 2, 14), P('shellby', 'SHELLBY', 'Drollmagi', 2, 'resist', 1, 5),
    P('scamp', 'SCAMP', 'Goldman', 2, 'gf', 3, 16), P('owlet', 'OWLET', 'Wyvern', 2, 'xp', 2, 10), P('thorny', 'THORNY', 'RogueScorpion', 2, 'thorns', 3, 16),
    P('chirp', 'CHIRP', 'WraithKnight', 2, 'haste', 1, 5), P('dozer', 'DOZER', 'Golem', 2, 'hp', 6, 40), P('sly', 'SLY', 'Werewolf', 2, 'leech', 1, 4),
    P('blaze', 'BLAZE', 'GreenDragon', 3, 'fire', 4, 22), P('stormy', 'STORMY', 'Starwyvern', 3, 'lightning', 4, 22), P('glacier', 'GLACIER', 'Wizard', 3, 'cold', 4, 22),
    P('halo', 'HALO', 'Knight', 3, 'radiant', 4, 22), P('gloom', 'GLOOM', 'DemonKnight', 3, 'necrotic', 4, 22), P('guardian', 'GUARDIAN', 'Magiwyvern', 3, 'block', 2, 8),
    P('trickster', 'TRICKSTER', 'ArmoredKnight', 3, 'dodge', 2, 7), P('lucky', 'LUCKY', 'Stoneman', 3, 'mf', 4, 24),
    P('sovereign', 'SOVEREIGN', 'RedDragon', 4, 'dmg', 4, 15), P('aegis', 'AEGIS', 'AxeKnight', 4, 'resist', 3, 10), P('midas', 'MIDAS', 'BlueDragon', 4, 'gf', 8, 40),
    P('sage', 'SAGE', 'Dragonlord', 4, 'xp', 5, 20), P('phoenix', 'PHOENIX', 'Dragonlord', 4, 'heal', 6, 30),
];

export const MAX_PET_LEVEL = 25;

export interface PetState {
    owned: Record<string, { level: number; xp: number } | undefined>;
    active?: string;
    eggsHatched: number;
}

export const createPetState = (): PetState => ({ owned: {}, eggsHatched: 0 });
export const getPet = (id: string): PetDef | undefined => PETS.find((p) => p.id === id);

export const petXpFor = (level: number): number => 20 + level * 15;

export const petBonus = (def: PetDef, level: number): number =>
    Math.round(def.min + (def.max - def.min) * (Math.max(1, Math.min(MAX_PET_LEVEL, level)) - 1) / (MAX_PET_LEVEL - 1));

export const petMods = (state: PetState | undefined): StatMods => {
    const id = state?.active;
    const def = id ? getPet(id) : undefined;
    const rec = id ? state?.owned[id] : undefined;
    return def && rec ? { [def.key]: petBonus(def, rec.level) } : {};
};

/** Battle XP for the active pet. Returns true on level up. */
export const feedPetXp = (state: PetState, amount: number): boolean => {
    const id = state.active;
    const rec = id ? state.owned[id] : undefined;
    if (!rec || rec.level >= MAX_PET_LEVEL) {
        return false;
    }
    rec.xp += amount;
    let up = false;
    while (rec.level < MAX_PET_LEVEL && rec.xp >= petXpFor(rec.level)) {
        rec.xp -= petXpFor(rec.level);
        rec.level++;
        up = true;
    }
    return up;
};

export const addPet = (state: PetState, id: string): boolean => {
    if (state.owned[id] || !getPet(id)) {
        return false;
    }
    state.owned[id] = { level: 1, xp: 0 };
    state.active ??= id;
    return true;
};

/** Drop chance per fight by rarity 1-4 (index 0 unused; bosses x5). */
export const PET_DROP_CHANCE = [ 0, 0.02, 0.008, 0.003, 0.001 ];

/** A pet that drops from a fight, if any (only pets not yet owned). */
export const rollPetDrop = (state: PetState, rng: Rng, boss: boolean): string | undefined => {
    const missing = PETS.filter((p) => !state.owned[p.id]);
    for (const p of missing) {
        if (rng() < PET_DROP_CHANCE[p.rarity] * (boss ? 5 : 1)) {
            return p.id;
        }
    }
    return undefined;
};

export const EGG_PRICE = 600;

/** Hatches an egg: a random pet not yet owned (weighted to common), or undefined if all are owned. */
export const hatchEgg = (state: PetState, seed: string): string | undefined => {
    const missing = PETS.filter((p) => !state.owned[p.id]);
    if (!missing.length) {
        return undefined;
    }
    const rng = seededRng(hashString(`egg:${seed}:${state.eggsHatched}`));
    const weights = missing.map((p) => [ 0, 60, 25, 10, 2 ][p.rarity]);
    let r = rng() * weights.reduce((a, b) => a + b, 0);
    for (let i = 0; i < missing.length; i++) {
        r -= weights[i];
        if (r <= 0) {
            state.eggsHatched++;
            return missing[i].id;
        }
    }
    state.eggsHatched++;
    return missing[missing.length - 1].id;
};
