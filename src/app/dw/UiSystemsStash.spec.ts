import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DwGame } from './DwGame';
import { commitSharedStash, encodeSharedStashBackup, loadSharedStash } from './AdventureLog';
import { stashAdd } from './aelmoor/bank';
import { closePanel } from './multiplayer/overlay';
import { gameSessionLock } from './sessionLock';
import { openSharedStashRestore } from './SharedStashBackup';

const button = (label: string): HTMLButtonElement => {
    const found = [ ...document.querySelectorAll<HTMLButtonElement>('[role=dialog] button') ].find((entry) => entry.textContent === label);
    if (!found) throw new Error(`Missing button: ${label}`);
    return found;
};

describe('shared stash backup menu', () => {
    let game: DwGame;

    beforeEach(() => {
        localStorage.clear();
        vi.spyOn(gameSessionLock, 'status').mockReturnValue('held');
        game = new DwGame();
        game.assets.set('weapons', { club: { name: 'club' } });
        game.assets.set('armor', { clothes: { name: 'clothes' } });
        game.assets.set('shields', { smallShield: { name: 'smallShield' } });
        game.loadAdventureLog();
        game.getAdventureLog().account = 'hero';
        game.getAdventureLog().realm = 'emberfall';
        if (!game.saveAdventureLog()) throw new Error('Could not save test character');
    });

    afterEach(() => {
        closePanel();
        vi.restoreAllMocks();
    });

    it('requires explicit confirmation before replacing the target stash', () => {
        const log = game.getCurrentAdventureLogSnapshot();
        const initial = loadSharedStash(log);
        stashAdd(initial.stash, { kind: 'gear', ref: 'club', count: 1, rarity: 5 }, 0);
        commitSharedStash(log, initial.stash, initial.revision);
        const code = encodeSharedStashBackup(log);
        const current = loadSharedStash(log);
        current.stash.vault = [];
        commitSharedStash(log, current.stash, current.revision);

        const start = () => {
            const restore = game.ui.saveMenu()().items.find((entry) => entry.label === 'RESTORE SHARED STASH');
            if (!restore) throw new Error('Missing restore menu');
            restore.run();
            const field = document.querySelector<HTMLTextAreaElement>('[role=dialog] textarea');
            if (!field) throw new Error('Missing backup field');
            field.value = code;
            button('NEXT').click();
        };
        start();
        expect(document.querySelector('[role=dialog]')?.textContent).toContain('Target: hero / emberfall');
        expect(loadSharedStash(log).stash.vault).toEqual([]);
        const cancel = document.querySelector<HTMLInputElement>('[role=dialog] input');
        if (!cancel) throw new Error('Missing confirmation field');
        cancel.value = 'NO';
        button('REPLACE').click();
        expect(loadSharedStash(log).stash.vault).toEqual([]);

        start();
        const confirm = document.querySelector<HTMLInputElement>('[role=dialog] input');
        if (!confirm) throw new Error('Missing confirmation field');
        confirm.value = 'REPLACE';
        button('REPLACE').click();
        expect(loadSharedStash(log).stash.vault).toEqual([ { kind: 'gear', ref: 'club', count: 1, rarity: 5, tab: 0 } ]);
    });

    it('refuses to restore if the stash changed after the confirmation was opened', () => {
        const log = game.getCurrentAdventureLogSnapshot();
        const code = encodeSharedStashBackup(log);
        const restore = game.ui.saveMenu()().items.find((entry) => entry.label === 'RESTORE SHARED STASH');
        if (!restore) throw new Error('Missing restore menu');
        restore.run();
        const field = document.querySelector<HTMLTextAreaElement>('[role=dialog] textarea');
        if (!field) throw new Error('Missing backup field');
        field.value = code;
        button('NEXT').click();

        const newer = loadSharedStash(log);
        stashAdd(newer.stash, { kind: 'gem', ref: 'ruby', count: 2 }, 0);
        commitSharedStash(log, newer.stash, newer.revision);
        const confirm = document.querySelector<HTMLInputElement>('[role=dialog] input');
        if (!confirm) throw new Error('Missing confirmation field');
        confirm.value = 'REPLACE';
        button('REPLACE').click();
        expect(document.querySelector('[role=dialog]')?.textContent).toContain('The shared stash changed.');
        expect(loadSharedStash(log).stash.vault).toEqual([ { kind: 'gem', ref: 'ruby', count: 2, tab: 0 } ]);
    });

    it('can restore a damaged stash before loading a character', () => {
        const log = game.getCurrentAdventureLogSnapshot();
        const code = encodeSharedStashBackup(log);
        localStorage.setItem('dw:sharedStash:hero:emberfall', '{');
        openSharedStashRestore(() => ({ account: 'hero', realm: 'emberfall' }));
        const field = document.querySelector<HTMLTextAreaElement>('[role=dialog] textarea');
        if (!field) throw new Error('Missing backup field');
        field.value = code;
        button('NEXT').click();
        expect(document.querySelector('[role=dialog]')?.textContent).toContain('an unfinished transfer may be lost');
        const confirm = document.querySelector<HTMLInputElement>('[role=dialog] input');
        if (!confirm) throw new Error('Missing confirmation field');
        confirm.value = 'REPLACE';
        button('REPLACE').click();
        expect(loadSharedStash(log).stash.vault).toEqual([]);
    });
});
