/**
 * Weapon mastery trees, in the style of Throne and Liberty: each of the 23 weapon classes
 * has its own mastery level (1-200, from fighting with it; see features.ts).
 *
 * - **Points:** each level gives one mastery point, spent in that weapon's tree. The tree has
 *   three branches (Offense, Defense, Utility) of four nodes, each up to 20 ranks. 200 points
 *   cannot fill all 240 ranks, so every weapon ends up built differently.
 * - **Tiers:** a branch's second and third tiers open after 10 and 25 points in that branch.
 * - **Specializations:** at levels 50, 100, 150 and 200 the weapon unlocks a choice between two
 *   specializations, themed by its weapon family (blades, heavy weapons, polearms...).
 * - **Respec:** a reset costs gold.
 */
import { StatMods, SubstatKey, addMods } from '../systems/stats';
import { MASTERY_MAX } from './features';

export type MasteryBranch = 'OFFENSE' | 'DEFENSE' | 'UTILITY';

export interface MasteryNode {
    id: string;
    name: string;
    branch: MasteryBranch;
    /** 1-3: tier 2 needs 10 points in the branch, tier 3 needs 25. */
    tier: number;
    stat: SubstatKey;
    perRank: number;
    maxRank: number;
}

export const NODE_MAX_RANK = 20;
export const TIER_REQUIREMENT = [ 0, 0, 10, 25 ];

export const MASTERY_NODES: MasteryNode[] = [
    { id: 'power', name: 'WEAPON POWER', branch: 'OFFENSE', tier: 1, stat: 'dmg', perRank: 1, maxRank: NODE_MAX_RANK },
    { id: 'precision', name: 'PRECISION', branch: 'OFFENSE', tier: 1, stat: 'crit', perRank: 0.25, maxRank: NODE_MAX_RANK },
    { id: 'ferocity', name: 'FEROCITY', branch: 'OFFENSE', tier: 2, stat: 'critdmg', perRank: 2, maxRank: NODE_MAX_RANK },
    { id: 'swiftness', name: 'SWIFTNESS', branch: 'OFFENSE', tier: 3, stat: 'haste', perRank: 0.5, maxRank: NODE_MAX_RANK },
    { id: 'endurance', name: 'ENDURANCE', branch: 'DEFENSE', tier: 1, stat: 'hp', perRank: 12, maxRank: NODE_MAX_RANK },
    { id: 'bulwark', name: 'BULWARK', branch: 'DEFENSE', tier: 1, stat: 'resist', perRank: 0.25, maxRank: NODE_MAX_RANK },
    { id: 'parry', name: 'PARRY', branch: 'DEFENSE', tier: 2, stat: 'block', perRank: 0.25, maxRank: NODE_MAX_RANK },
    { id: 'footwork', name: 'FOOTWORK', branch: 'DEFENSE', tier: 3, stat: 'dodge', perRank: 0.25, maxRank: NODE_MAX_RANK },
    { id: 'bloodletting', name: 'BLOODLETTING', branch: 'UTILITY', tier: 1, stat: 'leech', perRank: 0.1, maxRank: NODE_MAX_RANK },
    { id: 'fortune', name: 'FORTUNE', branch: 'UTILITY', tier: 1, stat: 'mf', perRank: 1.5, maxRank: NODE_MAX_RANK },
    { id: 'insight', name: 'INSIGHT', branch: 'UTILITY', tier: 2, stat: 'xp', perRank: 0.5, maxRank: NODE_MAX_RANK },
    { id: 'thorns', name: 'RETALIATION', branch: 'UTILITY', tier: 3, stat: 'thorns', perRank: 5, maxRank: NODE_MAX_RANK },
];

export const MASTERY_BRANCHES: MasteryBranch[] = [ 'OFFENSE', 'DEFENSE', 'UTILITY' ];

/** Weapon families share specialization themes. */
const FAMILY_LIST: [string, string[]][] = [
    [ 'blade', [ 'Dagger', 'Straight Sword', 'Thrusting Sword', 'Curved Sword', 'Katana', 'Twinblade' ] ],
    [ 'heavy', [ 'Greatsword', 'Colossal Sword', 'Greataxe', 'Great Hammer' ] ],
    [ 'brute', [ 'Axe', 'Hammer', 'Flail' ] ],
    [ 'polearm', [ 'Spear', 'Halberd', 'Reaper' ] ],
    [ 'exotic', [ 'Whip', 'Fist', 'Claw' ] ],
    [ 'ranged', [ 'Bow', 'Crossbow' ] ],
    [ 'arcane', [ 'Staff', 'Sacred Seal' ] ],
];

export const WEAPON_FAMILY: Record<string, string> = Object.fromEntries(FAMILY_LIST.flatMap(([ family, classes ]) => classes.map((c) => [ c, family ])));

export interface Specialization {
    name: string;
    text: string;
    mods: StatMods;
}

export const SPEC_LEVELS = [ 50, 100, 150, 200 ];

