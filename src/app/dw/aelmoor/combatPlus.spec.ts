import { describe, expect, it } from 'vitest';
import { seededRng } from '../systems/rng';
import {
    ASPECTS, CLASS_MECHANICS, GLYPHS, PARAGON_BOARDS, WORLD_TIERS, allocateNode, aspectMods, consumableMods, createAspects, createParagon,
    extractAspect, glyphReward, imprint, mechanicFor, paragonMods, paragonPoints, rankPower, skillRank, swapMods, tickConsumables, traitCost,
    traitMods, worldTier,
} from './combatPlus';

describe('combatPlus', () => {
    it('ranks skills with use', () => {
        expect(skillRank(0)).toBe(1);
        expect(skillRank(10)).toBe(2);
        expect(skillRank(1000)).toBe(5);
        expect(rankPower(5)).toBeCloseTo(1.32);
    });

    it('adds half the swap weapon family bonus', () => {
        expect(swapMods('heavy', 'blade')).toMatchObject({ dmg: 8, critdmg: 10, crit: 2 });
        expect(swapMods('blade', 'blade')).toEqual({ crit: 4, hit: 1 });
    });

    it('allocates paragon nodes within points and gates boards', () => {
        expect(paragonPoints(60)).toBe(0);
        expect(paragonPoints(720)).toBe(165);
        const p = createParagon();
        expect(allocateNode(p, 'start', 60)).toBe(false);
        expect(allocateNode(p, 'brawler', 400)).toBe(false);
        for (let i = 0; i < 10; i++) {
            expect(allocateNode(p, 'start', 400)).toBe(true);
        }
        expect(allocateNode(p, 'brawler', 400)).toBe(true);
        expect(paragonMods(p).hp).toBeGreaterThan(0);
        expect(PARAGON_BOARDS.every((b) => b.nodes.length === 20)).toBe(true);
    });

    it('socketed glyphs work once the board passes the socket', () => {
        const p = createParagon();
        p.glyphLevels.ire = 5;
        p.glyphs.start = 'ire';
        p.allocated.start = 9;
        const before = paragonMods(p).dmg ?? 0;
        p.allocated.start = 10;
        expect((paragonMods(p).dmg ?? 0) - before).toBeGreaterThan(3);
        const r = glyphReward(p, 10, 'seed');
        expect(GLYPHS.some((g) => g.id === r.glyph)).toBe(true);
    });

    it('extracts and imprints aspects', () => {
        const s = createAspects();
        expect(extractAspect(s, 'weapon', 5, seededRng(1))).toBeUndefined();
        const id = extractAspect(s, 'weapon', 6, seededRng(1));
        expect(id).toBeDefined();
        expect(imprint(s, id ?? '')).toBe(true);
        expect(Object.keys(aspectMods(s, [ 'weapon' ])).length).toBeGreaterThan(0);
        expect(aspectMods(s, [])).toEqual({});
        expect(new Set(ASPECTS.map((a) => a.id)).size).toBe(ASPECTS.length);
    });

    it('counts trait levels on worn slots', () => {
        expect(traitMods({ weapon: 3, ring: 2 }, [ 'weapon' ])).toEqual({ crit: 3 });
        expect(traitCost(0)).toBe(1);
        expect(traitCost(4)).toBe(3);
    });

    it('has rising world tiers', () => {
        expect(worldTier(undefined).scale).toBe(1);
        expect(WORLD_TIERS.every((t, i) => i === 0 || t.scale > WORLD_TIERS[i - 1].scale)).toBe(true);
    });

    it('maps every job to a class mechanic', () => {
        expect(mechanicFor('berserker').id).toBe('rage');
        expect(mechanicFor('unknown').id).toBe('combo');
        expect(CLASS_MECHANICS.length).toBe(8);
    });

    it('ticks elixirs and incense down', () => {
        const a = { elixir: { id: 'power', fights: 1 }, incense: { id: 'avarice', fights: 3 } };
        expect(consumableMods(a)).toEqual({ dmg: 10, gf: 20, mf: 10 });
        expect(tickConsumables(a).length).toBe(1);
        expect(consumableMods(a)).toEqual({ gf: 20, mf: 10 });
    });
});
