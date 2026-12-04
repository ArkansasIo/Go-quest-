/**
 * Leaderboards (docs/RPG_FEATURES.md): the hero ranked against a field of simulated rivals on
 * six boards. Rivals are generated per board and grow a little each week, so climbing the board
 * takes real progress.
 */
import { hashString, seededRng } from '../systems/rng';
import { playerHandle } from './trading';

export type BoardId = 'level' | 'power' | 'sky' | 'towers' | 'arena' | 'achievements';

export interface BoardDef {
    id: BoardId;
    name: string;
    unit: string;
    /** Rival scores: a curve from the top rival down to the weakest. */
    top: number;
    floor: number;
    /** Weekly growth of the field (fraction). */
    growth: number;
}

export const BOARDS: BoardDef[] = [
    { id: 'level', name: 'LEVEL', unit: 'LV', top: 600, floor: 3, growth: 0.02 },
    { id: 'power', name: 'COMBAT POWER', unit: 'CP', top: 90000, floor: 40, growth: 0.03 },
    { id: 'sky', name: 'SKYREACH FLOOR', unit: 'F', top: 42, floor: 1, growth: 0.02 },
    { id: 'towers', name: 'TOWERS CLEARED', unit: '', top: 18, floor: 0, growth: 0 },
    { id: 'arena', name: 'ARENA RATING', unit: 'ELO', top: 2400, floor: 900, growth: 0.005 },
    { id: 'achievements', name: 'ACHIEVEMENTS', unit: '', top: 120, floor: 1, growth: 0.02 },
];

export const RIVALS = 99;

export interface BoardEntry {
    name: string;
    score: number;
    hero?: boolean;
}

/** The rival field for a board in a given week. */
export const rivals = (board: BoardDef, week: number): BoardEntry[] => {
    const rng = seededRng(hashString(`board:${board.id}`));
    const grow = 1 + board.growth * Math.max(0, week);
    return Array.from({ length: RIVALS }, (u, i) => {
        const t = i / (RIVALS - 1);
        const base = board.floor + (board.top - board.floor) * (1 - t) ** 2.2;
        const jitter = 0.92 + rng() * 0.16;
        const cap = board.id === 'towers' ? 18 : board.id === 'sky' ? 50 : board.id === 'level' ? 720 : Infinity;
        return { name: playerHandle(rng).toUpperCase().substring(0, 12), score: Math.min(cap, Math.round(base * jitter * grow)) };
    }).sort((a, b) => b.score - a.score);
};

/** The board with the hero placed in it; returns the entries and the hero's rank (1-based). */
export const standings = (board: BoardDef, week: number, heroName: string, heroScore: number): { entries: BoardEntry[]; rank: number } => {
    const entries = [ ...rivals(board, week), { name: heroName.toUpperCase().substring(0, 12), score: heroScore, hero: true } ]
        .sort((a, b) => b.score - a.score || (a.hero ? -1 : b.hero ? 1 : 0));
    return { entries, rank: entries.findIndex((e) => e.hero) + 1 };
};

/** Week number since 2026-01-05 (a Monday), for the field's growth. */
export const boardWeek = (now: Date): number => Math.max(0, Math.floor((now.getTime() - Date.UTC(2026, 0, 5)) / (7 * 86400000)));
