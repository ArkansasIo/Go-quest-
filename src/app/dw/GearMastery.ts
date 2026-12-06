/**
 * The stat overhaul in the game: the stat sheet (attributes, sub-attributes, offence, conditional
 * damage, defence and resistances), slot enhancement +0 to +100 for all 12 slots, and legendary
 * gear powers. See systems/attributes.ts, systems/slotEnhancement.ts, systems/gearPowers.ts and
 * docs/STATS_AND_EFFECTS.md.
 */
import type { DwGame } from './DwGame';
import { MenuInfo, MenuItem, MenuNodeFactory, MenuResult } from './ExtMenu';
import { Rng, defaultRng } from './systems/rng';
import { STAT_CATEGORIES, SUBSTATS, StatCategory, StatMods, addMods, statsInCategory } from './systems/stats';
import { ATTRIBUTES, ATTRIBUTE_KEYS, attributeMods } from './systems/attributes';
import { STAT_SLOTS, StatSlot, slotImplicitMods } from './systems/slotStats';
import {
    MAX_ENHANCE, SlotEnhancementState, createSlotEnhancementState, enhanceChance, enhanceCost, enhanceLevel, enhancementMods, slotEnhanceMods,
    tryEnhance,
} from './systems/slotEnhancement';
import {
    GearPower, GearPowerState, POWER_IMPRINT_COST, PowerAction, PowerTrigger, activePowers, createGearPowerState, firePowers, getPower,
    imprintPower, powerMods, powersForSlot,
} from './systems/gearPowers';
import { GEAR_SLOTS, SLOT_LABEL } from './aelmoor/gearSystem';

const info = (title: string | undefined, ...lines: string[]): MenuInfo => ({ title, lines });
const item = (label: string, run: () => MenuResult, color?: string): MenuItem => ({ label, run, color });
const pad = (text: string, width: number): string => text.length >= width ? text.substring(0, width) : text + ' '.repeat(width - text.length);

export interface GearMasteryState {
    enhance: SlotEnhancementState;
    powers: GearPowerState;
    /** Enhancement stones, won in battle. */
    stones: number;
}

export const createGearMasteryState = (): GearMasteryState => ({
    enhance: createSlotEnhancementState(), powers: createGearPowerState(), stones: 0,
});

/** One fired power, for the battle to carry out. */
export interface FiredPower {
    power: GearPower;
    action: PowerAction;
}

/** Formats a stat value with its unit. */
export const formatStat = (key: keyof typeof SUBSTATS, value: number): string => {
    const v = Math.round(value * 10) / 10;
    return `${v}${SUBSTATS[key].unit === '%' ? '%' : ''}`;
};

export class GearMastery {

    constructor(private readonly game: DwGame) {}

    private hasStory(): boolean {
        return !!(this.game.story as Partial<typeof this.game.story> | undefined)?.flags;
    }

    get state(): GearMasteryState {
        const story = this.game.story;
        story.gearMastery ??= createGearMasteryState();
        return story.gearMastery;
    }

    /** Slots that hold gear right now (the 10 gear slots plus relic and artifact). */
    wornSlots(): StatSlot[] {
        const out: StatSlot[] = [];
        for (const slot of GEAR_SLOTS) {
            try {
                if (this.game.getWorn(slot)) {
                    out.push(slot);
                }
            } catch {
                // equipment not loaded (tests)
            }
        }
        const save = (this.game as Partial<DwGame>).ext?.save as { artifact?: unknown; relic?: unknown } | undefined;
        if (save?.relic) {
            out.push('relic');
        }
        if (save?.artifact) {
            out.push('artifact');
        }
        return out;
    }

    powers(): GearPower[] {
        return this.hasStory() ? activePowers(this.state.powers, this.wornSlots()) : [];
    }

    /** Enhancement levels and passive powers. */
    mods(): StatMods {
        if (!this.hasStory()) {
            return {};
        }
        const worn = this.wornSlots();
        return addMods(enhancementMods(this.state.enhance, worn), powerMods(activePowers(this.state.powers, worn)));
    }

