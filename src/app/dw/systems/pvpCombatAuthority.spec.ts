import { describe, expect, it } from 'vitest';
import { PvpAuthorityState, PvpCombatant, resolvePvpAttack } from './pvpCombatAuthority';

const fighter = (id: string, x: number, y: number): PvpCombatant => ({
    id,
    x,
    y,
    hp: 100,
    alive: true,
    weaponDamage: 20,
    attackRange: 2,
    facingX: 1,
    facingY: 0,
    nextAttackAt: 0
});

const setup = (): PvpAuthorityState => ({
    combatants: new Map([
        [ 'a', fighter('a', 0, 0) ],
        [ 'b', fighter('b', 1, 0) ],
        [ 'c', fighter('c', 0, 1) ]
    ]),
    lastSequence: new Map(),
    attackCooldownMs: 400,
    maxClockSkewMs: 1500,
    damageScale: 1
});

describe('authoritative PvP combat', () => {
    it('calculates hits from server positions and weapon stats', () => {
        const state = setup();
        const hits = resolvePvpAttack(
            state,
            { attackerId: 'a', sequence: 1, directionX: 1, directionY: 0, sentAt: 1000 },
            1000
        );

        expect(hits.map((hit) => hit.targetId)).toEqual([ 'b' ]);
        expect(hits[0].damage).toBe(20);
    });

    it('rejects replayed sequences and attacks during server cooldown', () => {
        const state = setup();
        const intent = { attackerId: 'a', sequence: 1, directionX: 1, directionY: 0, sentAt: 1000 };

        expect(resolvePvpAttack(state, intent, 1000)).toHaveLength(1);
        expect(resolvePvpAttack(state, intent, 1400)).toHaveLength(0);
        expect(resolvePvpAttack(state, { ...intent, sequence: 2, sentAt: 1200 }, 1200)).toHaveLength(0);
    });

    it('rejects missing attackers, stale clocks and malformed aim vectors', () => {
        const state = setup();
        const base = { sequence: 1, directionX: 1, directionY: 0, sentAt: 1000 };

        expect(resolvePvpAttack(state, { ...base, attackerId: 'missing' }, 1000)).toHaveLength(0);
        expect(resolvePvpAttack(state, { ...base, attackerId: 'a', sentAt: 9000 }, 1000)).toHaveLength(0);
        expect(resolvePvpAttack(state, { ...base, attackerId: 'a', directionX: 0, directionY: 0 }, 1000)).toHaveLength(0);
    });

    it('does not accept client-supplied damage or health changes', () => {
        const state = setup();
        const hit = resolvePvpAttack(
            state,
            { attackerId: 'a', sequence: 1, directionX: 1, directionY: 0, sentAt: 1000 },
            1000
        )[0];

        expect(hit.damage).toBe(20);
        expect(state.combatants.get('b')?.hp).toBe(100);
    });
});
