/**
 * Class skill trees, in the style of an ARPG. Every class has its own tree (classTrees.ts):
 *
 * - **Three main categories**, each a way to play the class, and a **SUBCLASS** category.
 * - Each main category has seven **sub-categories** spread over levels 1-720, each opened by a
 *   level and by points spent in that category: BASIC (level 1), CORE (10, 4 points), MASTERY
 *   (30, 10), EXALTED (100, 16), MYTHIC (250, 26), ASCENDED (450, 36) and ETERNAL (720, 46).
 *   The SUBCLASS category has a row for each of the class's two subclasses; only the chosen one
 *   can be learned.
 * - **Active skills** take up to 5 ranks. One with a rank can take its **enhancement**, and an
 *   enhanced skill can take **one of two upgrades**. **Passives** take up to 3 ranks.
 * - Each MASTERY holds an **ultimate**; only one ultimate can be learned.
 *
 * Points (skillPoints): one a level to 30, then one every 5 levels, 168 at 720. Every class has
 * its own: node ids start with the class id, so changing class keeps each tree as it was.
 * All learned nodes live in one Record<string, number> (so talent loadouts keep working):
 * `node` = rank, `node:e` = enhancement, `node:a` / `node:b` = the chosen upgrade.
 */
import { StatMods, SUBSTATS, SubstatKey } from '../systems/stats';
import { getClass } from '../systems/characters';
import { getJob } from '../systems/jobs';
import type { AbilityEffect } from '../systems/jobs';
import { CLASS_TREES, SUBCLASS_TREES, Style } from './classTrees';

export type NodeKind = 'skill' | 'passive' | 'ultimate';
export type Part = 'rank' | 'e' | 'a' | 'b';

export interface Upgrade {
    name: string;
    mods: StatMods;
}

export interface SkillNode {
    id: string;
    tab: string;
    row: string;
    kind: NodeKind;
    /** What it does in battle (actives) and which bonuses it gives. */
    style: Style;
    name: string;
    maxRank: number;
    /** Bonus per rank. */
    perRank: StatMods;
    /** Actives and ultimates: the enhancement, then a choice of two upgrades. */
    enhancement?: Upgrade;
    upgrades?: [ Upgrade, Upgrade ];
}

export interface RowDef {
    id: string;
    name: string;
    /** Points spent in this row's category needed to open it. */
    unlock: number;
    /** Hero level needed to open it. */
    level?: number;
    /** A subclass row: only learnable with this subclass chosen. */
    subclass?: string;
}

export interface TabDef {
    id: string;
    name: string;
    /** What the category is about. */
    style: string;
    rows: RowDef[];
}

export interface ClassTree {
    job: string;
    name: string;
    tabs: TabDef[];
    nodes: SkillNode[];
}

export const STYLE_NAMES: Record<Style, string> = { o: 'OFFENSE', d: 'DEFENSE', s: 'SUPPORT', u: 'UTILITY' };
export const SUB_ROWS: { id: string; name: string; unlock: number; level: number }[] = [
    { id: 'basic', name: 'BASIC', unlock: 0, level: 1 },
    { id: 'core', name: 'CORE', unlock: 4, level: 10 },
    { id: 'mastery', name: 'MASTERY', unlock: 10, level: 30 },
    { id: 'exalted', name: 'EXALTED', unlock: 16, level: 100 },
    { id: 'mythic', name: 'MYTHIC', unlock: 26, level: 250 },
    { id: 'ascended', name: 'ASCENDED', unlock: 36, level: 450 },
    { id: 'eternal', name: 'ETERNAL', unlock: 46, level: 720 },
];

/** Skill points: one a level to 30, then one every 5 levels (168 at level 720). */
export const skillPoints = (level: number): number => Math.min(level, 30) + Math.floor(Math.max(0, Math.min(level, 720) - 30) / 5);

