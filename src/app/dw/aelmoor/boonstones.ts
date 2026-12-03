/**
 * Boonstones: rare stones that each hold one boon (a passive bonus) at rank 1-5. The hero
 * slots up to three (the slots open at levels 30, 150 and 400). Three stones of the same
 * boon and rank fuse into one of the next rank at the Rune Forge.
 *
 * Boonstones drop from rift guardians, zone bosses and arch-bosses, and runecarvers can
 * inscribe them.
 */
import { StatMods, SubstatKey, addMods } from '../systems/stats';
import { Rng, pick } from '../systems/rng';

export interface BoonDef {
    id: string;
    name: string;
    stat: SubstatKey;
    /** Value at rank 1; each rank adds the same again (rank 5 = 5x). */
    perRank: number;
    text: string;
}

export const BOONS: BoonDef[] = [
    { id: 'hearth', name: 'HEARTH', stat: 'hp', perRank: 40, text: 'Max HP' },
    { id: 'ember', name: 'EMBER', stat: 'dmg', perRank: 4, text: 'Damage %' },
    { id: 'hawk', name: 'HAWK', stat: 'crit', perRank: 2, text: 'Crit chance %' },
    { id: 'ruin', name: 'RUIN', stat: 'critdmg', perRank: 8, text: 'Crit damage %' },
    { id: 'bulwark', name: 'BULWARK', stat: 'resist', perRank: 2, text: 'Resist all %' },
    { id: 'leech', name: 'LEECH', stat: 'leech', perRank: 1, text: 'Lifesteal %' },
    { id: 'gale', name: 'GALE', stat: 'haste', perRank: 3, text: 'Haste %' },
    { id: 'shade', name: 'SHADE', stat: 'dodge', perRank: 2, text: 'Dodge %' },
    { id: 'aegis', name: 'AEGIS', stat: 'block', perRank: 2, text: 'Block %' },
    { id: 'thorn', name: 'THORN', stat: 'thorns', perRank: 15, text: 'Thorns' },
    { id: 'fortune', name: 'FORTUNE', stat: 'mf', perRank: 10, text: 'Magic find %' },
    { id: 'sage', name: 'SAGE', stat: 'xp', perRank: 4, text: 'XP bonus %' },
];

export const MAX_BOON_RANK = 5;

/** Hero levels at which boonstone slots 1-3 open. */
export const BOON_SLOT_LEVELS = [ 30, 150, 400 ];

export const boonSlotsFor = (heroLevel: number): number => BOON_SLOT_LEVELS.filter((l) => heroLevel >= l).length;

/** A boonstone is stored as "boonId:rank". */
export const boonstoneId = (boon: string, rank: number): string => `${boon}:${Math.max(1, Math.min(MAX_BOON_RANK, rank))}`;

export const parseBoonstone = (id: string): { boon: BoonDef; rank: number } | undefined => {
    const [ boonId, rankStr ] = id.split(':');
    const boon = BOONS.find((b) => b.id === boonId);
    const rank = parseInt(rankStr, 10);
    return boon && rank >= 1 && rank <= MAX_BOON_RANK ? { boon, rank } : undefined;
};

const ROMAN = [ '', 'I', 'II', 'III', 'IV', 'V' ];

export const boonstoneName = (id: string): string => {
    const p = parseBoonstone(id);
    return p ? `${p.boon.name} BOONSTONE ${ROMAN[p.rank]}` : id;
};

export const boonstoneMods = (id: string): StatMods => {
    const p = parseBoonstone(id);
    return p ? { [p.boon.stat]: p.boon.perRank * p.rank } : {};
};

export const describeBoonstone = (id: string): string => {
    const p = parseBoonstone(id);
    return p ? `${p.boon.text} +${p.boon.perRank * p.rank}` : '';
};

/** Rolls a boonstone; higher `quality` (0-1) favours higher ranks. */
export const rollBoonstone = (rng: Rng, quality = 0): string => {
    const boon = pick(rng, BOONS);
    let rank = 1;
    while (rank < 3 && rng() < 0.25 + quality * 0.5) {
        rank++;
    }
    return boonstoneId(boon.id, rank);
};

/** Mods from the stones slotted (only as many as the hero has slots for count). */
export const slottedBoonMods = (slots: readonly (string | null)[], heroLevel: number): StatMods =>
    addMods(...slots.slice(0, boonSlotsFor(heroLevel)).filter((s): s is string => !!s).map(boonstoneMods));

/** Fuses three identical stones into one of the next rank. Mutates the bag; returns the new id. */
export const fuseBoonstones = (bag: string[], id: string): { ok: boolean; message: string; created?: string } => {
    const p = parseBoonstone(id);
    if (!p) {
        return { ok: false, message: 'No such boonstone.' };
    }
    if (p.rank >= MAX_BOON_RANK) {
        return { ok: false, message: 'That boonstone is already at its highest rank.' };
    }
    if (bag.filter((b) => b === id).length < 3) {
        return { ok: false, message: `Three ${boonstoneName(id)} stones are needed.` };
    }
    for (let i = 0; i < 3; i++) {
        bag.splice(bag.indexOf(id), 1);
    }
    const created = boonstoneId(p.boon.id, p.rank + 1);
    bag.push(created);
    return { ok: true, message: `The stones fuse into a ${boonstoneName(created)}!`, created };
};

/** Moves a stone from the bag into a slot; whatever was there goes back to the bag. */
export const slotBoonstone = (bag: string[], slots: (string | null)[], slot: number, id: string, heroLevel: number): { ok: boolean; message: string } => {
    if (slot < 0 || slot >= boonSlotsFor(heroLevel)) {
        return { ok: false, message: `That slot opens at level ${BOON_SLOT_LEVELS[slot] ?? '-'}.` };
    }
    const idx = bag.indexOf(id);
    if (idx < 0) {
        return { ok: false, message: 'Thou hast no such boonstone.' };
    }
    bag.splice(idx, 1);
    const old = slots[slot];
    if (old) {
        bag.push(old);
    }
    while (slots.length <= slot) {
        slots.push(null);
    }
    slots[slot] = id;
    return { ok: true, message: `${boonstoneName(id)} set in slot ${slot + 1}.` };
};

export const unslotBoonstone = (bag: string[], slots: (string | null)[], slot: number): string => {
    const old = slots[slot];
    if (!old) {
        return 'That slot is empty.';
    }
    slots[slot] = null;
    bag.push(old);
    return `${boonstoneName(old)} removed.`;
};
