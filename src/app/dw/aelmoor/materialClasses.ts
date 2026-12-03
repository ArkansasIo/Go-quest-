/**
 * The material codex (docs/MATERIAL_CLASSES.md): 125 crafting materials, each with a CLASS,
 * a SUBCLASS and a GRADE.
 *
 * 5 classes x 5 subclasses x 5 grades = 125 materials:
 *
 * - MINERAL: ore, gemstone, stone, crystal, salt
 * - BOTANICAL: herb, timber, fiber, bloom, fungus
 * - CREATURE: hide, bone, scale, fang, ichor
 * - ARCANE: essence, dust, shard, spirit, void
 * - REFINED: ingot, plank, cloth, leather, alloy
 *
 * Grades go CRUDE, FINE, SUPERIOR, EXQUISITE, LEGENDARY, by content level. Raw classes come
 * from gathering (mineral, botanical), from monsters (creature) and from bosses, rifts and
 * the sky (arcane). REFINED materials are made at the refinery from raw ones. Any three of a
 * grade transmute into one of the next. Refined materials forge new gear whose rarity rises
 * with the grade.
 */

export type MaterialClass = 'MINERAL' | 'BOTANICAL' | 'CREATURE' | 'ARCANE' | 'REFINED';

export const MATERIAL_CLASSES: MaterialClass[] = [ 'MINERAL', 'BOTANICAL', 'CREATURE', 'ARCANE', 'REFINED' ];

export const GRADES = [ 'CRUDE', 'FINE', 'SUPERIOR', 'EXQUISITE', 'LEGENDARY' ] as const;
export const MAX_GRADE = GRADES.length;

export interface SubclassDef {
    id: string;
    cls: MaterialClass;
    name: string;
    /** One name per grade. */
    names: [string, string, string, string, string];
    source: string;
}