/** The high tiers' passives: two per tier, named by tier and style, growing with each tier. */
const HIGH_TIERS: { row: string; word: string; mult: number }[] = [
    { row: 'exalted', word: 'EXALTED', mult: 1 },
    { row: 'mythic', word: 'MYTHIC', mult: 2 },
    { row: 'ascended', word: 'ASCENDED', mult: 3 },
];
const HIGH_NOUNS: Record<Style, [ string, string ]> = {
    o: [ 'FURY', 'EDGE' ], d: [ 'BULWARK', 'FORTITUDE' ], s: [ 'GRACE', 'RENEWAL' ], u: [ 'CUNNING', 'SWIFTNESS' ],
};
const highMods = (style: Style, el: SubstatKey, which: 0 | 1, m: number): StatMods => ({
    o: [ { dmg: 2 * m, [el]: 3 * m }, { crit: m, critdmg: 5 * m } ],
    d: [ { hp: 12 * m, resist: m }, { fortify: 3 * m, drElite: 2 * m } ],
    s: [ { heal: 3 * m, mp: 5 * m }, { regen: m, barrier: 3 * m } ],
    u: [ { cdr: m, haste: m }, { luckyHit: 2 * m, resourceGen: 3 * m } ],
} as Record<Style, [ StatMods, StatMods ]>)[style][which];
/** The one-rank legendary passive at the top of each category. */
const eternalMods = (style: Style, el: SubstatKey): StatMods => ({
    o: { dmg: 25, [el]: 40, critdmg: 30 }, d: { hp: 300, fortify: 25, drElite: 15 }, s: { heal: 40, barrier: 25, mp: 60 }, u: { cdr: 15, haste: 12, luckyHit: 20 },
} as Record<Style, StatMods>)[style];

interface StyleStats {
    active: StatMods;
    passives: [ StatMods, StatMods ];
    ultimate: StatMods;
    enhancement: StatMods;
    upgrades: [ StatMods, StatMods ];
    words: [ string, string ];
}

/** What each style of skill gives; `el` is the class's element. */
const styleStats = (style: Style, el: SubstatKey): StyleStats => ({
    o: { active: { dmg: 2, [el]: 3 }, passives: [ { crit: 1 }, { critdmg: 4 } ], ultimate: { dmg: 15, [el]: 20 },
        enhancement: { crit: 2 }, upgrades: [ { vulnDmg: 10 }, { overpower: 3 } ], words: [ 'BRUTAL', 'PRECISE' ] },
    d: { active: { barrier: 2, hp: 4 }, passives: [ { resist: 1 }, { hp: 6 } ], ultimate: { hp: 60, fortify: 15 },
        enhancement: { fortify: 5 }, upgrades: [ { drElite: 6 }, { thorns: 8 } ], words: [ 'WARDED', 'ENDURING' ] },
    s: { active: { heal: 3, mp: 3 }, passives: [ { heal: 2 }, { mp: 4 } ], ultimate: { heal: 25, barrier: 10 },
        enhancement: { heal: 5 }, upgrades: [ { regen: 1 }, { cdr: 4 } ], words: [ 'BLESSED', 'FLOWING' ] },
    u: { active: { cdr: 1, ccDmg: 3 }, passives: [ { haste: 1 }, { luckyHit: 2 } ], ultimate: { haste: 8, cdr: 8 },
        enhancement: { cdr: 3 }, upgrades: [ { ccDmg: 10 }, { resourceGen: 6 } ], words: [ 'SWIFT', 'CUNNING' ] },
} as Record<Style, StyleStats>)[style];

/** Each bonus divided by `by` (or multiplied, below 1), at least 1. */
const scaled = (mods: StatMods, by: number): StatMods =>
    Object.fromEntries(Object.entries(mods).map(([ k, v ]) => [ k, Math.max(1, Math.round(v / by)) ]));

const active = (id: string, tab: string, row: string, name: string, perRank: StatMods, st: StyleStats, style: Style, ultimate = false): SkillNode => {
    const boost = (mods: StatMods) => ultimate ? scaled(mods, 0.5) : mods;
    return {
        id, tab, row, kind: ultimate ? 'ultimate' : 'skill', style, name, maxRank: ultimate ? 1 : 5, perRank,
        enhancement: { name: `${ultimate ? 'PRIME' : 'ENHANCED'} ${name}`, mods: boost(st.enhancement) },
        upgrades: [
            { name: `${ultimate ? 'SUPREME' : st.words[0]} ${name}`, mods: boost(st.upgrades[0]) },
            { name: `${st.words[1]} ${name}`, mods: boost(st.upgrades[1]) },
        ],
    };
};

const passive = (id: string, tab: string, row: string, name: string, perRank: StatMods, style: Style): SkillNode =>
    ({ id, tab, row, kind: 'passive', style, name, maxRank: 3, perRank });

const DEFENSIVE_KEYS: SubstatKey[] = [ 'hp', 'acb', 'resist', 'block', 'thorns', 'saves', 'dodge' ];

const CACHE = new Map<string, ClassTree>();