/** Two choices per milestone, per family. */
const SPECS: Record<string, [Specialization, Specialization][]> = {
    blade: [
        [ { name: 'DUELIST', text: 'Precise cuts.', mods: { crit: 4 } }, { name: 'BLADEDANCER', text: 'Flowing strikes.', mods: { haste: 6 } } ],
        [ { name: 'HEMORRHAGE', text: 'Wounds that bleed.', mods: { leech: 3 } }, { name: 'RIPOSTE', text: 'Turn their blows.', mods: { block: 5 } } ],
        [ { name: 'VITAL STRIKE', text: 'Find the weak point.', mods: { critdmg: 30 } }, { name: 'WHIRLWIND', text: 'A storm of steel.', mods: { haste: 8, dmg: 5 } } ],
        [ { name: 'SWORD SAINT', text: 'The blade and thou are one.', mods: { crit: 6, critdmg: 40 } }, { name: 'SHADOW BLADE', text: 'Strike unseen.', mods: { dodge: 8, dmg: 15 } } ],
    ],
    heavy: [
        [ { name: 'CRUSHER', text: 'Every blow lands hard.', mods: { dmg: 8 } }, { name: 'JUGGERNAUT', text: 'Unstoppable.', mods: { resist: 4 } } ],
        [ { name: 'CLEAVE', text: 'Wide, brutal arcs.', mods: { dmg: 10 } }, { name: 'IRON HIDE', text: 'Shrug off wounds.', mods: { hp: 250 } } ],
        [ { name: 'EXECUTIONER', text: 'Finish the fallen.', mods: { critdmg: 40 } }, { name: 'BULWARK STANCE', text: 'Hold the line.', mods: { block: 8, resist: 4 } } ],
        [ { name: 'TITANSLAYER', text: 'The bigger they are.', mods: { dmg: 25 } }, { name: 'UNDYING', text: 'Refuse to fall.', mods: { hp: 600, heal: 20 } } ],
    ],
    brute: [
        [ { name: 'BRAWLER', text: 'Fight dirty.', mods: { dmg: 6, crit: 2 } }, { name: 'STALWART', text: 'Take the hit.', mods: { hp: 150 } } ],
        [ { name: 'SUNDER', text: 'Break their guard.', mods: { critdmg: 20 } }, { name: 'SPIKED', text: 'Pain for pain.', mods: { thorns: 80 } } ],
        [ { name: 'BERSERKER', text: 'Rage feeds the arm.', mods: { haste: 6, leech: 3 } }, { name: 'WARDEN', text: 'Guard thy allies.', mods: { resist: 6 } } ],
        [ { name: 'WARLORD', text: 'Lead from the front.', mods: { dmg: 20, crit: 3 } }, { name: 'MOUNTAIN', text: 'Immovable.', mods: { hp: 500, block: 6 } } ],
    ],
    polearm: [
        [ { name: 'LANCER', text: 'Strike first.', mods: { crit: 3, dmg: 3 } }, { name: 'SENTINEL', text: 'Keep them at bay.', mods: { block: 4 } } ],
        [ { name: 'IMPALE', text: 'Pierce armour.', mods: { critdmg: 25 } }, { name: 'SWEEP', text: 'Wide reach.', mods: { dmg: 8 } } ],
        [ { name: 'DRAGOON', text: 'Leap and strike.', mods: { haste: 6, crit: 3 } }, { name: 'PHALANX', text: 'A wall of points.', mods: { resist: 5, block: 5 } } ],
        [ { name: 'REAPER\'S DUE', text: 'Harvest the battlefield.', mods: { leech: 5, dmg: 15 } }, { name: 'HALBERDIER', text: 'Master of reach.', mods: { crit: 5, critdmg: 30 } } ],
    ],
    exotic: [
        [ { name: 'STREETFIGHTER', text: 'Quick and mean.', mods: { haste: 5 } }, { name: 'SNARE', text: 'Tangle and bind.', mods: { dodge: 4 } } ],
        [ { name: 'RENDING', text: 'Tear and rip.', mods: { critdmg: 25 } }, { name: 'MONK', text: 'Calm in the storm.', mods: { resist: 4, heal: 10 } } ],
        [ { name: 'FLURRY', text: 'A hundred blows.', mods: { haste: 10 } }, { name: 'PREDATOR', text: 'Go for the throat.', mods: { crit: 5 } } ],
        [ { name: 'GRANDMASTER OF THE HAND', text: 'Body is the weapon.', mods: { haste: 8, dmg: 15 } }, { name: 'APEX', text: 'Top of the chain.', mods: { crit: 6, leech: 4 } } ],
    ],
    ranged: [
        [ { name: 'MARKSMAN', text: 'Steady aim.', mods: { crit: 4 } }, { name: 'SKIRMISHER', text: 'Shoot and move.', mods: { dodge: 5 } } ],
        [ { name: 'PIERCING SHOT', text: 'Through armour.', mods: { critdmg: 25 } }, { name: 'VOLLEY', text: 'Arrows like rain.', mods: { haste: 6 } } ],
        [ { name: 'DEADEYE', text: 'Never miss.', mods: { crit: 5, dmg: 5 } }, { name: 'TRAPPER', text: 'Snares and spikes.', mods: { thorns: 120, dodge: 3 } } ],
        [ { name: 'SNIPER', text: 'One shot.', mods: { critdmg: 50, crit: 3 } }, { name: 'WINDRUNNER', text: 'Faster than the wind.', mods: { haste: 10, dodge: 6 } } ],
    ],
    arcane: [
        [ { name: 'ELEMENTALIST', text: 'Command the elements.', mods: { fire: 8, cold: 8 } }, { name: 'MENDER', text: 'Heal and endure.', mods: { heal: 15 } } ],
        [ { name: 'STORMCALLER', text: 'Lightning at thy call.', mods: { lightning: 15 } }, { name: 'WARD-WEAVER', text: 'Shields of light.', mods: { resist: 5, saves: 8 } } ],
        [ { name: 'PYROMANCER', text: 'Everything burns.', mods: { fire: 20, dmg: 5 } }, { name: 'LIGHTBRINGER', text: 'Holy fire.', mods: { radiant: 20, heal: 10 } } ],
        [ { name: 'ARCHMAGE', text: 'Mastery of all arts.', mods: { dmg: 15, crit: 4 } }, { name: 'SAINT', text: 'Blessed beyond harm.', mods: { hp: 400, resist: 6, heal: 20 } } ],
    ],
};

