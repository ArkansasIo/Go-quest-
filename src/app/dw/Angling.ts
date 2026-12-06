/**
 * Fishing and cooking in the game, with their menus (CRAFTING > FISHING & COOKING).
 * See aelmoor/angling.ts for the rules.
 */
import type { DwGame } from './DwGame';
import { MenuInfo, MenuItem, MenuNodeFactory, MenuResult } from './ExtMenu';
import { playSfx } from './AudioDirector';
import { Rng, defaultRng } from './systems/rng';
import { StatMods, SUBSTATS } from './systems/stats';
import { timeOfDay } from './aelmoor/features';
import {
    AnglingState, BAITS, Cast, FISH, FishDef, JUNK, MAX_ANGLING_SKILL, MAX_COOKING_SKILL, MEALS, MealDef, RODS, anglingSkillGain, canCook,
    cookingSkillGain, createAnglingState, fishHere, getBait, getFish, getMeal, getRod, isWaterTile, landChance, planCast, recordCatch,
    rollWeight, strikeOutcome, tickWellFed,
} from './aelmoor/angling';

const info = (title: string | undefined, ...lines: string[]): MenuInfo => ({ title, lines });
const item = (label: string, run: () => MenuResult, color?: string): MenuItem => ({ label, run, color });
const modsLine = (m: StatMods) => Object.entries(m).map(([ k, v ]) => `${SUBSTATS[k as keyof typeof SUBSTATS].name} +${v}`).join(', ');

const SIGN_TEXT = {
    still: 'The float sits still.',
    ripple: 'Ripples spread around the float...',
    bob: 'The float bobs! A nibble?',
    dive: 'THE FLOAT DIVES UNDER!',
};

export class Angling {

    constructor(private readonly game: DwGame, private readonly rng: Rng = defaultRng) {}

    private hasStory(): boolean {
        return !!(this.game.story as Partial<typeof this.game.story> | undefined)?.flags;
    }

    get state(): AnglingState {
        const story = this.game.story;
        story.angling ??= createAnglingState();
        return story.angling;
    }

    private get bag(): Record<string, number> {
        const save = this.game.ext.save;
        save.materials ??= {};
        return save.materials;
    }

    /** Whether the hero stands beside water (any of the four neighbouring tiles). */
    besideWater(): boolean {
        const map = this.game.getMap();
        const layer = map.getLayerIfExists('tileLayer');
        if (!layer) {
            return false;
        }
        const { mapRow: r, mapCol: c } = this.game.hero;
        return [ [ r - 1, c ], [ r + 1, c ], [ r, c - 1 ], [ r, c + 1 ] ].some(([ rr, cc ]) => {
            if (rr < 0 || cc < 0 || rr >= map.height || cc >= map.width) {
                return false;
            }
            return isWaterTile(layer.getData(rr, cc) - 1);
        });
    }

    private phase() {
        return timeOfDay(this.game.story.clock).phase;
    }

    mods(): StatMods {
        if (!this.hasStory()) {
            return {};
        }
        const fed = this.state.wellFed;
        return fed ? getMeal(fed.meal)?.mods ?? {} : {};
    }

    /** A won fight: Well Fed runs down. */
    onVictory(): string[] {
        if (!this.hasStory()) {
            return [];
        }
        const line = tickWellFed(this.state);
        return line ? [ line ] : [];
    }

    // ------------------------------------------------------------------------------ fishing

    /** Starts a cast, using one bait if one is chosen. */
    startCast(): { ok: true; cast: Cast; bait?: string } | { ok: false; message: string } {
        if (!this.besideWater()) {
            return { ok: false, message: 'Stand beside water to fish.' };
        }
        const s = this.state;
        let bait: string | undefined;
        if (s.bait && (s.baits[s.bait] ?? 0) > 0) {
            bait = s.bait;
            s.baits[bait] = (s.baits[bait] ?? 0) - 1;
        }
        s.totalCasts++;
        const cast = planCast(this.rng, { region: this.game.currentRegion(), phase: this.phase(), skill: s.anglingSkill, bait });
        playSfx(this.game, 'gather');
        return { ok: true, cast, bait };
    }

