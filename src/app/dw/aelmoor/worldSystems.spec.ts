import { describe, expect, it } from 'vitest';
import { seededRng } from '../systems/rng';
import {
    WORLD_EVENTS, contribute, contributionTier, createWorldState, currentEvent, dailyBounties, eventForWindow, eventPayout, progressFor, upcomingEvents,
} from './worldEvents';
import {
    GUILD_PERKS, MAX_GUILD_LEVEL, addGuildXp, dailyTick, demote, foundGuild, goalProgress, guildMods, guildXpFor, promote, recruitBoard, weeklyGoals,
} from './guild';
import { buyHouse, dailyYield, housingMods, restAtHome, roomLevel, trophyBonus, upgradeCost, upgradeRoom } from './housing';
import { MAX_MAIL, claim, createMailbox, deliver, unreadCount } from './mail';
import { QUARTERMASTER, discounted, factionForRegion, killReputation, meetsStanding } from './factionServices';

describe('world events', () => {
    it('schedules events deterministically, with gaps', () => {
        expect(eventForWindow(5, 2)).toEqual(eventForWindow(5, 2));
        const all = Array.from({ length: 30 * 6 }, (unused, i) => ({ w: i % 6, e: eventForWindow(Math.floor(i / 6), i % 6) }))
            .filter((x) => !!x.e);
        expect(all.length).toBeGreaterThan(80);
        expect(all.length).toBeLessThan(180);
        expect(all.every((x) => x.e!.end - x.e!.start === 240)).toBe(true);
        expect(all.filter((x) => x.e!.def.nightOnly).every((x) => x.w === 0 || x.w === 5)).toBe(true);
    });

    it('finds the event at a time and lists upcoming ones in order', () => {
        const clock = 3 * 1440 + 500;
        const e = currentEvent(clock) ?? { start: clock, end: clock + 1 };
        expect(clock).toBeGreaterThanOrEqual(e.start);
        expect(clock).toBeLessThan(e.end);
        const next = upcomingEvents(clock, 4);
        expect(next.length).toEqual(4);
        expect(next.every((x) => x.start > clock)).toBe(true);
        expect(next.every((x, i) => i === 0 || x.start > next[i - 1].start)).toBe(true);
    });

    it('completes an event once and pays by contribution', () => {
        const event = { key: '1:1', def: WORLD_EVENTS[0], region: 'elderwood', start: 0, end: 240 };
        const state = createWorldState();
        let done = false;
        for (let i = 0; i < 30 && !done; i++) {
            done = contribute(state, event, 1, 0);
        }
        expect(done).toBe(true);
        expect(contribute(state, event, 1, 0)).toBe(false);
        expect(progressFor(state, event).mine).toEqual(event.def.goal);
        expect(contributionTier(8, 15)).toEqual('GOLD');
        expect(contributionTier(4, 15)).toEqual('SILVER');
        expect(contributionTier(1, 15)).toEqual('BRONZE');
        expect(eventPayout(event, 15, 10).gold).toBeGreaterThan(eventPayout(event, 1, 10).gold);
    });

    it('posts three different bounties a day in reachable regions', () => {
        const list = dailyBounties(7, 5, [ 'Slime', 'Drakee', 'Ghost', 'Wolf', 'Knight' ]);
        expect(list.length).toEqual(3);
        expect(new Set(list.map((b) => b.name)).size).toEqual(3);
        expect(dailyBounties(7, 5, [ 'Slime', 'Drakee', 'Ghost', 'Wolf', 'Knight' ])).toEqual(list);
        list.forEach((b) => {
            expect(b.gold).toBeGreaterThan(0);
        });
    });
});

