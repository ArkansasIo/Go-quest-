import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DwGame } from '@/app/dw/DwGame';
import { BattleState } from '@/app/dw/BattleState';
import { EnemyData } from '@/app/dw/Enemy';
import { ActionBattle } from '@/app/dw/ActionBattle';
import { createCombatSettings } from '@/app/dw/systems/combat';

const mockFont = { cellW: 8, cellH: 9 };
const slimeData: EnemyData = {
    name: 'Slime', image: 'slime', damagedImage: 'slimedamaged',
    str: 3, agility: 2, hp: 30, resist: {}, dodge: 0, xp: 5, gp: 4, ai: 'attackOnly',
};

describe('BattleState action combat integration', () => {
    let game: DwGame;

    beforeEach(() => {
        vi.spyOn(Math, 'random').mockReturnValue(0.5);
        game = new DwGame();
        game.assets.set('font', mockFont);
        game.assets.set('enemies', { slime: slimeData });
        vi.spyOn(game.audio, 'playSound').mockReturnValue(0);
        vi.spyOn(game, 'getMap').mockReturnValue({ name: 'overworld', getProperty: (_name: string, fallback: unknown) => fallback } as never);
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    const actionOf = (battle: BattleState) => (battle as unknown as { action?: ActionBattle }).action;

    it('starts every standard encounter in the continuous action arena', () => {
        const battle = new BattleState(game, 'slime');
        expect(actionOf(battle)).toBeInstanceOf(ActionBattle);
    });

    it('migrates saved turn-based and active-time gauge settings without requiring a reset', () => {
        game.story.combat = { ...createCombatSettings(), mode: 'turn' };
        expect(actionOf(new BattleState(game, 'slime'))).toBeInstanceOf(ActionBattle);
        game.story.combat = { ...createCombatSettings(), mode: 'realtime' };
        expect(actionOf(new BattleState(game, 'slime'))).toBeInstanceOf(ActionBattle);
    });

    it('uses the area-defined biome backdrop for the action arena', () => {
        const backdrop = { width: 16, height: 16, drawScaled: () => {} } as never;
        game.assets.set('backdrop_lanternwood', backdrop);
        vi.spyOn(game, 'currentOverworldBiome').mockReturnValue('lanternwood');
        const battle = new BattleState(game, 'slime');
        expect((battle as unknown as { getBackdrop: () => HTMLImageElement }).getBackdrop()).toBe(backdrop);
    });
});
