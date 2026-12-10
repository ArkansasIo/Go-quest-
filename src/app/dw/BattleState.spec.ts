import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DwGame } from '@/app/dw/DwGame';
import { BattleState } from '@/app/dw/BattleState';
import { EnemyData } from '@/app/dw/Enemy';
import { createCombatSettings } from '@/app/dw/systems/combat';

const mockFont = { cellW: 8, cellH: 9 };
const slimeData: EnemyData = {
    name: 'Slime', image: 'slime', damagedImage: 'slimedamaged',
    str: 3, agility: 2, hp: 30, resist: {}, dodge: 0, xp: 5, gp: 4, ai: 'attackOnly',
};

describe('BattleState turn-based combat integration', () => {
    let game: DwGame;
    beforeEach(() => {
        vi.spyOn(Math, 'random').mockReturnValue(0.5);
        game = new DwGame();
        game.assets.set('font', mockFont);
        game.assets.set('enemies', { slime: slimeData });
        vi.spyOn(game.audio, 'playSound').mockReturnValue(0);
        vi.spyOn(game, 'getMap').mockReturnValue({ name: 'overworld', getProperty: (name: string, fallback: unknown) => fallback } as never);
    });
    afterEach(() => vi.restoreAllMocks());

    const actionOf = (battle: BattleState) => (battle as unknown as { action?: unknown }).action;

    it('does not construct an action arena for standard encounters', () => {
        const battle = new BattleState(game, 'slime');
        expect(actionOf(battle)).toBeUndefined();
    });

    it('migrates saved action and active-time gauge settings to turn-based combat', () => {
        for (const mode of [ 'turn', 'realtime', 'action' ] as const) {
            game.story.combat = { ...createCombatSettings(), mode };
            expect(actionOf(new BattleState(game, 'slime'))).toBeUndefined();
            expect(game.story.combat.mode).toBe('turn');
        }
    });
});
