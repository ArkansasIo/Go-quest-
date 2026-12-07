/**
 * The Occultist in every town (rules: aelmoor/occultist.ts): enchanting (reroll one affix of a
 * piece) and gem and rune crafting.
 */
import type { DwGame } from './DwGame';
import type { MenuInfo, MenuItem, MenuNodeFactory, MenuResult } from './ExtMenu';
import { AffixSlot, ENCHANT_SLOT, affixText, applyEnchant, enchantCost, enchantableAffixes, rollEnchantOptions, stoneCraftFee } from './aelmoor/occultist';
import { ForgeRoll, forgeCategory } from './aelmoor/forge';
import { OwnedGear, gearTable } from './aelmoor/gearSystem';
import { fuse, socketableName } from './systems/sockets';
import { defaultRng } from './systems/rng';
import { playSfx } from './AudioDirector';

const info = (title: string | undefined, ...lines: string[]): MenuInfo => ({ title, lines });
const item = (label: string, run: () => MenuResult, color?: string): MenuItem => ({ label, run, color });

interface Pending {
    gear: OwnedGear;
    slot: AffixSlot;
    options: ForgeRoll[];
}

export class Occultist {

    /** Rolled options waiting for a choice (leaving the menu keeps them until chosen). */
    private pending?: Pending;

    constructor(private readonly game: DwGame) {}

    private name(g: OwnedGear): string {
        return gearTable(this.game.getEquipment(), g.slot)[g.key]?.displayName ?? g.key;
    }

    /** Worn and carried pieces that have an affix to enchant. */
    pieces(): OwnedGear[] {
        const all = [ ...this.game.equippedGear(), ...this.game.armory ];
        const seen = new Set<string>();
        return all.filter((g) => {
            if (seen.has(g.key)) {
                return false;
            }
            seen.add(g.key);
            const forge = this.game.workshop.state.items[g.key];
            return !!forge && enchantableAffixes(forge).length > 0;
        });
    }

    /** Pays and rolls two new affixes for a slot. */
    enchant(gear: OwnedGear, slot: AffixSlot): string {
        if (this.pending) {
            return 'Choose from the last enchant first.';
        }
        const forge = this.game.workshop.itemState(gear);
        const cost = enchantCost(slot.roll.tier ?? 1, forge.occult?.rerolls ?? 0);
        if (this.game.party.gold < cost) {
            return `Enchanting costs ${cost} gold.`;
        }
        const options = rollEnchantOptions(defaultRng, forge, slot, forgeCategory(gear.slot));
        if (!options.length) {
            return 'No other affix can take its place.';
        }
        this.game.party.gold -= cost;
        this.pending = { gear, slot, options };
        playSfx(this.game, 'buff');
        return `Paid ${cost} gold. Choose: keep ${affixText(slot.roll)}, or take one of ${options.map(affixText).join(' / ')}.`;
    }

    /** Settles the pending enchant with a choice (undefined keeps the old affix). */
    choose(choice: ForgeRoll | undefined): string {
        const p = this.pending;
        if (!p) {
            return 'Nothing waits to be chosen.';
        }
        const forge = this.game.workshop.itemState(p.gear);
        applyEnchant(forge, p.slot, choice);
        delete this.pending;
        this.game.ext.applyDerived(this.game.hero);
        return choice ? `${this.name(p.gear)} now has ${affixText(choice)}.` : `${this.name(p.gear)} keeps ${affixText(p.slot.roll)}.`;
    }

    /** Crafts three stones into one a tier higher, for the fee. */
    craftStone(kind: 'gem' | 'rune', id: string): string {
        const fee = stoneCraftFee(id);
        if (fee === undefined) {
            return 'That stone is already at its highest tier.';
        }
        if (this.game.party.gold < fee) {
            return `Crafting costs ${fee} gold.`;
        }
        const bag = kind === 'gem' ? this.game.ext.save.gems : this.game.ext.save.runes;
        const result = fuse(bag, id);
        if (!result.ok) {
            return result.error;
        }
        this.game.party.gold -= fee;
        return `Paid ${fee} gold: thou hast a ${socketableName(result.created)}.`;
    }

