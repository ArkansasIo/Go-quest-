import { describe, expect, it } from 'vitest';
import { JOBS } from '../systems/jobs';
import { COMBAT_ARTS, MAX_ARTS, artGroupsFor, artMultiplier, artsFor } from './combatArts';
import { GEAR_TIERS, MAX_STARS, gearLevel, guardFor, powerLevel, rankFor, starCost, starMods, tierFor, tierImplicit } from './gearTiers';
import { SPECIALIZATIONS, specsForJob } from './specializations';
import { GUILD_UPGRADES, RIVAL_GUILDS, activeGuildEvents, nextGuildEvent, rivalScore, upgradeMods, warOver, warSpoils } from './guildOps';
import { completeWord, parseChatInput, parseLogLine } from './chatRules';
import { makeHeroTag } from './accounts';
import { parseMessage } from '../multiplayer/protocol';

describe('combat arts', () => {
    it('has 36 arts, 18 of each kind, unlocking from 1 to 100', () => {
        expect(COMBAT_ARTS).toHaveLength(36);
        expect(COMBAT_ARTS.filter((a) => a.kind === 'physical')).toHaveLength(18);
        expect(Math.min(...COMBAT_ARTS.map((a) => a.level))).toBe(1);
        expect(Math.max(...COMBAT_ARTS.map((a) => a.level))).toBe(100);
        expect(MAX_ARTS).toBe(4);
    });

    it('gives every job two groups and a level-1 art', () => {
        for (const j of JOBS) {
            expect(artGroupsFor(j.id)).toHaveLength(2);
            expect(artsFor(j.id, 1).length).toBeGreaterThan(0);
        }
        expect(artsFor('berserker', 100).every((a) => [ 'brute', 'primal' ].includes(a.group))).toBe(true);
    });

    it('doubles execute arts below half health', () => {
        const ex = COMBAT_ARTS.find((a) => a.execute);
        expect(ex && artMultiplier(ex, 40)).toBe(2);
        expect(ex && artMultiplier(ex, 60)).toBe(1);
    });
});

describe('gear tiers and stars', () => {
    it('maps item levels to 23 tiers', () => {
        expect(GEAR_TIERS).toHaveLength(23);
        expect(tierFor(1).name).toBe('CRUDE');
        expect(tierFor(99).name).toBe('STORMFORGED');
        expect(tierFor(720).name).toBe('DAWNFORGED');
    });

    it('adds implicit stats that join at higher tiers', () => {
        expect(tierImplicit('weapon', 1)).toEqual({ dmg: 1 });
        expect(Object.keys(tierImplicit('weapon', 20)).sort()).toEqual([ 'crit', 'critdmg', 'dmg', 'hit' ]);
        expect(tierImplicit('armor', 14).thorns).toBe(1);
        expect(guardFor(1)).toBe('fortify');
        expect(guardFor(23)).toBe('bless');
    });

    it('ranks and prices stars', () => {
        expect(rankFor(1)).toBe('F');
        expect(rankFor(650)).toBe('SSS');
        expect(starCost(0, 10).chance).toBe(1);
        expect(starCost(6, 10).risky).toBe(true);
        expect(starCost(MAX_STARS - 1, 10).chance).toBeGreaterThanOrEqual(0.25);
        expect(starMods('weapon', 3)).toEqual({ dmg: 6, critdmg: 3 });
        expect(gearLevel(42, 0)).toBe('0546');
        expect(powerLevel(720, 8, 12)).toHaveLength(6);
    });
});

describe('specializations', () => {
    it('gives every job exactly two', () => {
        expect(SPECIALIZATIONS).toHaveLength(JOBS.length * 2);
        expect(JOBS.every((j) => specsForJob(j.id).length === 2)).toBe(true);
        expect(new Set(SPECIALIZATIONS.map((s) => s.id)).size).toBe(SPECIALIZATIONS.length);
    });
});