export const SUBCLASSES: SubclassDef[] = [
    // MINERAL
    { id: 'ore', cls: 'MINERAL', name: 'ORE', names: [ 'Copper Ore', 'Iron Ore', 'Mithral Ore', 'Adamant Ore', 'Celestium Ore' ], source: 'Mining' },
    { id: 'gem', cls: 'MINERAL', name: 'GEMSTONE', names: [ 'Rough Quartz', 'Garnet', 'Sapphire', 'Star Ruby', 'Dawn Diamond' ], source: 'Mining (rare)' },
    { id: 'stone', cls: 'MINERAL', name: 'STONE', names: [ 'Fieldstone', 'Granite', 'Marble', 'Obsidian', 'Skystone' ], source: 'Mining' },
    { id: 'crystal', cls: 'MINERAL', name: 'CRYSTAL', names: [ 'Cloudy Crystal', 'Clear Crystal', 'Prism Crystal', 'Resonant Crystal', 'Heart Crystal' ], source: 'Mining, crystal lands' },
    { id: 'salt', cls: 'MINERAL', name: 'SALT', names: [ 'Rock Salt', 'Sea Salt', 'Sulphur', 'Brimsalt', 'Starsalt' ], source: 'Mining, coasts and deserts' },
    // BOTANICAL
    { id: 'herb', cls: 'BOTANICAL', name: 'HERB', names: [ 'Mint Leaf', 'Silverleaf', 'Kingsfoil', 'Dragonroot', 'Lanternbloom Leaf' ], source: 'Herbalism' },
    { id: 'timber', cls: 'BOTANICAL', name: 'TIMBER', names: [ 'Pine Log', 'Oak Log', 'Ironwood Log', 'Elderwood Log', 'Worldtree Bough' ], source: 'Herbalism, forests' },
    { id: 'fiber', cls: 'BOTANICAL', name: 'FIBER', names: [ 'Flax', 'Cotton Boll', 'Silkweed', 'Moonthread', 'Sunsilk' ], source: 'Herbalism' },
    { id: 'bloom', cls: 'BOTANICAL', name: 'BLOOM', names: [ 'Daisy', 'Firepetal', 'Frostlily', 'Duskrose', 'Starbloom' ], source: 'Herbalism (rare)' },
    { id: 'fungus', cls: 'BOTANICAL', name: 'FUNGUS', names: [ 'Toadstool', 'Glowcap', 'Bloodmoss', 'Gloom Truffle', 'Spirit Morel' ], source: 'Herbalism, swamps and caves' },
    // CREATURE
    { id: 'hide', cls: 'CREATURE', name: 'HIDE', names: [ 'Rabbit Pelt', 'Wolf Hide', 'Bear Hide', 'Wyvern Hide', 'Behemoth Hide' ], source: 'Skinning, beasts' },
    { id: 'bone', cls: 'CREATURE', name: 'BONE', names: [ 'Brittle Bone', 'Sturdy Bone', 'Ogre Bone', 'Giant Bone', 'Titan Bone' ], source: 'Monsters' },
    { id: 'scale', cls: 'CREATURE', name: 'SCALE', names: [ 'Fish Scale', 'Lizard Scale', 'Drake Scale', 'Dragon Scale', 'Elder Wyrm Scale' ], source: 'Skinning, reptiles and dragons' },
    { id: 'fang', cls: 'CREATURE', name: 'FANG', names: [ 'Rat Tooth', 'Wolf Fang', 'Troll Tusk', 'Wyvern Claw', 'Kraken Beak' ], source: 'Monsters' },
    { id: 'ichor', cls: 'CREATURE', name: 'ICHOR', names: [ 'Slime Gel', 'Venom Sac', 'Wraith Ichor', 'Demon Blood', 'Phoenix Ash' ], source: 'Monsters, elites' },
    // ARCANE
    { id: 'essence', cls: 'ARCANE', name: 'ESSENCE', names: [ 'Faint Essence', 'Lesser Essence', 'Greater Essence', 'Radiant Essence', 'Primal Essence' ], source: 'Bosses' },
    { id: 'dust', cls: 'ARCANE', name: 'DUST', names: [ 'Glimmer Dust', 'Arcane Dust', 'Prism Dust', 'Star Dust', 'Aether Dust' ], source: 'Bosses, rifts, salvage' },
    { id: 'shard', cls: 'ARCANE', name: 'SHARD', names: [ 'Mana Chip', 'Mana Shard', 'Rune Shard', 'Ley Shard', 'World Shard' ], source: 'Rifts, towers' },
    { id: 'spirit', cls: 'ARCANE', name: 'SPIRIT', names: [ 'Wisp Mote', 'Spirit Mote', 'Soul Flame', 'Ancestor Flame', 'Lantern Soul' ], source: 'Night fights, crypts' },
    { id: 'void', cls: 'ARCANE', name: 'VOID', names: [ 'Shadow Wisp', 'Umbral Thread', 'Void Pearl', 'Abyss Heart', 'Eclipse Core' ], source: 'SKYREACH guardians, arch-bosses' },
    // REFINED
    { id: 'ingot', cls: 'REFINED', name: 'INGOT', names: [ 'Copper Ingot', 'Iron Ingot', 'Mithral Ingot', 'Adamant Ingot', 'Celestium Ingot' ], source: 'Refinery: ore' },
    { id: 'plank', cls: 'REFINED', name: 'PLANK', names: [ 'Pine Plank', 'Oak Plank', 'Ironwood Plank', 'Elderwood Plank', 'Worldtree Plank' ], source: 'Refinery: timber' },
    { id: 'cloth', cls: 'REFINED', name: 'CLOTH', names: [ 'Linen Bolt', 'Cotton Bolt', 'Silk Bolt', 'Moonweave Bolt', 'Sunweave Bolt' ], source: 'Refinery: fiber' },
    { id: 'leather', cls: 'REFINED', name: 'LEATHER', names: [ 'Rough Leather', 'Cured Leather', 'Hardened Leather', 'Wyvernleather', 'Behemoth Leather' ], source: 'Refinery: hide' },
    { id: 'alloy', cls: 'REFINED', name: 'ALLOY', names: [ 'Bronze', 'Steel', 'Truesilver', 'Dragonsteel', 'Starmetal' ], source: 'Refinery: ingot and crystal' },
];

