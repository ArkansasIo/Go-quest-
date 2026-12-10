import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { AdventureLog, createNewAdventureLog } from '../AdventureLog';
import { memoryStore } from '../aelmoor/accounts';
import { REALM_ACCOUNT_KEY, REALM_GAME, REALM_TOKEN_KEY, RealmClient, cloudStateFromLog, logFromCloudState, realmRefused } from './realmClient';

interface Call {
    url: string;
    method: string;
    auth?: string;
    idem?: string;
    body?: unknown;
}

const TOKEN = 'a'.repeat(64);
const ACCOUNT = { id: 'acc-1', name: 'Lantern', created: 1 };

const respond = (status: number, body: unknown) => Promise.resolve(new Response(JSON.stringify(body), { status }));

/** A fake fetch that records calls and answers from a route table. */
const fakeFetch = (routeList: [ string, (call: Call) => Promise<Response> ][] = []) => {
    const routes = new Map(routeList);
    const calls: Call[] = [];
    const fetchFn = (url: string, init?: RequestInit) => {
        const headers = (init?.headers ?? {}) as Record<string, string>;
        const call: Call = { url, method: init?.method ?? 'GET', auth: headers.Authorization, idem: headers['Idempotency-Key'], body: init?.body ? JSON.parse(init.body as string) as unknown : undefined };
        calls.push(call);
        const route = routes.get(`${call.method} ${url}`);
        return route ? route(call) : respond(404, { error: 'No such endpoint.' });
    };
    return { fetchFn, calls };
};

const sampleLog = (): AdventureLog => ({ id: 'save-1', hero: { name: 'Erdrick', level: 7 }, ext: { job: 'warrior' } } as unknown as AdventureLog);

