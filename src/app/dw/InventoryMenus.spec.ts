import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DwGame } from './DwGame';
import { InventoryMenus } from './InventoryMenus';
import { MenuNodeFactory } from './ExtMenu';
import { commitSharedStash, loadAdventureLog, loadSharedStash } from './AdventureLog';
import { VAULT_TAB_SLOTS, createBank, stashAdd, vaultAdd } from './aelmoor/bank';
import { gameSessionLock } from './sessionLock';

const submenu = (menu: MenuNodeFactory, label: string): MenuNodeFactory => {
    const choice = menu().items.find((entry) => entry.label === label);
    if (!choice) throw new Error(`Missing menu item: ${label}`);
    const result = choice.run();
    if (typeof result !== 'function') throw new Error(`Not a submenu: ${label}`);
    return result;
};

describe('shared stash menus', () => {
    let game: DwGame;
    let menus: InventoryMenus;

    beforeEach(() => {
        localStorage.clear();
        vi.spyOn(gameSessionLock, 'status').mockReturnValue('held');
        game = new DwGame();
        game.assets.set('weapons', { club: { name: 'club' } });
        game.assets.set('armor', { clothes: { name: 'clothes' } });
        game.assets.set('shields', { smallShield: { name: 'smallShield' } });
        game.assets.set('equipment', { weapons: { club: { displayName: 'Club' } }, armor: {}, shields: {} });
        game.loadAdventureLog();
        game.getAdventureLog().account = 'hero';
        game.getAdventureLog().realm = 'emberfall';
        game.party.gold = 5000;
        game.story.bank = createBank();
        vaultAdd(game.story.bank, { kind: 'gear', ref: 'club', count: 1, rarity: 5 });
        vi.spyOn(game.workshop, 'atSettlement').mockReturnValue(true);
        menus = new InventoryMenus(game);
    });
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('buys a tab, deposits an existing vault item there and withdraws it with rarity intact', () => {
        const stashMenu = submenu(menus.bankRoot(), 'SHARED STASH');
        stashMenu().items.find((entry) => entry.label === 'BUY TAB 1000G')?.run();
        expect(game.party.gold).toBe(4000);
        stashMenu().items.find((entry) => entry.label === 'TAB: 1/2')?.run();
        const deposit = submenu(stashMenu, 'STORE FROM VAULT');
        deposit().items.find((entry) => entry.label === 'Club')?.run();
        expect(game.story.bank?.vault).toEqual([]);
        expect(loadSharedStash(game.getAdventureLog()).stash.vault).toEqual([
            { kind: 'gear', ref: 'club', count: 1, rarity: 5, tab: 1 },
        ]);
        stashMenu().items.find((entry) => entry.label === 'Club')?.run();
        expect(game.story.bank?.vault).toEqual([ { kind: 'gear', ref: 'club', count: 1, rarity: 5 } ]);
        expect(loadAdventureLog(game.getAdventureLog().id).story?.bank?.vault).toEqual(game.story.bank?.vault);
        expect(loadSharedStash(game.getAdventureLog()).stash.vault).toEqual([]);
    });

    it('does not remove an item when its chosen stash tab is full', () => {
        expect(game.saveAdventureLog()).toBe(true);
        const stash = loadSharedStash(game.getAdventureLog());
        for (let i = 0; i < VAULT_TAB_SLOTS; i++) {
            stashAdd(stash.stash, { kind: 'gear', ref: `gear${i}`, count: 1 }, 0);
        }
        commitSharedStash(game.getCurrentAdventureLogSnapshot(), stash.stash, stash.revision);
        const deposit = submenu(submenu(menus.bankRoot(), 'SHARED STASH'), 'STORE FROM VAULT');
        const result = deposit().items.find((entry) => entry.label === 'Club')?.run();
        expect(result).toEqual({ title: undefined, lines: [ 'This stash tab is full.' ] });
        expect(game.story.bank?.vault).toEqual([ { kind: 'gear', ref: 'club', count: 1, rarity: 5 } ]);
        expect(loadSharedStash(game.getAdventureLog()).stash.vault).toHaveLength(VAULT_TAB_SLOTS);
    });

    it('lets a second character withdraw an item from the same realm', () => {
        const firstId = game.getAdventureLog().id;
        const deposit = submenu(submenu(menus.bankRoot(), 'SHARED STASH'), 'STORE FROM VAULT');
        deposit().items.find((entry) => entry.label === 'Club')?.run();
        game.loadAdventureLog();
        game.getAdventureLog().account = 'hero';
        game.getAdventureLog().realm = 'emberfall';
        const stash = submenu(menus.bankRoot(), 'SHARED STASH');
        stash().items.find((entry) => entry.label === 'Club')?.run();
        expect(game.story.bank?.vault).toEqual([ { kind: 'gear', ref: 'club', count: 1, rarity: 5 } ]);
        expect(loadAdventureLog(firstId).story?.bank?.vault).toEqual([]);
        expect(loadSharedStash(game.getAdventureLog()).stash.vault).toEqual([]);
    });

    it('filters the pack by equipment slot', () => {
        game.armory = [ { slot: 'weapon', key: 'club', rarity: 5 }, { slot: 'shield', key: 'smallShield', rarity: 3 } ];
        // a club (1x3) and a small shield (2x2) fill 7 of the starting bag and backpack's 120 squares
        const pack = submenu(menus.inventoryRoot(), 'PACK 7/120 SQ');
        expect(pack().items.some((entry) => entry.label.startsWith('OFF-'))).toBe(true);
        pack().items.find((entry) => entry.label === 'SLOT: ALL')?.run();
        expect(pack().items.some((entry) => entry.label.startsWith('WEAP'))).toBe(true);
        expect(pack().items.some((entry) => entry.label.startsWith('OFF-'))).toBe(false);
    });
});
