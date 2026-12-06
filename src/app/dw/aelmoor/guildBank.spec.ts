import { describe, expect, it } from 'vitest';
import { foundGuild, GuildMember } from './guild';
import {
    HALL_LEVELS, MAX_LOG, canUseTab, createGuildBank, depositItem, goldAllowance, hallLevel, hallMods, isOnline, recordGold, setPermission,
    simulateBankDay, syncTabs, upgradeHall, withdrawItem,
} from './guildBank';

const gear = (key: string) => ({ slot: 'ring' as const, key });
const member = (id: string, rank: GuildMember['rank']): GuildMember => ({ id, name: id.toUpperCase(), rank, level: 30, activity: 5, joinedDay: 1 });

describe('guild bank and hall', () => {
    it('stores gear in tabs the rank may use, up to the hall\'s slots', () => {
        const b = createGuildBank();
        b.hall = 2;
        syncTabs(b);
        expect(b.tabs).toHaveLength(3);
        expect(depositItem(b, 2, gear('a'), 'ANN', 'MEMBER', 1, 'Ring').ok).toBe(false);
        expect(depositItem(b, 0, gear('a'), 'ANN', 'MEMBER', 1, 'Ring').ok).toBe(true);
        for (let i = 1; i < hallLevel(b).slotsPerTab; i++) {
            depositItem(b, 0, gear(`x${i}`), 'GM', 'GUILD MASTER', 1, 'X');
        }
        expect(depositItem(b, 0, gear('z'), 'GM', 'GUILD MASTER', 1, 'Z').message).toMatch(/full/);
        const r = withdrawItem(b, 0, 0, 'BOB', 'INITIATE', 2, 'Ring');
        expect(r.ok && r.item?.key).toBe('a');
        expect(withdrawItem(b, 2, 0, 'BOB', 'INITIATE', 2, 'X').ok).toBe(false);
    });

    it('logs every bank action newest first, capped', () => {
        const b = createGuildBank();
        recordGold(b, 'hero', 'ME', 100, 3);
        recordGold(b, 'hero', 'ME', -40, 4);
        expect(b.log[0]).toEqual({ day: 4, who: 'ME', action: 'withdraw', what: '40 gold' });
        expect(b.log[1].action).toBe('deposit');
        for (let i = 0; i < MAX_LOG + 10; i++) {
            recordGold(b, 'x', 'X', 1, 5);
        }
        expect(b.log).toHaveLength(MAX_LOG);
    });

    it('limits gold withdrawals per rank per day', () => {
        const b = createGuildBank();
        expect(goldAllowance(b, 'm', 'MEMBER', 1)).toBe(200);
        recordGold(b, 'm', 'M', -150, 1);
        expect(goldAllowance(b, 'm', 'MEMBER', 1)).toBe(50);
        expect(goldAllowance(b, 'm', 'MEMBER', 2)).toBe(200);
        expect(goldAllowance(b, 'm', 'INITIATE', 1)).toBe(0);
        expect(goldAllowance(b, 'gm', 'GUILD MASTER', 1)).toBe(Infinity);
    });

    it('lets the guild master change permissions but not their own', () => {
        const b = createGuildBank();
        expect(setPermission(b, 'MEMBER', 'tabs', 3, 'GM', 1).ok).toBe(true);
        expect(canUseTab(b, 'MEMBER', 2)).toBe(true);
        expect(setPermission(b, 'GUILD MASTER', 'invite', false, 'GM', 1).ok).toBe(false);
        expect(b.log[0].action).toBe('permissions');
    });

    it('builds hall levels with bank gold and grants their perks', () => {
        const g = foundGuild('LANTERN BEARERS', 'HERO', 1);
        expect(upgradeHall(g, 'GM', 1).ok).toBe(false);
        g.bankGold = 5000;
        expect(upgradeHall(g, 'GM', 1).ok).toBe(true);
        expect(g.bankGold).toBe(5000 - HALL_LEVELS[1].cost);
        expect(g.bank?.tabs).toHaveLength(2);
        expect(hallMods(g).xp).toBe(2);
        expect(hallMods(undefined)).toEqual({});
    });

    it('simulates guildmates within their limits and keeps them online a few hours a day', () => {
        const g = foundGuild('LANTERN BEARERS', 'HERO', 1);
        g.members = Array.from({ length: 30 }, (u, i) => member(`m${i}`, i % 2 ? 'INITIATE' : 'OFFICER'));
        g.bankGold = 10000;
        let entries = 0;
        for (let d = 1; d <= 20; d++) {
            entries += simulateBankDay(g, d);
        }
        expect(entries).toBeGreaterThan(0);
        expect(g.bank?.log.some((e) => e.action === 'withdraw' && e.who.includes('INITIATE'))).toBe(false);
        const hours = Array.from({ length: 24 }, (u, h) => isOnline(g.members[0], h)).filter(Boolean).length;
        expect(hours).toBeGreaterThanOrEqual(3);
        expect(hours).toBeLessThanOrEqual(8);
    });
});