describe('RealmClient', () => {
    it('explains an empty proxy failure but keeps real server errors', async() => {
        const down = new RealmClient({ fetch: () => Promise.resolve(new Response('', { status: 500 })), store: memoryStore() });
        const unreachable = await down.register('lantern', 'correct horse');
        expect(unreachable.ok).toBe(false);
        expect(!unreachable.ok && unreachable.error).toContain('cannot be reached');

        const taken = new RealmClient({ fetch: () => respond(409, { error: 'That name is taken.' }), store: memoryStore() });
        const refused = await taken.register('lantern', 'correct horse');
        expect(!refused.ok && refused.error).toBe('That name is taken.');
    });

    it('goes online only for a realm server running this game', async() => {
        const ours = new RealmClient({ fetch: fakeFetch([ [ 'GET /api/health', () => respond(200, { ok: true, game: REALM_GAME, realm: 'LOCAL REALM', players: 0, accounts: 0 }) ] ]).fetchFn, store: memoryStore() });
        expect(await ours.checkHealth()).toBe(true);
        expect(ours.status).toBe('online');
        expect(ours.health?.realm).toBe('LOCAL REALM');

        const other = new RealmClient({ fetch: fakeFetch([ [ 'GET /api/health', () => respond(200, { ok: true, game: 'ANOTHER GAME' }) ] ]).fetchFn, store: memoryStore() });
        expect(await other.checkHealth()).toBe(false);
        expect(other.status).toBe('offline');

        const none = new RealmClient({ fetch: fakeFetch().fetchFn, store: memoryStore() });
        expect(await none.checkHealth()).toBe(false);

        const staticHost = new RealmClient({ fetch: () => Promise.resolve(new Response('<!DOCTYPE html><title>game</title>', { status: 200 })), store: memoryStore() });
        expect(await staticHost.checkHealth()).toBe(false);
        expect(staticHost.status).toBe('offline');

        const unreachable = new RealmClient({ fetch: () => Promise.reject(new Error('offline')), store: memoryStore() });
        expect(await unreachable.checkHealth()).toBe(false);
        expect(unreachable.status).toBe('offline');
    });

    it('loads regional server locations and region-filtered world directories', async() => {
        const directory = { realmId: 'ardenhold', activeRegionId: 'north-america', regions: [], totalWorlds: 100, dataCenterCount: 11 };
        const worlds = { realmId: 'ardenhold', regionId: 'europe', worlds: [], worldCount: 19, totalWorldsPerRealm: 100, maxPlayersPerWorld: 100 };
        const { fetchFn, calls } = fakeFetch([
            [ 'GET /api/regions?realm=ardenhold', () => respond(200, directory) ],
            [ 'GET /api/worlds?realm=ardenhold&region=europe', () => respond(200, worlds) ],
        ]);
        const client = new RealmClient({ fetch: fetchFn, store: memoryStore() });
        expect(await client.regions('ardenhold')).toEqual({ ok: true, value: directory });
        expect(await client.regionalWorlds('ardenhold', 'europe')).toEqual({ ok: true, value: worlds });
        expect(calls.map((call) => call.url)).toEqual([
            '/api/regions?realm=ardenhold',
            '/api/worlds?realm=ardenhold&region=europe',
        ]);
    });

    it('uses automatic overflow matchmaking and can request an additional realm', async() => {
        const selected = { status: 'available', selected: { id: 'ardenhold-world-02', realmId: 'ardenhold', index: 2, name: 'Ardenhold 2', regionId: 'north-america', regionName: 'North America', dataCenterId: 'na-east', dataCenterName: 'North America East', players: 12, maxPlayers: 100, status: 'online' } };
        const created = { realm: { id: 'moonrise', name: 'Moonrise', type: 'PvE' }, worldCount: 100, worldPlayerCapacity: 100 };
        const { fetchFn, calls } = fakeFetch([
            [ 'GET /api/matchmaking?realm=ardenhold&region=north-america', () => respond(200, selected) ],
            [ 'POST /api/admin/realms', () => respond(201, created) ],
        ]);
        const client = new RealmClient({ fetch: fetchFn, store: memoryStore() });
        expect(await client.matchmaking('ardenhold', 'north-america')).toEqual({ ok: true, value: selected });
        expect(await client.createRealm('Moonrise', 'PvE')).toEqual({ ok: true, value: created });
        expect(calls[1].body).toEqual({ name: 'Moonrise', type: 'PvE' });
    });

    it('derives a WebSocket room URL from the configured realm origin', () => {
        expect(new RealmClient({ baseUrl: 'https://realm.example.com/api' }).websocketUrl).toBe('wss://realm.example.com/ws');
        expect(new RealmClient({ baseUrl: 'http://127.0.0.1:8787' }).websocketUrl).toBe('ws://127.0.0.1:8787/ws');
    });

    it('keeps the session token after logging in and sends it on later calls', async() => {
        const store = memoryStore();
        const { fetchFn, calls } = fakeFetch([
            [ 'POST /api/login', () => respond(200, { token: TOKEN, account: ACCOUNT }) ],
            [ 'GET /api/saves', () => respond(200, { slots: [ null, { slot: 1, name: 'Erdrick', lvl: 7, cls: 'WARRIOR', saved: 5 }, null ] }) ],
        ]);
        const realm = new RealmClient({ fetch: fetchFn, store });
        const r = await realm.login('  Lantern ', 'correct horse');
        expect(r).toEqual({ ok: true, value: ACCOUNT });
        expect(calls[0].body).toEqual({ username: 'Lantern', password: 'correct horse' });
        expect(store.getItem(REALM_TOKEN_KEY)).toBe(TOKEN);
        expect(realm.signedIn).toBe(true);

        const saves = await realm.listSaves();
        expect(saves.ok && saves.value[1]?.name).toBe('Erdrick');
        expect(calls[1].auth).toBe(`Bearer ${TOKEN}`);
    });

    it('reports the server\'s error message', async() => {
        const realm = new RealmClient({ fetch: fakeFetch([ [ 'POST /api/register', () => respond(409, { error: 'That name is taken.' }) ] ]).fetchFn, store: memoryStore() });
        expect(await realm.register('Lantern', 'correct horse')).toEqual({ ok: false, status: 409, error: 'That name is taken.' });
        expect(realm.signedIn).toBe(false);
    });

    it('forgets a session the server no longer accepts', async() => {
        const store = memoryStore();
        store.setItem(REALM_TOKEN_KEY, TOKEN);
        store.setItem(REALM_ACCOUNT_KEY, JSON.stringify(ACCOUNT));
        const realm = new RealmClient({ fetch: fakeFetch([ [ 'GET /api/me', () => respond(401, { error: 'Log in first.' }) ] ]).fetchFn, store });
        expect((await realm.refresh()).ok).toBe(false);
        expect(store.getItem(REALM_TOKEN_KEY)).toBeNull();
        expect(realm.signedIn).toBe(false);
    });

    it('uploads saves with the name, level and class the server lists', async() => {
        const store = memoryStore();
        store.setItem(REALM_TOKEN_KEY, TOKEN);
        const { fetchFn, calls } = fakeFetch([ [ 'PUT /api/saves/2', () => respond(200, { ok: true, saved: 99 }) ] ]);
        const realm = new RealmClient({ fetch: fetchFn, store });
        expect(await realm.uploadSave(2, sampleLog())).toEqual({ ok: true, value: 99 });
        expect(calls[0].body).toEqual({ state: { name: 'Erdrick', lvl: 7, cls: 'WARRIOR', log: sampleLog() } });
    });

    it('downloads only saves from this game', async() => {
        const store = memoryStore();
        store.setItem(REALM_TOKEN_KEY, TOKEN);
        const realm = new RealmClient({
            fetch: fakeFetch([
                [ 'GET /api/saves/0', () => respond(200, { slot: 0, state: cloudStateFromLog(sampleLog()), saved: 1 }) ],
                [ 'GET /api/saves/1', () => respond(200, { slot: 1, state: { name: 'X', cls: 'Y', lvl: 1 }, saved: 1 }) ],
            ]).fetchFn,
            store,
        });
        const good = await realm.downloadSave(0);
        expect(good.ok && good.value.hero.name).toBe('Erdrick');
        expect(await realm.downloadSave(1)).toEqual({ ok: false, error: 'That cloud save is not from this game.' });
        expect((await realm.downloadSave(2)).ok).toBe(false);
    });

    it('logs out on the server and locally', async() => {
        const store = memoryStore();
        store.setItem(REALM_TOKEN_KEY, TOKEN);
        store.setItem(REALM_ACCOUNT_KEY, JSON.stringify(ACCOUNT));
        const { fetchFn, calls } = fakeFetch([ [ 'POST /api/logout', () => respond(200, { ok: true }) ] ]);
        const realm = new RealmClient({ fetch: fetchFn, store });
        await realm.logout();
        expect(calls.map((c) => `${c.method} ${c.url}`)).toEqual([ 'POST /api/logout' ]);
        expect(realm.signedIn).toBe(false);
        expect(store.getItem(REALM_ACCOUNT_KEY)).toBeNull();
    });

    it('rotates the online session after changing a password', async() => {
        const store = memoryStore();
        store.setItem(REALM_TOKEN_KEY, TOKEN);
        store.setItem(REALM_ACCOUNT_KEY, JSON.stringify(ACCOUNT));
        const nextToken = 'b'.repeat(64);
        const { fetchFn, calls } = fakeFetch([
            [ 'POST /api/password', () => respond(200, { token: nextToken, account: ACCOUNT }) ],
        ]);
        const realm = new RealmClient({ fetch: fetchFn, store });
        expect(await realm.changePassword('old password', 'new secure password')).toEqual({ ok: true, value: ACCOUNT });
        expect(calls[0].auth).toBe(`Bearer ${TOKEN}`);
        expect(calls[0].body).toEqual({ currentPassword: 'old password', newPassword: 'new secure password' });
        expect(store.getItem(REALM_TOKEN_KEY)).toBe(nextToken);
        expect(realm.signedIn).toBe(true);
    });

    it('uses a base URL when one is given', async() => {
        const { fetchFn, calls } = fakeFetch();
        await new RealmClient({ fetch: fetchFn, store: memoryStore(), baseUrl: 'https://realm.example' }).checkHealth();
        expect(calls[0].url).toBe('https://realm.example/api/health');
    });

    it('normalizes a trailing slash on the configured realm origin', async() => {
        const { fetchFn, calls } = fakeFetch();
        await new RealmClient({ fetch: fetchFn, store: memoryStore(), baseUrl: 'https://realm.example/' }).checkHealth();
        expect(calls[0].url).toBe('https://realm.example/api/health');
    });

    it('reads cloud states defensively', () => {
        expect(logFromCloudState(null)).toBeUndefined();
        expect(logFromCloudState({ log: { hero: { name: 'A' } } })).toBeUndefined();
        expect(logFromCloudState(cloudStateFromLog(sampleLog()))?.id).toBe('save-1');
        expect(cloudStateFromLog({ ...sampleLog(), ext: undefined }).cls).toBe('HERO');
    });

    describe('seasons', () => {
        const signedIn = (routes: [ string, (call: Call) => Promise<Response> ][]) => {
            const store = memoryStore();
            store.setItem(REALM_TOKEN_KEY, TOKEN);
            const ff = fakeFetch(routes);
            return { client: new RealmClient({ fetch: ff.fetchFn, store }), calls: ff.calls };
        };

        const report = { key: 'Y2026_suncrown', progress: { kills: 40 }, weekKey: '2026-W49', weekBaseline: {}, eventKey: '2026-12', eventBossKills: 0 };

        it('claims with the kind, id and progress report, and reports duplicates', async() => {
            const { client, calls } = signedIn([ [ 'POST /api/season/claim', () => respond(200, { ok: true, duplicate: true }) ] ]);
            const r = await client.claimSeason('weekly', 'w_kills', report);
            expect(r).toEqual({ ok: true, value: { ok: true, duplicate: true } });
            expect(calls[0]).toMatchObject({ body: { kind: 'weekly', id: 'w_kills', progress: report }, auth: `Bearer ${TOKEN}` });
        });

        it('sends a fresh Idempotency-Key with every claim', async() => {
            const { client, calls } = signedIn([ [ 'POST /api/season/claim', () => respond(200, { duplicate: false }) ] ]);
            await client.claimSeason('chapter', '1', report);
            await client.claimSeason('chapter', '1', report);
            expect(calls[0].idem).toMatch(/^[A-Za-z0-9_-]{8,64}$/);
            expect(calls[1].idem).not.toEqual(calls[0].idem);
        });

        it('tells a refusal from an unreachable realm', async() => {
            const { client } = signedIn([ [ 'POST /api/season/claim', () => respond(409, { error: 'The realm has 0 of 40 for that.' }) ] ]);
            const refused = await client.claimSeason('weekly', 'w_kills', report);
            expect(refused).toEqual({ ok: false, status: 409, error: 'The realm has 0 of 40 for that.' });
            expect(realmRefused(refused)).toBe(true);
            expect(realmRefused({ ok: false, error: 'The realm server cannot be reached.' })).toBe(false);
            expect(realmRefused({ ok: false, status: 503, error: 'Maintenance.' })).toBe(false);
        });

        it('asks for a world ticket, naming the world or not', async() => {
            const answer = { ticket: 't.s', expiresAt: 9, endpoint: 'ws://w/ws', world: { id: 'ardenhold-world-02', name: 'Ardenhold 2', players: 1, maxPlayers: 100 } };
            const { client, calls } = signedIn([ [ 'POST /api/worlds/join', () => respond(200, answer) ] ]);
            expect(await client.joinWorld()).toEqual({ ok: true, value: answer });
            await client.joinWorld('ardenhold', 'ardenhold-world-02');
            expect(calls.map((c) => c.body)).toEqual([ {}, { realm: 'ardenhold', world: 'ardenhold-world-02' } ]);
        });

        it('reads the claim history', async() => {
            const claims = [ { kind: 'weekly', cycle: '2026-W49', id: 'w_kills', at: 1, reward: { currency: 5, renown: 15 } } ];
            const { client } = signedIn([ [ 'GET /api/season/history', () => respond(200, { claims }) ] ]);
            expect(await client.seasonHistory()).toEqual({ ok: true, value: claims });
        });

        it('sends scores, reads rankings and sets privacy', async() => {
            const board = { category: 'renown', season: 'Y2026_suncrown', top: [ { rank: 1, name: 'ALF', score: 9 } ], hidden: false };
            const { client, calls } = signedIn([
                [ 'PUT /api/season/scores', () => respond(200, { ok: true }) ],
                [ 'GET /api/season/rankings?category=renown', () => respond(200, board) ],
                [ 'POST /api/season/privacy', () => respond(200, { hidden: true }) ],
            ]);
            expect((await client.sendSeasonScores(report)).ok).toBe(true);
            expect(calls[0].body).toEqual({ progress: report });
            expect(await client.seasonRankings('renown')).toEqual({ ok: true, value: board });
            expect(await client.setSeasonHidden(true)).toEqual({ ok: true, value: { hidden: true } });
        });

        it('passes on the server\'s error message', async() => {
            const { client } = signedIn([ [ 'PUT /api/season/scores', () => respond(429, { error: 'Scores were just sent.' }) ] ]);
            expect(await client.sendSeasonScores(report)).toEqual({ ok: false, status: 429, error: 'Scores were just sent.' });
        });
    });

    describe('the realm server\'s save checks (server/authority.cjs)', () => {
        const validateSave = (createRequire(import.meta.url)('../../../../server/authority.cjs') as Record<string, unknown>)
            .validateSave as (state: unknown) => { ok: boolean; reason?: string; meta?: { name: string; lvl: number } };

        it('accept a new game\'s cloud save', () => {
            const log = createNewAdventureLog();
            const r = validateSave(cloudStateFromLog(log));
            expect(r.reason).toBeUndefined();
            expect(r.meta).toMatchObject({ name: log.hero.name, lvl: 1 });
        });

        it('refuse a save whose level its experience does not reach', () => {
            const log = createNewAdventureLog();
            log.hero.level = 40;
            expect(validateSave(cloudStateFromLog(log)).reason).toBe('xp');
        });
    });
});

