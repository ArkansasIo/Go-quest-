import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    charactersByRealm, claimSaves, commitSharedStash, createNewAdventureLog, decodeSharedStashBackup, deleteAccountSaves, encodeSharedStashBackup,
    getLatestSave, getSaveSlots, loadAdventureLog, loadSharedStash, saveAdventureLog, unclaimedSaves,
} from './AdventureLog';
import { createBank, vaultAdd, vaultTake } from './aelmoor/bank';
import { gameSessionLock } from './sessionLock';

const make = (name: string, account?: string, realm?: string) => {
    const log = createNewAdventureLog();
    log.hero.name = name;
    log.account = account;
    log.realm = realm;
    saveAdventureLog(log);
    return log;
};

describe('saves by account and realm', () => {
    beforeEach(() => {
        localStorage.clear();
        vi.spyOn(gameSessionLock, 'status').mockReturnValue('held');
    });
    afterEach(() => {
        vi.restoreAllMocks();
    });

    describe('shared stash', () => {
        beforeEach(() => {
            localStorage.clear();
        });

        it('shares items only within the same account and realm without moving existing vaults', () => {
            const first = make('First', 'hero', 'emberfall');
            const second = make('Second', 'hero', 'emberfall');
            const otherRealm = make('Realm', 'hero', 'duskmoor');
            const otherAccount = make('Account', 'other', 'emberfall');
            first.story!.bank = createBank();
            vaultAdd(first.story!.bank, { kind: 'gear', ref: 'club', count: 1, rarity: 5 });
            saveAdventureLog(first);
            const stash = loadSharedStash(first);
            expect(stash.stash.vault).toEqual([]);
            const entry = vaultTake(first.story!.bank, 0, 1)!;
            vaultAdd(stash.stash, entry);
            expect(commitSharedStash(first, stash.stash, stash.revision)).toBe('saved');
            expect(loadAdventureLog(first.id).story?.bank?.vault).toEqual([]);
            expect(loadSharedStash(second).stash.vault).toEqual([ entry ]);
            expect(loadSharedStash(otherRealm).stash.vault).toEqual([]);
            expect(loadSharedStash(otherAccount).stash.vault).toEqual([]);
            expect(deleteAccountSaves('hero')).toBe(3);
            expect(loadSharedStash(second).stash.vault).toEqual([]);
        });

        it('recovers a committed transfer if the character save fails', () => {
            const log = make('First', 'hero', 'emberfall');
            log.story!.bank = createBank();
            vaultAdd(log.story!.bank, { kind: 'material', ref: 'ore_1', count: 3 });
            saveAdventureLog(log);
            const stash = loadSharedStash(log);
            vaultAdd(stash.stash, vaultTake(log.story!.bank, 0, 3)!);
            const original = localStorage.setItem.bind(localStorage);
            const setItem = vi.spyOn(localStorage, 'setItem').mockImplementation((key, value) => {
                if (key === `dw:adventureLog:${log.id}`) throw new Error('storage full');
                original(key, value);
            });
            try {
                expect(commitSharedStash(log, stash.stash, stash.revision)).toBe('pending');
            } finally {
                setItem.mockRestore();
            }
            const lockStatus = vi.spyOn(gameSessionLock, 'status').mockReturnValue('unsupported');
            expect(() => {
                saveAdventureLog(log);
            }).toThrow(/locking/);
            lockStatus.mockReturnValue('held');
            expect(loadAdventureLog(log.id).story?.bank?.vault).toEqual([]);
            expect(loadSharedStash(log).stash.vault).toEqual([ { kind: 'material', ref: 'ore_1', count: 3 } ]);
            localStorage.setItem(`dw:adventureLog:${log.id}`, '{');
            expect(loadAdventureLog(log.id).story?.bank?.vault).toEqual([]);
        });

        it('leaves both saved inventories unchanged when the journal cannot be written', () => {
            const log = make('First', 'hero', 'emberfall');
            log.story!.bank = createBank();
            vaultAdd(log.story!.bank, { kind: 'gem', ref: 'ruby', count: 1 });
            saveAdventureLog(log);
            const stash = loadSharedStash(log);
            vaultAdd(stash.stash, vaultTake(log.story!.bank, 0, 1)!);
            const original = localStorage.setItem.bind(localStorage);
            const setItem = vi.spyOn(localStorage, 'setItem').mockImplementation((key, value) => {
                if (key.startsWith('dw:sharedStash:')) throw new Error('storage full');
                original(key, value);
            });
            try {
                expect(() => commitSharedStash(log, stash.stash, stash.revision)).toThrow(/could not be saved/);
            } finally {
                setItem.mockRestore();
            }
            expect(loadAdventureLog(log.id).story?.bank?.vault).toEqual([ { kind: 'gem', ref: 'ruby', count: 1 } ]);
            expect(loadSharedStash(log).stash.vault).toEqual([]);
        });

        it('rejects stale changes and corrupt stash records', () => {
            const log = make('First', 'hero', 'emberfall');
            const first = loadSharedStash(log);
            const stale = loadSharedStash(log);
            vaultAdd(first.stash, { kind: 'gem', ref: 'ruby', count: 1 });
            commitSharedStash(log, first.stash, first.revision);
            expect(() => commitSharedStash(log, stale.stash, stale.revision)).toThrow(/changed/);
            localStorage.setItem('dw:sharedStash:hero:emberfall', '{');
            expect(() => loadSharedStash(log)).toThrow(/damaged/);
        });

        it('exports a portable stash and restores it only to the selected scope', () => {
            const first = make('First', 'hero', 'emberfall');
            const other = make('Other', 'hero', 'duskmoor');
            const shared = loadSharedStash(first);
            vaultAdd(shared.stash, { kind: 'gear', ref: 'club', count: 1, rarity: 5 });
            commitSharedStash(first, shared.stash, shared.revision);
            const backup = decodeSharedStashBackup(encodeSharedStashBackup(first));
            expect(backup.account).toBe('hero');
            expect(backup.realm).toBe('emberfall');
            const target = loadSharedStash(other);
            commitSharedStash(other, backup.stash, target.revision);
            expect(loadSharedStash(other).stash.vault).toEqual(shared.stash.vault);
            expect(loadSharedStash(first).stash.vault).toEqual(shared.stash.vault);
            expect(() => decodeSharedStashBackup('AELSTASH1.broken')).toThrow(/damaged/);
        });

        it('disables stash access without browser locking', () => {
            const log = make('First', 'hero', 'emberfall');
            const status = vi.spyOn(gameSessionLock, 'status').mockReturnValue('unsupported');
            expect(() => loadSharedStash(log)).toThrow(/locking/);
            expect(() => commitSharedStash(log, { vault: [], tabs: 1 }, 0)).toThrow(/locking/);
            expect(() => {
                saveAdventureLog(log);
            }).not.toThrow();
            status.mockReturnValue('held');
        });
    });

    it('shows each account only its characters on the chosen realm', () => {
        make('Old');
        make('Ash', 'hero', 'emberfall');
        make('Dusk', 'hero', 'duskmoor');
        expect(getSaveSlots(5, { account: 'hero', realm: 'emberfall' }).filter(Boolean).map((s) => s?.heroName)).toEqual([ 'Ash' ]);
        expect(getSaveSlots(5, { account: 'guest', realm: 'emberfall' }).filter(Boolean).map((s) => s?.heroName)).toEqual([ 'Old' ]);
        expect(getLatestSave({ account: 'hero', realm: 'duskmoor' })?.heroName).toBe('Dusk');
        expect(charactersByRealm('hero')).toEqual({ emberfall: 1, duskmoor: 1 });
        expect(getSaveSlots(5).filter(Boolean)).toHaveLength(3);
    });

    it('lets an account claim guest saves and deletes an account\'s saves', () => {
        const old = make('Old');
        make('Ash', 'hero', 'emberfall');
        expect(unclaimedSaves().map((s) => s.id)).toEqual([ old.id ]);
        expect(claimSaves('hero', [ old.id ])).toBe(1);
        expect(unclaimedSaves()).toEqual([]);
        expect(charactersByRealm('hero')).toEqual({ emberfall: 2 });
        expect(deleteAccountSaves('hero')).toBe(2);
        expect(getSaveSlots(5).filter(Boolean)).toHaveLength(0);
    });
});
