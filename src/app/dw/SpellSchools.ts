/**
 * The 90 spell schools in the game: attuning, school levels, the passive substats and the
 * SPELL SCHOOLS menus. Casting happens in BattleState. See aelmoor/spellSchools.ts.
 */
import type { DwGame } from './DwGame';
import { MenuInfo, MenuItem, MenuNodeFactory, MenuResult } from './ExtMenu';
import { playSfx } from './AudioDirector';
import { SUBSTATS, StatMods } from './systems/stats';
import { abilityMod } from './systems/d20';
import {
    MAX_ATTUNED, MAX_SCHOOL_LEVEL, RANKS, RANK_LEVELS, SCHOOL_CLASSES, SchoolClass, SchoolDef, SchoolSpell, Spellbook, attune, castableSpells,
    createSpellbook, gainSchoolXp, getSchool, release, schoolLevel, schoolMods, schoolSpells, schoolsOf, spellPower, xpForSchoolLevel,
} from './aelmoor/spellSchools';

const info = (title: string | undefined, ...lines: string[]): MenuInfo => ({ title, lines });
const item = (label: string, run: () => MenuResult, color?: string): MenuItem => ({ label, run, color });
const pad = (text: string, width: number): string => text.length >= width ? text.substring(0, width) : text + ' '.repeat(width - text.length);

export class SpellSchools {

    constructor(private readonly game: DwGame) {}

    private hasStory(): boolean {
        return !!(this.game.story as Partial<typeof this.game.story> | undefined)?.flags;
    }

    get book(): Spellbook {
        const story = this.game.story;
        story.spellbook ??= createSpellbook();
        return story.spellbook;
    }

    level(id: string): number {
        return schoolLevel(this.book.xp[id] ?? 0);
    }

    mods(): StatMods {
        return this.hasStory() ? schoolMods(this.book) : {};
    }

    castable(): SchoolSpell[] {
        return this.hasStory() ? castableSpells(this.book) : [];
    }

    /** Base magic damage for a spell from this school. */
    power(school: SchoolDef): number {
        const scores = typeof this.game.ext.attributes === 'function' ? this.game.ext.attributes() as Record<string, number | undefined> : {};
        const hero = this.game.hero;
        return spellPower(hero.level, hero.maxMp, abilityMod(scores[school.stat] ?? 10), this.level(school.id));
    }

    /** After a cast: school XP, and a line if the school levelled up. */
    afterCast(spell: SchoolSpell): string | undefined {
        const school = getSchool(spell.school);
        if (!school || !gainSchoolXp(this.book, spell.school, spell.rank)) {
            return undefined;
        }
        const lvl = this.level(spell.school);
        const unlocked = RANK_LEVELS.indexOf(lvl);
        playSfx(this.game, 'levelUp');
        return unlocked > 0 ? `${school.name} reaches level ${lvl}! New spell: ${schoolSpells(school)[unlocked].name}.` : `${school.name} reaches level ${lvl}!`;
    }

    // ------------------------------------------------------------------------------ menus

    root(): MenuNodeFactory {
        return () => ({
            title: 'SPELL SCHOOLS',
            items: [
                item(`ATTUNED (${this.book.attuned.length}/${MAX_ATTUNED})`, () => this.attunedMenu()),
                ...SCHOOL_CLASSES.map((cls) => item(pad(cls, 10) + ` ${schoolsOf(cls).filter((s) => (this.book.xp[s.id] ?? 0) > 0).length}/10`,
                    () => this.classMenu(cls))),
                item('SCHOOL BONUSES', () => {
                    const mods = this.mods();
                    const lines = Object.entries(mods).map(([ k, v ]) => `${SUBSTATS[k as keyof typeof SUBSTATS].name} +${v}${SUBSTATS[k as keyof typeof SUBSTATS].unit === '%' ? '%' : ''}`);
                    return info('SCHOOL BONUSES', ...lines.length ? lines : [ 'Cast spells from a school to train its two substats.' ]);
                }),
                item('ABOUT', () => info('SPELL SCHOOLS', '90 schools in 9 classes. Each has a type of magic, an element, a primary stat and two substats.',
                    `Attune up to ${MAX_ATTUNED} schools; their spells appear in the battle SPELL menu and cost MP.`,
                    `Casting raises the school's level (1-${MAX_SCHOOL_LEVEL}): ADEPT spells at 10, MASTER at 20, and more of its substats.`,
                    'Change thy attunements freely outside battle.')),
            ],
        });
    }