    // ------------------------------------------------------------------------------ combat

    /** Powers that fire on a combat trigger. */
    fire(trigger: PowerTrigger, rng: Rng = defaultRng): FiredPower[] {
        return firePowers(this.powers(), trigger, rng).map((power) => ({ power, action: power.action ?? {} }));
    }

    /** Called when a battle is won: sometimes an enhancement stone (bosses always give 3). */
    onVictory(boss: boolean, rng: Rng = defaultRng): string[] {
        if (!this.hasStory()) {
            return [];
        }
        const found = boss ? 3 : rng() < 0.35 ? 1 : 0;
        if (!found) {
            return [];
        }
        this.state.stones += found;
        return [ `Thou findest ${found} enhancement stone${found > 1 ? 's' : ''}.` ];
    }

    // ------------------------------------------------------------------------------ enhancement

    enhance(slot: StatSlot, rng: Rng = defaultRng): { ok: boolean; message: string } {
        const s = this.state;
        const level = enhanceLevel(s.enhance, slot);
        if (level >= MAX_ENHANCE) {
            return { ok: false, message: `Already +${MAX_ENHANCE}.` };
        }
        const cost = enhanceCost(level);
        if (s.stones < cost.stones) {
            return { ok: false, message: `Needs ${cost.stones} enhancement stones (thou hast ${s.stones}).` };
        }
        if (this.game.party.gold < cost.gold) {
            return { ok: false, message: `Needs ${cost.gold} gold.` };
        }
        s.stones -= cost.stones;
        this.game.party.gold -= cost.gold;
        return tryEnhance(s.enhance, slot, rng);
    }

    // ------------------------------------------------------------------------------ menus

    root(): MenuNodeFactory {
        return () => ({
            title: 'STATS & GEAR POWER',
            items: [
                item('STAT SHEET', () => this.sheetMenu()),
                item('ATTRIBUTES', () => this.attributesInfo()),
                item(`ENHANCE SLOTS (${this.state.stones} STONES)`, () => this.enhanceMenu()),
                item('LEGENDARY POWERS', () => this.powersMenu()),
                item('SLOT IMPLICITS', () => this.implicitsInfo()),
                item('HOW IT WORKS', () => info('STATS & GEAR POWER',
                    'Six attributes grant sub-attributes. Gear rolls stats from its slot\'s pool and carries an implicit line.',
                    'Enhance each slot +0 to +100 with stones and gold. Past +20 it can fail, but never loses a level.',
                    'Every 10th level is a milestone. Imprint one legendary power per slot.')),
            ],
        });
    }

    private sheetMenu(): MenuNodeFactory {
        return () => ({
            title: 'STAT SHEET',
            items: STAT_CATEGORIES.map((cat) => item(cat, () => this.categoryInfo(cat))),
        });
    }

    private categoryInfo(category: StatCategory): MenuInfo {
        const mods = this.game.getExtMods();
        const keys = statsInCategory(category);
        const lines = keys.map((k) => `${pad(SUBSTATS[k].name, 15)}${formatStat(k, mods[k] ?? 0)}`);
        return info(category, ...lines);
    }

    private attributesInfo(): MenuInfo {
        const mods = this.game.getExtMods();
        return info('ATTRIBUTES', ...ATTRIBUTE_KEYS.flatMap((key) => {
            const a = ATTRIBUTES[key];
            const points = Math.round(mods[key] ?? 0);
            const granted = attributeMods({ [key]: points });
            const sub = Object.entries(granted).map(([ k, v ]) => `${SUBSTATS[k as keyof typeof SUBSTATS].name} +${formatStat(k as keyof typeof SUBSTATS, v)}`).join(', ');
            return [ `${a.name} ${points}: ${a.description}`, `  ${sub || 'nothing yet'}` ];
        }));
    }