    /** Strikes at the given step of a cast and resolves the catch. */
    strike(cast: Cast, step: number, bait?: string): string[] {
        const s = this.state;
        const rod = getRod(s.rod);
        const outcome = strikeOutcome(cast, step, rod);
        if (outcome === 'early') {
            return [ 'Thou strikest too soon and spook the fish away.' ];
        }
        if (outcome === 'late') {
            return [ 'Too slow! Something stole the bait.' ];
        }
        if (cast.junkId) {
            const junk = JUNK.find((j) => j.id === cast.junkId) ?? JUNK[0];
            s.junk++;
            this.game.party.gold += junk.gold;
            return [ `Thou reelest in... ${junk.name}.`, junk.gold > 2 ? `It is worth ${junk.gold} gold!` : 'Into the bag it goes, for what it is worth.' ];
        }
        const fish = getFish(cast.fishId ?? '') ?? FISH[0];
        if (this.rng() > landChance(fish, s.anglingSkill, rod)) {
            playSfx(this.game, 'missed1');
            return [ `A ${fish.name} on the line! It fights hard...`, 'Snap! The line breaks and it gets away.' ];
        }
        const kg = rollWeight(this.rng, fish, getBait(bait));
        return this.land(fish, kg);
    }

    private land(fish: FishDef, kg: number): string[] {
        const s = this.state;
        const { firstCatch, record } = recordCatch(s, fish, kg);
        this.bag[`fish_${fish.slot}`] = (this.bag[`fish_${fish.slot}`] ?? 0) + 1;
        const gain = anglingSkillGain(fish, s.anglingSkill);
        s.anglingSkill = Math.min(MAX_ANGLING_SKILL, s.anglingSkill + gain);
        playSfx(this.game, 'craftSuccess');
        const lines = [ `Thou landest a ${fish.name}: ${kg.toFixed(2)} kg!` ];
        if (firstCatch) {
            lines.push('A new species for thy fishing journal!');
        } else if (record) {
            lines.push('A new personal best!');
        }
        if (gain) {
            lines.push(`Angling skill ${s.anglingSkill}.`);
        }
        return lines;
    }

    private castMenu(cast: Cast, bait: string | undefined, step: number): MenuNodeFactory {
        return () => {
            const sign = cast.signs[Math.min(step, cast.signs.length - 1)];
            const rod = getRod(this.state.rod);
            // past the dive and the rod's window, the chance is gone
            const gone = step > cast.biteAt + rod.window;
            return {
                title: gone ? 'THE FLOAT IS EMPTY' : SIGN_TEXT[sign].substring(0, 26),
                items: gone ? [
                    item('REEL IN', () => info(undefined, 'Too slow! Something stole the bait.')),
                ] : [
                    item('WAIT...', () => this.castMenu(cast, bait, step + 1)),
                    item('STRIKE!', () => info(undefined, ...this.strike(cast, step, bait)), 'yellow'),
                    item('REEL IN', () => info(undefined, 'Thou reelest in thy line.')),
                ],
            };
        };
    }

    // ------------------------------------------------------------------------------ cooking

    cook(meal: MealDef): string {
        const s = this.state;
        if (s.cookingSkill < meal.minSkill) {
            return `Thou needest cooking skill ${meal.minSkill} for ${meal.name}.`;
        }
        if (!canCook(this.bag, meal)) {
            return `Not enough ingredients for ${meal.name}.`;
        }
        meal.needs.forEach((n) => {
            this.bag[n.id] = (this.bag[n.id] ?? 0) - n.count;
        });
        s.meals[meal.id] = (s.meals[meal.id] ?? 0) + 1;
        const gain = cookingSkillGain(meal, s.cookingSkill);
        s.cookingSkill = Math.min(MAX_COOKING_SKILL, s.cookingSkill + gain);
        playSfx(this.game, 'craftSuccess');
        return `Thou cookest ${meal.name}.${gain ? ` Cooking skill ${s.cookingSkill}.` : ''}`;
    }