    // ------------------------------------------------------------------------------ menus

    private choiceMenu(): MenuNodeFactory {
        return () => {
            const p = this.pending!;
            return {
                title: 'CHOOSE AN AFFIX',
                items: [
                    item(`KEEP ${affixText(p.slot.roll)}`.substring(0, 30), () => info(undefined, this.choose(undefined))),
                    ...p.options.map((o) => item(`TAKE ${affixText(o)}`.substring(0, 30), () => info(undefined, this.choose(o)), 'yellow')),
                ],
            };
        };
    }

    private pieceMenu(g: OwnedGear): MenuNodeFactory {
        return () => {
            const forge = this.game.workshop.itemState(g);
            const slots = enchantableAffixes(forge);
            return {
                title: this.name(g).substring(0, 24),
                items: [
                    ...slots.map((slot) => {
                        const cost = enchantCost(slot.roll.tier ?? 1, forge.occult?.rerolls ?? 0);
                        return item(`${slot.index === ENCHANT_SLOT ? 'E ' : 'T '}${affixText(slot.roll)} ${cost}G`.substring(0, 30), () => {
                            const message = this.enchant(g, slot);
                            return this.pending ? this.choiceMenu() : info(undefined, message);
                        });
                    }),
                    item('ABOUT', () => info('ENCHANTING', 'T: a temper. E: the enchant.',
                        forge.occult ? 'This piece was enchanted before: only that affix can change again.' :
                            'Once thou enchantest one affix, only that one can be enchanted again.',
                        'Each enchant costs more than the last.')),
                ],
            };
        };
    }

    private enchantMenu(): MenuNodeFactory {
        return () => {
            if (this.pending) {
                return this.choiceMenu()();
            }
            const pieces = this.pieces();
            return {
                title: 'ENCHANT',
                items: pieces.length ? pieces.map((g) => item(this.name(g).substring(0, 30), () => this.pieceMenu(g))) :
                    [ item('(NOTHING TO ENCHANT)', () => info('ENCHANT', 'Temper a piece at the Blacksmith first: the Occultist rerolls its affixes.')) ],
            };
        };
    }

    private stoneMenu(kind: 'gem' | 'rune'): MenuNodeFactory {
        return () => {
            const bag = kind === 'gem' ? this.game.ext.save.gems : this.game.ext.save.runes;
            const ready = Object.entries(bag).filter(([ id, n ]) => (n ?? 0) >= 3 && stoneCraftFee(id) !== undefined).map(([ id ]) => id);
            return {
                title: kind === 'gem' ? 'GEM CRAFTING' : 'RUNE CRAFTING',
                items: ready.length ? ready.map((id) => item(`${socketableName(id)} x${bag[id]} ${stoneCraftFee(id)}G`.substring(0, 30),
                    () => info(undefined, this.craftStone(kind, id)))) :
                    [ item('(NEED 3 ALIKE)', () => info(undefined, `Bring three identical ${kind}s.`)) ],
            };
        };
    }

    root(): MenuNodeFactory {
        return () => ({
            title: 'OCCULTIST',
            items: [
                item(this.pending ? 'ENCHANT (CHOICE WAITS)' : 'ENCHANT', () => this.enchantMenu(), this.pending ? 'yellow' : undefined),
                item('GEM CRAFTING', () => this.stoneMenu('gem')),
                item('RUNE CRAFTING', () => this.stoneMenu('rune')),
                item('ABOUT', () => info('OCCULTIST', 'ENCHANT: pay to reroll one affix of a piece; keep it or take one of two new ones.',
                    'After the first enchant only that affix can change, and each costs more.',
                    'GEM / RUNE CRAFTING: three alike become one a tier higher, for a fee.')),
            ],
        });
    }
}
