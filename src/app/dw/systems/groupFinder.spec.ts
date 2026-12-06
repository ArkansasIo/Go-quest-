import { describe, expect, it } from 'vitest';
import { parseMessage } from '../multiplayer/protocol';
import {
    QueueEntry, getActivity, groupLeader, ineligibleReason, matchGroup, missing, openInvitations, readyStatus, roleCounts, startReadyCheck,
    waitEstimate,
} from './groupFinder';

const e = (id: string, role: QueueEntry['role'], since: number, activity = 'gauntlet'): QueueEntry =>
    ({ id, name: id.toUpperCase(), role, level: 60, itemLevel: 60, activity, since });

describe('group finder', () => {
    const gauntlet = getActivity('gauntlet')!;
    const keystone = getActivity('KEYSTONE')!;

    it('checks level and item level', () => {
        expect(ineligibleReason(keystone, 10, 50)).toMatch(/level 30/);
        expect(ineligibleReason(keystone, 40, 5)).toMatch(/item level 20/);
        expect(ineligibleReason(keystone, 40, 50)).toBeUndefined();
    });

    it('counts roles and what is still missing', () => {
        const q = [ e('a', 'tank', 1), e('b', 'dps', 2), e('c', 'dps', 3), e('d', 'healer', 4, 'raid') ];
        const counts = roleCounts(q, 'gauntlet');
        expect(counts).toEqual({ tank: 1, healer: 0, dps: 2 });
        expect(missing(gauntlet, counts)).toEqual({ healer: 1 });
        expect(missing(getActivity('worldq')!, counts)).toEqual({});
        expect(waitEstimate({ tank: 1, dps: 2 })).toBe(6);
        expect(waitEstimate({})).toBe(0);
    });

    it('matches a full group longest-waiting first, with the first queued leading', () => {
        const q = [ e('me', 'dps', 5), e('t1', 'tank', 2), e('t2', 'tank', 1), e('h', 'healer', 3), e('d', 'dps', 4) ];
        const group = matchGroup(gauntlet, q, 'me');
        expect(group?.map((x) => x.id)).toEqual([ 't2', 'h', 'me' ]);
        expect(groupLeader(group!).id).toBe('t2');
        expect(matchGroup(gauntlet, q, 'd')?.map((x) => x.id)).toEqual([ 't2', 'h', 'd' ]);
        expect(matchGroup(gauntlet, [ e('me', 'dps', 1), e('t', 'tank', 2) ], 'me')).toBeUndefined();
        expect(matchGroup(gauntlet, q, 'nobody')).toBeUndefined();
    });

    it('runs a ready check to ready, declined or timed out', () => {
        const c = startReadyCheck('c1', 'gauntlet', 'a', [ 'a', 'b', 'c' ], 1000);
        expect(readyStatus(c, 2000)).toBe('waiting');
        c.answers.b = 'ready';
        c.answers.c = 'ready';
        expect(readyStatus(c, 2000)).toBe('ready');
        c.answers.c = 'declined';
        expect(readyStatus(c, 2000)).toBe('failed');
        delete c.answers.c;
        expect(readyStatus(c, 1000 + 31000)).toBe('failed');
    });

    it('keeps invitations for two minutes, newest first', () => {
        const inbox = [ { from: 'a', name: 'A', at: 0 }, { from: 'b', name: 'B', at: 100000 } ];
        expect(openInvitations(inbox, 110000).map((i) => i.from)).toEqual([ 'b', 'a' ]);
        expect(openInvitations(inbox, 130000).map((i) => i.from)).toEqual([ 'b' ]);
    });

    it('parses queue and ready-check messages', () => {
        expect(parseMessage({ t: 'lfg', op: 'list', role: 'tank', activity: 'raid', since: 123 })).toEqual({ t: 'lfg', op: 'list', role: 'tank', activity: 'raid', since: 123 });
        expect(parseMessage({ t: 'ready', op: 'check', check: 'c1', activity: 'raid', members: [ 'a', 'b', 7 ] }))
            .toEqual({ t: 'ready', op: 'check', check: 'c1', activity: 'raid', members: [ 'a', 'b' ] });
        expect(parseMessage({ t: 'ready', op: 'steal', check: 'c1' })).toBeUndefined();
        expect(parseMessage({ t: 'ready', op: 'yes' })).toBeUndefined();
    });
});