export interface ClassMaterial {
    id: string;
    name: string;
    cls: MaterialClass;
    subclass: string;
    /** 1-5. */
    grade: number;
}

export const classMaterialId = (subclass: string, grade: number): string => `mc_${subclass}_${Math.max(1, Math.min(MAX_GRADE, grade))}`;

export const CLASS_MATERIALS: ClassMaterial[] = SUBCLASSES.flatMap((s) => s.names.map((name, i) => ({
    id: classMaterialId(s.id, i + 1), name, cls: s.cls, subclass: s.id, grade: i + 1,
})));

const BY_ID = new Map(CLASS_MATERIALS.map((m) => [ m.id, m ]));

export const getClassMaterial = (id: string): ClassMaterial | undefined => BY_ID.get(id);
export const getSubclass = (id: string): SubclassDef | undefined => SUBCLASSES.find((s) => s.id === id);
export const subclassesOf = (cls: MaterialClass): SubclassDef[] => SUBCLASSES.filter((s) => s.cls === cls);

/** Grade for a content level (1-720): 1 below 60, 5 from 480. */
export const gradeForLevel = (level: number): number =>
    level >= 480 ? 5 : level >= 300 ? 4 : level >= 160 ? 3 : level >= 60 ? 2 : 1;

// ------------------------------------------------------------------------------ sources

/** What each gathering profession turns up (subclass ids, first is common). */
export const GATHER_SUBCLASSES: Record<string, string[]> = {
    mining: [ 'ore', 'stone', 'crystal', 'salt', 'gem' ],
    herbalism: [ 'herb', 'fiber', 'timber', 'fungus', 'bloom' ],
    skinning: [ 'hide', 'scale', 'bone' ],
};

/** Monster drops: creature parts always possible; arcane for bosses. */
export const dropSubclasses = (opts: { boss: boolean; night: boolean; sky: boolean }): string[] => {
    const out = [ 'bone', 'fang', 'ichor', 'hide' ];
    if (opts.boss) {
        out.push('essence', 'dust');
    }
    if (opts.night) {
        out.push('spirit');
    }
    if (opts.sky) {
        out.push('void', 'shard');
    }
    return out;
};

// ------------------------------------------------------------------------------ refining and transmuting

export interface RefineRecipe {
    output: string;
    /** Subclass inputs and counts, at the output's grade. */
    inputs: [string, number][];
    /** Gold per craft by grade. */
    gold: number;
}

export const REFINE_RECIPES: RefineRecipe[] = [
    { output: 'ingot', inputs: [ [ 'ore', 3 ], [ 'salt', 1 ] ], gold: 10 },
    { output: 'plank', inputs: [ [ 'timber', 2 ] ], gold: 6 },
    { output: 'cloth', inputs: [ [ 'fiber', 3 ] ], gold: 8 },
    { output: 'leather', inputs: [ [ 'hide', 2 ], [ 'salt', 1 ] ], gold: 8 },
    { output: 'alloy', inputs: [ [ 'ingot', 2 ], [ 'crystal', 1 ] ], gold: 20 },
];

export type Bag = Record<string, number | undefined>;

export const count = (bag: Bag, id: string): number => bag[id] ?? 0;

export const canRefine = (bag: Bag, recipe: RefineRecipe, grade: number): boolean =>
    recipe.inputs.every(([ sub, n ]) => count(bag, classMaterialId(sub, grade)) >= n);