describe('guild', () => {
    it('levels up with XP and caps at 25', () => {
        const g = foundGuild('ember guard!', 'Ark', 1);
        expect(g.name).toEqual('EMBER GUARD');
        expect(g.tag).toEqual('EG');
        expect(addGuildXp(g, guildXpFor(1))).toEqual(1);
        expect(g.level).toEqual(2);
        addGuildXp(g, 1e9);
        expect(g.level).toEqual(MAX_GUILD_LEVEL);
    });

    it('turns on perks by level', () => {
        const g = foundGuild('X', 'Ark', 1);
        expect(guildMods(g)).toEqual({});
        g.level = 4;
        expect(guildMods(g)).toEqual({ xp: 5, gf: 5 });
        g.level = MAX_GUILD_LEVEL;
        expect(guildMods(g).xp).toEqual(GUILD_PERKS.filter((p) => p.mods.xp).reduce((s, p) => s + (p.mods.xp ?? 0), 0));
    });

    it('promotes up to officer and demotes down to initiate', () => {
        const m = recruitBoard(1, 10)[0];
        expect(m.rank).toEqual('INITIATE');
        expect(promote(m) && promote(m) && promote(m)).toBe(true);
        expect(m.rank).toEqual('OFFICER');
        expect(promote(m)).toBe(false);
        while (demote(m)) { /* down */ }
        expect(m.rank).toEqual('INITIATE');
    });

    it('earns XP and bank gold from members each day (up to a week)', () => {
        const g = foundGuild('X', 'Ark', 1);
        g.members = recruitBoard(1, 10, 5);
        const t = dailyTick(g, 20);
        expect(t.days).toEqual(7);
        expect(t.gold).toEqual(5 * 4 * 7);
        expect(dailyTick(g, 20).days).toEqual(0);
    });

    it('tracks weekly goals with help from members', () => {
        const g = foundGuild('X', 'Ark', 1);
        g.weekly = { week: 'W1', goals: weeklyGoals('W1', 0) };
        expect(g.weekly.goals.length).toEqual(3);
        const kind = g.weekly.goals[0].kind;
        goalProgress(g, kind, 2, seededRng(1));
        expect(g.weekly.goals[0].progress).toEqual(2);
    });
});

describe('housing', () => {
    it('builds rooms up to level 3 and prices each step', () => {
        const h = buyHouse('brecconary', 'BRECCONARY', 10);
        expect(upgradeCost(h, 'garden')).toEqual(400);
        upgradeRoom(h, 'garden');
        upgradeRoom(h, 'garden');
        upgradeRoom(h, 'garden');
        expect(roomLevel(h, 'garden')).toEqual(3);
        expect(upgradeCost(h, 'garden')).toBeUndefined();
    });

    it('yields daily harvests (at most 3 days banked)', () => {
        const h = buyHouse('kol', 'KOL', 10);
        h.rooms.garden = 2;
        h.rooms.workshop = 1;
        const y = dailyYield(h, 20);
        expect(y.days).toEqual(3);
        expect(y.herbs).toEqual(6);
        expect(y.gardenMaterials).toEqual(3);
        expect(y.workshopMaterials).toEqual(6);
    });

    it('rests, gives WELL RESTED and trophy damage', () => {
        const h = buyHouse('kol', 'KOL', 1);
        h.rooms.bedroom = 2;
        expect(restAtHome(h)).toEqual(10);
        h.rooms.trophy = 1;
        expect(trophyBonus(h, 40)).toEqual(3);
        expect(trophyBonus(h, 10)).toEqual(2);
        expect(housingMods(h, 10)).toEqual({ dmg: 2, xp: 10 });
    });
});

describe('mail', () => {
    it('delivers, counts unread and claims once', () => {
        const box = createMailbox();
        const l = deliver(box, 'GUILD', 'Hello', 'Body', 1, { gold: 50 });
        expect(unreadCount(box)).toEqual(1);
        expect(claim(l)).toEqual({ gold: 50 });
        expect(claim(l)).toBeUndefined();
        expect(unreadCount(box)).toEqual(0);
    });

    it('keeps at most 30 letters', () => {
        const box = createMailbox();
        for (let i = 0; i < MAX_MAIL + 5; i++) {
            deliver(box, 'X', `S${i}`, '', 1);
        }
        expect(box.letters.length).toEqual(MAX_MAIL);
        expect(box.letters[0].subject).toEqual(`S${MAX_MAIL + 4}`);
    });
});

describe('faction services', () => {
    it('maps regions to factions and gates goods by standing', () => {
        expect(factionForRegion('elderwood')).toEqual('lantern');
        expect(factionForRegion('duskmoor')).toEqual('dusk');
        expect(factionForRegion('nowhere')).toBeUndefined();
        expect(meetsStanding('HONORED', 'FRIENDLY')).toBe(true);
        expect(meetsStanding('NEUTRAL', 'FRIENDLY')).toBe(false);
        expect(QUARTERMASTER.some((g) => g.kind === 'tabard')).toBe(true);
    });

    it('caps kill reputation and applies discounts', () => {
        expect(killReputation(false, 0)).toEqual(8);
        expect(killReputation(true, 0)).toEqual(60);
        expect(killReputation(true, 21000)).toEqual(0);
        expect(discounted(100, 15)).toEqual(85);
        expect(discounted(1, 20)).toEqual(1);
    });
});