/** The tree of a class (or advanced job). Unknown ids get the HERO's. */
export const classTree = (jobId: string): ClassTree => {
    const cached = CACHE.get(jobId);
    if (cached) {
        return cached;
    }
    const job = jobId in CLASS_TREES ? jobId : 'hero';
    const def = CLASS_TREES[job];
    const tabs: TabDef[] = [];
    const nodes: SkillNode[] = [];
    def.categories.forEach((text, c) => {
        const [ name, style, list ] = text.split('|') as [ string, Style, string ];
        const names = list.split(',');
        const tab = `c${c}`;
        const st = styleStats(style, def.element);
        const id = (i: number) => `${job}.${tab}.${i}`;
        tabs.push({ id: tab, name, style: STYLE_NAMES[style], rows: SUB_ROWS.map((r) => ({ ...r, id: `${tab}.${r.id}` })) });
        nodes.push(
            active(id(0), tab, `${tab}.basic`, names[0], st.active, st, style),
            passive(id(1), tab, `${tab}.basic`, names[1], st.passives[0], style),
            active(id(2), tab, `${tab}.core`, names[2], scaled(st.active, 0.67), st, style),
            passive(id(3), tab, `${tab}.core`, names[3], st.passives[1], style),
            active(id(4), tab, `${tab}.mastery`, names[4], st.ultimate, st, style, true),
        );
        HIGH_TIERS.forEach((t, i) => {
            for (const which of [ 0, 1 ] as const) {
                const node = passive(id(5 + i * 2 + which), tab, `${tab}.${t.row}`, `${t.word} ${HIGH_NOUNS[style][which]}`, highMods(style, def.element, which, t.mult), style);
                nodes.push({ ...node, maxRank: 5 });
            }
        });
        nodes.push({ ...passive(id(11), tab, `${tab}.eternal`, `ETERNAL ${name}`, eternalMods(style, def.element), style), maxRank: 1 });
    });
    const cls = getClass(job);
    if (cls) {
        tabs.push({ id: 'sub', name: 'SUBCLASS', style: 'SUBCLASS', rows: cls.subclasses.map((s) => ({ id: `sub.${s.id}`, name: s.name, unlock: 0, subclass: s.id })) });
        for (const s of cls.subclasses) {
            const names = (SUBCLASS_TREES[s.id] ?? `${s.name} STRIKE,${s.name} WAY,${s.name} SOUL`).split(',');
            const keys = Object.keys(s.mods) as SubstatKey[];
            const style: Style = keys.includes('heal') ? 's' : keys.some((k) => DEFENSIVE_KEYS.includes(k)) ? 'd' : 'o';
            const st = styleStats(style, def.element);
            const row = `sub.${s.id}`;
            nodes.push(
                active(`${job}.${s.id}.0`, 'sub', row, names[0], scaled(s.mods, 4), st, style),
                passive(`${job}.${s.id}.1`, 'sub', row, names[1], scaled(s.mods, 3), style),
                passive(`${job}.${s.id}.2`, 'sub', row, names[2], { [def.element]: 3 }, style),
            );
        }
    }
    const tree = { job, name: getJob(job).name, tabs, nodes };
    CACHE.set(jobId, tree);
    return tree;
};

export type SkillRanks = Record<string, number | undefined>;

/** Everything a rule needs: the tree, what is learned, the hero's level and chosen subclass. */
export interface TreeContext {
    tree: ClassTree;
    ranks: SkillRanks;
    level: number;
    subclass?: string;
}

export const getNode = (tree: ClassTree, id: string): SkillNode | undefined => tree.nodes.find((n) => n.id === id);

const keysOf = (n: SkillNode): string[] => [ n.id, ...n.enhancement ? [ `${n.id}:e`, `${n.id}:a`, `${n.id}:b` ] : [] ];

const spentOn = (ranks: SkillRanks, nodes: SkillNode[]): number =>
    nodes.reduce((sum, n) => sum + keysOf(n).reduce((s, k) => s + (ranks[k] ?? 0), 0), 0);

/** Points spent in this class's tree. */
export const spentPoints = (tree: ClassTree, ranks: SkillRanks): number => spentOn(ranks, tree.nodes);

export const spentInTab = (tree: ClassTree, ranks: SkillRanks, tab: string): number => spentOn(ranks, tree.nodes.filter((n) => n.tab === tab));

export const freePoints = (ctx: TreeContext): number => skillPoints(ctx.level) - spentPoints(ctx.tree, ctx.ranks);

export const findRow = (tree: ClassTree, rowId: string): { tab: TabDef; row: RowDef } | undefined => {
    for (const tab of tree.tabs) {
        const row = tab.rows.find((r) => r.id === rowId);
        if (row) {
            return { tab, row };
        }
    }
    return undefined;
};

