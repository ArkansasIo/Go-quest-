import { afterEach, beforeEach, describe, expect, it, MockInstance, vi } from 'vitest';
import { DwGame } from '@/app/dw/DwGame';
import { Angling } from '@/app/dw/Angling';
import { GroupLoot } from '@/app/dw/GroupLoot';
import type { GroupMember } from '@/app/dw/aelmoor/groups';
import type { GearSlot } from '@/app/dw/aelmoor/gearSystem';

/** An rng that returns the given numbers in turn, then repeats the last. */
const seq = (...values: number[]) => {
    let i = 0;
    return () => values[Math.min(i++, values.length - 1)];
};

const member = (name: string, role: GroupMember['role']): GroupMember => ({
    id: name, name, job: 'Knight', role, level: 10, itemLevel: 30, look: 0, source: 'finder', hp: 10, maxHp: 10, skill: 0.5,
});

describe('MMO sub menus', () => {
    let game: DwGame;

    beforeEach(() => {
        game = new DwGame();
        game.hero.mapRow = 5;
        game.hero.mapCol = 5;
        game.party.gold = 1000;
        vi.spyOn(game.workshop, 'atSettlement').mockReturnValue(true);
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    /** A 10x10 map, water only at (water). */
    const stubMap = (water?: [ number, number ]) => {
        vi.spyOn(game, 'getMap').mockReturnValue({
            name: 'brecconary', width: 10, height: 10,
            getLayerIfExists: (name: string) => name === 'tileLayer' ? { getData: (r: number, c: number) => r === water?.[0] && c === water[1] ? 50 : 1 } : undefined,
        } as never);
    };

    describe('fishing and cooking', () => {

        it('only fishes beside water', () => {
            stubMap();
            const angling = new Angling(game);
            expect(angling.besideWater()).toBe(false);
            expect(angling.startCast()).toEqual({ ok: false, message: 'Stand beside water to fish.' });
            stubMap([ 4, 5 ]);
            expect(angling.besideWater()).toBe(true);
        });

        it('lands a fish struck on the dive, into the journal and the bag', () => {
            stubMap([ 5, 6 ]);
            // plan: bite at step 1, a still float, no junk, the first fish; then land it and weigh it
            const angling = new Angling(game, seq(0, 0.1, 0.5, 0, 0, 0.5));
            const cast = angling.startCast();
            expect(cast.ok).toBe(true);
            if (!cast.ok) {
                return;
            }
            expect(cast.cast.biteAt).toBe(1);
            const lines = angling.strike(cast.cast, 1, cast.bait);
            expect(lines[0]).toMatch(/^Thou landest a Small Fish/);
            expect(angling.state.journal.smallfish.caught).toBe(1);
            expect(game.ext.save.materials.fish_0).toBe(1);
            expect(angling.state.baits.worm).toBe(4);
        });

        it('a strike too early spooks the fish', () => {
            stubMap([ 5, 6 ]);
            const angling = new Angling(game, seq(0.9, 0.1, 0.5));
            const cast = angling.startCast();
            if (!cast.ok) {
                throw new Error('no cast');
            }
            expect(angling.strike(cast.cast, 0)).toEqual([ 'Thou strikest too soon and spook the fish away.' ]);
        });

        it('cooks a meal and eating it gives Well Fed until the fights run out', () => {
            const angling = new Angling(game);
            game.ext.save.materials.fish_0 = 2;
            expect(angling.cook(getGrilled())).toMatch(/Thou cookest Grilled Small Fish/);
            expect(game.ext.save.materials.fish_0).toBe(0);
            expect(angling.eat('grilled')).toMatch(/Well Fed: MAX HP \+20 for 8 won fights/);
            expect(angling.mods()).toEqual({ hp: 20 });
            for (let i = 0; i < 7; i++) {
                expect(angling.onVictory()).toEqual([]);
            }
            expect(angling.onVictory()[0]).toMatch(/no longer Well Fed/);
            expect(angling.mods()).toEqual({});
        });

        const getGrilled = () => ({ id: 'grilled', name: 'Grilled Small Fish', needs: [ { id: 'fish_0', count: 2 } ], minSkill: 0, mods: { hp: 20 }, fights: 8 });

        it('meals count as stat bonuses for the hero', () => {
            game.story.angling = { ...game.angling.state, wellFed: { meal: 'pikesteak', fights: 3 } };
            expect(game.ext.derivedMods(game.hero).dmg ?? 0).toBeGreaterThanOrEqual(6);
        });
    });

    describe('group loot', () => {
        let grantGear: MockInstance<DwGame['grantGear']>;

        beforeEach(() => {
            grantGear = vi.spyOn(game, 'grantGear').mockReturnValue('Rare Iron Helm');
            vi.spyOn(game.groups, 'heroRole').mockReturnValue('dps');
        });

        const drop = { key: 'Iron Helm', slot: 'helm', name: 'Iron Helm', rarity: 4 };

        it('queues a drop until the hero rolls', () => {
            const loot = new GroupLoot(game, seq(0.1));
            const lines = loot.addDrop(drop, [ member('Bram', 'tank') ], 'tank');
            expect(lines.at(-1)).toMatch(/LOOT ROLLS/);
            expect(loot.state.pending.length).toBe(1);
            expect(loot.state.pending[0].rolls[0]).toMatchObject({ name: 'Bram', choice: 'need' });
        });

        it('refuses NEED on a piece for another role', () => {
            const loot = new GroupLoot(game, seq(0.1));
            loot.addDrop(drop, [], 'tank');
            expect(loot.roll(loot.state.pending[0], 'need')[0]).toMatch(/Only a tank may NEED/);
            expect(loot.state.pending.length).toBe(1);
        });

        it('gives the piece to the hero on a winning greed', () => {
            // Bram passes; the hero greeds
            const loot = new GroupLoot(game, seq(0.9, 0.5));
            loot.addDrop(drop, [ member('Bram', 'healer') ], 'tank');
            const lines = loot.roll(loot.state.pending[0], 'greed');
            expect(grantGear).toHaveBeenCalledExactlyOnceWith('Iron Helm', 4);
            expect(lines.at(-1)).toBe('Rare Iron Helm is thine!');
            expect(loot.state.won).toBe(1);
            expect(loot.state.pending).toEqual([]);
            expect(loot.state.history[0]).toEqual({ name: 'Iron Helm', winner: game.hero.name, choice: 'greed' });
        });

        it('greeds the oldest drop when too many are waiting', () => {
            const loot = new GroupLoot(game, seq(0.9, 0.5));
            for (let i = 0; i < 5; i++) {
                loot.addDrop({ ...drop, name: `Helm ${i}` }, [], 'tank');
            }
            const lines = loot.addDrop({ ...drop, name: 'Helm 5' }, [], 'tank');
            expect(lines[0]).toMatch(/Helm 0: thou greedest it/);
            expect(loot.state.pending.map((d) => d.name)).toEqual([ 'Helm 1', 'Helm 2', 'Helm 3', 'Helm 4', 'Helm 5' ]);
        });
    });

    describe('appearance', () => {

        const wearing = (worn: Partial<Record<GearSlot, string>>) => {
            vi.spyOn(game, 'getWorn').mockImplementation((slot: GearSlot) => worn[slot]);
        };

        it('collects worn and carried looks, then shows a collected look for gold', () => {
            wearing({ helm: 'Iron Helm' });
            game.armory = [ { slot: 'helm', key: 'Wing Helm', rarity: 2 } ];
            const a = game.appearance;
            expect(a.collect()).toBe(2);
            expect(a.collect()).toBe(0);
            expect(a.setTransmog('helm', 'Wing Helm')).toMatch(/now looks like/);
            expect(game.party.gold).toBe(975);
            expect(a.shownLook('helm')).toBe('Wing Helm');
            expect(a.setTransmog('helm', 'Crown')).toMatch(/not in thy collection/);
            expect(a.setTransmog('helm', undefined)).toMatch(/true look/);
            expect(a.shownLook('helm')).toBe('Iron Helm');
        });

        it('saves and puts on outfits with their dyes', () => {
            wearing({ helm: 'Iron Helm' });
            game.armory = [ { slot: 'helm', key: 'Wing Helm', rarity: 2 } ];
            const a = game.appearance;
            a.collect();
            a.setTransmog('helm', 'Wing Helm');
            game.heroSystems.wardrobe.dyes.push('crimson');
            game.heroSystems.wardrobe.armorDye = 'crimson';
            const outfit = a.currentOutfit('RED');
            expect(outfit.looks).toEqual({ helm: 'Wing Helm' });
            a.setTransmog('helm', undefined);
            game.heroSystems.wardrobe.armorDye = undefined;
            expect(a.wearOutfit(outfit)).toBe('Thou puttest on "RED".');
            expect(a.shownLook('helm')).toBe('Wing Helm');
            expect(game.heroSystems.wardrobe.armorDye).toBe('crimson');
        });

        it('pays out milestones once, with a title', () => {
            game.appearance.state.collected = [ ...Array(10).keys() ].map((i) => `ring:R${i}`);
            expect(game.appearance.claimMilestones()).toEqual([ '10 looks: title THE FASHIONABLE and 100 gold!' ]);
            expect(game.ext.save.extraTitles).toContain('THE FASHIONABLE');
            expect(game.party.gold).toBe(1100);
            expect(game.appearance.claimMilestones()[0]).toMatch(/15 more looks/);
        });
    });

    describe('reforging', () => {

        beforeEach(() => {
            vi.spyOn(game, 'getWorn').mockImplementation((slot: GearSlot) => slot === 'ring' ? 'Gold Ring' : undefined);
            vi.spyOn(game.workshop, 'itemLevelOf').mockReturnValue(100);
        });

        it('only takes a stat the hero has enough of', () => {
            vi.spyOn(game.ext, 'derivedMods').mockReturnValue({ mf: 3 });
            expect(game.reforging.reforge('ring', 'mf', 'crit')).toMatch(/Thou hast only/);
        });

        it('moves stats on the worn piece, and restoring is free', () => {
            vi.spyOn(game.ext, 'derivedMods').mockReturnValue({ crit: 12 });
            expect(game.reforging.reforge('ring', 'crit', 'dodge')).toBe('Reforged: CRIT CHANCE -10 -> DODGE +9.');
            expect(game.party.gold).toBe(1000 - 440);
            expect(game.reforging.mods()).toEqual({ crit: -10, dodge: 9 });
            expect(game.reforging.restore('ring')).toMatch(/restored/);
            expect(game.reforging.mods()).toEqual({});
        });

        it('a reforge does nothing once the piece is taken off', () => {
            vi.spyOn(game.ext, 'derivedMods').mockReturnValue({ crit: 12 });
            game.reforging.reforge('ring', 'crit', 'dodge');
            vi.spyOn(game, 'getWorn').mockReturnValue(undefined);
            expect(game.reforging.mods()).toEqual({});
        });
    });

    describe('social tools', () => {

        it('drops chat and invites from ignored players only', () => {
            game.socialTools.state.ignored.push('BRAM');
            expect(game.socialTools.blocks('Bram', { t: 'chat', text: 'hi' })).toBe(true);
            expect(game.socialTools.blocks('Bram', { t: 'party', op: 'invite' })).toBe(true);
            expect(game.socialTools.blocks('Bram', { t: 'bye' })).toBe(false);
            expect(game.socialTools.blocks('Mira', { t: 'chat', text: 'hi' })).toBe(false);
        });

        it('keeps ignored players out of the Group Finder board', () => {
            const board = game.groups.finderBoard();
            expect(board.length).toBeGreaterThan(0);
            game.socialTools.state.ignored.push(board[0].name.toUpperCase());
            expect(game.groups.finderBoard().map((m) => m.name)).not.toContain(board[0].name);
        });
    });
});
