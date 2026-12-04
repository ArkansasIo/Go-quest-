import { describe, expect, it } from 'vitest';
import {
    GUEST, REALMS, changePassword, createAccount, customRealm, deleteAccount, getRealm, getSession, inScope, loadAccounts, login, logout,
    memoryStore, populationLabel, realmMods, realmRoom, validatePassword, validateUsername,
} from './accounts';

const IT = 1000; // fast hashing for tests

describe('accounts', () => {
    it('validates names and passwords', () => {
        expect(validateUsername('ab')).toBeDefined();
        expect(validateUsername('Guest')).toBeDefined();
        expect(validateUsername('Lantern_01')).toBeUndefined();
        expect(validatePassword('12345')).toBeDefined();
        expect(validatePassword('123456')).toBeUndefined();
    });

    it('creates an account with a hashed password and logs in', async() => {
        const store = memoryStore();
        expect((await createAccount(store, 'Hero', 'secret1', IT)).ok).toBe(true);
        expect((await createAccount(store, 'hero', 'other12', IT)).ok).toBe(false);
        const acc = loadAccounts(store).hero;
        expect(acc?.hash).toMatch(/^[0-9a-f]{64}$/);
        expect(JSON.stringify(loadAccounts(store))).not.toContain('secret1');
        expect((await login(store, 'HERO', 'wrong!!', IT)).ok).toBe(false);
        expect(getSession(store)).toBeUndefined();
        expect((await login(store, 'HERO', 'secret1', IT)).ok).toBe(true);
        expect(getSession(store)?.account).toBe('hero');
        logout(store);
        expect(getSession(store)).toBeUndefined();
    });

    it('changes the password and deletes the account', async() => {
        const store = memoryStore();
        await createAccount(store, 'mira', 'firstpw', IT);
        expect((await changePassword(store, 'mira', 'nope123', 'second', IT)).ok).toBe(false);
        expect((await changePassword(store, 'mira', 'firstpw', 'second', IT)).ok).toBe(true);
        expect((await login(store, 'mira', 'firstpw', IT)).ok).toBe(false);
        expect((await login(store, 'mira', 'second', IT)).ok).toBe(true);
        expect((await deleteAccount(store, 'mira', 'second', IT)).ok).toBe(true);
        expect(loadAccounts(store).mira).toBeUndefined();
        expect(getSession(store)).toBeUndefined();
    });

    it('describes realms and their rules', () => {
        expect(REALMS.map((r) => r.type)).toEqual([ 'PVE', 'PVE', 'PVP', 'RP', 'HARDCORE', 'SEASONAL' ]);
        expect(realmMods('starfall')).toEqual({ xp: 25, gf: 25 });
        expect(realmMods('emberfall')).toEqual({});
        expect(getRealm('nope').id).toBe('emberfall');
        expect(customRealm('my realm!').id).toBe('custom-myrealm');
        expect(getRealm('custom-myrealm').name).toBe('MYREALM');
        expect(realmRoom('duskmoor')).toBe('REALMDUSKMOO');
        expect(populationLabel(0)).toBe('LOW');
        expect(populationLabel(2)).toBe('MED');
        expect(populationLabel(4)).toBe('HIGH');
    });

    it('scopes characters to an account and realm, old saves to the guest', () => {
        expect(inScope({}, GUEST, 'emberfall')).toBe(true);
        expect(inScope({}, 'hero', 'emberfall')).toBe(false);
        expect(inScope({ account: 'hero', realm: 'duskmoor' }, 'hero', 'duskmoor')).toBe(true);
        expect(inScope({ account: 'hero', realm: 'duskmoor' }, 'hero', 'emberfall')).toBe(false);
    });
});