/** Why a row can't be learned in yet, or undefined if it can. */
export const rowBlock = (ctx: TreeContext, rowId: string): string | undefined => {
    const found = findRow(ctx.tree, rowId);
    if (!found) {
        return 'No such row.';
    }
    const { tab, row } = found;
    if (row.subclass) {
        return ctx.subclass === row.subclass ? undefined : `Choose the ${row.name} subclass first.`;
    }
    if (row.level && ctx.level < row.level) {
        return `Reach level ${row.level} to open ${row.name}.`;
    }
    const spent = spentInTab(ctx.tree, ctx.ranks, tab.id);
    return spent >= row.unlock ? undefined : `Spend ${row.unlock} points in ${tab.name} to open ${row.name} (${spent} now).`;
};

/** Removes this class's learned nodes (respec); other classes' trees are kept. */
export const resetTree = (tree: ClassTree, ranks: SkillRanks): void => {
    for (const n of tree.nodes) {
        for (const k of keysOf(n)) {
            Reflect.deleteProperty(ranks, k);
        }
    }
};

/** Why a point can't go into a node (or part of one), or undefined if it can. */
export const learnBlock = (ctx: TreeContext, id: string, part: Part): string | undefined => {
    const { tree, ranks } = ctx;
    const n = getNode(tree, id);
    if (!n) {
        return 'No such skill.';
    }
    const rank = ranks[id] ?? 0;
    if (part === 'rank' && rank >= n.maxRank) {
        return `${n.name} is at its highest rank.`;
    }
    if (part !== 'rank' && ranks[`${id}:${part}`]) {
        return 'Already learned.';
    }
    if (freePoints(ctx) <= 0) {
        return 'No skill points left. Gain levels for more.';
    }
    const block = rowBlock(ctx, n.row);
    if (block) {
        return block;
    }
    if (part === 'rank') {
        if (rank === 0 && n.kind === 'ultimate') {
            const taken = tree.nodes.find((o) => o.kind === 'ultimate' && o.id !== id && (ranks[o.id] ?? 0) > 0);
            if (taken) {
                return `Only one ultimate: thou hast ${taken.name}.`;
            }
        }
        return undefined;
    }
    if (!n.enhancement) {
        return `${n.name} has no upgrades.`;
    }
    if (part === 'e') {
        return rank === 0 ? `Learn ${n.name} first.` : undefined;
    }
    if (!ranks[`${id}:e`]) {
        return `Take ${n.enhancement.name} first.`;
    }
    return ranks[`${id}:a`] || ranks[`${id}:b`] ? 'An upgrade is already chosen.' : undefined;
};

/** Spends a point. Returns what happened. */
export const learnNode = (ctx: TreeContext, id: string, part: Part): { ok: boolean; message: string } => {
    const block = learnBlock(ctx, id, part);
    if (block) {
        return { ok: false, message: block };
    }
    const n = getNode(ctx.tree, id)!;
    if (part === 'rank') {
        ctx.ranks[id] = (ctx.ranks[id] ?? 0) + 1;
        return { ok: true, message: `${n.name} rank ${ctx.ranks[id]}/${n.maxRank}.` };
    }
    ctx.ranks[`${id}:${part}`] = 1;
    const name = part === 'e' ? n.enhancement!.name : n.upgrades![part === 'a' ? 0 : 1].name;
    return { ok: true, message: `${name} learned.` };
};

/** Every bonus this class's learned nodes give. A subclass row only counts while that subclass is chosen. */
export const skillTreeMods = (tree: ClassTree, ranks: SkillRanks | undefined, subclass?: string): StatMods => {
    const out: StatMods = {};
    const add = (mods: StatMods, times = 1) => {
        for (const [ k, v ] of Object.entries(mods) as [ SubstatKey, number ][]) {
            out[k] = (out[k] ?? 0) + v * times;
        }
    };
    for (const n of tree.nodes) {
        const rank = ranks?.[n.id] ?? 0;
        const row = findRow(tree, n.row)?.row;
        if (!rank || row?.subclass && row.subclass !== subclass) {
            continue;
        }
        add(n.perRank, rank);
        if (n.enhancement && ranks?.[`${n.id}:e`]) {
            add(n.enhancement.mods);
        }
        if (n.upgrades && ranks?.[`${n.id}:a`]) {
            add(n.upgrades[0].mods);
        }
        if (n.upgrades && ranks?.[`${n.id}:b`]) {
            add(n.upgrades[1].mods);
        }
    }
    return out;
};

/** "CRIT +2%, MAX HP +8" for a set of bonuses, times a count of ranks. */
export const modsText = (mods: StatMods, times = 1): string =>
    (Object.entries(mods) as [ SubstatKey, number ][])
        .map(([ k, v ]) => `${SUBSTATS[k].name} +${v * times}${SUBSTATS[k].unit === '%' ? '%' : ''}`).join(', ');

