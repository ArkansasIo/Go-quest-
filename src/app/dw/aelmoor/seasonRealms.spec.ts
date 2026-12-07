import { describe, expect, it } from 'vitest';
import { SEASONS, seasonKey } from '../systems/seasons';
import {
    BLESSINGS, ETERNAL_REALM, blessingFor, blessingMods, blessingRank, inCurrentSeason, isSeasonalRealm, mergeStash, seasonDaysLeft, seasonEnded, seasonEnds,
    seasonLabel, seasonNumber, seasonRealmTitle, seasonTag,
} from './seasonRealms';
import { VaultEntry } from './bank';

const at = (iso: string) => new Date(iso);

describe('seasonRealms', () => {
    it('numbers seasons from January 2027, one a quarter, with a preseason before', () => {
        expect(seasonNumber(at('2026-12-07T00:00:00Z'))).toEqual(0);
        expect(seasonNumber(at('2027-01-01T00:00:00Z'))).toEqual(1);
        expect(seasonNumber(at('2027-04-01T00:00:00Z'))).toEqual(2);
        expect(seasonNumber(at('2028-01-15T00:00:00Z'))).toEqual(5);
        expect(seasonLabel(at('2026-12-07T00:00:00Z'))).toEqual('PRESEASON');
        expect(seasonLabel(at('2027-02-01T00:00:00Z'))).toEqual('SEASON 1');
        expect(seasonTag(at('2026-12-07T00:00:00Z'))).toEqual('PRE');
        expect(seasonRealmTitle(at('2026-12-07T00:00:00Z'))).toEqual('PRE SUNCROWN');
        expect(seasonRealmTitle(at('2027-02-01T00:00:00Z'))).toEqual('S1 EMBERFALL');
    });

    it('ends a season at the start of the next quarter', () => {
        expect(seasonEnds(at('2026-12-07T12:00:00Z')).toISOString()).toEqual('2027-01-01T00:00:00.000Z');
        expect(seasonEnds(at('2026-02-10T00:00:00Z')).toISOString()).toEqual('2026-04-01T00:00:00.000Z');
        expect(seasonDaysLeft(at('2026-12-31T12:00:00Z'))).toEqual(1);
    });

    it('knows the seasonal realm and which heroes are in the season now', () => {
        expect(isSeasonalRealm('starfall')).toBe(true);
        expect(isSeasonalRealm(ETERNAL_REALM)).toBe(false);
        const now = at('2026-12-07T00:00:00Z');
        const hero = { realm: 'starfall', season: seasonKey(now) };
        expect(inCurrentSeason(hero, now)).toBe(true);
        expect(seasonEnded(hero, now)).toBe(false);
        const later = at('2027-01-02T00:00:00Z');
        expect(inCurrentSeason(hero, later)).toBe(false);
        expect(seasonEnded(hero, later)).toBe(true);
        expect(seasonEnded({ realm: ETERNAL_REALM, season: 'old' }, later)).toBe(false);
        expect(seasonEnded({ realm: 'starfall' }, later)).toBe(false);
    });

    it('has a blessing for every season that grows with journey chapters', () => {
        for (const s of SEASONS) {
            expect(BLESSINGS[s.id]).toBeDefined();
        }
        expect([ 0, 2, 3, 5, 6, 9, 12 ].map(blessingRank)).toEqual([ 0, 0, 1, 1, 2, 3, 3 ]);
        const b = blessingFor(at('2026-02-01T00:00:00Z'));
        expect(blessingMods(b, 0)).toEqual({});
        expect(blessingMods(b, 3).fire).toBeGreaterThan(blessingMods(b, 1).fire!);
    });

    it('pours a season stash into the eternal one, stacking what it can', () => {
        const gear = (ref: string, tab = 0): VaultEntry => ({ kind: 'gear', ref, count: 1, tab, rarity: 3 });
        const eternal = { tabs: 1, vault: [ { kind: 'material', ref: 'iron', count: 4, tab: 0 } as VaultEntry, gear('a') ] };
        const seasonal = { tabs: 1, vault: [ { kind: 'material', ref: 'iron', count: 6, tab: 0 } as VaultEntry, gear('b'), gear('c') ] };
        const { stash, leftover } = mergeStash(eternal, seasonal, 2, 3);
        expect(stash.vault.find((e) => e.ref === 'iron')!.count).toEqual(10);
        expect(stash.vault.filter((e) => e.kind === 'gear').map((e) => e.ref)).toEqual([ 'a', 'b', 'c' ]);
        expect(stash.tabs).toEqual(2);
        expect(leftover).toEqual([]);
    });

    it('keeps what does not fit', () => {
        const gear = (ref: string): VaultEntry => ({ kind: 'gear', ref, count: 1, tab: 0 });
        const { stash, leftover } = mergeStash({ tabs: 1, vault: [ gear('a') ] }, { tabs: 1, vault: [ gear('b'), gear('c') ] }, 1, 2);
        expect(stash.vault).toHaveLength(2);
        expect(leftover.map((e) => e.ref)).toEqual([ 'c' ]);
    });
});
