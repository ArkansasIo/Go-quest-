import { describe, expect, it } from 'vitest';
import { seededRng } from '../systems/rng';
import {
    GROUP_FORMATS, GroupMember, OPEN_WORLD_MAX, SIZES_FOR, findGroup, foeStrikesGroup, generateMember, groupHpScale, groupRound, groupWiped, heroAggroShare,
    lootRoll, openRoles, partyXpBonus, readyCheck, reviveGroup,
} from './groups';

const member = (role: GroupMember['role'], id: string = role): GroupMember => ({
    id, name: id.toUpperCase(), job: role === 'tank' ? 'warden' : role === 'healer' ? 'chaplain' : 'shade', role,
    level: 20, itemLevel: 100, look: 0, source: 'finder', hp: 100, maxHp: 100, skill: 1,
});

describe('groups', () => {
    it('defines 4, 6 and 12-player formats with matching seat counts', () => {
        for (const f of Object.values(GROUP_FORMATS)) {
            expect(f.tanks + f.healers + f.dps).toEqual(f.size);
        }
        expect(SIZES_FOR.dungeon[0]).toEqual(4);
        expect(SIZES_FOR.trial[0]).toEqual(6);
        expect(SIZES_FOR.raid[0]).toEqual(12);
    });

    it('leaves the hero\'s own role out of the open seats', () => {
        const open = openRoles(GROUP_FORMATS[4], 'tank', []);
        expect(open.sort()).toEqual([ 'dps', 'dps', 'healer' ]);
    });

    it('fills a full group around the hero, keeping fitting pre-made members', () => {
        const healer = member('healer', 'friend');
        for (const size of [ 4, 6, 12 ] as const) {
            const group = findGroup(size, 'dps', 30, 120, [ healer ], 42);
            expect(group.length).toEqual(size - 1);
            expect(group.some((m) => m.id === 'friend')).toBe(true);
            const f = GROUP_FORMATS[size];
            expect(group.filter((m) => m.role === 'tank').length).toEqual(f.tanks);
            expect(group.filter((m) => m.role === 'healer').length).toEqual(f.healers);
            expect(group.filter((m) => m.role === 'dps').length).toEqual(f.dps - 1);
        }
    });

    it('generates deterministic adventurers in the right role', () => {
        const a = generateMember(seededRng(7), 'healer', 40, 200);
        const b = generateMember(seededRng(7), 'healer', 40, 200);
        expect(a).toEqual(b);
        expect(a.role).toEqual('healer');
        expect(a.name.length).toBeGreaterThan(0);
    });

    it('scales foes with the group and boss fights harder', () => {
        expect(groupHpScale(0, false)).toEqual(1);
        expect(groupHpScale(3, true)).toBeGreaterThan(groupHpScale(3, false));
        expect(groupHpScale(11, true)).toBeGreaterThan(groupHpScale(3, true));
    });

    it('lets tanks take the foe\'s attention', () => {
        expect(heroAggroShare('dps', [ member('tank') ])).toBeLessThan(0.2);
        expect(heroAggroShare('tank', [ member('dps') ])).toBeGreaterThan(0.8);
        const downedTank = { ...member('tank'), hp: 0 };
        expect(heroAggroShare('dps', [ downedTank, member('dps') ])).toBeCloseTo(0.5);
    });

    it('deals group damage and heals the hero when they are low', () => {
        const group = [ member('tank'), member('healer'), member('dps') ];
        const res = groupRound(group, { heroHit: 20, heroItemLevel: 100, heroHpRatio: 0.3, heroMaxHp: 100, enemyStrength: 0, boss: false }, seededRng(1));
        expect(res.damage).toBeGreaterThan(0);
        expect(res.heroHeal).toBeGreaterThan(0);
    });

    it('strikes the tank first and can knock members out', () => {
        const tank = { ...member('tank'), hp: 5 };
        const out = foeStrikesGroup([ tank, member('dps') ], 100, false, seededRng(3));
        expect(out.target).toEqual('TANK');
        expect(out.downed).toContain('TANK');
        expect(tank.hp).toEqual(0);
    });

    it('detects wipes and revives everyone afterwards', () => {
        const group = [ { ...member('tank'), hp: 0 }, { ...member('dps'), hp: 0 } ];
        expect(groupWiped(group)).toBe(true);
        reviveGroup(group);
        expect(group.every((m) => m.hp === 50)).toBe(true);
        expect(groupWiped(group)).toBe(false);
    });

    it('gives need rolls priority on loot', () => {
        const res = lootRoll([ member('dps', 'd1'), member('dps', 'd2') ], 'HERO', 'tank', 'tank', seededRng(5));
        expect(res.winner).toEqual('HERO');
        expect(res.rolls.length).toEqual(3);
    });

    it('flags under-geared members on the ready check and caps the party XP bonus', () => {
        const weak = { ...member('dps'), itemLevel: 10 };
        expect(readyCheck([ member('tank'), weak ], 100).notReady).toEqual([ 'DPS' ]);
        expect(partyXpBonus(1)).toBeCloseTo(0.1);
        expect(OPEN_WORLD_MAX).toEqual(8);
        expect(partyXpBonus(7)).toBeCloseTo(0.7);
        expect(partyXpBonus(10)).toBeCloseTo(0.7);
    });
});
