/**
 * Talks to the configured realm API for online accounts and cloud saves.
 *
 * By default the API shares the game's origin. VITE_REALM_URL configures a separate host for
 * static deployments such as GitHub Pages or itch.io.
 *
 * Online accounts are separate from local accounts: the server hashes passwords itself, and
 * the browser keeps only the session token.
 */
import type { AdventureLog } from '../AdventureLog';
import { KeyStore, memoryStore } from '../aelmoor/accounts';
import type { SeasonProgressReport } from '../systems/seasons';

export const REALM_GAME = 'LANTERNS OF AELMOOR';
export const REALM_TOKEN_KEY = 'aelmoor.realm.token';
export const REALM_ACCOUNT_KEY = 'aelmoor.realm.account';
export const CLOUD_SLOTS = 3;

export interface RealmWorld {
    id: string;
    realmId: string;
    index: number;
    name: string;
    regionId: string;
    regionName: string;
    dataCenterId: string;
    dataCenterName: string;
    endpoint?: string | null;
    players: number;
    maxPlayers: number;
    status: 'online' | 'full' | 'offline';
}

export interface RealmWorldDirectory {
    realmId: string;
    regionId: string | null;
    worlds: RealmWorld[];
    worldCount: number;
    totalWorldsPerRealm: number;
    maxPlayersPerWorld: number;
}

export interface RealmRegion {
    id: string;
    code: string;
    name: string;
    dataCenters: { id: string; name: string; worldCount: number }[];
    worldCount: number;
    onlinePlayers: number;
    maxPlayers: number;
    status: 'online' | 'configured' | 'unconfigured';
    endpoint: string | null;
}

export interface RealmRegionDirectory {
    realmId: string;
    activeRegionId: string;
    regions: RealmRegion[];
    totalWorlds: number;
    dataCenterCount: number;
}
export interface RealmMatchmakingResult {
    status: 'available' | 'overflow-created' | 'full';
    selected?: RealmWorld;
    createdRealm?: { id: string; name: string; type: string };
    reason?: string;
    alternativesChecked?: number;
    queueRecommended?: boolean;
    retryAfterSeconds?: number;
    maxRealms?: number;
}


export interface RealmHealth {
    ok: boolean;
    game: string;
    realm: string;
    players: number;
    accounts: number;
    maintenance?: boolean;
}

export interface RealmAccount {
    id: string;
    name: string;
    created: number;
}

/** A filled cloud-save slot, as the server lists it. */
export interface CloudSlot {
    slot: number;
    name: string;
    lvl: number;
    cls: string;
    saved: number;
}

/** What a cloud save holds: the server reads name, lvl and cls for its slot list. */
export interface CloudSaveState {
    name: string;
    lvl: number;
    cls: string;
    log: AdventureLog;
}

export interface RealmSeason {
    serverTime: number;
    season: { id: string; name: string; key: string; start: number; end: number };
    week: { key: string; start: number; end: number; objectives: string[] };
    event: { name: string; key: string; start: number; end: number };
}

export interface RealmRankings {
    category: string;
    season: string;
    top: { rank: number; name: string; score: number }[];
    you?: { rank: number; score: number };
    hidden: boolean;
}

export type SeasonClaimKind = 'weekly' | 'event' | 'pass' | 'chapter';

export interface SeasonClaimResult {
    duplicate: boolean;
    reward?: Record<string, number>;
}

export interface SeasonScoresResult {
    season: string;
    scores: Record<string, number>;
    /** Counters the realm capped because they rose faster than the game allows. */
    clamped: string[];
}

export interface SeasonClaimRecord {
    kind: string;
    cycle: string;
    id: string;
    at: number;
    reward: Record<string, number> | null;
}

/** A one-use ticket into a live world on a world server (docs/WORLD_SERVER.md). */
export interface WorldTicket {
    ticket: string;
    expiresAt: number;
    /** The world server's WebSocket address. */
    endpoint: string;
    world: { id: string; name: string; players: number; maxPlayers: number; regionId?: string };
}

export type RealmResult<T> = { ok: true; value: T } | { ok: false; error: string; status?: number };

/**
 * True when the realm server answered and said no (a 4xx answer). Network failures and server
 * errors are not refusals: the game may then fall back to playing on this device.
 */
export const realmRefused = (r: RealmResult<unknown>): boolean => !r.ok && r.status !== undefined && r.status < 500;