export interface PartRef {
    id: string;
    part: Part;
}

/** The parts of a row, left to right as the tree screen walks them: each skill, its enhancement, then both upgrades. */
export const rowParts = (tree: ClassTree, rowId: string): PartRef[] => tree.nodes.filter((n) => n.row === rowId).flatMap((n): PartRef[] =>
    n.enhancement ? [ { id: n.id, part: 'rank' }, { id: n.id, part: 'e' }, { id: n.id, part: 'a' }, { id: n.id, part: 'b' } ] : [ { id: n.id, part: 'rank' } ]);

/** Whether a part is learned (a rank, for the node itself). */
export const partLearned = (ranks: SkillRanks, ref: PartRef): boolean =>
    ref.part === 'rank' ? (ranks[ref.id] ?? 0) > 0 : !!ranks[`${ref.id}:${ref.part}`];

/** A learned active skill as a battle ability: what it does, and how many turns it needs to recharge. */
export interface TreeAbility {
    id: string;
    name: string;
    cooldown: number;
    effect: AbilityEffect;
}

const round2 = (n: number): number => Math.round(n * 100) / 100;

/**
 * What a learned active skill or ultimate does in battle, by its style, rank, enhancement and
 * upgrade. Offense strikes hard, defense guards, support heals, utility hinders the foe.
 */
export const treeAbility = (node: SkillNode, ranks: SkillRanks): TreeAbility | undefined => {
    const rank = ranks[node.id] ?? 0;
    if (!rank || node.kind === 'passive') {
        return undefined;
    }
    const ult = node.kind === 'ultimate';
    const enhanced = !!ranks[`${node.id}:e`];
    const a = !!ranks[`${node.id}:a`];
    const b = !!ranks[`${node.id}:b`];
    const bonus = (enhanced ? 0.15 : 0) + (b ? 0.2 : 0);
    let effect: AbilityEffect;
    switch (node.style) {
        case 'o':
            effect = { strike: round2((ult ? 2.4 : 1.15 + 0.07 * rank) + bonus), ...a ? { enemyEffect: { id: 'vulnerable', turns: 2 } } : {} };
            break;
        case 'd':
            effect = { strike: round2((ult ? 1.2 : 0.7 + 0.04 * rank) + (b ? 0.2 : 0)),
                selfEffect: a || ult ? { id: 'barrier', turns: 4, pool: (ult ? 120 : 30) + 10 * rank } : { id: 'fortify', turns: 2 + (enhanced ? 1 : 0) } };
            break;
        case 's':
            effect = { healPct: Math.round((ult ? 45 : 14 + 3 * rank) + (enhanced ? 5 : 0) + (b ? 8 : 0)), ...a ? { selfEffect: { id: 'regen', turns: 3 } } : {} };
            break;
        default:
            effect = { strike: round2((ult ? 1.6 : 0.85 + 0.04 * rank) + (enhanced ? 0.1 : 0)),
                enemyEffect: a || ult ? { id: 'stunned', turns: 1 } : { id: 'slowed', turns: 2 + (b ? 1 : 0) } };
    }
    return { id: node.id, name: node.name, cooldown: ult ? 6 : Math.max(2, 4 - (b && node.style === 'u' ? 1 : 0)), effect };
};

/** Every learned active skill of the class (subclass ones only while that subclass is chosen). */
export const treeAbilities = (tree: ClassTree, ranks: SkillRanks | undefined, subclass?: string): TreeAbility[] =>
    !ranks ? [] : tree.nodes.filter((n) => {
        const row = findRow(tree, n.row)?.row;
        return !row?.subclass || row.subclass === subclass;
    }).map((n) => treeAbility(n, ranks)).filter((t): t is TreeAbility => !!t);

/** "STRIKE 129%, SLOWED 2 TURNS, RECHARGE 4" for the skill screen. */
export const abilityText = (t: TreeAbility): string => {
    const e = t.effect;
    const parts: string[] = [];
    if (e.strike) {
        parts.push(`STRIKE ${Math.round(e.strike * 100)}%`);
    }
    if (e.healPct) {
        parts.push(`HEAL ${e.healPct}%`);
    }
    if (e.selfEffect) {
        parts.push(`${e.selfEffect.id.toUpperCase()}${e.selfEffect.pool ? ` ${e.selfEffect.pool}` : ''} ${e.selfEffect.turns}T`);
    }
    if (e.enemyEffect) {
        parts.push(`FOE ${e.enemyEffect.id.toUpperCase()} ${e.enemyEffect.turns}T`);
    }
    parts.push(`RECHARGE ${t.cooldown}`);
    return parts.join(', ');
};
