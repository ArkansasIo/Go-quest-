import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DwGame } from '@/app/dw/DwGame';
import { createStoryState } from '@/app/dw/aelmoor/story';
import { MINIMAP_SPANS, minimapHit } from '@/app/dw/UiSystems';
import { hudAbilities, hudEffects } from '@/app/dw/ModernHud';
import { EFFECTS } from '@/app/dw/systems/effects';

const rect = { x: 100, y: 10, size: 56, span: 40, row: 50, col: 60, button: 7 };

describe('minimap clicks', () => {
    it('turns a click into a map tile around the hero', () => {
        expect(minimapHit(rect, 128, 38)).toEqual({ row: 50, col: 60 });
        expect(minimapHit(rect, 156, 10)).toEqual({ row: 30, col: 80 });
    });

    it('finds the zoom buttons under the map and ignores clicks elsewhere', () => {
        expect(minimapHit(rect, 103, 70)).toEqual({ zoom: 1 });
        expect(minimapHit(rect, 153, 70)).toEqual({ zoom: -1 });
        expect(minimapHit(rect, 128, 70)).toBeUndefined();
        expect(minimapHit(rect, 20, 20)).toBeUndefined();
    });
});

describe('HUD interface', () => {
    let game: DwGame;

    beforeEach(() => {
        game = new DwGame();
        game.story = createStoryState();
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('zooms the minimap within its levels', () => {
        const s = game.ui.state;
        game.ui.applyMinimapHit({ zoom: 1 });
        expect(s.minimapZoom).toBe(0);
        game.ui.applyMinimapHit({ zoom: 1 });
        expect(s.minimapZoom).toBe(0);
        game.ui.applyMinimapHit({ zoom: -1 });
        game.ui.applyMinimapHit({ zoom: -1 });
        game.ui.applyMinimapHit({ zoom: -1 });
        expect(s.minimapZoom).toBe(MINIMAP_SPANS.length - 1);
    });

    it('sets a waypoint, and clears it when clicked again', () => {
        game.ui.applyMinimapHit({ row: 10, col: 20 });
        expect(game.ui.state.waypoint).toEqual({ row: 10, col: 20 });
        game.ui.applyMinimapHit({ row: 11, col: 21 });
        expect(game.ui.state.waypoint).toBeUndefined();
    });

    it('shows every HUD part until one is turned off', () => {
        expect(game.ui.hudShows('effects')).toBe(true);
        game.ui.state.hudLayout = { effects: false };
        expect(game.ui.hudShows('effects')).toBe(false);
        expect(game.ui.hudShows('tooltips')).toBe(true);
    });

    it('lists walking buffs with steps left', () => {
        vi.spyOn(game, 'getWardSteps').mockReturnValue(12);
        vi.spyOn(game, 'getGlowSteps').mockReturnValue(0);
        vi.spyOn(game, 'getGraceSteps').mockReturnValue(5);
        const fx = hudEffects(game);
        expect(fx.map((e) => [ e.name, e.left, e.unit ])).toEqual([ [ 'WARD', 12, 'steps' ], [ 'SPIRIT WARD', 5, 'steps' ] ]);
        expect(fx[1].short).toBe('SW');
    });

    it('lists battle effects with turns left while fighting', () => {
        game.state = { heroEffectList: () => [ { id: 'might', turns: 3 }, { id: 'nope', turns: 1 } ] } as never;
        const fx = hudEffects(game);
        expect(fx).toHaveLength(1);
        expect(fx[0]).toMatchObject({ name: EFFECTS.might.name, left: 3, unit: 'turns', kind: 'buff' });
    });

    it('shows the skill bar keys while walking', () => {
        game.combatPlus.state.bar[0] = { kind: 'ability', ref: 'POWER STRIKE' };
        const bar = hudAbilities(game);
        expect(bar).toHaveLength(8);
        expect(bar[0]).toMatchObject({ key: 1, label: 'POWER STRIKE', state: 'ready' });
        expect(bar[1].state).toBe('empty');
    });
});

describe('accessibility settings', () => {
    it('scales overlays and turns off motion, and remembers it', () => {
        const game = new DwGame();
        game.ui.setOverlayScale(1.5);
        game.ui.setReduceMotion(true);
        expect(game.ui.overlayScale).toBe(1.5);
        expect(game.ui.reduceMotion).toBe(true);
        game.ui.setOverlayScale(3);
        expect(game.ui.overlayScale).toBe(1);
        const again = new DwGame();
        expect(again.ui.reduceMotion).toBe(true);
        game.ui.setReduceMotion(false);
    });
});