describe('guild operations', () => {
    it('scores wars and ends them after three days', () => {
        expect(rivalScore(RIVAL_GUILDS[0], 3, 'x')).toBe(rivalScore(RIVAL_GUILDS[0], 3, 'x'));
        expect(warOver({ rival: 'crimson', started: 5, ours: 0, theirs: 0 }, 7)).toBe(false);
        expect(warOver({ rival: 'crimson', started: 5, ours: 0, theirs: 0 }, 8)).toBe(true);
        expect(warSpoils(true, RIVAL_GUILDS[4]).gold).toBeGreaterThan(warSpoils(true, RIVAL_GUILDS[0]).gold);
    });

    it('runs the calendar and upgrades', () => {
        expect(activeGuildEvents(new Date(2026, 11, 2, 20)).map((e) => e.id)).toEqual([ 'raid_night' ]);
        expect(activeGuildEvents(new Date(2026, 11, 2, 9))).toEqual([]);
        expect(nextGuildEvent(new Date(2026, 11, 2, 9)).event.id).toBe('raid_night');
        expect(upgradeMods({ armory: 2, library: 1 })).toMatchObject({ dmg: 4, xp: 3 });
        expect(GUILD_UPGRADES[0].cost(1)).toBeGreaterThan(GUILD_UPGRADES[0].cost(0));
    });
});

describe('chat rules', () => {
    it('reads log lines', () => {
        expect(parseLogLine('[TRADE] Bram: wts sword')).toEqual({ channel: 'trade', from: 'BRAM', text: 'wts sword' });
        expect(parseLogLine('[W] Bram: psst')).toEqual({ channel: 'whisper', from: 'BRAM', text: 'psst' });
        expect(parseLogLine('[W] to Bram: hi').prefix).toBe('To');
        expect(parseLogLine('Ash: hello').channel).toBe('say');
        expect(parseLogLine('Bram joins thy battle!').from).toBeUndefined();
    });

    it('rejects unknown wire chat channels instead of downgrading them to SAY', () => {
        expect(parseMessage({ t: 'chat', text: 'hello', ch: 'raid' })).toBeUndefined();
        expect(parseMessage({ t: 'chat', text: 'hello', ch: 'party' })).toEqual({ t: 'chat', text: 'hello', ch: 'party' });
        expect(parseMessage({ t: 'chat', text: 'hello' })).toEqual({ t: 'chat', text: 'hello' });
    });

    it('parses commands and sticky channels', () => {
        expect(parseChatInput('hello', 'party')).toEqual({ kind: 'message', channel: 'party', text: 'hello', switched: false });
        expect(parseChatInput('/g hi all', 'say')).toEqual({ kind: 'message', channel: 'guild', text: 'hi all', switched: true });
        expect(parseChatInput('/w bram hey', 'say')).toMatchObject({ channel: 'whisper', to: 'BRAM', text: 'hey' });
        expect(parseChatInput('/r ok', 'say').kind).toBe('error');
        expect(parseChatInput('/r ok', 'say', undefined, 'BRAM')).toMatchObject({ channel: 'whisper', to: 'BRAM' });
        expect(parseChatInput('again', 'say', 'BRAM')).toMatchObject({ channel: 'whisper', to: 'BRAM' });
        expect(parseChatInput('/roll 20', 'say')).toEqual({ kind: 'roll', max: 20 });
        expect(parseChatInput('/zzz', 'say').kind).toBe('error');
        expect(completeWord('/p', [ '/party', '/p', '/say' ])).toEqual([ '/party', '/p' ]);
        expect(completeWord('br', [ 'BRAM', 'ASH' ])).toEqual([ 'BRAM' ]);
    });
});

describe('hero tags', () => {
    it('makes NAME#1234 tags that avoid taken ones', () => {
        let i = 0;
        const seq = [ 0, 0, 0.5 ];
        const rng = () => seq[i++ % seq.length];
        expect(makeHeroTag('Ash', [], () => 0)).toBe('ASH#1000');
        expect(makeHeroTag('Ash', [ 'ASH#1000' ], rng)).toBe('ASH#5500');
    });
});