    private enhanceMenu(): MenuNodeFactory {
        return () => ({
            title: `ENHANCE (${this.state.stones} STONES)`,
            items: STAT_SLOTS.map((slot) => {
                const level = enhanceLevel(this.state.enhance, slot);
                return item(`${pad(SLOT_LABEL[slot], 10)} +${level}`, () => () => this.enhanceSlotNode(slot));
            }),
        });
    }

    private enhanceSlotNode(slot: StatSlot) {
        const s = this.state;
        const level = enhanceLevel(s.enhance, slot);
        const cost = enhanceCost(level);
        const chance = enhanceChance(level, s.enhance.failstacks[slot] ?? 0);
        const now = slotEnhanceMods(slot, level);
        const describe = (m: StatMods) => Object.entries(m).map(([ k, v ]) => `${SUBSTATS[k as keyof typeof SUBSTATS].name} +${formatStat(k as keyof typeof SUBSTATS, v)}`).join(', ');
        return {
            title: `${SLOT_LABEL[slot]} +${level}/${MAX_ENHANCE}`,
            items: [
                item(level >= MAX_ENHANCE ? 'FULLY ENHANCED' : `ENHANCE: ${chance}% (${cost.stones} ST, ${cost.gold}G)`, () => {
                    const r = this.enhance(slot);
                    return info(undefined, r.message);
                }),
                item('CURRENT BONUS', () => info(`${SLOT_LABEL[slot]} +${level}`, describe(now) || 'No bonus yet.',
                    this.wornSlots().includes(slot) ? 'Active: the slot holds gear.' : 'Inactive until gear is worn in this slot.')),
            ],
        };
    }

    private powersMenu(): MenuNodeFactory {
        return () => ({
            title: 'LEGENDARY POWERS',
            items: STAT_SLOTS.map((slot) => {
                const id = this.state.powers.imprints[slot];
                return item(`${pad(SLOT_LABEL[slot], 10)} ${getPower(id)?.name ?? '-'}`.substring(0, 30), () => () => this.slotPowersNode(slot));
            }),
        });
    }

    private slotPowersNode(slot: StatSlot) {
        const level = this.game.hero.level;
        return {
            title: `${SLOT_LABEL[slot]} POWERS`,
            items: powersForSlot(slot).map((p) => {
                const imprinted = this.state.powers.imprints[slot] === p.id;
                return item(`${p.name} L${p.level}`.substring(0, 28), () => () => ({
                    title: p.name,
                    items: [
                        item('DETAILS', () => info(p.name, p.description, `Slot: ${SLOT_LABEL[slot]}. Needs level ${p.level}.`,
                            imprinted ? 'Imprinted.' : level < p.level ? `Unlocks at level ${p.level}.` : `Imprint for ${POWER_IMPRINT_COST} gold.`)),
                        item(`IMPRINT (${POWER_IMPRINT_COST}G)`, () => this.buyImprint(p.id)),
                    ],
                }), imprinted ? 'blue' : level < p.level ? 'red' : undefined);
            }),
        };
    }

    /** Pays for and imprints a power. */
    buyImprint(powerId: string): MenuInfo {
        if (this.game.party.gold < POWER_IMPRINT_COST) {
            return info(undefined, `Needs ${POWER_IMPRINT_COST} gold.`);
        }
        const r = imprintPower(this.state.powers, powerId, this.game.hero.level);
        if (r.ok) {
            this.game.party.gold -= POWER_IMPRINT_COST;
        }
        return info(undefined, r.message);
    }

    private implicitsInfo(): MenuInfo {
        return info('SLOT IMPLICITS (TIER 6)', ...STAT_SLOTS.map((slot) => {
            const m = slotImplicitMods(slot, 6);
            return `${pad(SLOT_LABEL[slot], 10)}${Object.entries(m).map(([ k, v ]) => `${SUBSTATS[k as keyof typeof SUBSTATS].name} ${formatStat(k as keyof typeof SUBSTATS, v)}`).join(', ')}`;
        }));
    }
}
