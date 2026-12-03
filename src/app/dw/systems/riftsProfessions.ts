/**
 * World rifts, boonstones, world/zone bosses, tempering, masterworking,
 * forge operations and the complete profession roster.
 *
 * This module is deterministic and UI-agnostic so the browser game and
 * future authoritative multiplayer server can share the same rules.
 */

export type BiomeId =
    | 'forest' | 'plains' | 'desert' | 'tundra' | 'mountain'
    | 'swamp' | 'volcanic' | 'coastal' | 'crystal' | 'shadow';

export type RiftTier = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;
export type ProfessionId =
    | 'blacksmithing' | 'leatherworking' | 'tailoring' | 'engineering'
    | 'alchemy' | 'enchanting' | 'jewelcrafting' | 'inscription'
    | 'mining' | 'herbalism' | 'skinning';

export interface WorldContext {
    worldId: string;
    zoneId: string;
    biome: BiomeId;
    recommendedLevel: number;
    worldTier: number;
}

export interface RiftDefinition {
    id: string;
    name: string;
    biome: BiomeId;
    tier: RiftTier;
    durationSeconds: number;
    waves: number;
    bossId: string;
    arcBossId: string;
    boonstoneId: string;
    modifiers: string[];
}

export interface BossDefinition {
    id: string;
    name: string;
    biome: BiomeId;
    role: 'zone' | 'world' | 'rift' | 'arc';
    level: number;
    healthMultiplier: number;
    damageMultiplier: number;
    phases: number;
    mechanics: string[];
    lootTags: string[];
}

export interface BoonstoneDefinition {
    id: string;
    name: string;
    biome: BiomeId;
    durationSeconds: number;
    effects: Partial<Record<'damagePct' | 'defencePct' | 'moveSpeedPct' | 'xpPct' | 'lootPct' | 'resistancePct', number>>;
    dailyUses: number;
}

export interface ProfessionDefinition {
    id: ProfessionId;
    name: string;
    category: 'primary' | 'gathering';
    description: string;
    outputs: string[];
}

export const PROFESSIONS: Record<ProfessionId, ProfessionDefinition> = {
    blacksmithing: { id: 'blacksmithing', name: 'Blacksmithing', category: 'primary', description: 'Forge weapons, plate armor, shields and metal components.', outputs: [ 'weapons', 'plate-armor', 'shields', 'forge-components' ] },
    leatherworking: { id: 'leatherworking', name: 'Leatherworking', category: 'primary', description: 'Craft leather and mail armor, quivers and rugged gear.', outputs: [ 'leather-armor', 'mail-armor', 'quivers', 'armor-kits' ] },
    tailoring: { id: 'tailoring', name: 'Tailoring', category: 'primary', description: 'Craft cloth armor, bags, banners and spellweave garments.', outputs: [ 'cloth-armor', 'bags', 'banners', 'spellweave' ] },
    engineering: { id: 'engineering', name: 'Engineering', category: 'primary', description: 'Build gadgets, traps, ammunition, tools and mechanical devices.', outputs: [ 'gadgets', 'traps', 'ammunition', 'devices' ] },
    alchemy: { id: 'alchemy', name: 'Alchemy', category: 'primary', description: 'Brew potions, elixirs, flasks, oils and transmutation reagents.', outputs: [ 'potions', 'elixirs', 'flasks', 'weapon-oils' ] },
    enchanting: { id: 'enchanting', name: 'Enchanting', category: 'primary', description: 'Disenchant gear and apply permanent or temporary magical bonuses.', outputs: [ 'weapon-enchants', 'armor-enchants', 'rings', 'shards' ] },
    jewelcrafting: { id: 'jewelcrafting', name: 'Jewelcrafting', category: 'primary', description: 'Cut gems and craft rings, amulets and socket components.', outputs: [ 'gems', 'rings', 'amulets', 'sockets' ] },
    inscription: { id: 'inscription', name: 'Inscription & Rune Forging', category: 'primary', description: 'Create glyphs, runes, rune stones, spell scrolls and rune-forged upgrades.', outputs: [ 'runes', 'glyphs', 'scrolls', 'rune-stones' ] },
    mining: { id: 'mining', name: 'Mining', category: 'gathering', description: 'Mine ores, stone, crystals and rare rift minerals.', outputs: [ 'ore', 'stone', 'crystals', 'rift-shards' ] },
    herbalism: { id: 'herbalism', name: 'Herbalism', category: 'gathering', description: 'Gather herbs, flowers, roots and volatile biome reagents.', outputs: [ 'herbs', 'roots', 'flowers', 'volatile-reagents' ] },
    skinning: { id: 'skinning', name: 'Skinning', category: 'gathering', description: 'Harvest hides, scales, furs and monster components.', outputs: [ 'hides', 'scales', 'furs', 'monster-components' ] },
};

