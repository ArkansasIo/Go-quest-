/**
 * The Aether Casket in the game (rules: aelmoor/casket.ts). The Transmuter in every town gives
 * it; after that it opens from GEAR & INVENTORY too. Things put in leave the bags (gear leaves
 * the armory) and come back when taken out; what a transmute makes waits in the casket.
 */
import type { DwGame } from './DwGame';
import type { MenuInfo, MenuItem, MenuNodeFactory, MenuResult } from './ExtMenu';
import { CASKET_SLOTS, CasketItem, RECIPES, RollGear, matchRecipe, transmute } from './aelmoor/casket';
import { gearTable, rollLoot } from './aelmoor/gearSystem';
import { materialName } from './aelmoor/crafting';
import { rarityName } from './aelmoor/rarity';
import { addToBag, removeFromBag, socketableName } from './systems/sockets';
import { defaultRng } from './systems/rng';
import { playSfx } from './AudioDirector';

const info = (title: string | undefined, ...lines: string[]): MenuInfo => ({ title, lines });
const item = (label: string, run: () => MenuResult, color?: string): MenuItem => ({ label, run, color });

export class Casket {

    constructor(private readonly game: DwGame) {}

    /** What is in the casket now (kept in the save). */
    get contents(): CasketItem[] {
        return this.game.ext.save.casket ??= [];
    }

    get owned(): boolean {
        return !!this.game.ext.save.casketOwned;
    }

    /** The Transmuter hands over the casket. */
    give(): string {
        if (this.owned) {
            return 'Thou hast the casket already.';
        }
        this.game.ext.save.casketOwned = true;
        return 'Thou receivest the AETHER CASKET! Open it from GEAR & INVENTORY or here.';
    }

    itemName(i: CasketItem): string {
        if (i.kind === 'gear') {
            const piece = gearTable(this.game.getEquipment(), i.slot)[i.key];
            return `${rarityName(i.rarity)} ${piece?.displayName ?? i.key}`;
        }
        return i.kind === 'material' ? materialName(i.id) : socketableName(i.id);
    }

    /** Moves one thing from the hero into the casket. */
    putIn(i: CasketItem): string {
        if (this.contents.length >= CASKET_SLOTS) {
            return `The casket holds only ${CASKET_SLOTS} things.`;
        }
        const ext = this.game.ext.save;
        if (i.kind === 'gear') {
            const idx = this.game.armory.findIndex((g) => g.slot === i.slot && g.key === i.key && this.game.rarityOf(g) === i.rarity);
            if (idx < 0) {
                return 'That piece is not in thy bags.';
            }
            this.game.armory.splice(idx, 1);
        } else if (i.kind === 'material') {
            if ((ext.materials[i.id] ?? 0) < 1) {
                return 'Thou hast none left.';
            }
            ext.materials[i.id] = (ext.materials[i.id] ?? 0) - 1;
        } else if (!removeFromBag(i.kind === 'gem' ? ext.gems : ext.runes, i.id)) {
            return 'Thou hast none left.';
        }
        this.contents.push(i);
        return `${this.itemName(i)} goes in.`;
    }

    /** Moves one thing out of the casket, back to where such things go. */
    takeOut(index: number): string {
        const i = this.contents[index] as CasketItem | undefined;
        if (!i) {
            return 'Nothing there.';
        }
        this.contents.splice(index, 1);
        this.giveBack(i);
        return `${this.itemName(i)} comes out.`;
    }

    private giveBack(i: CasketItem) {
        const ext = this.game.ext.save;
        if (i.kind === 'gear') {
            this.game.grantGear(i.key, i.rarity);
        } else if (i.kind === 'material') {
            ext.materials[i.id] = (ext.materials[i.id] ?? 0) + 1;
        } else {
            addToBag(i.kind === 'gem' ? ext.gems : ext.runes, i.id);
        }
    }