    eat(mealId: string): string {
        const s = this.state;
        const meal = getMeal(mealId);
        if (!meal || (s.meals[mealId] ?? 0) <= 0) {
            return 'Thou hast none of that.';
        }
        s.meals[mealId] = (s.meals[mealId] ?? 0) - 1;
        s.wellFed = { meal: mealId, fights: meal.fights };
        playSfx(this.game, 'buff');
        return `Well Fed: ${modsLine(meal.mods)} for ${meal.fights} won fights.`;
    }

    private ingredientsLine(meal: MealDef): string {
        return meal.needs.map((n) => {
            const fish = FISH.find((f) => `fish_${f.slot}` === n.id);
            return `${n.count}x ${fish?.name ?? n.id.replace('_', ' ').toUpperCase()} (${this.bag[n.id] ?? 0})`;
        }).join(', ');
    }

    // ------------------------------------------------------------------------------ menus

    root(): MenuNodeFactory {
        return () => {
            const s = this.state;
            const fed = s.wellFed ? getMeal(s.wellFed.meal) : undefined;
            return {
                title: 'FISHING & COOKING',
                items: [
                    item('CAST LINE', () => {
                        const r = this.startCast();
                        return r.ok ? this.castMenu(r.cast, r.bait, 0) : info(undefined, r.message);
                    }, 'yellow'),
                    item(`FISHING JOURNAL (${Object.keys(s.journal).length}/${FISH.length})`, () => this.journalMenu()),
                    item(`TACKLE: ${getRod(s.rod).name.toUpperCase()}`, () => this.tackleMenu()),
                    item(`BAIT: ${s.bait ? `${getBait(s.bait)?.name.toUpperCase()} x${s.baits[s.bait] ?? 0}` : 'NONE'}`.substring(0, 28), () => this.baitMenu()),
                    item('COOK A MEAL', () => this.cookMenu()),
                    item(`MEALS CARRIED (${Object.values(s.meals).reduce((a, b) => a + b, 0)})`, () => this.mealsMenu()),
                    item(fed ? `WELL FED (${s.wellFed?.fights} FIGHTS)` : 'NOT WELL FED', () => info(undefined,
                        fed ? `${fed.name}: ${modsLine(fed.mods)}.` : 'Eat a meal for a buff that lasts a number of won fights.')),
                    item('BITING HERE', () => {
                        const here = fishHere({ region: this.game.currentRegion(), phase: this.phase(), skill: s.anglingSkill });
                        return info('BITING HERE', `Time: ${this.phase().toUpperCase()}.`,
                            ...here.map((f) => s.journal[f.id] ? f.name : '??? (not yet caught)'));
                    }),
                    item('ABOUT', () => info('FISHING & COOKING',
                        'Stand beside water and CAST LINE. WAIT while the float sits, ripples and bobs; STRIKE when it DIVES.',
                        'Strike too soon and the fish flees; too late and it takes the bait. Better rods give a moment longer.',
                        'Some fish bite only by day, at night or at dawn and dusk, and each region has its own.',
                        `Angling skill ${s.anglingSkill}/${MAX_ANGLING_SKILL}, cooking ${s.cookingSkill}/${MAX_COOKING_SKILL}.`,
                        'Catches go into thy materials. Cook them with herbs into meals: one meal at a time keeps thee Well Fed.')),
                ],
            };
        };
    }

    private journalMenu(): MenuNodeFactory {
        return () => ({
            title: 'FISHING JOURNAL',
            items: FISH.map((f) => {
                const rec = this.state.journal[f.id];
                return rec ?
                    item(`${f.name.padEnd(14)} x${rec.caught} ${rec.bestKg.toFixed(1)}KG`.substring(0, 28), () => info(f.name.toUpperCase(),
                        `Caught ${rec.caught}. Best ${rec.bestKg.toFixed(2)} kg (up to ${f.kg[1]} kg).`,
                        `Bites: ${f.time === 'any' ? 'any time' : f.time === 'twilight' ? 'dawn and dusk' : `by ${f.time}`}.`,
                        `Waters: ${f.regions.length ? f.regions.join(', ') : 'everywhere'}.`)) :
                    item('???', () => info('???', `Needs angling skill ${f.minSkill}.`, f.regions.length ? `Found in ${f.regions[0]} waters.` : 'Found everywhere.'), 'blue');
            }),
        });
    }