export const PRIMARY_PROFESSIONS: ProfessionId[] = [
    'blacksmithing', 'leatherworking', 'tailoring', 'engineering',
    'alchemy', 'enchanting', 'jewelcrafting', 'inscription',
];

export const GATHERING_PROFESSIONS: ProfessionId[] = [ 'mining', 'herbalism', 'skinning' ];

export const BOONSTONES: Record<string, BoonstoneDefinition> = {
    forest: { id: 'forest', name: 'Verdant Heartstone', biome: 'forest', durationSeconds: 1800, effects: { xpPct: 8, moveSpeedPct: 5, lootPct: 4 }, dailyUses: 3 },
    plains: { id: 'plains', name: 'Sunspire Stone', biome: 'plains', durationSeconds: 1800, effects: { damagePct: 5, xpPct: 5 }, dailyUses: 3 },
    desert: { id: 'desert', name: 'Emberglass Boonstone', biome: 'desert', durationSeconds: 1800, effects: { damagePct: 8, resistancePct: 5 }, dailyUses: 3 },
    tundra: { id: 'tundra', name: 'Frostwarden Stone', biome: 'tundra', durationSeconds: 1800, effects: { defencePct: 8, resistancePct: 8 }, dailyUses: 3 },
    mountain: { id: 'mountain', name: 'Titanroot Stone', biome: 'mountain', durationSeconds: 1800, effects: { defencePct: 6, lootPct: 6 }, dailyUses: 3 },
    swamp: { id: 'swamp', name: 'Mirelight Stone', biome: 'swamp', durationSeconds: 1800, effects: { resistancePct: 10, xpPct: 5 }, dailyUses: 3 },
    volcanic: { id: 'volcanic', name: 'Cinderheart Stone', biome: 'volcanic', durationSeconds: 1800, effects: { damagePct: 10, lootPct: 5 }, dailyUses: 3 },
    coastal: { id: 'coastal', name: 'Tidecaller Stone', biome: 'coastal', durationSeconds: 1800, effects: { moveSpeedPct: 8, defencePct: 4 }, dailyUses: 3 },
    crystal: { id: 'crystal', name: 'Prismheart Stone', biome: 'crystal', durationSeconds: 1800, effects: { damagePct: 5, xpPct: 8, resistancePct: 5 }, dailyUses: 3 },
    shadow: { id: 'shadow', name: 'Umbral Covenant Stone', biome: 'shadow', durationSeconds: 1800, effects: { damagePct: 8, lootPct: 8 }, dailyUses: 3 },
};

const BIOME_NAMES: Record<BiomeId, string> = {
    forest: 'Verdant', plains: 'Sunscar', desert: 'Dunefire', tundra: 'Frostbound',
    mountain: 'Titan', swamp: 'Mire', volcanic: 'Cinder', coastal: 'Tideworn',
    crystal: 'Prismatic', shadow: 'Umbral',
};

const BIOME_MECHANICS: Record<BiomeId, string[]> = {
    forest: [ 'Overgrowth', 'Thornburst', 'Ancient Roots' ],
    plains: [ 'Solar Lance', 'Stampede', 'Dust Cyclone' ],
    desert: [ 'Heat Surge', 'Buried Ambush', 'Sand Prison' ],
    tundra: [ 'Deep Freeze', 'Glacial Shards', 'Whiteout' ],
    mountain: [ 'Falling Stone', 'Quake', 'Titanic Slam' ],
    swamp: [ 'Toxic Mire', 'Leech Swarm', 'Bog Sink' ],
    volcanic: [ 'Lava Surge', 'Eruption', 'Ashen Ground' ],
    coastal: [ 'Undertow', 'Tidal Wave', 'Stormcall' ],
    crystal: [ 'Prism Beams', 'Resonance', 'Shatterfield' ],
    shadow: [ 'Umbral Chains', 'Darkness Veil', 'Soul Rend' ],
};

export function getBoonstone(biome: BiomeId): BoonstoneDefinition {
    return BOONSTONES[biome];
}

export function createWorldBosses(world: WorldContext): BossDefinition[] {
    const prefix = BIOME_NAMES[world.biome];
    const base = Math.max(1, Math.floor(world.recommendedLevel));
    const mechanics = BIOME_MECHANICS[world.biome];
    return [
        {
            id: `${world.zoneId}-warden`, name: `${prefix} Zone Warden`, biome: world.biome,
            role: 'zone', level: base, healthMultiplier: 18, damageMultiplier: 1.7,
            phases: 2, mechanics: mechanics.slice(0, 2), lootTags: [ 'zone-set', 'crafting-mat', 'boss-token' ],
        },
        {
            id: `${world.worldId}-world-tyrant`, name: `${prefix} World Tyrant`, biome: world.biome,
            role: 'world', level: base + 5, healthMultiplier: 120, damageMultiplier: 2.4,
            phases: 3, mechanics, lootTags: [ 'world-boss-cache', 'rare-mount', 'legendary-material' ],
        },
        {
            id: `${world.worldId}-arc-sovereign`, name: `Apex Arc Sovereign of ${prefix}`, biome: world.biome,
            role: 'arc', level: base + 10, healthMultiplier: 500, damageMultiplier: 3.2,
            phases: 4, mechanics: [ ...mechanics, 'Realm Collapse', 'Final Judgment' ],
            lootTags: [ 'arc-boss-cache', 'mythic-material', 'unique-relic', 'arc-title' ],
        },
    ];
}

