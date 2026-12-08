import { describe, expect, it } from 'vitest';
import { SUBSTATS } from '../systems/stats';
import { EFFECTS } from '../systems/effects';
import {
    ALL_SPELLS, MAX_ATTUNED, SCHOOLS, SCHOOL_CLASSES, SUBTYPES, attune, castableSpells, createSpellbook, gainSchoolXp, getSchool, release,
    schoolLevel, schoolMods, schoolsOf, spellPower, typeOf, xpForSchoolLevel,
} from './spellSchools';

describe('spell schools', () => {
    it('has 90 unique schools in 9 classes of 10', () => {
        expect(SCHOOLS.length).toEqual(90);
        expect(new Set(SCHOOLS.map((s) => s.id)).size).toEqual(90);
        expect(SCHOOL_CLASSES.length).toEqual(9);
        for (const cls of SCHOOL_CLASSES) {
            expect(schoolsOf(cls).length).toEqual(10);
        }
    });

    it('teaches 270 named spells with valid types, subtypes, substats and effects', () => {
        expect(ALL_SPELLS.length).toEqual(270);
        expect(new Set(ALL_SPELLS.map((s) => s.id)).size).toEqual(270);
        expect(SCHOOLS.every((s) => s.substats.every((k) => k in SUBSTATS))).toBe(true);
        expect(ALL_SPELLS.every((sp) => SUBTYPES[sp.type].includes(sp.subtype))).toBe(true);
        expect(ALL_SPELLS.every((sp) => sp.name.length <= 20 && sp.cost > 0)).toBe(true);
        const ids = ALL_SPELLS.flatMap((sp) => [ sp.effect.self?.id, sp.effect.foe?.id ]).filter((x): x is string => !!x);
        expect(ids.every((id) => id in EFFECTS)).toBe(true);
        expect(typeOf('STUN')).toEqual('CONTROL');
    });

    it('costs more and hits harder at higher ranks', () => {
        const fire = ALL_SPELLS.filter((sp) => sp.school === 'pyromancy');
        expect(fire.map((sp) => sp.name)).toEqual([ 'FLAME BOLT', 'FLAME SCOURGE', 'FLAME CATACLYSM' ]);
        expect(fire[2].cost).toBeGreaterThan(fire[0].cost);
        expect(fire[2].effect.damage!).toBeGreaterThan(fire[0].effect.damage!);
    });

    it('attunes up to three schools', () => {
        const book = createSpellbook();
        expect(attune(book, 'pyromancy').ok).toBe(true);
        expect(attune(book, 'pyromancy').ok).toBe(false);
        expect(attune(book, 'radiance').ok).toBe(true);
        expect(attune(book, 'necromancy').ok).toBe(true);
        expect(book.attuned.length).toEqual(MAX_ATTUNED);
        expect(attune(book, 'psionics').ok).toBe(false);
        release(book, 'radiance');
        expect(attune(book, 'psionics').ok).toBe(true);
        expect(attune(book, 'nonsense').ok).toBe(false);
    });

    it('unlocks ranks with school level and trains substats', () => {
        const book = createSpellbook();
        attune(book, 'pyromancy');
        expect(castableSpells(book).length).toEqual(1);
        book.xp.pyromancy = xpForSchoolLevel(10);
        expect(schoolLevel(book.xp.pyromancy)).toEqual(10);
        expect(castableSpells(book).length).toEqual(2);
        book.xp.pyromancy = xpForSchoolLevel(20);
        expect(castableSpells(book).length).toEqual(3);
        const mods = schoolMods(book);
        expect(mods.fire).toBeGreaterThan(0);
        expect(mods.crit).toBeGreaterThan(0);
    });

    it('levels up from casting and scales spell power', () => {
        const book = createSpellbook();
        let ups = 0;
        for (let i = 0; i < 20; i++) {
            ups += gainSchoolXp(book, 'cryomancy', 0) ? 1 : 0;
        }
        expect(ups).toBeGreaterThan(0);
        expect(spellPower(30, 200, 4, 30)).toBeGreaterThan(spellPower(1, 10, 0, 1));
        expect(getSchool('void_gazing')?.cls).toEqual('CELESTIAL');
    });
});