    private tackleMenu(): MenuNodeFactory {
        return () => ({
            title: 'TACKLE',
            items: RODS.map((rod) => {
                const s = this.state;
                const owned = s.rodsOwned.includes(rod.id);
                const label = `${s.rod === rod.id ? '*' : ' '}${rod.name.padEnd(15)} ${owned ? 'OWNED' : `${rod.price}G`}`;
                return item(label, () => {
                    if (owned) {
                        s.rod = rod.id;
                        return info(undefined, `Thou now fishest with the ${rod.name}.`);
                    }
                    if (!this.game.workshop.atSettlement()) {
                        return info(undefined, 'Rods are sold in towns.');
                    }
                    if (this.game.party.gold < rod.price) {
                        return info(undefined, `The ${rod.name} costs ${rod.price} gold.`);
                    }
                    this.game.party.gold -= rod.price;
                    s.rodsOwned.push(rod.id);
                    s.rod = rod.id;
                    playSfx(this.game, 'coin');
                    return info(undefined, `Thou buyest the ${rod.name}: +${rod.power} landing${rod.window ? ', a moment longer to strike' : ''}.`);
                });
            }),
        });
    }

    private baitMenu(): MenuNodeFactory {
        return () => {
            const s = this.state;
            return {
                title: 'BAIT',
                items: [
                    item(`${s.bait ? ' ' : '*'}NO BAIT`, () => {
                        delete s.bait;
                        return info(undefined, 'Thou fishest without bait.');
                    }),
                    ...BAITS.map((b) => item(`${s.bait === b.id ? '*' : ' '}${b.name.padEnd(14)} x${s.baits[b.id] ?? 0}`, () => () => ({
                        title: b.name.toUpperCase(),
                        items: [
                            item('USE THIS BAIT', () => {
                                s.bait = b.id;
                                return info(undefined, `${b.name}: ${b.blurb}`);
                            }),
                            item(`BUY 10 FOR ${b.price * 10}G`, () => {
                                if (!this.game.workshop.atSettlement()) {
                                    return info(undefined, 'Bait is sold in towns.');
                                }
                                if (this.game.party.gold < b.price * 10) {
                                    return info(undefined, `Ten cost ${b.price * 10} gold.`);
                                }
                                this.game.party.gold -= b.price * 10;
                                s.baits[b.id] = (s.baits[b.id] ?? 0) + 10;
                                playSfx(this.game, 'coin');
                                return info(undefined, `Thou now hast ${s.baits[b.id]} ${b.name}.`);
                            }),
                        ],
                    }))),
                ],
            };
        };
    }

    private cookMenu(): MenuNodeFactory {
        return () => ({
            title: `COOKING ${this.state.cookingSkill}`,
            items: MEALS.map((m) => {
                const known = this.state.cookingSkill >= m.minSkill;
                const ok = known && canCook(this.bag, m);
                return item(`${(known ? m.name : '???').padEnd(22).substring(0, 22)} ${ok ? 'OK' : '--'}`, () => () => ({
                    title: known ? m.name.toUpperCase().substring(0, 24) : '???',
                    items: [
                        item('INGREDIENTS', () => info(undefined, known ? this.ingredientsLine(m) : `Needs cooking skill ${m.minSkill}.`)),
                        item('EFFECT', () => info(undefined, `${modsLine(m.mods)} for ${m.fights} won fights.`)),
                        item('COOK', () => info(undefined, this.cook(m)), 'yellow'),
                    ],
                }), ok ? undefined : 'blue');
            }),
        });
    }

    private mealsMenu(): MenuNodeFactory {
        return () => {
            const carried = MEALS.filter((m) => (this.state.meals[m.id] ?? 0) > 0);
            return {
                title: 'MEALS CARRIED',
                items: carried.length ? carried.map((m) => item(`${m.name.padEnd(22).substring(0, 22)} x${this.state.meals[m.id]}`,
                    () => info(undefined, this.eat(m.id)))) : [ item('Nothing cooked yet.', () => undefined) ],
            };
        };
    }
}