export function createRift(world: WorldContext, tier: RiftTier): RiftDefinition {
    const prefix = BIOME_NAMES[world.biome];
    const bosses = createWorldBosses(world);
    return {
        id: `${world.zoneId}-rift-t${tier}`,
        name: `${prefix} Rift · Tier ${tier}`,
        biome: world.biome,
        tier,
        durationSeconds: 900 + tier * 90,
        waves: 3 + tier,
        bossId: `${world.zoneId}-rift-guardian-t${tier}`,
        arcBossId: bosses[2].id,
        boonstoneId: world.biome,
        modifiers: [ ...BIOME_MECHANICS[world.biome], ...tier >= 5 ? [ 'Elite Affixes' ] : [], ...tier >= 8 ? [ 'Boss Enrage', 'Corrupted Ground' ] : [] ],
    };
}

export interface RiftRunState {
    riftId: string;
    tier: RiftTier;
    wave: number;
    deaths: number;
    startedAt: number;
    completed: boolean;
    bossDefeated: boolean;
    participantIds: string[];
}

export function advanceRiftWave(run: RiftRunState): RiftRunState {
    if (run.completed || run.bossDefeated) {
        throw new Error('This rift run is already complete.');
    }
    if (run.wave >= 3 + run.tier) {
        return { ...run, bossDefeated: true };
    }
    return { ...run, wave: run.wave + 1 };
}

export function completeRift(run: RiftRunState, now: number): RiftRunState {
    if (run.completed || !run.bossDefeated) {
        throw new Error('The rift guardian must be defeated before claiming completion.');
    }
    if (now < run.startedAt) {
        throw new Error('Invalid rift completion timestamp.');
    }
    return { ...run, completed: true };
}

export interface BoonstoneUse {
    playerId: string;
    biome: BiomeId;
    usesToday: number;
    now: number;
    expiresAt?: number;
}

export function activateBoonstone(use: BoonstoneUse): { expiresAt: number; effects: BoonstoneDefinition['effects'] } {
    const stone = getBoonstone(use.biome);
    if (!use.playerId.trim()) throw new Error('A player identity is required.');
    if (!Number.isInteger(use.usesToday) || use.usesToday < 0 || use.usesToday >= stone.dailyUses) {
        throw new Error('Daily boonstone use limit reached.');
    }
    if (use.expiresAt !== undefined && use.expiresAt > use.now) {
        throw new Error('A boonstone blessing is already active.');
    }
    return { expiresAt: use.now + stone.durationSeconds * 1000, effects: { ...stone.effects } };
}

export interface CraftingMaterialCost {
    material: string;
    quantity: number;
}

export interface CraftingRecipe {
    id: string;
    name: string;
    profession: ProfessionId;
    skillRequired: number;
    materials: CraftingMaterialCost[];
    output: string;
    outputQuantity: number;
}

