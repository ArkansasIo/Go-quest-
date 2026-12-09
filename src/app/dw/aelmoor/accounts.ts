/**
 * Accounts and realms (docs/REALMS_AND_ACCOUNTS.md). There is no game server: accounts live in
 * this browser's storage, with passwords salted and hashed (PBKDF2-SHA256), so a shared
 * computer keeps each player's characters apart. Realms are named worlds with their own rules;
 * characters belong to one account on one realm, and players on the same realm find each
 * other through the multiplayer link.
 */
import { StatMods } from '../systems/stats';

export interface AccountRecord {
    username: string;
    display: string;
    salt: string;
    hash: string;
    created: string;
    lastLogin?: string;
    /** Private realms this account made. */
    customRealms: string[];
    lastRealm?: string;
    /** Profile metadata only; authentication is handled by the realm server. */
    online?: boolean;
}

export interface Session {
    account: string;
    realm?: string;
}

export const GUEST = 'guest';
export const ACCOUNTS_KEY = 'aelmoor.accounts';
export const SESSION_KEY = 'aelmoor.session';
export const PBKDF2_ITERATIONS = 120_000;

/** A key-value store (localStorage in the game, a map in tests). */
export interface KeyStore {
    getItem(key: string): string | null;
    setItem(key: string, value: string): void;
    removeItem(key: string): void;
}

export const memoryStore = (): KeyStore => {
    const m = new Map<string, string>();
    return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) };
};

// ------------------------------------------------------------------------------ hashing

const hex = (buf: ArrayBuffer): string => [ ...new Uint8Array(buf) ].map((b) => b.toString(16).padStart(2, '0')).join('');

export const newSalt = (): string => {
    const b = new Uint8Array(16);
    crypto.getRandomValues(b);
    return hex(b.buffer);
};

export const hashPassword = async(password: string, salt: string, iterations = PBKDF2_ITERATIONS): Promise<string> => {
    const enc = new TextEncoder();
    const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, [ 'deriveBits' ]);
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: enc.encode(salt), iterations, hash: 'SHA-256' }, key, 256);
    return hex(bits);
};

// ------------------------------------------------------------------------------ accounts

export const normalizeUser = (name: string): string => name.trim().toLowerCase();

export const validateUsername = (name: string): string | undefined => {
    const n = normalizeUser(name);
    if (!/^[a-z0-9_]{3,16}$/.test(n)) {
        return 'Account names are 3-16 letters, digits or _.';
    }
    if (n === GUEST) {
        return 'That name is reserved.';
    }
    return undefined;
};

export const validatePassword = (pw: string): string | undefined =>
    pw.length < 6 ? 'Passwords need at least 6 characters.' : pw.length > 128 ? 'That password is too long.' : undefined;

export const loadAccounts = (store: KeyStore): Record<string, AccountRecord | undefined> => {
    try {
        const raw = store.getItem(ACCOUNTS_KEY);
        return raw ? JSON.parse(raw) as Record<string, AccountRecord | undefined> : {};
    } catch {
        return {};
    }
};

const saveAccounts = (store: KeyStore, accounts: Record<string, AccountRecord | undefined>) => {
    store.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
};

export type Result = { ok: true } | { ok: false; error: string };

/** Shown when the browser has no secure hashing (a plain-http page that is not localhost). */
export const NEEDS_SECURE_PAGE = 'Accounts need a secure page. Open the game over https, or at localhost.';
export const STORAGE_FAILED = 'The account could not be read or saved. Check that this site may store data.';
const WRONG_LOGIN = 'Wrong account name or password.';

/** Whether this page can hash passwords (crypto.subtle only exists on secure pages). */
export const canHashPasswords = (): boolean => typeof crypto !== 'undefined' && !!(crypto as Partial<Crypto>).subtle;

/** Runs an account operation that never throws: hashing or storage failures become an error result. */
const guarded = async(run: () => Promise<Result>): Promise<Result> => {
    if (!canHashPasswords()) {
        return { ok: false, error: NEEDS_SECURE_PAGE };
    }
    try {
        return await run();
    } catch {
        return { ok: false, error: STORAGE_FAILED };
    }
};