export const specsFor = (weaponClass: string): [Specialization, Specialization][] => SPECS[WEAPON_FAMILY[weaponClass] ?? 'blade'];

/** Tree allocations and specialization picks of one weapon class. */
export interface WeaponTree {
    nodes: Record<string, number>;
    /** Choice (0 or 1) at each milestone, or null if not chosen. */
    specs: (number | null)[];
}

export const createWeaponTree = (): WeaponTree => ({ nodes: {}, specs: [ null, null, null, null ] });

export const masteryPoints = (level: number): number => Math.max(0, Math.min(MASTERY_MAX, level));

export const pointsSpent = (tree: WeaponTree): number => Object.values(tree.nodes).reduce((a, b) => a + b, 0);

export const branchPoints = (tree: WeaponTree, branch: MasteryBranch): number =>
    MASTERY_NODES.filter((n) => n.branch === branch).reduce((a, n) => a + (tree.nodes[n.id] ?? 0), 0);

export const canRankUp = (tree: WeaponTree, nodeId: string, level: number): { ok: boolean; reason: string } => {
    const node = MASTERY_NODES.find((n) => n.id === nodeId);
    if (!node) {
        return { ok: false, reason: 'No such node.' };
    }
    if ((tree.nodes[nodeId] ?? 0) >= node.maxRank) {
        return { ok: false, reason: `${node.name} is at its highest rank.` };
    }
    if (pointsSpent(tree) >= masteryPoints(level)) {
        return { ok: false, reason: 'No mastery points left. Fight with this weapon to earn more.' };
    }
    const need = TIER_REQUIREMENT[node.tier];
    if (branchPoints(tree, node.branch) < need) {
        return { ok: false, reason: `Spend ${need} points in ${node.branch} first.` };
    }
    return { ok: true, reason: '' };
};

export const rankUp = (tree: WeaponTree, nodeId: string, level: number): string => {
    const check = canRankUp(tree, nodeId, level);
    if (!check.ok) {
        return check.reason;
    }
    tree.nodes[nodeId] = (tree.nodes[nodeId] ?? 0) + 1;
    const node = MASTERY_NODES.find((n) => n.id === nodeId)!;
    return `${node.name} rank ${tree.nodes[nodeId]}/${node.maxRank}.`;
};

export const chooseSpec = (tree: WeaponTree, milestone: number, choice: number, level: number): string => {
    if (level < SPEC_LEVELS[milestone]) {
        return `Unlocks at mastery level ${SPEC_LEVELS[milestone]}.`;
    }
    tree.specs[milestone] = choice;
    return 'Specialization chosen.';
};

/** Gold to reset a weapon's tree and specializations. */
export const resetCost = (tree: WeaponTree): number => 50 + pointsSpent(tree) * 25;

export const resetTree = (tree: WeaponTree): void => {
    tree.nodes = {};
    tree.specs = [ null, null, null, null ];
};

/** Everything a weapon's tree and specializations add. */
export const treeMods = (tree: WeaponTree | undefined, weaponClass: string, level: number): StatMods => {
    if (!tree) {
        return {};
    }
    const nodeMods = MASTERY_NODES.map((n): StatMods => ({ [n.stat]: Math.round(n.perRank * (tree.nodes[n.id] ?? 0) * 100) / 100 }));
    const specs = specsFor(weaponClass);
    const specMods = tree.specs.map((c, i) => c !== null && level >= SPEC_LEVELS[i] ? specs[i][c].mods : undefined);
    return addMods(...nodeMods, ...specMods);
};

export const describeNodeValue = (node: MasteryNode, rank: number): string => {
    const v = Math.round(node.perRank * rank * 100) / 100;
    return node.stat === 'hp' || node.stat === 'thorns' ? `+${v}` : `+${v}%`;
};
