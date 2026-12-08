/**
 * Daily login calendar (docs/RPG_FEATURES.md): a reward for every real-world day the game is
 * played, on a 28-day calendar, with bigger rewards every 7th day. A streak counts days played
 * in a row; missing a day resets the streak but not the calendar.
 */

export type LoginRewardKind = 'gold' | 'valor' | 'herbs' | 'egg' | 'materials' | 'title';

export interface LoginReward {
    day: number;
    kind: LoginRewardKind;
    amount: number;
    label: string;
}

export const CALENDAR_DAYS = 28;

export const loginReward = (day: number): LoginReward => {
    const d = (day - 1) % CALENDAR_DAYS + 1;
    if (d === 28) {
        return { day: d, kind: 'title', amount: 1, label: 'TITLE: FAITHFUL' };
    }
    if (d % 7 === 0) {
        return d === 14 ? { day: d, kind: 'egg', amount: 1, label: 'PET EGG' } : { day: d, kind: 'valor', amount: 25 * (d / 7), label: `${25 * (d / 7)} VALOR` };
    }
    switch (d % 4) {
        case 1: return { day: d, kind: 'gold', amount: 50 + d * 15, label: `${50 + d * 15} GOLD` };
        case 2: return { day: d, kind: 'herbs', amount: 2 + Math.floor(d / 7), label: `${2 + Math.floor(d / 7)} HERBS` };
        case 3: return { day: d, kind: 'materials', amount: 2 + Math.floor(d / 7), label: `${2 + Math.floor(d / 7)} MATERIALS` };
        default: return { day: d, kind: 'valor', amount: 5 + d, label: `${5 + d} VALOR` };
    }
};

export interface LoginState {
    /** Calendar position: days claimed in total. */
    claimed: number;
    /** Local date (YYYY-MM-DD) of the last claim. */
    lastDate?: string;
    streak: number;
    bestStreak: number;
}

export const createLoginState = (): LoginState => ({ claimed: 0, streak: 0, bestStreak: 0 });

export const dateKey = (d: Date): string =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const dayNumber = (key: string): number => {
    const [ y, m, d ] = key.split('-').map(Number);
    return Math.floor(Date.UTC(y, m - 1, d) / 86400000);
};

export const canClaim = (s: LoginState, today: string): boolean => s.lastDate !== today;

/** Claims today's reward; returns it, or undefined if already claimed today. */
export const claimLogin = (s: LoginState, today: string): LoginReward | undefined => {
    if (!canClaim(s, today)) {
        return undefined;
    }
    const consecutive = s.lastDate !== undefined && dayNumber(today) - dayNumber(s.lastDate) === 1;
    s.streak = consecutive ? s.streak + 1 : 1;
    s.bestStreak = Math.max(s.bestStreak, s.streak);
    s.claimed++;
    s.lastDate = today;
    return loginReward(s.claimed);
};

/** Streak bonus gold on top of the day's reward: 10 per streak day, up to 300. */
export const streakBonus = (streak: number): number => Math.min(300, Math.max(0, streak - 1) * 10);