    /** Rolls a gear piece for one of some slots at a rarity, not the given key. */
    private readonly rollGear: RollGear = (rarity, slots, exceptKey) => {
        const eq = this.game.getEquipment();
        for (let i = 0; i < 60; i++) {
            const piece = rollLoot(eq, defaultRng, Math.min(30, this.game.hero.level));
            if (piece && slots.includes(piece.slot) && piece.key !== exceptKey) {
                return { kind: 'gear', slot: piece.slot, key: piece.key, rarity };
            }
        }
        // no luck by chance: take the first other piece of a wanted slot
        for (const slot of slots) {
            const key = Object.keys(gearTable(eq, slot)).find((k) => k !== exceptKey);
            if (key) {
                return { kind: 'gear', slot, key, rarity };
            }
        }
        return undefined;
    };

    doTransmute(): string {
        const result = transmute(this.contents, defaultRng, this.rollGear);
        if (!result.ok) {
            return result.message;
        }
        this.game.ext.save.casket = result.contents;
        playSfx(this.game, 'levelUp');
        return `${result.message} Out comes: ${result.contents.map((c) => this.itemName(c)).join(', ')}.`;
    }

    // ------------------------------------------------------------------------------ menus

    private putMenu(kind: CasketItem['kind']): MenuNodeFactory {
        return () => {
            const ext = this.game.ext.save;
            let choices: CasketItem[] = [];
            let counts: number[] = [];
            if (kind === 'gear') {
                choices = this.game.armory.map((g) => ({ kind: 'gear', slot: g.slot, key: g.key, rarity: this.game.rarityOf(g) }));
                counts = choices.map(() => 1);
            } else {
                const bag = kind === 'gem' ? ext.gems : kind === 'rune' ? ext.runes : ext.materials;
                const ids = Object.entries(bag).filter(([ , n ]) => (n ?? 0) > 0).map(([ id ]) => id);
                choices = ids.map((id) => ({ kind, id }));
                counts = ids.map((id) => bag[id] ?? 0);
            }
            return {
                title: `PUT IN: ${kind.toUpperCase()}${kind === 'gear' ? '' : 'S'}`,
                items: choices.length ? choices.map((c, i) => item(`${this.itemName(c)}${counts[i] > 1 ? ` x${counts[i]}` : ''}`.substring(0, 30), () =>
                    info(undefined, this.putIn(c)))) : [ item('(NONE)', () => info(undefined, 'Thou hast none of these.')) ],
            };
        };
    }

    root(): MenuNodeFactory {
        return () => {
            const recipe = matchRecipe(this.contents);
            return {
                title: `AETHER CASKET ${this.contents.length}/${CASKET_SLOTS}`,
                items: [
                    item(recipe ? `TRANSMUTE: ${recipe.name}` : 'TRANSMUTE', () => info(undefined, this.doTransmute()), recipe ? 'yellow' : undefined),
                    ...this.contents.map((c, i) => item(`- ${this.itemName(c)}`.substring(0, 30), () => info(undefined, this.takeOut(i)))),
                    item('PUT IN GEMS', () => this.putMenu('gem')),
                    item('PUT IN RUNES', () => this.putMenu('rune')),
                    item('PUT IN MATERIALS', () => this.putMenu('material')),
                    item('PUT IN GEAR', () => this.putMenu('gear')),
                    item('TAKE ALL OUT', () => {
                        const n = this.contents.length;
                        while (this.contents.length) {
                            this.takeOut(0);
                        }
                        return info(undefined, n ? `${n} thing(s) taken out.` : 'The casket is empty.');
                    }),
                    item('RECIPE BOOK', () => info('RECIPE BOOK', ...RECIPES.map((r) => `${r.name}: ${r.blurb}`))),
                ],
            };
        };
    }

    /** The Transmuter's menu: the casket, once given. */
    transmuterMenu(): MenuNodeFactory {
        return () => this.owned ? this.root()() : {
            title: 'TRANSMUTER',
            items: [
                item('TAKE THE CASKET', () => info('AETHER CASKET', this.give(), 'Put things in, TRANSMUTE, and a recipe turns them into something finer.')),
                item('RECIPE BOOK', () => info('RECIPE BOOK', ...RECIPES.map((r) => `${r.name}: ${r.blurb}`))),
            ],
        };
    }
}
