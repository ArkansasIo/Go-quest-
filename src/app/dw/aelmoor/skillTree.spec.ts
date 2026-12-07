import { describe, expect, it } from 'vitest';
import { CLASSES } from '../systems/characters';
import { JOBS } from '../systems/jobs';
import { CLASS_TREES, SUBCLASS_TREES } from './classTrees';
import {
    SkillRanks, TreeContext, abilityText, classTree, freePoints, learnBlock, learnNode, resetTree, rowBlock, rowParts, skillTreeMods, spentInTab, spentPoints, treeAbilities, treeAbility,
} from './skillTree';

const ctx = (job: string, level = 60, ranks: SkillRanks = {}, subclass?: string): TreeContext => ({ tree: classTree(job), ranks, level, subclass });

describe('skillTree', () => {
    it('gives every class and advanced job its own tree', () => {
        for (const job of JOBS) {
            expect(CLASS_TREES[job.id]).toBeDefined();
            const tree = classTree(job.id);
            expect(tree.job).toEqual(job.id);
            expect(tree.tabs.filter((t) => t.id !== 'sub')).toHaveLength(3);
            for (const node of tree.nodes) {
                expect(node.id.startsWith(`${job.id}.`)).toBe(true);
                expect(node.name.length).toBeGreaterThan(0);
            }
        }
    });

    it('has actives, passives and one ultimate in each main category', () => {
        const tree = classTree('warden');
        for (const tab of tree.tabs.filter((t) => t.id !== 'sub')) {
            const nodes = tree.nodes.filter((n) => n.tab === tab.id);
            expect(nodes.filter((n) => n.kind === 'skill')).toHaveLength(2);
            expect(nodes.filter((n) => n.kind === 'passive')).toHaveLength(2);
            expect(nodes.filter((n) => n.kind === 'ultimate')).toHaveLength(1);
            expect(tab.rows.map((r) => r.name)).toEqual([ 'BASIC', 'CORE', 'MASTERY' ]);
        }
    });

    it('gives classes with subclasses a SUBCLASS category with a row for each', () => {
        for (const cls of CLASSES) {
            const sub = classTree(cls.id).tabs.find((t) => t.id === 'sub')!;
            expect(sub.rows.map((r) => r.subclass)).toEqual(cls.subclasses.map((s) => s.id));
            for (const s of cls.subclasses) {
                expect(SUBCLASS_TREES[s.id]?.split(',')).toHaveLength(3);
            }
        }
        expect(classTree('ronin').tabs.find((t) => t.id === 'sub')).toBeUndefined();
    });

    it('opens CORE and MASTERY by points spent in that category', () => {
        const c = ctx('warden');
        expect(rowBlock(c, 'c0.basic')).toBeUndefined();
        expect(rowBlock(c, 'c0.core')).toContain('4 points');
        for (let i = 0; i < 4; i++) {
            expect(learnNode(c, 'warden.c0.0', 'rank').ok).toBe(true);
        }
        expect(rowBlock(c, 'c0.core')).toBeUndefined();
        expect(rowBlock(c, 'c1.core')).toBeDefined();
        expect(spentInTab(c.tree, c.ranks, 'c0')).toEqual(4);
    });

    it('needs a rank before the enhancement, and the enhancement before one of two upgrades', () => {
        const c = ctx('arcanist');
        expect(learnBlock(c, 'arcanist.c0.0', 'e')).toContain('first');
        learnNode(c, 'arcanist.c0.0', 'rank');
        expect(learnBlock(c, 'arcanist.c0.0', 'a')).toContain('first');
        expect(learnNode(c, 'arcanist.c0.0', 'e').ok).toBe(true);
        expect(learnNode(c, 'arcanist.c0.0', 'b').ok).toBe(true);
        expect(learnBlock(c, 'arcanist.c0.0', 'a')).toContain('already chosen');
        expect(spentPoints(c.tree, c.ranks)).toEqual(3);
    });

    it('caps ranks: 5 for actives, 3 for passives', () => {
        const c = ctx('shade');
        for (let i = 0; i < 5; i++) {
            learnNode(c, 'shade.c0.0', 'rank');
        }
        expect(learnBlock(c, 'shade.c0.0', 'rank')).toContain('highest rank');
        for (let i = 0; i < 3; i++) {
            learnNode(c, 'shade.c0.1', 'rank');
        }
        expect(learnNode(c, 'shade.c0.1', 'rank').ok).toBe(false);
    });

    it('allows only one ultimate', () => {
        const ranks: SkillRanks = Object.fromEntries([ 'c0', 'c1' ].flatMap((tab) => [ [ `hero.${tab}.0`, 5 ], [ `hero.${tab}.1`, 3 ], [ `hero.${tab}.2`, 2 ] ]));
        const c = ctx('hero', 200, ranks);
        expect(learnNode(c, 'hero.c0.4', 'rank').ok).toBe(true);
        expect(learnBlock(c, 'hero.c1.4', 'rank')).toContain('Only one ultimate');
    });

    it('stops when no points are free', () => {
        const c = ctx('warden', 1);
        expect(freePoints(c)).toEqual(1);
        expect(learnNode(c, 'warden.c0.0', 'rank').ok).toBe(true);
        expect(learnBlock(c, 'warden.c0.1', 'rank')).toContain('No skill points');
    });

    it('opens and counts only the chosen subclass', () => {
        const c = ctx('warden', 60, {}, 'champion');
        expect(rowBlock(c, 'sub.tactician')).toContain('TACTICIAN');
        expect(learnNode(c, 'warden.champion.0', 'rank').ok).toBe(true);
        expect(skillTreeMods(c.tree, c.ranks, 'champion').crit).toBeGreaterThan(0);
        expect(skillTreeMods(c.tree, c.ranks, 'tactician').crit).toBeUndefined();
    });

    it('keeps each class its own points, and respec clears only the current one', () => {
        const ranks: SkillRanks = {};
        learnNode(ctx('warden', 10, ranks), 'warden.c0.0', 'rank');
        learnNode(ctx('arcanist', 10, ranks), 'arcanist.c0.0', 'rank');
        expect(spentPoints(classTree('warden'), ranks)).toEqual(1);
        resetTree(classTree('warden'), ranks);
        expect(spentPoints(classTree('warden'), ranks)).toEqual(0);
        expect(spentPoints(classTree('arcanist'), ranks)).toEqual(1);
    });

    it('adds up the bonuses of ranks, enhancement and upgrade', () => {
        const c = ctx('warden');
        learnNode(c, 'warden.c1.0', 'rank');
        learnNode(c, 'warden.c1.0', 'rank');
        learnNode(c, 'warden.c1.0', 'e');
        const mods = skillTreeMods(c.tree, c.ranks);
        expect(mods.hp).toEqual(8);
        expect(mods.barrier).toEqual(4);
        expect(mods.fortify).toEqual(5);
    });

    it('walks a row: skill, enhancement, both upgrades, then passives', () => {
        expect(rowParts(classTree('warden'), 'c0.basic').map((p) => p.part)).toEqual([ 'rank', 'e', 'a', 'b', 'rank' ]);
    });

    it('ignores old talents that are not part of the tree', () => {
        expect(spentPoints(classTree('warden'), Object.fromEntries([ [ 'offense_1_dmg', 3 ] ]))).toEqual(0);
    });

    it('turns learned actives into battle skills by style', () => {
        const tree = classTree('warden');
        const ranks: SkillRanks = {};
        expect(treeAbilities(tree, ranks)).toEqual([]);
        ranks['warden.c0.0'] = 3; // offense
        ranks['warden.c1.0'] = 1; // defense
        ranks['warden.c0.1'] = 3; // a passive: never a battle skill
        const skills = treeAbilities(tree, ranks);
        expect(skills.map((t) => t.id)).toEqual([ 'warden.c0.0', 'warden.c1.0' ]);
        expect(skills[0].effect.strike).toBeCloseTo(1.36);
        expect(skills[1].effect.selfEffect?.id).toEqual('fortify');
        expect(abilityText(skills[0])).toContain('STRIKE 136%');
    });

    it('makes enhancements and upgrades stronger, and ultimates recharge slowly', () => {
        const tree = classTree('chaplain');
        const heal = tree.nodes.find((n) => n.id === 'chaplain.c0.0')!;
        const ranksOf = (...keys: string[]): SkillRanks => Object.fromEntries(keys.map((k) => [ k, 1 ]));
        const base = treeAbility(heal, ranksOf('chaplain.c0.0'))!;
        const better = treeAbility(heal, ranksOf('chaplain.c0.0', 'chaplain.c0.0:e', 'chaplain.c0.0:b'))!;
        expect(better.effect.healPct).toBeGreaterThan(base.effect.healPct!);
        const ult = tree.nodes.find((n) => n.kind === 'ultimate')!;
        expect(treeAbility(ult, { [ult.id]: 1 })!.cooldown).toBeGreaterThan(base.cooldown);
    });

    it('offers subclass actives only with that subclass chosen', () => {
        const tree = classTree('warden');
        const ranks: SkillRanks = Object.fromEntries([ [ 'warden.champion.0', 2 ] ]);
        expect(treeAbilities(tree, ranks, 'champion')).toHaveLength(1);
        expect(treeAbilities(tree, ranks, 'tactician')).toHaveLength(0);
    });
});
