import { describe, expect, it } from 'vitest';
import {
    abilityMod, attackRoll, combineModes, critRangeFor, d20Level, deathSave, heroArmorClass, monsterArmorClass, proficiencyBonus, rollD20, saveDc,
    savingThrow,
} from './d20';

/** An rng that returns the given d20 faces in order. */
const faces = (...rolls: number[]) => {
    let i = 0;
    return () => (rolls[i++ % rolls.length] - 1) / 20 + 0.001;
};

describe('d20 rules', () => {
    it('uses 5e modifiers and maps 720 levels onto proficiency +2 to +6', () => {
        expect(abilityMod(10)).toBe(0);
        expect(abilityMod(15)).toBe(2);
        expect(abilityMod(8)).toBe(-1);
        expect(d20Level(1)).toBe(1);
        expect(d20Level(720)).toBe(20);
        expect(proficiencyBonus(1)).toBe(2);
        expect(proficiencyBonus(720)).toBe(6);
        expect(saveDc(1, 3)).toBe(13);
    });

    it('rolls advantage and disadvantage', () => {
        expect(rollD20(faces(4, 17), 'advantage').natural).toBe(17);
        expect(rollD20(faces(4, 17), 'disadvantage').natural).toBe(4);
        expect(combineModes(true, true)).toBe('normal');
        expect(combineModes(true, false)).toBe('advantage');
    });

    it('hits on AC, always crits on 20 and misses on 1', () => {
        expect(attackRoll(faces(10), 5, 15).success).toBe(true);
        expect(attackRoll(faces(9), 5, 15).success).toBe(false);
        const crit = attackRoll(faces(20), -10, 30);
        expect(crit.success && crit.critical).toBe(true);
        expect(attackRoll(faces(1), 50, 10).success).toBe(false);
        expect(attackRoll(faces(19), 0, 30, 'normal', critRangeFor(5)).critical).toBe(true);
        expect(critRangeFor(100)).toBe(17);
    });

    it('saves against a DC and makes death saves on 10+', () => {
        expect(savingThrow(faces(10), 3, 13).success).toBe(true);
        expect(savingThrow(faces(9), 3, 13).success).toBe(false);
        expect(deathSave(faces(10)).success).toBe(true);
        expect(deathSave(faces(9)).success).toBe(false);
    });

    it('builds AC from armour, dexterity and shield', () => {
        expect(heroArmorClass(3, 'cloth', false, 0)).toBe(14);
        expect(heroArmorClass(3, 'chain', true, 0)).toBe(18);
        expect(heroArmorClass(3, 'plate', true, 10)).toBe(20);
        expect(monsterArmorClass(50, 100, 1, false)).toBe(13);
        expect(monsterArmorClass(500, 100, 720, true)).toBe(21);
    });
});
