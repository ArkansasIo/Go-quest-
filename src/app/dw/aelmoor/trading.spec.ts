import { describe, expect, it } from 'vitest';
import { seededRng } from '../systems/rng';
import {
    ARENA_START_RATING, MARKET_FEE, arenaRank, createTradeState, decodeTrade, encodeTrade, exchangeRate, generateMarket, generateRivals, ratingChange,
    rivalStats, sellChance, tickMarket, unitValue,
} from './trading';
import { MASTERY_MAX, masteryLevel, masteryXpFor } from './features';
import {
    MASTERY_NODES, SPEC_LEVELS, WEAPON_FAMILY, branchPoints, canRankUp, chooseSpec, createWeaponTree, masteryPoints, pointsSpent, rankUp, treeMods,
} from './mastery';
import { WEAPON_CLASS_LIST } from './gearSystem';

describe('weapon mastery 1-200', () => {
    it('levels to 200 with a point per level', () => {
        expect(MASTERY_MAX).toBe(200);
        expect(masteryLevel(masteryXpFor(200))).toBe(200);
        expect(masteryPoints(150)).toBe(150);
        WEAPON_CLASS_LIST.forEach((c) => {
            expect(WEAPON_FAMILY[c]).toBeDefined();
        });
        expect(MASTERY_NODES.length * 20).toBeGreaterThan(MASTERY_MAX);
    });

    it('gates tiers by branch points and spends only earned points', () => {
        const t = createWeaponTree();
        expect(canRankUp(t, 'ferocity', 200).ok).toBe(false);
        for (let i = 0; i < 10; i++) {
            rankUp(t, 'power', 200);
        }
        expect(branchPoints(t, 'OFFENSE')).toBe(10);
        expect(canRankUp(t, 'ferocity', 200).ok).toBe(true);
        expect(canRankUp(t, 'swiftness', 200).ok).toBe(false);
        expect(canRankUp(t, 'precision', 10).ok).toBe(false);
        expect(pointsSpent(t)).toBe(10);
        expect(treeMods(t, 'Katana', 10).dmg).toBe(10);
    });

    it('applies specializations only once unlocked', () => {
        const t = createWeaponTree();
        expect(chooseSpec(t, 0, 1, 49)).toMatch(/Unlocks/);
        chooseSpec(t, 0, 0, SPEC_LEVELS[0]);
        expect(treeMods(t, 'Katana', 50).crit).toBe(4);
        expect(treeMods(t, 'Katana', 49).crit ?? 0).toBe(0);
    });
});

describe('trading', () => {
    it('values items and sells cheap listings faster', () => {
        expect(unitValue({ kind: 'material', ref: 'ore_9', count: 1 })).toBe(600);
        expect(unitValue({ kind: 'boonstone', ref: 'ember:3', count: 1 })).toBe(1350);
        expect(sellChance(50, 100)).toBeGreaterThan(sellChance(200, 100));
    });

    it('stocks a daily market and sells the hero\'s listings over time', () => {
        const market = generateMarket(3, 2, [ { key: 'x', itemLevel: 40 } ]);
        expect(market).toHaveLength(14);
        expect(generateMarket(3, 2, [ { key: 'x', itemLevel: 40 } ])).toEqual(market);
        const s = createTradeState();
        s.mine.push({ id: 'a', kind: 'material', ref: 'ore_0', count: 1, price: 1, seller: 'me' });
        const lines = tickMarket(s, 60 * 48, seededRng(1), () => 100);
        expect(lines).toHaveLength(1);
        expect(s.mailboxGold).toBe(Math.floor(1 * (1 - MARKET_FEE)));
    });

    it('round-trips trade codes and rejects tampering', () => {
        const code = encodeTrade({ id: 'abc', kind: 'gear', ref: 'katana1', count: 1, from: 'Kael', gold: 50 });
        const pkg = decodeTrade(code);
        expect(typeof pkg === 'object' && pkg.ref).toBe('katana1');
        expect(decodeTrade(code.replace(/-[a-z0-9]+$/, '-zzz'))).toMatch(/tampered/);
        expect(decodeTrade('hello')).toMatch(/not a trade code/);
    });

    it('exchanges currencies with a spread', () => {
        const v2h = exchangeRate('valorToHonor', 1);
        const h2v = exchangeRate('honorToValor', 1);
        expect(v2h.get / v2h.pay * (h2v.get / h2v.pay)).toBeLessThan(1);
    });

    it('ranks the arena with Elo and even rivals', () => {
        expect(arenaRank(ARENA_START_RATING)).toBe('BRONZE');
        expect(arenaRank(2100)).toBe('CHAMPION');
        expect(ratingChange(1000, 1000, true)).toBe(16);
        expect(ratingChange(1000, 1000, false)).toBe(-16);
        const rivals = generateRivals(1, 50, 1000);
        expect(rivals).toHaveLength(8);
        const stats = rivalStats(rivals[0], { attack: 200, defense: 150, maxHp: 400, agility: 100 });
        expect(stats.hp).toBeGreaterThan(400);
        expect(stats.xp).toBe(0);
    });
});
