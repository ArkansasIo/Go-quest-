import { afterEach, beforeEach, describe, expect, it, MockInstance, vi } from 'vitest';
import { AudioSystem, Keys, SoundCompletedCallback } from 'gtp';
import { DwGame } from '@/app/dw/DwGame';
import { DeadState } from '@/app/dw/DeadState';
import { BattleState } from '@/app/dw/BattleState';
import { RoamingState } from '@/app/dw/RoamingState';
import { TitleScreenState } from '@/app/dw/TitleScreenState';

const FRAME = 1000 / 60;

describe('DeadState', () => {
    let game: DwGame;
    let battleState: BattleState;
    let playSoundSpy: MockInstance<AudioSystem['playSound']>;
    let respawnSpy: MockInstance<DwGame['respawnAt']>;
    let pressed: number[];

    beforeEach(() => {
        game = new DwGame();
        game.assets.set('font', { cellW: 8, cellH: 9 });
        vi.spyOn(game, 'getMap').mockReturnValue({ name: 'overworld', getLayer: () => ({ getData: () => 0, setData: () => {} }) } as never);
        game.hero.mapRow = 40;
        game.hero.mapCol = 41;
        game.hero.maxHp = 30;
        game.hero.hp = 0;
        battleState = Object.create(BattleState.prototype) as BattleState;
        playSoundSpy = vi.spyOn(game.audio, 'playSound');
        respawnSpy = vi.spyOn(game, 'respawnAt').mockImplementation(() => {});
        vi.spyOn(game, 'saveAdventureLog').mockImplementation(() => true);
        pressed = [];
        vi.spyOn(game.inputManager, 'isKeyDown').mockImplementation((key: number) => pressed.includes(key));
    });

    afterEach(() => {
        vi.resetAllMocks();
        vi.restoreAllMocks();
    });

    const press = (state: DeadState, ...keys: number[]) => {
        pressed = keys;
        state.update(FRAME);
        pressed = [];
    };

    it('takes a choice as soon as the death jingle ends', () => {
        let done: SoundCompletedCallback | undefined;
        playSoundSpy.mockImplementation((...args: Parameters<AudioSystem['playSound']>) => {
            done = args[2];
            return 3;
        });
        const state = new DeadState(game, battleState);

        press(state, Keys.KEY_ENTER);
        expect(respawnSpy).not.toHaveBeenCalled();

        done?.(3, 'dead');
        press(state, Keys.KEY_ENTER);
        expect(respawnSpy).toHaveBeenCalledExactlyOnceWith('overworld', 40, 41);
        expect(game.hero.hp).toEqual(15);
    });

    it('takes a choice right away when there is no audio to play the jingle', () => {
        playSoundSpy.mockReturnValue(-1);
        const state = new DeadState(game, battleState);

        press(state, Keys.KEY_ENTER);
        expect(respawnSpy).toHaveBeenCalledExactlyOnceWith('overworld', 40, 41);
    });

    it('still takes a choice if the jingle never reports its end', () => {
        playSoundSpy.mockReturnValue(3);
        const state = new DeadState(game, battleState);

        const frames = Math.ceil(DeadState.INPUT_UNLOCK_MILLIS / FRAME);
        for (let i = 0; i < frames; i++) {
            press(state, Keys.KEY_ENTER);
        }
        expect(respawnSpy).not.toHaveBeenCalled();

        press(state, Keys.KEY_ENTER);
        expect(respawnSpy).toHaveBeenCalledExactlyOnceWith('overworld', 40, 41);
    });

    it('sends the hero to the spirit healer in Brecconary', () => {
        playSoundSpy.mockReturnValue(-1);
        game.hero.maxMp = 20;
        const state = new DeadState(game, battleState);

        press(state, Keys.KEY_DOWN_ARROW);
        press(state, Keys.KEY_ENTER);
        expect(respawnSpy).toHaveBeenCalledExactlyOnceWith('brecconary', 7, 6);
        expect(game.hero.mp).toEqual(5);
    });

    it('goes straight back to the hero on the map, with no fade', () => {
        playSoundSpy.mockReturnValue(-1);
        respawnSpy.mockRestore();
        vi.spyOn(game, 'ensureMap').mockReturnValue(true);
        const setMapSpy = vi.spyOn(game, 'setMap').mockImplementation(() => {});
        const state = new DeadState(game, battleState);
        game.setState(state);

        press(state, Keys.KEY_ENTER);

        expect(setMapSpy).toHaveBeenCalledExactlyOnceWith('overworld.json');
        expect(game.state).toBeInstanceOf(RoamingState);
        expect(game.hero.mapRow).toEqual(40);
        expect(game.hero.mapCol).toEqual(41);
    });

    it('falls back to Brecconary if the corpse\'s map cannot be loaded', () => {
        playSoundSpy.mockReturnValue(-1);
        respawnSpy.mockRestore();
        vi.spyOn(console, 'error').mockImplementation(() => {});
        vi.spyOn(game, 'ensureMap').mockImplementation((name: string) => name === 'brecconary');
        const setMapSpy = vi.spyOn(game, 'setMap').mockImplementation(() => {});
        const state = new DeadState(game, battleState);
        game.setState(state);

        press(state, Keys.KEY_ENTER);

        expect(setMapSpy).toHaveBeenCalledExactlyOnceWith('brecconary.json');
        expect(game.state).toBeInstanceOf(RoamingState);
        expect([ game.hero.mapRow, game.hero.mapCol ]).toEqual([ 7, 6 ]);
    });

    it('gives the resurrected hero a few steps safe from random monsters', () => {
        playSoundSpy.mockReturnValue(-1);
        respawnSpy.mockRestore();
        vi.spyOn(game, 'ensureMap').mockReturnValue(true);
        vi.spyOn(game, 'setMap').mockImplementation(() => {});
        const state = new DeadState(game, battleState);
        game.setState(state);

        press(state, Keys.KEY_ENTER);

        expect(game.getGraceSteps()).toEqual(DwGame.RESPAWN_GRACE_STEPS);
        for (let i = 0; i < DwGame.RESPAWN_GRACE_STEPS; i++) {
            expect(game.consumeGraceStep()).toBe(true);
        }
        expect(game.consumeGraceStep()).toBe(false);
    });

    it('goes to the title screen rather than staying stuck if even Brecconary cannot be entered', () => {
        playSoundSpy.mockReturnValue(-1);
        respawnSpy.mockImplementation(() => {
            throw new Error('Map not found: brecconary');
        });
        vi.spyOn(console, 'error').mockImplementation(() => {});
        const state = new DeadState(game, battleState);
        game.setState(state);

        press(state, Keys.KEY_ENTER);

        expect(game.state).toBeInstanceOf(TitleScreenState);
    });

    it('still leaves the death screen if saving fails', () => {
        playSoundSpy.mockReturnValue(-1);
        vi.spyOn(console, 'error').mockImplementation(() => {});
        vi.spyOn(game, 'saveAdventureLog').mockImplementation(() => {
            throw new Error('QuotaExceededError');
        });
        const state = new DeadState(game, battleState);

        expect(() => {
            press(state, Keys.KEY_ENTER);
        }).not.toThrow();
        expect(respawnSpy).toHaveBeenCalledExactlyOnceWith('overworld', 40, 41);
    });

    it('takes a choice only once', () => {
        playSoundSpy.mockReturnValue(-1);
        const state = new DeadState(game, battleState);

        press(state, Keys.KEY_ENTER);
        press(state, Keys.KEY_Z);
        expect(respawnSpy).toHaveBeenCalledOnce();
    });

    it('accepts W/S to choose and SPACE to resurrect', () => {
        playSoundSpy.mockReturnValue(-1);
        game.hero.maxMp = 20;
        const state = new DeadState(game, battleState);

        press(state, Keys.KEY_S);
        press(state, Keys.KEY_SPACE);
        expect(respawnSpy).toHaveBeenCalledExactlyOnceWith('brecconary', 7, 6);
    });

    it('counts down until a choice can be made', () => {
        playSoundSpy.mockReturnValue(3);
        const state = new DeadState(game, battleState);

        expect(state.millisUntilUnlock).toEqual(DeadState.INPUT_UNLOCK_MILLIS);
        state.update(1000);
        expect(state.millisUntilUnlock).toEqual(DeadState.INPUT_UNLOCK_MILLIS - 1000);
    });

    it('lets a click pick a choice', () => {
        playSoundSpy.mockReturnValue(-1);
        game.hero.maxMp = 20;
        vi.spyOn(game, 'canvas', 'get').mockReturnValue({ width: 544, height: 480 } as HTMLCanvasElement);
        const state = new DeadState(game, battleState);
        const top = Math.floor((480 - 124) / 2);

        state.clickAt(272, top + 68);
        expect(respawnSpy).toHaveBeenCalledExactlyOnceWith('brecconary', 7, 6);
    });

    it('offers only the title screen to a hardcore hero, whose save is gone', () => {
        playSoundSpy.mockReturnValue(-1);
        game.combatPlus.state.hardcore = true;
        const state = new DeadState(game, battleState);
        game.setState(state);

        press(state, Keys.KEY_DOWN_ARROW);
        press(state, Keys.KEY_ENTER);

        expect(respawnSpy).not.toHaveBeenCalled();
        expect(game.state).toBeInstanceOf(TitleScreenState);
    });
});
