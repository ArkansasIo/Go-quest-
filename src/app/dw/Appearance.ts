/**
 * The appearance collection, transmog and outfits in the game, with their menus
 * (CHARACTER > APPEARANCE & TRANSMOG). See aelmoor/appearance.ts for the rules.
 */
import type { DwGame } from './DwGame';
import { MenuInfo, MenuItem, MenuNodeFactory, MenuResult } from './ExtMenu';
import { playSfx } from './AudioDirector';
import { GEAR_SLOTS, GearSlot, findGear, gearTable } from './aelmoor/gearSystem';
import {
    AppearanceState, COLLECTION_MILESTONES, LookKey, MAX_OUTFITS, Outfit, TRANSMOG_PRICE, claimableMilestones, collectLooks, createAppearanceState,
    hasLook, lookKey, looksForSlot, missingLooks, nextMilestone, saveOutfit,
} from './aelmoor/appearance';

const info = (title: string | undefined, ...lines: string[]): MenuInfo => ({ title, lines });
const item = (label: string, run: () => MenuResult, color?: string): MenuItem => ({ label, run, color });

export class Appearance {

    constructor(private readonly game: DwGame) {}

    private hasStory(): boolean {
        return !!(this.game.story as Partial<typeof this.game.story> | undefined)?.flags;
    }

    get state(): AppearanceState {
        const story = this.game.story;
        story.appearance ??= createAppearanceState();
        return story.appearance;
    }

    private displayName(slot: GearSlot, key: string): string {
        try {
            return gearTable(this.game.getEquipment(), slot)[key]?.displayName ?? key;
        } catch {
            return key;
        }
    }

    /** Every look the hero owns right now: worn, carried and in the vault. */
    ownedLooks(): LookKey[] {
        const looks: LookKey[] = [];
        GEAR_SLOTS.forEach((slot) => {
            const worn = this.game.getWorn(slot);
            if (worn) {
                looks.push(lookKey(slot, worn));
            }
        });
        this.game.armory.forEach((g) => looks.push(lookKey(g.slot, g.key)));
        const vault = this.game.story.bank?.vault ?? [];
        vault.filter((v) => v.kind === 'gear').forEach((v) => {
            try {
                const owned = findGear(this.game.getEquipment(), v.ref);
                if (owned) {
                    looks.push(lookKey(owned.slot, v.ref));
                }
            } catch {
                // equipment tables not loaded
            }
        });
        return looks;
    }

    /** Adds whatever the hero owns to the collection; returns how many looks were new. */
    collect(): number {
        if (!this.hasStory()) {
            return 0;
        }
        return collectLooks(this.state, this.ownedLooks()).length;
    }

    /** New looks after a fight (gear drops). */
    onVictory(): string[] {
        const fresh = this.collect();
        const claim = this.hasStory() ? claimableMilestones(this.state) : [];
        const lines = fresh ? [ `${fresh} new look${fresh > 1 ? 's' : ''} added to thy appearance collection.` ] : [];
        if (claim.length) {
            lines.push('An appearance milestone awaits: CHARACTER > APPEARANCE & TRANSMOG.');
        }
        return lines;
    }

    /** The look a slot shows: the transmog if one is set, else what is worn. */
    shownLook(slot: GearSlot): string | undefined {
        const worn = this.game.getWorn(slot);
        const t = this.hasStory() ? this.state.transmog[slot] : undefined;
        return t && worn && hasLook(this.state, slot, t) ? t : worn;
    }

    /** One-line looks for inspect cards. */
    looksSummary(): string[] {
        return GEAR_SLOTS.filter((s) => this.game.getWorn(s)).map((s) => {
            const shown = this.shownLook(s) ?? '';
            const worn = this.game.getWorn(s) ?? '';
            return `${s.toUpperCase()}: ${this.displayName(s, shown)}${shown !== worn ? ' (transmog)' : ''}`;
        });
    }

    setTransmog(slot: GearSlot, key: string | undefined): string {
        const s = this.state;
        if (!key) {
            s.transmog[slot] = undefined;
            return `Thy ${slot} shows its true look again.`;
        }
        if (!this.game.getWorn(slot)) {
            return `Wear something in the ${slot} slot first.`;
        }
        if (!hasLook(s, slot, key)) {
            return 'That look is not in thy collection.';
        }
        if (s.transmog[slot] === key) {
            return 'That look is shown already.';
        }
        if (!this.game.workshop.atSettlement()) {
            return 'Transmogrifiers work in towns.';
        }
        if (this.game.party.gold < TRANSMOG_PRICE) {
            return `A new look costs ${TRANSMOG_PRICE} gold.`;
        }
        this.game.party.gold -= TRANSMOG_PRICE;
        s.transmog[slot] = key;
        playSfx(this.game, 'equip');
        return `Thy ${slot} now looks like ${this.displayName(slot, key)}.`;
    }

    currentOutfit(name: string): Outfit {
        const w = this.game.heroSystems.wardrobe;
        const looks = Object.fromEntries(Object.entries(this.state.transmog).filter(([ , key ]) => !!key));
        return { name, looks, armorDye: w.armorDye, weaponDye: w.weaponDye, weaponLook: w.weaponLook };
    }