export const CRAFTING_RECIPES: CraftingRecipe[] = [
    { id: 'iron longsword', name: 'Iron Longsword', profession: 'blacksmithing', skillRequired: 1, materials: [ { material: 'iron-ore', quantity: 8 }, { material: 'hardwood', quantity: 2 } ], output: 'iron-longsword', outputQuantity: 1 },
    { id: 'rune plate', name: 'Runed Plate Cuirass', profession: 'blacksmithing', skillRequired: 75, materials: [ { material: 'star-iron', quantity: 12 }, { material: 'rune-shard', quantity: 4 } ], output: 'runed-plate-cuirass', outputQuantity: 1 },
    { id: 'reinforced hide', name: 'Reinforced Hide', profession: 'leatherworking', skillRequired: 1, materials: [ { material: 'thick-hide', quantity: 6 } ], output: 'reinforced-hide', outputQuantity: 2 },
    { id: 'spellweave robe', name: 'Spellweave Robe', profession: 'tailoring', skillRequired: 75, materials: [ { material: 'spellcloth', quantity: 10 }, { material: 'arcane-thread', quantity: 4 } ], output: 'spellweave-robe', outputQuantity: 1 },
    { id: 'field turret', name: 'Field Turret', profession: 'engineering', skillRequired: 50, materials: [ { material: 'iron-ingot', quantity: 8 }, { material: 'charged-core', quantity: 1 } ], output: 'field-turret', outputQuantity: 1 },
    { id: 'greater elixir', name: 'Greater Elixir', profession: 'alchemy', skillRequired: 50, materials: [ { material: 'moonleaf', quantity: 5 }, { material: 'crystal-vial', quantity: 1 } ], output: 'greater-elixir', outputQuantity: 3 },
    { id: 'weapon enchant', name: 'Keen Weapon Enchant', profession: 'enchanting', skillRequired: 75, materials: [ { material: 'arcane-dust', quantity: 8 }, { material: 'rift-shard', quantity: 2 } ], output: 'keen-enchant', outputQuantity: 1 },
    { id: 'prismatic gem', name: 'Prismatic Gem', profession: 'jewelcrafting', skillRequired: 75, materials: [ { material: 'prism-crystal', quantity: 4 }, { material: 'gold-ingot', quantity: 2 } ], output: 'prismatic-gem', outputQuantity: 1 },
    { id: 'rune of mending', name: 'Rune of Mending', profession: 'inscription', skillRequired: 25, materials: [ { material: 'herb-bundle', quantity: 4 }, { material: 'rune-shard', quantity: 1 } ], output: 'rune-of-mending', outputQuantity: 2 },
];

export interface ProfessionProgress {
    profession: ProfessionId;
    skill: number;
    maxSkill: number;
}

export function craftItem(recipe: CraftingRecipe, progress: ProfessionProgress, materials: Record<string, number>): Record<string, number> {
    if (recipe.profession !== progress.profession || progress.skill < recipe.skillRequired) {
        throw new Error('Profession or skill requirement not met.');
    }
    for (const cost of recipe.materials) {
        if (!Number.isInteger(materials[cost.material]) || materials[cost.material] < cost.quantity) {
            throw new Error(`Insufficient material: ${cost.material}`);
        }
    }
    const remaining = { ...materials };
    for (const cost of recipe.materials) remaining[cost.material] -= cost.quantity;
    remaining[recipe.output] = (remaining[recipe.output] ?? 0) + recipe.outputQuantity;
    return remaining;
}

export interface GearUpgradeState {
    itemId: string;
    itemLevel: number;
    temper: number;
    masterwork: number;
    durability: number;
}

export interface UpgradeCost {
    material: string;
    quantity: number;
}

export function temperGear(gear: GearUpgradeState, materials: Record<string, number>): { gear: GearUpgradeState; materials: Record<string, number> } {
    if (gear.temper >= 12) throw new Error('Tempering rank is already at its maximum.');
    const rank = gear.temper + 1;
    const cost: UpgradeCost[] = [
        { material: 'tempering-stone', quantity: 2 + rank },
        { material: 'gold', quantity: 100 * rank * rank },
    ];
    const next = { ...materials };
    for (const entry of cost) {
        if ((next[entry.material] ?? 0) < entry.quantity) throw new Error(`Insufficient ${entry.material}.`);
    }
    for (const entry of cost) next[entry.material] -= entry.quantity;
    return { gear: { ...gear, temper: rank }, materials: next };
}

export function masterworkGear(gear: GearUpgradeState, materials: Record<string, number>): { gear: GearUpgradeState; materials: Record<string, number> } {
    if (gear.masterwork >= 5) throw new Error('Masterwork rank is already at its maximum.');
    if (gear.temper < 4 + gear.masterwork * 2) throw new Error('More tempering is required before masterworking.');
    const rank = gear.masterwork + 1;
    const cost = { material: 'masterwork-core', quantity: rank * 2 };
    const goldCost = rank * 2500;
    if ((materials[cost.material] ?? 0) < cost.quantity || (materials.gold ?? 0) < goldCost) {
        throw new Error('Insufficient masterwork materials or gold.');
    }
    const next = { ...materials, [cost.material]: materials[cost.material] - cost.quantity, gold: materials.gold - goldCost };
    return { gear: { ...gear, masterwork: rank }, materials: next };
}

/** Forge service: validates station access and recipe requirements before crafting. */
export function forgeCraft(recipe: CraftingRecipe, progress: ProfessionProgress, materials: Record<string, number>, stationBiome: BiomeId): Record<string, number> {
    if (recipe.profession !== 'blacksmithing' && recipe.profession !== 'inscription') {
        throw new Error('This recipe cannot be made at the blacksmith forge.');
    }
    if (stationBiome === 'shadow' && progress.skill < 100) {
        throw new Error('Shadowforged recipes require 100 profession skill.');
    }
    return craftItem(recipe, progress, materials);
}

export function getProfession(id: ProfessionId): ProfessionDefinition {
    return PROFESSIONS[id];
}
