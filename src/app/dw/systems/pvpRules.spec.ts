import { describe, expect, it } from 'vitest';
import { parseMessage } from '../multiplayer/protocol';
import { AttackCheck, LEVEL_GAP_LIMIT, canAttack, canInspect, nextPrivacy, pvpZoneFor, stricterZone } from './pvpRules';

const base: AttackCheck = {
    attackerFlagged: true, defenderFlagged: true, attackerLevel: 20, defenderLevel: 20, zone: 'contested', sameMap: true, partied: false,
};

describe('PvP zones', () => {
    it('makes settlements sanctuaries and PvP realms hostile', () => {
        expect(pvpZoneFor({ settlement: true, pvpRealm: true })).toBe('sanctuary');
        expect(pvpZoneFor({ settlement: false, pvpRealm: true })).toBe('hostile');
        expect(pvpZoneFor({ settlement: false, pvpRealm: false })).toBe('contested');
    });

    it('takes the stricter of two zones', () => {
        expect(stricterZone('hostile', 'sanctuary')).toBe('sanctuary');
        expect(stricterZone('contested', 'hostile')).toBe('contested');
    });
});

describe('canAttack', () => {
    it('allows two war-mode players in a contested zone', () => {
        expect(canAttack(base).ok).toBe(true);
    });

    it('never allows a fight in a sanctuary, with a party member, on another map or with yourself', () => {
        expect(canAttack({ ...base, zone: 'sanctuary' }).ok).toBe(false);
        expect(canAttack({ ...base, partied: true }).ok).toBe(false);
        expect(canAttack({ ...base, sameMap: false }).ok).toBe(false);
        expect(canAttack({ ...base, self: true }).ok).toBe(false);
        expect(canAttack({ ...base, zone: 'hostile', partied: true }).ok).toBe(false);
    });

    it('needs both players in war mode in a contested zone', () => {
        expect(canAttack({ ...base, attackerFlagged: false }).reason).toMatch(/war mode first/);
        expect(canAttack({ ...base, defenderFlagged: false }).reason).toMatch(/not in war mode/);
    });

    it('protects much lower-level players in a contested zone, but not in a hostile one', () => {
        const low = { ...base, attackerLevel: 40, defenderLevel: 40 - LEVEL_GAP_LIMIT - 1 };
        expect(canAttack(low).ok).toBe(false);
        expect(canAttack({ ...low, defenderLevel: 40 - LEVEL_GAP_LIMIT }).ok).toBe(true);
        expect(canAttack({ ...low, zone: 'hostile', attackerFlagged: false, defenderFlagged: false }).ok).toBe(true);
    });
});

describe('inspect privacy', () => {
    it('shows gear by setting', () => {
        expect(canInspect('everyone', false)).toBe(true);
        expect(canInspect('party', false)).toBe(false);
        expect(canInspect('party', true)).toBe(true);
        expect(canInspect('nobody', true)).toBe(false);
    });

    it('cycles through the settings', () => {
        expect(nextPrivacy('everyone')).toBe('party');
        expect(nextPrivacy('party')).toBe('nobody');
        expect(nextPrivacy('nobody')).toBe('everyone');
    });
});

describe('PvP and inspect messages', () => {
    it('parses attacks and declines with a reason', () => {
        expect(parseMessage({ t: 'duel', op: 'attack' })).toEqual({ t: 'duel', op: 'attack' });
        expect(parseMessage({ t: 'duel', op: 'decline', reason: 'This is a sanctuary.' })).toEqual({ t: 'duel', op: 'decline', reason: 'This is a sanctuary.' });
    });

    it('parses inspect requests and cleans replies', () => {
        expect(parseMessage({ t: 'inspect', op: 'request' })).toEqual({ t: 'inspect', op: 'request' });
        const reply = parseMessage({ t: 'inspect', op: 'reply', hidden: false, pieces: [
            { slot: 'weapon', name: 'FLAME SWORD', rarity: 5 },
            { slot: 'ring', name: 42, rarity: 3 },
            ...Array.from({ length: 20 }, () => ({ slot: 'belt', name: 'X', rarity: 1 })),
        ] });
        expect(reply?.t === 'inspect' && reply.op === 'reply' ? reply.pieces.length : -1).toBe(11);
        expect(parseMessage({ t: 'inspect', op: 'steal' })).toBeUndefined();
    });
});
