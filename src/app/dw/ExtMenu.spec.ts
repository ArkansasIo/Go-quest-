import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DwGame } from '@/app/dw/DwGame';
import { ExtMenu, MenuNodeFactory } from '@/app/dw/ExtMenu';

const mockFont = {
    cellW: 8,
    cellH: 9,
};

/** The labels and selection of the menu on top of the stack. */
const topOf = (menu: ExtMenu) => {
    const stack = (menu as unknown as { stack: { bubble?: { getSelectedIndex(): number; choices: { label: string }[] } }[] }).stack;
    const bubble = stack[stack.length - 1].bubble!;
    return { labels: bubble.choices.map((c) => c.label), selected: bubble.getSelectedIndex() };
};

describe('ExtMenu', () => {

    let game: DwGame;
    let menu: ExtMenu;
    let press: (key: 'action' | 'cancel' | 'down') => void;

    beforeEach(() => {
        game = new DwGame();
        game.assets.set('font', mockFont);
        let pressed: string | undefined;
        vi.spyOn(game, 'actionKeyPressed').mockImplementation(() => pressed === 'action');
        vi.spyOn(game, 'cancelKeyPressed').mockImplementation(() => pressed === 'cancel');
        vi.spyOn(game.inputManager, 'down').mockImplementation(() => pressed === 'down');
        vi.spyOn(game.inputManager, 'up').mockReturnValue(false);
        vi.spyOn(game.inputManager, 'left').mockReturnValue(false);
        vi.spyOn(game.inputManager, 'right').mockReturnValue(false);
        vi.spyOn(game.inputManager, 'enter').mockReturnValue(false);
        vi.spyOn(game.audio, 'playSound').mockReturnValue(0);
        press = (key) => {
            pressed = key;
            menu.update(16);
            pressed = undefined;
        };
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('shows a changed setting in the parent menu after backing out of a submenu', () => {
        let colour = 'OFF';
        const root: MenuNodeFactory = () => ({
            title: 'SETTINGS',
            items: [
                { label: 'SOUND: ON', run: () => undefined },
                { label: `COLOURS: ${colour}`, run: () => () => ({
                    title: 'COLOURS',
                    items: [ 'OFF', 'HIGH CONTRAST' ].map((c) => ({ label: c, run: () => {
                        colour = c;
                        return undefined;
                    } })),
                }) },
            ],
        });
        menu = new ExtMenu(game, root);
        expect(topOf(menu).labels).toEqual([ 'SOUND: ON', 'COLOURS: OFF' ]);

        press('down');
        press('action'); // open COLOURS
        expect(topOf(menu).labels).toEqual([ 'OFF', 'HIGH CONTRAST' ]);
        press('down');
        press('action'); // choose HIGH CONTRAST
        press('cancel'); // back to SETTINGS

        expect(menu.isClosed()).toBe(false);
        expect(topOf(menu)).toEqual({ labels: [ 'SOUND: ON', 'COLOURS: HIGH CONTRAST' ], selected: 1 });

        press('cancel');
        expect(menu.isClosed()).toBe(true);
    });
});
