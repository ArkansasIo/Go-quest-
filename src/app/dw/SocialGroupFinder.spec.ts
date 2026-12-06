import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DwGame } from '@/app/dw/DwGame';
import { createStoryState } from '@/app/dw/aelmoor/story';
import { Message, PeerProfile } from '@/app/dw/multiplayer/protocol';

const peer = (id: string, role: PeerProfile['role']): PeerProfile =>
    ({ id, name: id.toUpperCase(), level: 60, job: 'hero', role, look: 0, itemLevel: 60, power: 1, attack: 1, defense: 1, maxHp: 1, agility: 1 });

describe('Social group finder', () => {
    let game: DwGame;
    let sent: [ string, Message ][];
    let invited: string[];

    beforeEach(() => {
        vi.useFakeTimers();
        game = new DwGame();
        game.story = createStoryState();
        game.hero.level = 60;
        sent = [];
        invited = [];
        vi.spyOn(game.multiplayer, 'connected', 'get').mockReturnValue(true);
        vi.spyOn(game.multiplayer, 'broadcast').mockImplementation(() => undefined);
        vi.spyOn(game.multiplayer, 'sendTo').mockImplementation((id, msg) => {
            sent.push([ id, msg ]);
        });
        vi.spyOn(game.multiplayer, 'invitePeer').mockImplementation((id) => {
            invited.push(id);
        });
        vi.spyOn(game.multiplayer, 'logLine').mockImplementation(() => undefined);
        vi.spyOn(game.workshop, 'heroItemLevel').mockReturnValue(60);
        vi.spyOn(game.ext, 'save', 'get').mockReturnValue({ ...game.ext.save, job: 'cantor' });
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it('refuses to queue without a connection or the level', () => {
        vi.spyOn(game.multiplayer, 'connected', 'get').mockReturnValue(false);
        expect(game.social.joinQueue('gauntlet')).toMatch(/Connect/);
        game.hero.level = 1;
        expect(game.social.joinQueue('gauntlet')).toMatch(/level 10/);
    });

    it('leads a ready check when a group forms, then invites everyone who is ready', () => {
        game.social.joinQueue('gauntlet');
        const t = peer('t1', 'tank');
        const d = peer('d1', 'dps');
        game.social.receive(t, { t: 'lfg', op: 'list', role: 'tank', activity: 'gauntlet', since: Date.now() + 5 });
        game.social.receive(d, { t: 'lfg', op: 'list', role: 'dps', activity: 'gauntlet', since: Date.now() + 9 });
        const checks = sent.filter(([ , m ]) => m.t === 'ready' && m.op === 'check');
        expect(checks.map(([ id ]) => id).sort()).toEqual([ 'd1', 't1' ]);
        const id = (checks[0][1] as Extract<Message, { t: 'ready' }>).check;
        game.social.receive(t, { t: 'ready', op: 'yes', check: id });
        expect(invited).toEqual([]);
        game.social.receive(d, { t: 'ready', op: 'yes', check: id });
        expect(invited.sort()).toEqual([ 'd1', 't1' ]);
    });

    it('keeps queueing when someone declines', () => {
        game.social.joinQueue('gauntlet');
        const t = peer('t1', 'tank');
        const d = peer('d1', 'dps');
        game.social.receive(t, { t: 'lfg', op: 'list', role: 'tank', activity: 'gauntlet', since: Date.now() + 5 });
        game.social.receive(d, { t: 'lfg', op: 'list', role: 'dps', activity: 'gauntlet', since: Date.now() + 9 });
        const id = (sent.find(([ , m ]) => m.t === 'ready')![1] as Extract<Message, { t: 'ready' }>).check;
        game.social.receive(d, { t: 'ready', op: 'no', check: id });
        expect(invited).toEqual([]);
        expect(sent.some(([ , m ]) => m.t === 'ready' && m.op === 'fail')).toBe(true);
    });

    it('accepts the party invite of a ready check it passed, and files others in the inbox', () => {
        const accept = vi.spyOn(game.multiplayer, 'acceptInvite').mockReturnValue(true);
        game.social.joinQueue('gauntlet');
        const leader = peer('lead', 'tank');
        game.social.receive(leader, { t: 'ready', op: 'check', check: 'c9', activity: 'gauntlet', members: [ 'lead', game.multiplayer.id, 'x' ] });
        game.social.answerReady(true);
        expect(game.social.onPartyInvite(leader)).toBe(true);
        expect(accept).toHaveBeenCalledWith('lead');
        expect(game.social.onPartyInvite(peer('stranger', 'dps'))).toBe(false);
    });
});
