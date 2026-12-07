import { describe, expect, it } from 'vitest';
import { seededRng } from '../systems/rng';
import { parseMessage } from '../multiplayer/protocol';
import {
    CASTLES, MERCS, accountMods, battlePet, dailyMissions, dailyOrders, emptyAccount, emptyOffer, expeditionReward, EXPEDITIONS,
    fairPrice, getSpec, mergeAccount, missionChance, npcListings, parseAccount, petRound, rapportLevel, recruitFollower, sellChance, siegeWon,
    specPoints, specsFor, tradeChanged, tradeReady, trainerTeam, TRAINERS,
} from './social';
import { PETS } from './pets';

const PETS_FOR_TEST = PETS;

describe('social', () => {
    it('only completes a trade when both sides lock, and a change unlocks', () => {
        const a = emptyOffer();
        const b = emptyOffer();
        a.locked = true;
        expect(tradeReady(a, b)).toBe(false);
        b.locked = true;
        expect(tradeReady(a, b)).toBe(true);
        tradeChanged(a, b);
        expect(tradeReady(a, b)).toBe(false);
    });

    it('cleans the new wire messages', () => {
        expect(parseMessage({ t: 'trade', op: 'offer', gold: -5, items: [ { slot: 'ring', key: 'x', rarity: 99 }, { bad: true } ] }))
            .toEqual({ t: 'trade', op: 'offer', gold: 0, items: [ { slot: 'ring', key: 'x', rarity: 8 } ] });
        expect(parseMessage({ t: 'chat', text: 'hi', ch: 'trade' })).toEqual({ t: 'chat', text: 'hi', ch: 'trade' });
        // an unknown explicit channel is rejected rather than falling back to public SAY chat
        expect(parseMessage({ t: 'chat', text: 'hi', ch: 'nope' })).toBeUndefined();
        expect(parseMessage({ t: 'war', on: 'yes' })).toBeUndefined();
        expect(parseMessage({ t: 'coop', op: 'dmg', amount: 12 })).toEqual({ t: 'coop', op: 'dmg', amount: 12 });
        expect(parseMessage({ t: 'auction', op: 'buy' })).toBeUndefined();
        expect(parseMessage({ t: 'whisper', text: 'psst' })).toEqual({ t: 'whisper', text: 'psst' });
    });

    it('prices the auction house', () => {
        expect(fairPrice(5, 10)).toBeGreaterThan(fairPrice(2, 10));
        expect(npcListings(3, 10)).toEqual(npcListings(3, 10));
        expect(sellChance(1, 3, 10)).toBe(0.6);
        expect(sellChance(1e9, 3, 10)).toBe(0.02);
    });

    it('needs the keep and a steady guild to win a siege', () => {
        expect(siegeWon(3, 50)).toBe(true);
        expect(siegeWon(3, 30)).toBe(false);
        expect(siegeWon(2, 90)).toBe(false);
        expect(CASTLES.length).toBe(3);
    });

    it('offers two specializations per profession and points from renown', () => {
        expect(specsFor('alchemy').length).toBe(2);
        expect(specsFor('mining').length).toBe(2);
        expect(getSpec('mining:rare')?.mods).toEqual({ mf: 8 });
        expect(specPoints(0)).toBe(0);
        expect(specPoints(250)).toBe(2);
        expect(dailyOrders(4, 2, [ 'ORE' ]).every((o) => o.material.startsWith('ore_'))).toBe(true);
    });

    it('rewards expeditions by pet level and rarity', () => {
        const pet = PETS_FOR_TEST[0];
        expect(expeditionReward(EXPEDITIONS[4], pet, 25).gold).toBeGreaterThan(expeditionReward(EXPEDITIONS[0], pet, 1).gold);
    });

    it('grows mercenary rapport in levels', () => {
        expect(rapportLevel(0)).toBe(0);
        expect(rapportLevel(80)).toBe(2);
        expect(rapportLevel(9999)).toBe(5);
        expect(MERCS.length).toBe(4);
    });

    it('merges account data and grants account bonuses', () => {
        let acc = mergeAccount(emptyAccount(), 'a', { name: 'A', level: 25, job: 'hero' }, [ 't1' ], [ 'jelly' ], []);
        acc = mergeAccount(acc, 'b', { name: 'B', level: 30, job: 'warden' }, [ 't1', 't2' ], [], [ 'bear' ]);
        expect(acc.titles).toEqual([ 't1', 't2' ]);
        expect(accountMods(acc)).toEqual({ xp: 4, gf: 4 });
        expect(parseAccount('{bad')).toEqual(emptyAccount());
    });

    it('fights pet battles round by round', () => {
        const team = trainerTeam(TRAINERS[0]);
        const a = battlePet(PETS_FOR_TEST[0], 10);
        const b = team[0];
        const hpB = b.hp;
        petRound(a, 'special', b, 'attack', seededRng(1));
        expect(b.hp).toBeLessThan(hpB);
        expect(a.cooldown).toBe(2);
    });

    it('sends followers on missions with counters', () => {
        const m = dailyMissions(9)[0];
        const f = recruitFollower('x');
        expect(missionChance(m, [])).toBe(0);
        const withCounter = missionChance(m, [ { ...f, trait: m.counter } ]);
        const without = missionChance(m, [ { ...f, trait: m.counter === 'SCOUT' ? 'HEALER' : 'SCOUT' } ]);
        expect(withCounter).toBeGreaterThan(without);
    });
});