export const createAccount = async(store: KeyStore, username: string, password: string, iterations = PBKDF2_ITERATIONS): Promise<Result> => guarded(async() => {
    const bad = validateUsername(username) ?? validatePassword(password);
    if (bad) {
        return { ok: false, error: bad };
    }
    const accounts = loadAccounts(store);
    const user = normalizeUser(username);
    if (accounts[user]) {
        return { ok: false, error: 'That account name is taken.' };
    }
    const salt = newSalt();
    accounts[user] = { username: user, display: username.trim().substring(0, 16), salt, hash: await hashPassword(password, salt, iterations), created: new Date().toISOString(), customRealms: [] };
    saveAccounts(store, accounts);
    return { ok: true };
});

export const verifyLogin = async(store: KeyStore, username: string, password: string, iterations = PBKDF2_ITERATIONS): Promise<Result> => guarded(async() => {
    const acc = loadAccounts(store)[normalizeUser(username)];
    const wrong = { ok: false as const, error: WRONG_LOGIN };
    if (!acc) {
        return wrong;
    }
    return await hashPassword(password, acc.salt, iterations) === acc.hash ? { ok: true } : wrong;
});

export const login = async(store: KeyStore, username: string, password: string, iterations = PBKDF2_ITERATIONS): Promise<Result> => guarded(async() => {
    const r = await verifyLogin(store, username, password, iterations);
    if (r.ok) {
        const accounts = loadAccounts(store);
        const acc = accounts[normalizeUser(username)];
        if (acc) {
            acc.lastLogin = new Date().toISOString();
            saveAccounts(store, accounts);
        }
        setSession(store, { account: normalizeUser(username), realm: acc?.lastRealm });
    }
    return r;
});

export const changePassword = async(store: KeyStore, username: string, oldPw: string, newPw: string, iterations = PBKDF2_ITERATIONS): Promise<Result> => guarded(async() => {
    const bad = validatePassword(newPw);
    if (bad) {
        return { ok: false, error: bad };
    }
    const r = await verifyLogin(store, username, oldPw, iterations);
    if (!r.ok) {
        // only a wrong password is the old password's fault; pass other failures on as they are
        return r.error === WRONG_LOGIN ? { ok: false, error: 'The old password is wrong.' } : r;
    }
    const accounts = loadAccounts(store);
    const acc = accounts[normalizeUser(username)];
    if (!acc) {
        return { ok: false, error: 'No such account.' };
    }
    acc.salt = newSalt();
    acc.hash = await hashPassword(newPw, acc.salt, iterations);
    saveAccounts(store, accounts);
    return { ok: true };
});

/** Links a server-authenticated account to local character/save ownership without copying its password. */
export const linkOnlineAccount = (store: KeyStore, username: string, created: number): void => {
    const key = normalizeUser(username);
    const accounts = loadAccounts(store);
    const previous = accounts[key];
    accounts[key] = {
        username: key,
        display: username.trim().substring(0, 16),
        salt: previous?.salt ?? '',
        hash: previous?.hash ?? '',
        created: previous?.created ?? new Date(created).toISOString(),
        customRealms: previous?.customRealms ?? [],
        ...(previous?.lastRealm ? { lastRealm: previous.lastRealm } : {}),
        online: true,
    };
    saveAccounts(store, accounts);
    setSession(store, { account: key, ...(previous?.lastRealm ? { realm: previous.lastRealm } : {}) });
};

export const updateAccount = (store: KeyStore, username: string, change: (a: AccountRecord) => void): void => {
    const accounts = loadAccounts(store);
    const acc = accounts[normalizeUser(username)];
    if (acc) {
        change(acc);
        saveAccounts(store, accounts);
    }
};

export const deleteAccount = async(store: KeyStore, username: string, password: string, iterations = PBKDF2_ITERATIONS): Promise<Result> => guarded(async() => {
    const r = await verifyLogin(store, username, password, iterations);
    if (!r.ok) {
        return r;
    }
    const accounts = loadAccounts(store);
    accounts[normalizeUser(username)] = undefined;
    saveAccounts(store, accounts);
    if (getSession(store)?.account === normalizeUser(username)) {
        store.removeItem(SESSION_KEY);
    }
    return { ok: true };
});

