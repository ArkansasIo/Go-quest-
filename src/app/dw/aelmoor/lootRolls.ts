/**
 * Group loot: when a group run's boss drops gear, everyone rolls Need, Greed or Pass.
 * Need is only for those whose role the drop suits; any Need beats every Greed, and the
 * highest roll wins within the winning choice. Nobody wins if everyone passes.
 */
import type { Rng } from '../systems/rng';
import type { Role } from '../systems/jobs';

export type RollChoice = 'need' | 'greed' | 'pass';

export interface MemberRoll {
    name: string;
    role: Role;
    choice: RollChoice;
    /** 1-100; 0 for a pass. */
    roll: number;
}

export interface PendingDrop {
    id: string;
    /** Gear key and the slot it fits. */
    key: string;
    slot: string;
    name: string;
    rarity: number;
    /** The role this piece suits: only that role may Need it. */
    dropRole: Role;
    /** The rest of the group has already chosen. */
    rolls: MemberRoll[];
}

/** Drops waiting for a roll; the oldest is greeded automatically past this. */
export const MAX_PENDING = 5;
export const HISTORY_SIZE = 12;

export const rollD100 = (rng: Rng): number => 1 + Math.floor(rng() * 100);

/** How a simulated group member rolls: need on their role, otherwise usually greed. */
export const memberChoice = (role: Role, dropRole: Role, rng: Rng): RollChoice =>
    role === dropRole ? rng() < 0.9 ? 'need' : 'greed' : rng() < 0.65 ? 'greed' : 'pass';

export const canNeed = (heroRole: Role, drop: PendingDrop): boolean => heroRole === drop.dropRole;

export interface RollResult {
    winner?: string;
    /** What the winner chose. */
    winnerChoice?: RollChoice;
    heroWins: boolean;
    lines: string[];
}

const CHOICE_RANK: Record<RollChoice, number> = { need: 2, greed: 1, pass: 0 };

/** Settles a drop once the hero has chosen. */
export const resolveDrop = (drop: PendingDrop, heroName: string, heroRole: Role, choice: RollChoice, rng: Rng): RollResult => {
    const hero: MemberRoll = { name: heroName, role: heroRole, choice, roll: choice === 'pass' ? 0 : rollD100(rng) };
    const all = [ hero, ...drop.rolls ];
    const lines = all.map((r) => r.choice === 'pass' ? `${r.name}: PASS` : `${r.name}: ${r.choice.toUpperCase()} ${r.roll}`);
    const contenders = all.filter((r) => r.choice !== 'pass');
    if (!contenders.length) {
        lines.push('Everyone passed: the drop crumbles to dust.');
        return { heroWins: false, lines };
    }
    const best = [ ...contenders ].sort((a, b) => CHOICE_RANK[b.choice] - CHOICE_RANK[a.choice] || b.roll - a.roll
        // ties go to the hero
        || Number(b === hero) - Number(a === hero))[0];
    lines.push(`${best === hero ? 'Thou winnest' : `${best.name} wins`} ${drop.name} (${best.choice.toUpperCase()} ${best.roll}).`);
    return { winner: best.name, winnerChoice: best.choice, heroWins: best === hero, lines };
};

export interface LootHistoryEntry {
    name: string;
    winner: string;
    /** The winner's choice (pass when nobody won). */
    choice: RollChoice;
}

export interface GroupLootState {
    pending: PendingDrop[];
    history: LootHistoryEntry[];
    won: number;
    rolled: number;
    nextId: number;
}

export const createGroupLootState = (): GroupLootState => ({ pending: [], history: [], won: 0, rolled: 0, nextId: 1 });

export const recordHistory = (state: GroupLootState, entry: LootHistoryEntry) => {
    state.history.unshift(entry);
    state.history.length = Math.min(state.history.length, HISTORY_SIZE);
};
