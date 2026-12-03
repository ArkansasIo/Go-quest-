/**
 * The 125 classed materials in the game: gathering and monster drops, the refinery,
 * transmutation, forging gear from refined materials, and the codex menus.
 * See aelmoor/materialClasses.ts.
 */
import type { DwGame } from './DwGame';
import { MenuInfo, MenuItem, MenuNodeFactory, MenuResult } from './ExtMenu';
import { playSfx } from './AudioDirector';
import { defaultRng, Rng } from './systems/rng';
import { contentLevel } from './systems/professions';
import { gearTable } from './aelmoor/gearSystem';
import { rarityName } from './aelmoor/rarity';
import {
    Bag, CLASS_MATERIALS, FORGE_PATTERNS, ForgePattern, GATHER_SUBCLASSES, GRADES, MATERIAL_CLASSES, MAX_GRADE, REFINE_RECIPES, RefineRecipe,
    TRANSMUTE_COST, canForge, canRefine, classMaterialId, count, dropSubclasses, forgedGearLevel, forgedRarity, getClassMaterial, getSubclass,
    gradeForLevel, refine, spendForge, subclassesOf, transmute,
} from './aelmoor/materialClasses';

const info = (title: string | undefined, ...lines: string[]): MenuInfo => ({ title, lines });
const item = (label: string, run: () => MenuResult, color?: string): MenuItem => ({ label, run, color });
const pad = (text: string, width: number): string => text.length >= width ? text.substring(0, width) : text + ' '.repeat(width - text.length);

export class MaterialCodex {

    constructor(private readonly game: DwGame) {}

    private get bag(): Bag {
        return this.game.ext.save.materials as Bag;
    }

    private give(id: string, n: number): string {
        this.bag[id] = count(this.bag, id) + n;
        return `${getClassMaterial(id)?.name ?? id}${n > 1 ? ` x${n}` : ''}`;
    }

    private heroGrade(): number {
        return gradeForLevel(contentLevel(this.game.hero.level));
    }

    // ------------------------------------------------------------------------------ sources

    /** Extra classed materials from a gathering attempt. */
    onGather(professionId: string, rng: Rng = defaultRng): string[] {
        const subs = GATHER_SUBCLASSES[professionId] as string[] | undefined;
        if (!subs) {
            return [];
        }
        // the first subclass is common, the last rare
        const roll = rng();
        const idx = roll < 0.45 ? 0 : roll < 0.95 ? 1 + Math.floor(rng() * Math.max(1, subs.length - 2)) : subs.length - 1;
        const grade = Math.min(MAX_GRADE, this.heroGrade() + (rng() < 0.06 ? 1 : 0));
        return [ `Also: ${this.give(classMaterialId(subs[Math.min(idx, subs.length - 1)], grade), 1 + (rng() < 0.3 ? 1 : 0))}.` ];
    }

    /** Monster parts and arcane materials after a won fight. */
    onVictory(opts: { boss: boolean; night: boolean; sky: boolean; level: number }, rng: Rng = defaultRng): string[] {
        const subs = dropSubclasses(opts);
        const grade = gradeForLevel(opts.level);
        const lines: string[] = [];
        if (rng() < (opts.boss ? 1 : 0.3)) {
            const pool = opts.boss ? subs.filter((s) => getSubclass(s)?.cls === 'ARCANE') : subs;
            const sub = pool[Math.floor(rng() * pool.length)] ?? subs[0];
            lines.push(`Thou gatherest ${this.give(classMaterialId(sub, Math.min(MAX_GRADE, grade + (opts.boss && rng() < 0.25 ? 1 : 0))), opts.boss ? 2 : 1)}.`);
        }
        return lines;
    }

    // ------------------------------------------------------------------------------ menus

    root(): MenuNodeFactory {
        return () => ({
            title: 'MATERIAL CODEX',
            items: [
                ...MATERIAL_CLASSES.map((cls) => {
                    const owned = CLASS_MATERIALS.filter((m) => m.cls === cls && count(this.bag, m.id) > 0).length;
                    return item(`${pad(cls, 10)} ${owned}/25`, () => this.classMenu(cls));
                }),
                item('REFINERY', () => this.refineryMenu()),
                item('TRANSMUTE', () => this.transmuteMenu()),
                item('FORGE GEAR', () => this.forgeMenu()),
                item('ABOUT', () => info('MATERIALS', '125 materials: 5 classes, 5 subclasses each, 5 grades (Crude to Legendary).',
                    'Mining, herbalism and skinning turn up mineral, botanical and creature materials; monsters drop parts; bosses, night and the sky drop arcane ones.',
                    'Refine raw materials, transmute 3 of a grade into 1 of the next, and forge gear from refined ones.')),
            ],
        });
    }

