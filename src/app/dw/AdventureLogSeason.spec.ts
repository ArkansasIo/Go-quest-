import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { charactersByRealm, commitSharedStash, createNewAdventureLog, loadAdventureLog, loadSharedStash, migrateEndedSeasons, saveAdventureLog } from './AdventureLog';
import { gameSessionLock } from './sessionLock';
import { seasonKey } from './systems/seasons';

const OLD = new Date('2026-08-01T00:00:00Z');
const NOW = new Date('2026-12-07T00:00:00Z');

const make = (name: string, realm: string, season?: string) => {
    const log = createNewAdventureLog();
    log.hero.name = name;
    log.account = 'hero';
    log.realm = realm;
    log.season = season;
    saveAdventureLog(log);
    return log;
};

describe('season realms in saves', () => {
    beforeEach(() => {
        localStorage.clear();
        vi.spyOn(gameSessionLock, 'status').mockReturnValue('held');
    });
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('moves heroes of an ended season to the eternal realm, keeping current ones', () => {
        const old = make('Old', 'starfall', seasonKey(OLD));
        const fresh = make('Fresh', 'starfall', seasonKey(NOW));
        const eternal = make('Eternal', 'emberfall');
        const result = migrateEndedSeasons('hero', NOW);
        expect(result.moved).toEqual([ 'Old' ]);
        const moved = loadAdventureLog(old.id);
        expect(moved.realm).toEqual('emberfall');
        expect(moved.season).toBeUndefined();
        expect(moved.migratedFrom).toEqual(seasonKey(OLD));
        expect(loadAdventureLog(fresh.id).realm).toEqual('starfall');
        expect(loadAdventureLog(eternal.id).realm).toEqual('emberfall');
        expect(charactersByRealm('hero')).toEqual({ emberfall: 2, starfall: 1 });
        expect(migrateEndedSeasons('hero', NOW).moved).toEqual([]);
    });

    it('gives older seasonal heroes the current season', () => {
        const log = make('Legacy', 'starfall');
        expect(migrateEndedSeasons('hero', NOW).moved).toEqual([]);
        expect(loadAdventureLog(log.id).season).toEqual(seasonKey(NOW));
    });

    it('keeps a stash for each season and pours an ended one into the eternal stash', () => {
        const old = make('Old', 'starfall', seasonKey(OLD));
        const eternal = make('Eternal', 'emberfall');
        const record = loadSharedStash(old);
        commitSharedStash(old, { tabs: 1, vault: [ { kind: 'gear', ref: 'club', count: 1, rarity: 4, tab: 0 } ] }, record.revision);
        const fresh = make('Fresh', 'starfall', seasonKey(NOW));
        expect(loadSharedStash(fresh).stash.vault).toEqual([]);
        expect(loadSharedStash(eternal).stash.vault).toEqual([]);
        migrateEndedSeasons('hero', NOW);
        expect(loadSharedStash(eternal).stash.vault.map((e) => e.ref)).toEqual([ 'club' ]);
        expect(loadSharedStash({ ...old, realm: 'starfall', season: seasonKey(OLD) }).stash.vault).toEqual([]);
    });
});
