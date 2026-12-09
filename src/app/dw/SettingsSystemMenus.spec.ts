import { afterEach, describe, expect, it, vi } from 'vitest';
import { DwGame } from './DwGame';
import type { MenuNodeFactory, MenuResult } from './ExtMenu';

const childMenu = (game: DwGame, parent: MenuNodeFactory, label: string): MenuNodeFactory => {
    const entry = parent().items.find((candidate) => candidate.label === label);
    if (!entry) throw new Error(`Missing menu entry: ${label}`);
    const result = entry.run();
    if (typeof result !== 'function') throw new Error(`Menu entry did not open a page: ${label}`);
    return result as MenuNodeFactory;
};

const action = (menu: MenuNodeFactory, label: string): MenuResult => {
    const entry = menu().items.find((candidate) => candidate.label.startsWith(label));
    if (!entry) throw new Error(`Missing action: ${label}`);
    return entry.run();
};

describe('settings and system menu pages', () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('exposes gameplay, audio, accessibility and system subpages', () => {
        const game = new DwGame();
        const settings = childMenu(game, game.ui.root(), 'SETTINGS & SYSTEM');
        expect(settings().items.map((entry) => entry.label)).toEqual([
            'GAMEPLAY & HUD', 'AUDIO & SOUND', 'ACCESSIBILITY & DISPLAY', 'SYSTEM',
        ]);
        const system = childMenu(game, settings, 'SYSTEM');
        expect(system().items.map((entry) => entry.label)).toEqual([
            'SAVE & BACKUP', 'REALM & ACCOUNT', 'SYSTEM DIAGNOSTICS', 'LOG OUT TO ACCOUNT',
        ]);
    });

    it('opens runtime diagnostics and exposes a connection-check action', () => {
        const game = new DwGame();
        const settings = childMenu(game, game.ui.root(), 'SETTINGS & SYSTEM');
        const system = childMenu(game, settings, 'SYSTEM');
        const diagnostics = childMenu(game, system, 'SYSTEM DIAGNOSTICS');
        const status = action(diagnostics, 'VIEW RUNTIME STATUS');
        expect(status).toMatchObject({ title: 'RUNTIME STATUS' });
        expect(diagnostics().items.some((entry) => entry.label === 'CHECK REALM CONNECTION')).toBe(true);
    });

    it('toggles tracker and minimap from the gameplay page', () => {
        const game = new DwGame();
        const settings = childMenu(game, game.ui.root(), 'SETTINGS & SYSTEM');
        const gameplay = childMenu(game, settings, 'GAMEPLAY & HUD');
        const trackerBefore = game.ui.state.tracker;
        const minimapBefore = game.ui.state.minimap;
        action(gameplay, 'QUEST TRACKER:');
        action(gameplay, 'MINIMAP:');
        expect(game.ui.state.tracker).toBe(!trackerBefore);
        expect(game.ui.state.minimap).toBe(!minimapBefore);
    });

    it('cycles audio levels and persists mute state through the audio director', () => {
        const game = new DwGame();
        const settings = childMenu(game, game.ui.root(), 'SETTINGS & SYSTEM');
        const audio = childMenu(game, settings, 'AUDIO & SOUND');
        const before = game.director.settings.master;
        action(audio, 'MASTER VOLUME:');
        expect(game.director.settings.master).toBe((Math.round(before * 10) + 1) % 11 / 10);
        action(audio, 'MUTE ALL:');
        expect(game.director.settings.muted).toBe(true);
        action(audio, 'MUTE ALL:');
        expect(game.director.settings.muted).toBe(false);
    });
});
