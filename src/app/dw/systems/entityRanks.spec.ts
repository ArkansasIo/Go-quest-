import { describe, expect, it } from 'vitest';
import { entityNameplate, monsterThreatScore, rankForScore, rankMonster, rankNpc } from './entityRanks';

describe('entity ranks and titles', () => {
    it('uses all nine existing F-to-SSS rank bands and twelve-star apex cap', () => {
        expect(rankForScore(0).rank).toBe('F');
        expect(rankForScore(220).rank).toBe('SSS');
        expect(rankForScore(220).stars).toBe(12);
    });

    it('raises monster rank with authored boss threat modifiers', () => {
        const common = rankMonster({ name: 'Mire Slime', level: 4, kind: 'normal', hp: 8 });
        const boss = rankMonster({ name: 'Mire Tyrant', level: 90, kind: 'worldBoss', hp: 90000, damage: 500, defence: 300 });
        expect(monsterThreatScore({ level: 90, kind: 'worldBoss', hp: 90000, damage: 500, defence: 300 })).toBeGreaterThan(common.threatScore);
        expect(boss.rank).not.toBe('F');
        expect(boss.displayName).toContain('Worldbreaker');
    });

    it('allows authored rank and title overrides for story characters', () => {
        const monster = rankMonster({ name: 'Malgreth', level: 500, kind: 'apex', rank: 'SSS', title: 'Eclipse Sovereign' });
        expect(monster.displayName).toBe('Malgreth, Eclipse Sovereign');
        expect(monster.rank).toBe('SSS');
    });

    it('derives NPC standing from role and renown without treating profession as combat power', () => {
        const villager = rankNpc({ name: 'Tomas', role: 'citizen' });
        const marshal = rankNpc({ name: 'Arielle', role: 'commander', faction: 'Aelmoor Crown', renown: 100 });
        expect(marshal.authorityScore).toBeGreaterThan(villager.authorityScore);
        expect(marshal.displayName).toContain('Commander Arielle of the Aelmoor Crown');
        expect(entityNameplate(marshal)).toContain('[A]');
    });

    it('keeps NPC custom titles and rank overrides stable', () => {
        const npc = rankNpc({ name: 'Seren', role: 'scholar', title: 'Keeper of the First Flame', rank: 'SS' });
        expect(npc.displayName).toBe('Keeper of the First Flame Seren');
        expect(npc.rank).toBe('SS');
    });

    it('handles invalid numeric threat input safely', () => {
        expect(rankMonster({ name: 'Unknown', level: Number.NaN, threatScore: Number.NaN }).rank).toBe('F');
    });
});
