import { describe, expect, it } from 'vitest';
import {
    Bag, CLASS_MATERIALS, FORGE_PATTERNS, MATERIAL_CLASSES, REFINE_RECIPES, SUBCLASSES, canForge, classMaterialId, forgedRarity, getClassMaterial,
    gradeForLevel, refine, spendForge, subclassesOf, transmute,
} from './materialClasses';
import { materialName } from './crafting';

describe('material classes', () => {
    it('has 125 unique materials: 5 classes x 5 subclasses x 5 grades', () => {
        expect(CLASS_MATERIALS.length).toEqual(125);
        expect(new Set(CLASS_MATERIALS.map((m) => m.id)).size).toEqual(125);
        expect(new Set(CLASS_MATERIALS.map((m) => m.name)).size).toEqual(125);
        expect(SUBCLASSES.length).toEqual(25);
        for (const cls of MATERIAL_CLASSES) {
            expect(subclassesOf(cls).length).toEqual(5);
        }
    });

    it('names materials everywhere crafting shows them', () => {
        expect(materialName(classMaterialId('ore', 1))).toEqual('Copper Ore');
        expect(getClassMaterial('mc_alloy_5')?.name).toEqual('Starmetal');
        expect(classMaterialId('ore', 9)).toEqual('mc_ore_5');
    });

    it('grades by content level', () => {
        expect(gradeForLevel(1)).toEqual(1);
        expect(gradeForLevel(100)).toEqual(2);
        expect(gradeForLevel(200)).toEqual(3);
        expect(gradeForLevel(400)).toEqual(4);
        expect(gradeForLevel(720)).toEqual(5);
    });

    it('refines raw materials into refined ones', () => {
        const bag: Bag = { ['mc_ore_2']: 3, ['mc_salt_2']: 1 };
        const ingot = REFINE_RECIPES.find((r) => r.output === 'ingot')!;
        expect(refine(bag, ingot, 2)).toEqual('mc_ingot_2');
        expect(bag).toEqual({ ['mc_ore_2']: 0, ['mc_salt_2']: 0, ['mc_ingot_2']: 1 });
        expect(refine(bag, ingot, 2)).toBeUndefined();
    });

    it('every refine and forge input is a real subclass', () => {
        const ids = new Set(SUBCLASSES.map((s) => s.id));
        expect(REFINE_RECIPES.every((r) => ids.has(r.output) && r.inputs.every(([ s ]) => ids.has(s)))).toBe(true);
        expect(FORGE_PATTERNS.every((p) => p.inputs.every(([ s ]) => ids.has(s)))).toBe(true);
    });

    it('transmutes three into one of the next grade, not past legendary', () => {
        const bag: Bag = { ['mc_herb_1']: 7, ['mc_herb_5']: 3 };
        expect(transmute(bag, 'mc_herb_1')).toEqual('mc_herb_2');
        expect(transmute(bag, 'mc_herb_1')).toEqual('mc_herb_2');
        expect(transmute(bag, 'mc_herb_1')).toBeUndefined();
        expect(bag.mc_herb_2).toEqual(2);
        expect(transmute(bag, 'mc_herb_5')).toBeUndefined();
    });

    it('forges gear from refined materials, rarer with grade', () => {
        const cloak = FORGE_PATTERNS.find((p) => p.id === 'cloak')!;
        const bag: Bag = { ['mc_cloth_3']: 3 };
        expect(canForge(bag, cloak, 3)).toBe(true);
        expect(canForge(bag, cloak, 2)).toBe(false);
        expect(spendForge(bag, cloak, 3)).toBe(true);
        expect(bag.mc_cloth_3).toEqual(0);
        expect(forgedRarity(1)).toEqual(3);
        expect(forgedRarity(5)).toEqual(7);
    });
});
