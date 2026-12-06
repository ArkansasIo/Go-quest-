/**
 * Reforging worn gear (GEAR & INVENTORY > REFORGE). See aelmoor/reforging.ts for the rules.
 */
import type { DwGame } from './DwGame';
import { MenuInfo, MenuItem, MenuNodeFactory, MenuResult } from './ExtMenu';
import { playSfx } from './AudioDirector';
import { StatMods, SUBSTATS, SubstatKey, addMods } from './systems/stats';
import { GEAR_SLOTS, GearSlot } from './aelmoor/gearSystem';
import { REFORGE_STATS, Reforge, ReforgeState, createReforgeState, planReforge, reforgeBudget, reforgeCost, reforgeMods } from './aelmoor/reforging';

const info = (title: string | undefined, ...lines: string[]): MenuInfo => ({ title, lines });
const item = (label: string, run: () => MenuResult, color?: string): MenuItem => ({ label, run, color });
const statName = (k: SubstatKey) => SUBSTATS[k].name;
const reforgeLine = (r: Reforge) => `${statName(r.from)} -${r.amount} -> ${statName(r.to)} +${r.gain}`;

export class Reforging {

    constructor(private readonly game: DwGame) {}

    private hasStory(): boolean {
        return !!(this.game.story as Partial<typeof this.game.story> | undefined)?.flags;
    }

    get state(): ReforgeState {
        const story = this.game.story;
        story.reforging ??= createReforgeState();
        return story.reforging;
    }

    private pieceKey(slot: GearSlot): string | undefined {
        const worn = this.game.getWorn(slot);
        return worn ? `${slot}:${worn}` : undefined;
    }

    private itemLevel(slot: GearSlot): number {
        const key = this.game.getWorn(slot);
        if (!key) {
            return 0;
        }
        try {
            return this.game.workshop.itemLevelOf({ slot, key, rarity: this.game.wornRarityOf(slot) });
        } catch {
            return 1;
        }
    }

    /** The reforge on what is worn in a slot, if any. */
    reforgeOf(slot: GearSlot): Reforge | undefined {
        const key = this.pieceKey(slot);
        return key ? this.state.pieces[key] : undefined;
    }

    /** Reforges on worn pieces only: a reforged piece in the pack does nothing. */
    mods(): StatMods {
        if (!this.hasStory()) {
            return {};
        }
        return addMods(...GEAR_SLOTS.map((slot) => {
            const r = this.reforgeOf(slot);
            return r ? reforgeMods(r) : {};
        }));
    }

    /** How much of a stat the hero has without this slot's current reforge. */
    private statWithout(slot: GearSlot, stat: SubstatKey): number {
        const total = this.game.ext.derivedMods(this.game.hero)[stat] ?? 0;
        const r = this.reforgeOf(slot);
        const own = r ? reforgeMods(r)[stat] ?? 0 : 0;
        return total - own;
    }

    reforge(slot: GearSlot, from: SubstatKey, to: SubstatKey): string {
        const key = this.pieceKey(slot);
        if (!key) {
            return `Wear something in the ${slot} slot first.`;
        }
        if (!this.game.workshop.atSettlement()) {
            return 'Reforgers work in towns.';
        }
        const ilvl = this.itemLevel(slot);
        const plan = planReforge(ilvl, from, to);
        if (!plan) {
            return 'Pick two different stats.';
        }
        const have = this.statWithout(slot, from);
        if (have < plan.amount) {
            return `Thou hast only ${have} ${statName(from)}; reforging this piece takes ${plan.amount}.`;
        }
        const cost = reforgeCost(ilvl);
        if (this.game.party.gold < cost) {
            return `Reforging this piece costs ${cost} gold.`;
        }
        this.game.party.gold -= cost;
        this.state.pieces[key] = plan;
        this.state.done++;
        playSfx(this.game, 'forge');
        return `Reforged: ${reforgeLine(plan)}.`;
    }

    restore(slot: GearSlot): string {
        const key = this.pieceKey(slot);
        if (!key || !this.state.pieces[key]) {
            return 'That piece is not reforged.';
        }
        this.state.pieces[key] = undefined;
        return 'The piece is restored to how it was forged.';
    }

    root(): MenuNodeFactory {
        return () => ({
            title: 'REFORGE',
            items: [
                ...GEAR_SLOTS.map((slot) => {
                    const worn = this.game.getWorn(slot);
                    const r = this.reforgeOf(slot);
                    return item(`${slot.toUpperCase().padEnd(10)}${!worn ? ' -' : r ? ' *' : ''}`, () => worn ? this.slotMenu(slot) :
                        info(undefined, `Nothing worn in the ${slot} slot.`), worn ? undefined : 'blue');
                }),
                item('ABOUT', () => info('REFORGE',
                    'A reforger in any town moves part of one secondary stat on a worn piece into another.',
                    'Higher item levels move more points, and a tenth is lost in the move.',
                    'Only stats thou already hast can be taken. Reforging again replaces the old reforge; restoring is free.',
                    'A reforge stays with its piece: take it off and the change goes with it.')),
            ],
        });
    }

    private slotMenu(slot: GearSlot): MenuNodeFactory {
        return () => {
            const ilvl = this.itemLevel(slot);
            const r = this.reforgeOf(slot);
            return {
                title: `${slot.toUpperCase()} ILVL ${ilvl}`,
                items: [
                    item(r ? reforgeLine(r).substring(0, 28) : 'NOT REFORGED', () => info(undefined, r ? `Now: ${reforgeLine(r)}.` : 'This piece is as forged.')),
                    item(`TAKE FROM... (${reforgeBudget(ilvl)} PTS)`, () => this.fromMenu(slot)),
                    ...r ? [ item('RESTORE (FREE)', () => info(undefined, this.restore(slot))) ] : [],
                    item(`COST ${reforgeCost(ilvl)}G`, () => info(undefined, 'Paid when the reforge is done.')),
                ],
            };
        };
    }

    private fromMenu(slot: GearSlot): MenuNodeFactory {
        return () => ({
            title: 'TAKE FROM',
            items: REFORGE_STATS.map((from) => {
                const have = this.statWithout(slot, from);
                return item(`${statName(from).padEnd(14)} ${have}`, () => this.toMenu(slot, from), have >= reforgeBudget(this.itemLevel(slot)) ? undefined : 'blue');
            }),
        });
    }

    private toMenu(slot: GearSlot, from: SubstatKey): MenuNodeFactory {
        return () => ({
            title: `${statName(from)} INTO`,
            items: REFORGE_STATS.filter((to) => to !== from).map((to) => {
                const plan = planReforge(this.itemLevel(slot), from, to);
                return item(`${statName(to).padEnd(14)} +${plan?.gain ?? 0}`, () => info(undefined, this.reforge(slot, from, to)));
            }),
        });
    }
}