    wearOutfit(outfit: Outfit): string {
        const s = this.state;
        const missing = missingLooks(s, outfit);
        s.transmog = {};
        (Object.entries(outfit.looks) as [ GearSlot, string ][]).forEach(([ slot, key ]) => {
            if (hasLook(s, slot, key)) {
                s.transmog[slot] = key;
            }
        });
        const w = this.game.heroSystems.wardrobe;
        // dyes only if still owned
        w.armorDye = outfit.armorDye && w.dyes.includes(outfit.armorDye) ? outfit.armorDye : undefined;
        w.weaponDye = outfit.weaponDye && w.dyes.includes(outfit.weaponDye) ? outfit.weaponDye : undefined;
        w.weaponLook = outfit.weaponLook;
        playSfx(this.game, 'equip');
        return `Thou puttest on "${outfit.name}".${missing.length ? ` ${missing.length} look(s) are missing.` : ''}`;
    }

    claimMilestones(): string[] {
        const s = this.state;
        const ready = claimableMilestones(s);
        if (!ready.length) {
            const next = nextMilestone(s);
            return [ next ? `${next.count - s.collected.length} more looks for ${next.title}.` : 'Every milestone claimed!' ];
        }
        const save = this.game.ext.save;
        save.extraTitles ??= [];
        return ready.map((m) => {
            s.claimed.push(m.count);
            this.game.party.gold += m.gold;
            if (!save.extraTitles.includes(m.title)) {
                save.extraTitles.push(m.title);
            }
            playSfx(this.game, 'coin');
            return `${m.count} looks: title ${m.title} and ${m.gold} gold!`;
        });
    }

    // ------------------------------------------------------------------------------ menus

    root(): MenuNodeFactory {
        return () => {
            this.collect();
            const s = this.state;
            const ready = claimableMilestones(s).length;
            return {
                title: 'APPEARANCE',
                items: [
                    item(`COLLECTION (${s.collected.length} LOOKS)`, () => this.collectionMenu()),
                    item('TRANSMOG A SLOT', () => this.slotsMenu()),
                    item(`OUTFITS (${s.outfits.length}/${MAX_OUTFITS})`, () => this.outfitsMenu()),
                    item(ready ? `CLAIM MILESTONES (${ready})` : 'MILESTONES', () => info('MILESTONES', ...this.claimMilestones(),
                        ...COLLECTION_MILESTONES.map((m) => `${s.claimed.includes(m.count) ? '[X]' : '[ ]'} ${m.count}: ${m.title}`)), ready ? 'yellow' : undefined),
                    item('WARDROBE, DYES & BARBER', () => this.game.heroSystems.wardrobeRoot()),
                    item('MY LOOK', () => info('MY LOOK', ...this.looksSummary().length ? this.looksSummary() : [ 'Nothing worn.' ])),
                    item('ABOUT', () => info('APPEARANCE',
                        'Every piece of gear thou hast owned adds its look to thy collection, even after thou sellest it.',
                        `A transmogrifier in any town makes a slot show another collected look of that slot for ${TRANSMOG_PRICE} gold.`,
                        'Outfits save thy looks and dyes together; put one on anywhere, for free.',
                        'Looks are only for show: thy real gear still does the fighting.')),
                ],
            };
        };
    }

    private collectionMenu(): MenuNodeFactory {
        return () => ({
            title: 'COLLECTION',
            items: GEAR_SLOTS.map((slot) => {
                const looks = looksForSlot(this.state, slot);
                return item(`${slot.toUpperCase().padEnd(10)} ${looks.length}`, () => info(`${slot.toUpperCase()} LOOKS`,
                    ...looks.length ? looks.slice(0, 14).map((k) => this.displayName(slot, k)) : [ 'None yet.' ],
                    ...looks.length > 14 ? [ `...and ${looks.length - 14} more.` ] : []));
            }),
        });
    }

    private slotsMenu(): MenuNodeFactory {
        return () => ({
            title: 'TRANSMOG',
            items: GEAR_SLOTS.map((slot) => {
                const worn = this.game.getWorn(slot);
                const shown = this.shownLook(slot);
                const label = `${slot.toUpperCase().padEnd(10)}${worn ? shown !== worn ? ' *' : '' : ' -'}`;
                return item(label, () => worn ? this.slotMenu(slot) : info(undefined, `Nothing worn in the ${slot} slot.`), worn ? undefined : 'blue');
            }),
        });
    }

    private slotMenu(slot: GearSlot): MenuNodeFactory {
        return () => ({
            title: `${slot.toUpperCase()} LOOK`,
            items: [
                item('SHOW TRUE LOOK', () => info(undefined, this.setTransmog(slot, undefined))),
                ...looksForSlot(this.state, slot).map((key) => item(
                    `${this.state.transmog[slot] === key ? '*' : ' '}${this.displayName(slot, key)}`.substring(0, 26),
                    () => info(undefined, this.setTransmog(slot, key)))),
            ],
        });
    }

    private outfitsMenu(): MenuNodeFactory {
        return () => {
            const s = this.state;
            return {
                title: 'OUTFITS',
                items: [
                    ...s.outfits.map((o) => item(o.name, () => () => ({
                        title: o.name,
                        items: [
                            item('PUT ON', () => info(undefined, this.wearOutfit(o)), 'yellow'),
                            item('SAVE CURRENT LOOK HERE', () => info(undefined, saveOutfit(s, this.currentOutfit(o.name)).message)),
                            item('DELETE', () => {
                                s.outfits = s.outfits.filter((x) => x !== o);
                                return info(undefined, `Outfit "${o.name}" deleted.`);
                            }, 'red'),
                        ],
                    }))),
                    ...s.outfits.length < MAX_OUTFITS ? [ item('SAVE CURRENT LOOK', () =>
                        info(undefined, saveOutfit(s, this.currentOutfit(`OUTFIT ${s.outfits.length + 1}`)).message)) ] : [],
                ],
            };
        };
    }
}
