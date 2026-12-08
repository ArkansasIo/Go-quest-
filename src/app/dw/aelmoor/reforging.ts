/**
 * Reforging: a reforger moves part of one secondary stat into another on a worn piece of gear.
 * Higher item levels move more. A tenth is lost in the move, so reforging is a trade, never a
 * free gain. One reforge per piece; reforging it again replaces the old one, and restoring is free.
 */
import type { StatMods, SubstatKey } from '../systems/stats';

/** Secondary stats a reforger can move, with what one point is worth against the others. */
export const REFORGE_WEIGHTS: Partial<Record<SubstatKey, number>> = {
    crit: 1, critdmg: 0.5, dodge: 1, block: 1, haste: 1, leech: 1, hit: 1.5, acb: 1.5, resist: 1, saves: 0.8, mf: 0.5, gf: 0.5,
};

export const REFORGE_STATS = Object.keys(REFORGE_WEIGHTS) as SubstatKey[];

export const REFORGE_LOSS = 0.1;

export interface Reforge {
    from: SubstatKey;
    to: SubstatKey;
    /** Points taken from `from`. */
    amount: number;
    /** Points added to `to`. */
    gain: number;
}

/** Points a piece of this item level can move (at least 2). */
export const reforgeBudget = (itemLevel: number): number => Math.max(2, Math.round(itemLevel / 10));

export const reforgeCost = (itemLevel: number): number => 40 + itemLevel * 4;

/** What a reforge of a piece would do. */
export const planReforge = (itemLevel: number, from: SubstatKey, to: SubstatKey): Reforge | undefined => {
    const wf = REFORGE_WEIGHTS[from];
    const wt = REFORGE_WEIGHTS[to];
    if (from === to || !wf || !wt) {
        return undefined;
    }
    const amount = reforgeBudget(itemLevel);
    const gain = Math.max(1, Math.floor(amount * wf / wt * (1 - REFORGE_LOSS)));
    return { from, to, amount, gain };
};

export const reforgeMods = (r: Reforge): StatMods => ({ [r.from]: -r.amount, [r.to]: r.gain });

export interface ReforgeState {
    /** By "slot:key" of the piece. */
    pieces: Record<string, Reforge | undefined>;
    done: number;
}

export const createReforgeState = (): ReforgeState => ({ pieces: {}, done: 0 });