    private classMenu(cls: (typeof MATERIAL_CLASSES)[number]): MenuNodeFactory {
        return () => ({
            title: cls,
            items: subclassesOf(cls).map((s) => {
                const total = [ 1, 2, 3, 4, 5 ].reduce((n, g) => n + count(this.bag, classMaterialId(s.id, g)), 0);
                return item(`${pad(s.name, 10)} ${total}`, () => info(`${cls} / ${s.name}`,
                    ...s.names.map((name, i) => `${pad(GRADES[i], 9)} ${pad(name, 18)} x${count(this.bag, classMaterialId(s.id, i + 1))}`),
                    `Source: ${s.source}.`));
            }),
        });
    }

    private refineryMenu(): MenuNodeFactory {
        return () => ({
            title: 'REFINERY',
            items: REFINE_RECIPES.map((r) => item(`${pad(getSubclass(r.output)?.name ?? r.output, 8)} ${r.inputs.map(([ s, n ]) => `${n} ${getSubclass(s)?.name ?? s}`).join(' + ')}`.substring(0, 28),
                () => this.gradePicker(`REFINE ${getSubclass(r.output)?.name ?? ''}`, (g) => canRefine(this.bag, r, g), (g) => this.doRefine(r, g)))),
        });
    }

    private gradePicker(title: string, can: (g: number) => boolean, run: (g: number) => MenuResult): MenuNodeFactory {
        return () => ({
            title,
            items: GRADES.map((name, i) => item(`${can(i + 1) ? '*' : ' '}${name}`, () => run(i + 1), can(i + 1) ? undefined : 'blue')),
        });
    }

    private doRefine(r: RefineRecipe, grade: number): MenuResult {
        const cost = r.gold * grade;
        if (this.game.party.gold < cost) {
            return info(undefined, `Refining costs ${cost} gold.`);
        }
        const out = refine(this.bag, r, grade);
        if (!out) {
            return info(undefined, `Thou needest ${r.inputs.map(([ s, n ]) => `${n} ${getSubclass(s)?.names[grade - 1] ?? s}`).join(' and ')}.`);
        }
        this.game.party.gold -= cost;
        playSfx(this.game, 'craftSuccess');
        return info(undefined, `Refined: ${getClassMaterial(out)?.name ?? out}. (${cost} gold)`);
    }

    private transmuteMenu(): MenuNodeFactory {
        return () => {
            const ready = CLASS_MATERIALS.filter((m) => m.grade < MAX_GRADE && count(this.bag, m.id) >= TRANSMUTE_COST);
            return {
                title: `TRANSMUTE ${TRANSMUTE_COST} TO 1`,
                items: ready.length ? ready.map((m) => item(`${pad(m.name, 18)} x${count(this.bag, m.id)}`, () => {
                    const up = transmute(this.bag, m.id);
                    playSfx(this.game, up ? 'forge' : 'denied');
                    return info(undefined, up ? `${TRANSMUTE_COST} ${m.name} become 1 ${getClassMaterial(up)?.name ?? up}.` : 'Not enough.');
                })) : [ item('NOTHING TO TRANSMUTE', () => info(undefined, `Thou needest ${TRANSMUTE_COST} of a material below Legendary.`)) ],
            };
        };
    }

    private forgeMenu(): MenuNodeFactory {
        return () => ({
            title: 'FORGE GEAR',
            items: FORGE_PATTERNS.map((p) => item(pad(p.name, 12) + p.inputs.map(([ s, n ]) => `${n}${(getSubclass(s)?.name ?? s).substring(0, 4)}`).join(' '),
                () => this.gradePicker(`FORGE ${p.name}`, (g) => canForge(this.bag, p, g), (g) => this.doForge(p, g)))),
        });
    }

    private doForge(p: ForgePattern, grade: number): MenuResult {
        if (!canForge(this.bag, p, grade)) {
            return info(undefined, `Thou needest ${p.inputs.map(([ s, n ]) => `${n} ${getSubclass(s)?.names[grade - 1] ?? s}`).join(', ')}.`);
        }
        const key = this.pickGear(p.slot, forgedGearLevel(grade));
        if (!key) {
            return info(undefined, 'The forge cannot shape that right now.');
        }
        spendForge(this.bag, p, grade);
        const rarity = forgedRarity(grade);
        const name = this.game.grantGear(key, rarity);
        playSfx(this.game, 'craftSuccess');
        return info(undefined, name ? `Thou hast forged ${name}! (${rarityName(rarity)})` : 'The work came to nothing.');
    }

    /** A gear key for a slot near a gear level (not legendary). */
    private pickGear(slot: ForgePattern['slot'], level: number, rng: Rng = defaultRng): string | undefined {
        try {
            const table = gearTable(this.game.getEquipment(), slot);
            const tier = Math.max(1, Math.min(12, Math.round(level / 2.5)));
            const entries = Object.entries(table).filter(([ , g ]) => !g.legendary);
            if (!entries.length) {
                return undefined;
            }
            const near = entries.filter(([ , g ]) => Math.abs((g.tier ?? 0) - tier) <= 1);
            const pool = near.length ? near : entries.sort((a, b) => Math.abs((a[1].tier ?? 0) - tier) - Math.abs((b[1].tier ?? 0) - tier)).slice(0, 3);
            return pool[Math.floor(rng() * pool.length)][0];
        } catch {
            return undefined;
        }
    }
}