/** Refines once at a grade. Returns the output id, or undefined if short of inputs. */
export const refine = (bag: Bag, recipe: RefineRecipe, grade: number): string | undefined => {
    if (!canRefine(bag, recipe, grade)) {
        return undefined;
    }
    for (const [ sub, n ] of recipe.inputs) {
        const id = classMaterialId(sub, grade);
        bag[id] = count(bag, id) - n;
    }
    const out = classMaterialId(recipe.output, grade);
    bag[out] = count(bag, out) + 1;
    return out;
};

export const TRANSMUTE_COST = 3;

/** Three of a grade become one of the next grade of the same subclass. */
export const transmute = (bag: Bag, id: string): string | undefined => {
    const m = getClassMaterial(id);
    if (!m || m.grade >= MAX_GRADE || count(bag, id) < TRANSMUTE_COST) {
        return undefined;
    }
    bag[id] = count(bag, id) - TRANSMUTE_COST;
    const up = classMaterialId(m.subclass, m.grade + 1);
    bag[up] = count(bag, up) + 1;
    return up;
};

// ------------------------------------------------------------------------------ forging gear from refined materials

export interface ForgePattern {
    id: string;
    name: string;
    slot: 'weapon' | 'armor' | 'shield' | 'helm' | 'gauntlets' | 'greaves' | 'ring' | 'amulet' | 'cloak' | 'belt';
    inputs: [string, number][];
}

export const FORGE_PATTERNS: ForgePattern[] = [
    { id: 'blade', name: 'WEAPON', slot: 'weapon', inputs: [ [ 'ingot', 3 ], [ 'plank', 1 ], [ 'leather', 1 ] ] },
    { id: 'plate', name: 'BODY ARMOUR', slot: 'armor', inputs: [ [ 'alloy', 2 ], [ 'leather', 2 ], [ 'cloth', 1 ] ] },
    { id: 'shield', name: 'SHIELD', slot: 'shield', inputs: [ [ 'ingot', 2 ], [ 'plank', 2 ] ] },
    { id: 'helm', name: 'HELM', slot: 'helm', inputs: [ [ 'ingot', 2 ], [ 'leather', 1 ] ] },
    { id: 'gloves', name: 'GAUNTLETS', slot: 'gauntlets', inputs: [ [ 'leather', 2 ], [ 'ingot', 1 ] ] },
    { id: 'boots', name: 'GREAVES', slot: 'greaves', inputs: [ [ 'leather', 2 ], [ 'cloth', 1 ] ] },
    { id: 'cloak', name: 'CLOAK', slot: 'cloak', inputs: [ [ 'cloth', 3 ] ] },
    { id: 'belt', name: 'BELT', slot: 'belt', inputs: [ [ 'leather', 2 ] ] },
    { id: 'ring', name: 'RING', slot: 'ring', inputs: [ [ 'alloy', 1 ], [ 'gem', 1 ] ] },
    { id: 'amulet', name: 'AMULET', slot: 'amulet', inputs: [ [ 'alloy', 1 ], [ 'gem', 1 ], [ 'essence', 1 ] ] },
];

/** Rarity of forged gear by grade: Uncommon (3) at Crude up to Mythic (7) at Legendary. */
export const forgedRarity = (grade: number): number => Math.min(9, 2 + Math.max(1, Math.min(MAX_GRADE, grade)));

export const canForge = (bag: Bag, pattern: ForgePattern, grade: number): boolean =>
    pattern.inputs.every(([ sub, n ]) => count(bag, classMaterialId(sub, grade)) >= n);

export const spendForge = (bag: Bag, pattern: ForgePattern, grade: number): boolean => {
    if (!canForge(bag, pattern, grade)) {
        return false;
    }
    for (const [ sub, n ] of pattern.inputs) {
        const id = classMaterialId(sub, grade);
        bag[id] = count(bag, id) - n;
    }
    return true;
};

/** Gear level forged at a grade (on the classic 1-30 gear scale). */
export const forgedGearLevel = (grade: number): number => [ 5, 11, 17, 23, 30 ][Math.max(1, Math.min(MAX_GRADE, grade)) - 1];
