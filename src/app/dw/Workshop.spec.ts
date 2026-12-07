import { beforeEach, describe, expect, it, vi } from 'vitest';
import worldJson from '../../../public/res/world.json';
import { DwGame } from './DwGame';
import { DwMap } from './DwMap';
import { MenuNode } from './ExtMenu';
import { WorkshopMenus } from './WorkshopMenus';
import { getArchBoss } from './aelmoor/worldBosses';
import { WorldData, setWorldData } from './systems/world';

const submenu = (node: MenuNode, label: string): MenuNode => {
    const result = node.items.find((item) => item.label === label)?.run();
    if (typeof result !== 'function') {
        throw new Error(`Missing submenu: ${label}`);
    }
    return result();
};

describe('frontier rifts in the Riftkeeper', () => {
    let game: DwGame;

    beforeEach(() => {
        setWorldData(worldJson as unknown as WorldData);
        game = new DwGame();
        const map = Object.create(DwMap.prototype) as DwMap;
        map.name = 'gatehall';
        vi.spyOn(game, 'getMap').mockReturnValue(map);
        vi.spyOn(game, 'loadMapAtEntry').mockImplementation(() => undefined);
        vi.spyOn(game.workshop, 'powerCheck').mockReturnValue('POWER');
    });

    it('opens normal and greater frontier rifts from the menu', () => {
        const menus = new WorkshopMenus(game);
        const root = () => menus.riftRoot()();
        const frontier = () => submenu(root(), 'FRONTIER RIFTS');
        const lanternwood = submenu(frontier(), 'LANTERNWOOD');
        expect(lanternwood.items.find((item) => item.label.startsWith('NORMAL'))?.run()).toBe('close');
        expect(game.workshop.state.rift).toMatchObject({ kind: 'normal', biome: 'lanternwood' });

        game.workshop.closeRift();
        game.workshop.state.keystones = 1;
        game.workshop.state.greaterTier = 2;
        const mirrorglass = submenu(frontier(), 'MIRRORGLASS');
        const tiers = submenu(mirrorglass, 'GREATER (KEYS 1)');
        expect(tiers.items[0].run()).toBe('close');
        expect(game.workshop.state.rift).toMatchObject({ kind: 'greater', tier: 2, biome: 'mirrorglass' });
        expect(game.workshop.state.keystones).toBe(0);
    });

    it('rejects invalid selections and does not replace an active rift or spend a key', () => {
        const state = game.workshop.state;
        state.keystones = 1;
        expect(game.workshop.openRift('greater', 1, 'not-a-biome')).toContain('does not exist');
        expect(state.keystones).toBe(1);
        expect(state.rift).toBeUndefined();
        game.workshop.openRift('normal', 1, 'siltsong');
        const active = state.rift;
        expect(game.workshop.openRift('greater', 1, 'lanternwood')).toContain('already open');
        expect(state.rift).toBe(active);
        expect(state.keystones).toBe(1);
    });

    it('rewards frontier guardian echoes without marking overworld bosses defeated', () => {
        const state = game.workshop.state;
        game.workshop.openRift('normal', 1, 'lanternwood');
        const startEncounter = vi.spyOn(game, 'startEncounter').mockImplementation(() => undefined);
        game.workshop.startGuardian();
        expect(startEncounter).toHaveBeenCalledWith('VineHorror', expect.objectContaining({
            bossName: 'Echo of The Oathroot Keeper', riftGuardian: true,
        }));
        const result = game.workshop.onVictory({ riftGuardian: true });
        expect(result.lines.join(' ')).toContain('keystone');
        expect(state.keystones).toBe(1);
        expect(state.riftsCleared).toBe(1);
        expect(state.rift).toBeUndefined();
        expect(game.story.flags).not.toContain('archboss:lanternwood');

        game.workshop.openRift('greater', 1, 'siltsong');
        expect(state.keystones).toBe(0);
        game.workshop.onVictory({ riftGuardian: true });
        expect(state.keystones).toBe(1);
        expect(state.greaterTier).toBe(4);
        expect(state.riftsCleared).toBe(2);
        expect(game.story.flags).not.toContain('archboss:siltsong');
    });

    it('awakens frontier bosses from zone victories and records their overworld defeats', () => {
        const startEncounter = vi.spyOn(game, 'startEncounter').mockImplementation(() => undefined);
        for (const [ biome, zone, enemy ] of [
            [ 'lanternwood', 90, 'VineHorror' ],
            [ 'siltsong', 91, 'FenHag' ],
            [ 'mirrorglass', 100, 'PrismWyrm' ],
        ] as const) {
            const npc = game.workshop.overworldNpcs().find((entry) => entry.spec.name === `arch_${biome}`)!;
            expect(npc.visible(game)).toBe(false);
            const victory = game.workshop.onVictory({ zoneBoss: `zb${zone}` });
            expect(victory.lines.join(' ')).toContain('awakens');
            expect(npc.visible(game)).toBe(true);
            game.workshop.fightArchBoss(getArchBoss(biome)!);
            expect(startEncounter).toHaveBeenLastCalledWith(enemy, expect.objectContaining({ archBoss: biome }));
            game.workshop.onVictory({ archBoss: biome });
            expect(game.story.flags).toContain(`archboss:${biome}`);
            expect(npc.visible(game)).toBe(false);
        }
    });
});
