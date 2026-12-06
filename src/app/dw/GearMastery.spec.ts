import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DwGame } from '@/app/dw/DwGame';
import { GearMastery } from '@/app/dw/GearMastery';
import { createStoryState } from '@/app/dw/aelmoor/story';

describe('GearMastery', () => {
    let game: DwGame;
    let gm: GearMastery;

    beforeEach(() => {
        game = new DwGame();
        game.story = createStoryState();
        gm = game.gearMastery;
        vi.spyOn(game, 'getWorn').mockImplementation((slot) => slot === 'weapon' || slot === 'ring' ? 'something' : undefined);
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('lists the slots that hold gear', () => {
        expect(gm.wornSlots()).toEqual([ 'weapon', 'ring' ]);
    });

    it('adds enhancement and passive power stats of worn slots', () => {
        gm.state.enhance.levels.weapon = 10;
        gm.state.enhance.levels.helm = 50;
        gm.state.powers.imprints.ring = 'band_of_fortune';
        const mods = gm.mods();
        expect(mods.dmg).toBeCloseTo(6);
        expect(mods.overpower).toBe(1);
        expect(mods.luckyHit).toBe(8);
        expect(mods.tenacity).toBeUndefined();
    });

    it('spends stones and gold to enhance, and refuses without them', () => {
        game.party.gold = 1000;
        expect(gm.enhance('weapon', () => 0).ok).toBe(false);
        gm.state.stones = 5;
        const r = gm.enhance('weapon', () => 0);
        expect(r.ok).toBe(true);
        expect(gm.state.enhance.levels.weapon).toBe(1);
        expect(gm.state.stones).toBe(4);
        expect(game.party.gold).toBe(950);
    });

    it('pays for an imprint only when it succeeds', () => {
        game.party.gold = 1000;
        game.hero.level = 1;
        gm.buyImprint('eclipse_heart');
        expect(game.party.gold).toBe(1000);
        game.hero.level = 40;
        gm.buyImprint('eclipse_heart');
        expect(gm.state.powers.imprints.artifact).toBe('eclipse_heart');
        expect(game.party.gold).toBe(750);
    });

    it('finds enhancement stones in battle, three from bosses', () => {
        expect(gm.onVictory(true, () => 0.99)).toHaveLength(1);
        expect(gm.state.stones).toBe(3);
        gm.onVictory(false, () => 0.99);
        expect(gm.state.stones).toBe(3);
        gm.onVictory(false, () => 0.1);
        expect(gm.state.stones).toBe(4);
    });

    it('fires powers of worn slots on their trigger', () => {
        gm.state.powers.imprints.weapon = 'cleaving_ember';
        gm.state.powers.imprints.belt = 'gluttons_cinch';
        expect(gm.fire('hit', () => 0).map((f) => f.power.id)).toEqual([ 'cleaving_ember' ]);
        expect(gm.fire('kill', () => 0)).toEqual([]);
    });
});
