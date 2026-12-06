import { describe, expect, it } from 'vitest';
import { seededRng } from './rng';
import { parseSocketable } from './sockets';
import { RUNE_PITY, applyRunePity, gatherGemTier, jewelerStock, openRaidChest, socketablePrice } from './socketSources';

describe('gem and rune sources', () => {
    it('stocks four gems and two runes a day, the same all day', () => {
        const stock = jewelerStock(40, 3);
        expect(stock.filter((s) => s.kind === 'gem')).toHaveLength(4);
        expect(stock.filter((s) => s.kind === 'rune')).toHaveLength(2);
        expect(jewelerStock(40, 3)).toEqual(stock);
        expect(stock.every((s) => parseSocketable(s.socketable)?.kind === s.kind)).toBe(true);
        expect(socketablePrice('rune', 1)).toBeGreaterThan(socketablePrice('gem', 1));
        expect(socketablePrice('gem', 5)).toBeGreaterThan(socketablePrice('gem', 1));
    });

    it('guarantees a rune after enough boss kills without one', () => {
        const pity: Record<string, number> = {};
        const rng = seededRng(1);
        for (let i = 1; i < RUNE_PITY; i++) {
            expect(applyRunePity(pity, 'boss', 0, rng, 40)).toBeUndefined();
        }
        const rune = applyRunePity(pity, 'boss', 0, rng, 40);
        expect(parseSocketable(rune ?? '')?.kind).toBe('rune');
        expect(pity.boss).toBe(0);
        applyRunePity(pity, 'boss', 0, rng, 40);
        applyRunePity(pity, 'boss', 1, rng, 40);
        expect(pity.boss).toBe(0);
    });

    it('opens each raid boss chest once a week, a tier higher', () => {
        const opened: Record<string, string> = {};
        const chest = openRaidChest(opened, 'raid1', '2026-W49', seededRng(2), 10);
        expect(chest).toHaveLength(3);
        expect(chest?.map((id) => parseSocketable(id)?.kind)).toEqual([ 'gem', 'gem', 'rune' ]);
        expect(openRaidChest(opened, 'raid1', '2026-W49', seededRng(2), 10)).toBeUndefined();
        expect(openRaidChest(opened, 'raid1', '2026-W50', seededRng(2), 10)).toHaveLength(3);
    });

    it('finds better gems as gathering skill grows', () => {
        expect(gatherGemTier(0)).toBe(1);
        expect(gatherGemTier(120)).toBe(3);
        expect(gatherGemTier(999)).toBe(6);
    });
});