export const getSession = (store: KeyStore): Session | undefined => {
    try {
        const raw = store.getItem(SESSION_KEY);
        const s = raw ? JSON.parse(raw) as Partial<Session> : undefined;
        return s?.account ? { account: s.account, realm: s.realm } : undefined;
    } catch {
        return undefined;
    }
};

export const setSession = (store: KeyStore, s: Session) => {
    store.setItem(SESSION_KEY, JSON.stringify(s));
};

export const logout = (store: KeyStore) => {
    store.removeItem(SESSION_KEY);
};

// ------------------------------------------------------------------------------ realms

export type RealmType = 'PVE' | 'PVP' | 'RP' | 'HARDCORE' | 'SEASONAL';

export interface RealmDef {
    id: string;
    name: string;
    type: RealmType;
    blurb: string;
    /** Private realms made by a player (joined by name). */
    custom?: boolean;
}

export const REALMS: RealmDef[] = [
    { id: 'emberfall', name: 'EMBERFALL', type: 'PVE', blurb: 'Normal realm. Players fight only by agreement.' },
    { id: 'lanternhold', name: 'LANTERNHOLD', type: 'PVE', blurb: 'Normal realm, the oldest in Aelmoor.' },
    { id: 'duskmoor', name: 'DUSKMOOR', type: 'PVP', blurb: 'PvP: war mode always on. +10% XP and gold.' },
    { id: 'silvermere', name: 'SILVERMERE', type: 'RP', blurb: 'Roleplay realm: speak as thy hero.' },
    { id: 'ironvow', name: 'IRONVOW', type: 'HARDCORE', blurb: 'Hardcore: one life. Death deletes the hero.' },
    { id: 'starfall', name: 'STARFALL', type: 'SEASONAL', blurb: 'Seasonal: fresh start, +25% XP and gold.' },
];

export const REALM_TYPE_LABEL: Record<RealmType, string> = { PVE: 'NORMAL', PVP: 'PVP', RP: 'RP', HARDCORE: 'HARDCORE', SEASONAL: 'SEASONAL' };

export const customRealm = (name: string): RealmDef => {
    const clean = name.toUpperCase().replace(/[^A-Z0-9]/g, '').substring(0, 12) || 'PRIVATE';
    return { id: `custom-${clean.toLowerCase()}`, name: clean, type: 'PVE', blurb: 'Private realm. Friends who join this name meet thee.', custom: true };
};

export const getRealm = (id: string | undefined): RealmDef =>
    REALMS.find((r) => r.id === id) ?? (id?.startsWith('custom-') ? customRealm(id.substring(7)) : REALMS[0]);

/** The bonuses a realm's rules give its characters. */
export const realmMods = (id: string | undefined): StatMods => getRealm(id).type === 'SEASONAL' ? { xp: 25, gf: 25 } : {};

/** Population as a realm list shows it, from the players seen online. */
export const populationLabel = (online: number): string => online <= 0 ? 'LOW' : online <= 2 ? 'MED' : online <= 5 ? 'HIGH' : 'FULL';

/** The multiplayer room a realm's players meet in. */
export const realmRoom = (id: string): string => `REALM${id.replace(/[^a-z0-9]/gi, '').toUpperCase()}`.substring(0, 12);

// ------------------------------------------------------------------------------ characters per account and realm

export interface ScopedSave {
    account?: string;
    realm?: string;
}

/**
 * Whether a save belongs to an account on a realm. Saves from before accounts existed belong to
 * the guest on the first realm until an account claims them.
 */
export const inScope = (s: ScopedSave, account: string, realm: string): boolean =>
    (s.account ?? GUEST) === account && (s.realm ?? REALMS[0].id) === realm;

export const MAX_CHARACTERS_PER_REALM = 5;

/** A hero's tag (NAME#1234), unique among the tags already taken. */
export const makeHeroTag = (name: string, taken: string[], rng: () => number = Math.random): string => {
    const base = name.toUpperCase().replace(/[^A-Z0-9]/g, '').substring(0, 12) || 'HERO';
    for (let i = 0; i < 50; i++) {
        const tag = `${base}#${String(1000 + Math.floor(rng() * 9000))}`;
        if (!taken.includes(tag)) {
            return tag;
        }
    }
    return `${base}#${String(Date.now() % 10000).padStart(4, '0')}`;
};
