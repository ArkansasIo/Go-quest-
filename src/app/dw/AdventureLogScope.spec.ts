import { beforeEach, describe, expect, it } from 'vitest';
import { charactersByRealm, claimSaves, createNewAdventureLog, deleteAccountSaves, getLatestSave, getSaveSlots, saveAdventureLog, unclaimedSaves } from './AdventureLog';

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