const IDEMPOTENCY_HEADER = 'Idempotency-Key';

/** A fresh Idempotency-Key, so a retried claim or purchase is not counted twice. */
export const newIdempotencyKey = (): string => {
    const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
    if (c?.randomUUID) {
        return c.randomUUID();
    }
    return `k${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
};

export type RealmStatus = 'unknown' | 'checking' | 'online' | 'offline';

type FetchFn = (input: string, init?: RequestInit) => Promise<Response>;

export interface RealmClientOptions {
    fetch?: FetchFn;
    store?: KeyStore;
    /** API origin; empty means the page's own origin. */
    baseUrl?: string;
}

/** localStorage, or a throwaway store where storage is blocked. */
const defaultStore = (): KeyStore => {
    try {
        if (typeof localStorage !== 'undefined') {
            return localStorage;
        }
    } catch {
        // blocked
    }
    return memoryStore();
};

const defaultFetch = (): FetchFn | undefined => typeof fetch === 'function' ? (input, init) => fetch(input, init) : undefined;

/** Turns a save into a cloud save. */
export const cloudStateFromLog = (log: AdventureLog): CloudSaveState => ({
    name: log.hero.name.substring(0, 12),
    lvl: log.hero.level,
    cls: (log.ext?.job ?? 'HERO').toUpperCase().substring(0, 16),
    log,
});

/** Reads the save out of a cloud save, or undefined when it is not one of this game's saves. */
export const logFromCloudState = (state: unknown): AdventureLog | undefined => {
    const log = (state as { log?: unknown } | null)?.log as Partial<AdventureLog> | undefined;
    if (!log || typeof log !== 'object' || typeof log.hero?.name !== 'string' || typeof log.hero.level !== 'number') {
        return undefined;
    }
    return log as AdventureLog;
};

export class RealmClient {

    status: RealmStatus = 'unknown';
    health?: RealmHealth;
    private readonly fetchFn?: FetchFn;
    private readonly store: KeyStore;
    private readonly baseUrl: string;

    constructor(options: RealmClientOptions = {}) {
        this.fetchFn = options.fetch ?? defaultFetch();
        this.store = options.store ?? defaultStore();
        this.baseUrl = (options.baseUrl ?? '').replace(/\/+$/, '');
    }

    get token(): string | undefined {
        return this.store.getItem(REALM_TOKEN_KEY) ?? undefined;
    }

    /** The signed-in online account, as last seen. */
    get account(): RealmAccount | undefined {
        try {
            const raw = this.store.getItem(REALM_ACCOUNT_KEY);
            return raw ? JSON.parse(raw) as RealmAccount : undefined;
        } catch {
            return undefined;
        }
    }

    get online(): boolean {
        return this.status === 'online';
    }

    /** WebSocket endpoint for multiplayer rooms on this realm. */
    get websocketUrl(): string {
        const pageUrl = typeof location === 'undefined' ? 'http://localhost/' : location.href;
        const url = new URL(this.baseUrl || pageUrl, pageUrl);
        url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
        url.pathname = '/ws';
        url.search = '';
        url.hash = '';
        return url.toString();
    }

    get signedIn(): boolean {
        return !!this.token && !!this.account;
    }

    /** Checks whether a realm server for this game is reachable. */
    async checkHealth(): Promise<boolean> {
        this.status = 'checking';
        // A static host may answer with the game's HTML page instead of JSON, leaving no value.
        const r = await this.request<RealmHealth | undefined>('GET', '/api/health');
        if (r.ok && r.value?.ok === true && r.value.game === REALM_GAME) {
            this.health = r.value;
            this.status = 'online';
            return true;
        }
        this.health = undefined;
        this.status = 'offline';
        return false;
    }

    /** Lists the available world instances and their current process-local population. */
    async worlds(realmId: string): Promise<RealmResult<RealmWorldDirectory>> {
        return this.request<RealmWorldDirectory>('GET', `/api/worlds?realm=${encodeURIComponent(realmId)}`);
    }

    /** Creates an additional realm; the caller must hold realm settings administration permission. */
    async createRealm(name: string, type: 'PvE' | 'PvP' | 'Roleplay' | 'Seasonal' = 'PvE', id?: string): Promise<RealmResult<{ realm: { id: string; name: string; type: string }; worldCount: number; worldPlayerCapacity: number }>> {
        return this.request('POST', '/api/admin/realms', { name, type, ...id ? { id } : {} });
    }

    /** Selects the least-populated available world, falling back across realms and creating an overflow realm when needed. */
    async matchmaking(realmId?: string, regionId?: string): Promise<RealmResult<RealmMatchmakingResult>> {
        const params = new URLSearchParams();
        if (realmId) params.set('realm', realmId);
        if (regionId) params.set('region', regionId);
        const query = params.toString();
        return this.request<RealmMatchmakingResult>('GET', `/api/matchmaking${query ? `?${query}` : ''}`);
    }

    /** Lists regional server locations and their realm-specific world placement. */
    async regions(realmId: string): Promise<RealmResult<RealmRegionDirectory>> {
        return this.request<RealmRegionDirectory>('GET', `/api/regions?realm=${encodeURIComponent(realmId)}`);
    }

    /** Lists only the worlds assigned to a selected physical region. */
    async regionalWorlds(realmId: string, regionId: string): Promise<RealmResult<RealmWorldDirectory>> {
        return this.request<RealmWorldDirectory>('GET', `/api/worlds?realm=${encodeURIComponent(realmId)}&region=${encodeURIComponent(regionId)}`);
    }

    async register(username: string, password: string): Promise<RealmResult<RealmAccount>> {
        return this.signIn('/api/register', username, password);
    }

    async login(username: string, password: string): Promise<RealmResult<RealmAccount>> {
        return this.signIn('/api/login', username, password);
    }

    /** Ends the session on the server (when reachable) and forgets it here either way. */
    async logout(): Promise<void> {
        const token = this.token;
        // Clear the local credential immediately so a screen transition cannot reuse it.
        this.forget();
        if (!token || !this.fetchFn) return;
        try {
            await this.fetchFn(this.baseUrl + '/api/logout', {
                method: 'POST',
                headers: { Authorization: `Bearer ${token}` },
            });
        } catch {
            // The server session expires naturally if the network is unavailable.
        }
    }

    /** Changes the authenticated account password and rotates every active session token. */
    async changePassword(currentPassword: string, newPassword: string): Promise<RealmResult<RealmAccount>> {
        const r = await this.request<{ token: string; account: RealmAccount }>('POST', '/api/password', { currentPassword, newPassword });
        if (!r.ok) return r;
        this.store.setItem(REALM_TOKEN_KEY, r.value.token);
        this.store.setItem(REALM_ACCOUNT_KEY, JSON.stringify(r.value.account));
        return { ok: true, value: r.value.account };
    }

    /** Confirms the stored session is still valid; forgets it if the server says it is not. */
    async refresh(): Promise<RealmResult<RealmAccount>> {
        if (!this.token) {
            return { ok: false, error: 'Not signed in.' };
        }
        const r = await this.request<{ account: RealmAccount }>('GET', '/api/me');
        if (!r.ok) {
            if (r.status === 401) {
                this.forget();
            }
            return r;
        }
        this.store.setItem(REALM_ACCOUNT_KEY, JSON.stringify(r.value.account));
        return { ok: true, value: r.value.account };
    }

    async listSaves(): Promise<RealmResult<(CloudSlot | null)[]>> {
        const r = await this.request<{ slots: (CloudSlot | null)[] }>('GET', '/api/saves');
        return r.ok ? { ok: true, value: r.value.slots } : r;
    }

    async uploadSave(slot: number, log: AdventureLog): Promise<RealmResult<number>> {
        const r = await this.request<{ saved: number }>('PUT', `/api/saves/${slot}`, { state: cloudStateFromLog(log) });
        return r.ok ? { ok: true, value: r.value.saved } : r;
    }

    async downloadSave(slot: number): Promise<RealmResult<AdventureLog>> {
        const r = await this.request<{ state: unknown }>('GET', `/api/saves/${slot}`);
        if (!r.ok) {
            return r;
        }
        const log = logFromCloudState(r.value.state);
        return log ? { ok: true, value: log } : { ok: false, error: 'That cloud save is not from this game.' };
    }

    async deleteSave(slot: number): Promise<RealmResult<true>> {
        const r = await this.request('DELETE', `/api/saves/${slot}`);
        return r.ok ? { ok: true, value: true } : r;
    }

    // ------------------------------------------------------------------ seasons

    /** The season calendar from the server's clock. */
    async season(): Promise<RealmResult<RealmSeason>> {
        return this.request<RealmSeason>('GET', '/api/season');
    }

    /**
     * Claims a seasonal reward once per account; `duplicate` means it was already claimed. The
     * progress report lets the realm check the claim; a 409 answer means it is not earned yet.
     */
    async claimSeason(kind: SeasonClaimKind, id: string, progress?: SeasonProgressReport): Promise<RealmResult<SeasonClaimResult>> {
        return this.request<SeasonClaimResult>('POST', '/api/season/claim', { kind, id, ...progress ? { progress } : {} },
            { [IDEMPOTENCY_HEADER]: newIdempotencyKey() });
    }

    /** Sends the season counters; the realm works out the ranking scores itself and returns them. */
    async sendSeasonScores(progress: SeasonProgressReport): Promise<RealmResult<SeasonScoresResult>> {
        return this.request<SeasonScoresResult>('PUT', '/api/season/scores', { progress });
    }

    /**
     * Asks the realm for a ticket into a live world: the named one, or the emptiest online world
     * of the realm. Fails (501) when the realm has no world servers.
     */
    async joinWorld(realmId?: string, worldId?: string): Promise<RealmResult<WorldTicket>> {
        return this.request<WorldTicket>('POST', '/api/worlds/join', { ...realmId ? { realm: realmId } : {}, ...worldId ? { world: worldId } : {} });
    }

    /** Every season claim this account made, newest first. */
    async seasonHistory(): Promise<RealmResult<SeasonClaimRecord[]>> {
        const r = await this.request<{ claims: SeasonClaimRecord[] }>('GET', '/api/season/history');
        return r.ok ? { ok: true, value: r.value.claims } : r;
    }

    async seasonRankings(category: string): Promise<RealmResult<RealmRankings>> {
        return this.request<RealmRankings>('GET', `/api/season/rankings?category=${encodeURIComponent(category)}`);
    }

    async setSeasonHidden(hidden: boolean): Promise<RealmResult<{ hidden: boolean }>> {
        return this.request<{ hidden: boolean }>('POST', '/api/season/privacy', { hidden });
    }

    private async signIn(path: string, username: string, password: string): Promise<RealmResult<RealmAccount>> {
        const r = await this.request<{ token: string; account: RealmAccount }>('POST', path, { username: username.trim(), password });
        if (!r.ok) {
            return r;
        }
        this.store.setItem(REALM_TOKEN_KEY, r.value.token);
        this.store.setItem(REALM_ACCOUNT_KEY, JSON.stringify(r.value.account));
        return { ok: true, value: r.value.account };
    }

    private forget() {
        this.store.removeItem(REALM_TOKEN_KEY);
        this.store.removeItem(REALM_ACCOUNT_KEY);
    }

    private async request<T = unknown>(method: string, path: string, body?: unknown, extraHeaders: Record<string, string> = {}): Promise<RealmResult<T>> {
        if (!this.fetchFn) {
            return { ok: false, error: 'No network in this browser.' };
        }
        const headers: Record<string, string> = { ...extraHeaders };
        if (body !== undefined) {
            headers['Content-Type'] = 'application/json';
        }
        const token = this.token;
        if (token) {
            headers.Authorization = `Bearer ${token}`;
        }
        let res: Response;
        // A stalled proxy or unreachable host must not leave the account/realm menu waiting forever.
        const controller = typeof AbortController === 'function' ? new AbortController() : undefined;
        const timeout = setTimeout(() => controller?.abort(), 12_000);
        try {
            res = await this.fetchFn(this.baseUrl + path, {
                method, headers, body: body === undefined ? undefined : JSON.stringify(body),
                ...controller ? { signal: controller.signal } : {},
            });
        } catch {
            return {
                ok: false,
                error: controller?.signal.aborted
                    ? 'The realm server timed out. Check the server address and try again.'
                    : 'The realm server cannot be reached.',
            };
        } finally {
            clearTimeout(timeout);
        }
        let data: unknown;
        try {
            data = await res.json();
        } catch {
            data = undefined;
        }
        if (!res.ok) {
            const error = (data as { error?: unknown } | undefined)?.error;
            if (typeof error !== 'string' && [ 500, 502, 503, 504 ].includes(res.status) && data === undefined) {
                return { ok: false, status: res.status, error: 'The realm server cannot be reached. Start it with "npm run server".' };
            }
            return { ok: false, status: res.status, error: typeof error === 'string' ? error : `The realm server answered ${res.status}.` };
        }
        return { ok: true, value: data as T };
    }
}