    private attunedMenu(): MenuNodeFactory {
        return () => ({
            title: 'ATTUNED SCHOOLS',
            items: this.book.attuned.length ? this.book.attuned.map((id) => {
                const s = getSchool(id)!;
                return item(`${pad(s.name, 15)} LV${this.level(id)}`, () => this.schoolMenu(s));
            }) : [ item('NONE YET', () => info(undefined, 'Pick a class, then a school, and ATTUNE.')) ],
        });
    }

    private classMenu(cls: SchoolClass): MenuNodeFactory {
        return () => ({
            title: cls,
            items: schoolsOf(cls).map((s) => item(`${this.book.attuned.includes(s.id) ? '*' : ' '}${pad(s.name, 15)} LV${this.level(s.id)}`, () => this.schoolMenu(s))),
        });
    }

    private schoolMenu(s: SchoolDef): MenuNodeFactory {
        return () => {
            const lvl = this.level(s.id);
            const attuned = this.book.attuned.includes(s.id);
            const next = lvl >= MAX_SCHOOL_LEVEL ? 'MAX' : `${this.book.xp[s.id] ?? 0}/${xpForSchoolLevel(lvl + 1)} XP`;
            return {
                title: s.name,
                items: [
                    item('DETAILS', () => info(s.name, s.blurb, `Class: ${s.cls}. Subclass: ${s.name}.`, `Element: ${s.element}. Primary stat: ${s.stat}.`,
                        `Substats: ${s.substats.map((k) => SUBSTATS[k].name).join(', ')}.`, `Level ${lvl}. ${next}.`)),
                    ...schoolSpells(s).map((sp) => item(`${lvl >= RANK_LEVELS[sp.rank] ? ' ' : '-'}${pad(sp.name, 17)} ${sp.cost}MP`, () => info(sp.name,
                        `${RANKS[sp.rank]} ${sp.type} / ${sp.subtype}. ${sp.cost} MP.`,
                        lvl >= RANK_LEVELS[sp.rank] ? 'Learned.' : `Learned at school level ${RANK_LEVELS[sp.rank]}.`,
                        this.describe(sp, s)), lvl >= RANK_LEVELS[sp.rank] ? undefined : 'blue')),
                    attuned ? item('RELEASE', () => {
                        release(this.book, s.id);
                        return info(undefined, `Thou releasest ${s.name}.`);
                    }) : item('ATTUNE', () => {
                        const r = attune(this.book, s.id);
                        if (r.ok) {
                            playSfx(this.game, 'buff');
                        }
                        return info(undefined, r.message);
                    }, 'blue'),
                ],
            };
        };
    }

    describe(sp: SchoolSpell, s: SchoolDef): string {
        const e = sp.effect;
        const parts: string[] = [];
        if (e.damage) {
            parts.push(`${Math.round(this.power(s) * e.damage)} ${s.element.toLowerCase()} damage`);
        }
        if (e.healPct) {
            parts.push(`heals ${e.healPct}%`);
        }
        if (e.self) {
            parts.push(`${e.self.id} for ${e.self.turns} turns`);
        }
        if (e.foe) {
            parts.push(`foe ${e.foe.id} for ${e.foe.turns} turns`);
        }
        if (e.cleanse) {
            parts.push('removes debuffs');
        }
        return parts.join(', ') + '.';
    }
}
