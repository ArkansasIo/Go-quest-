import { describe, expect, it, vi } from 'vitest';
import { Multiplayer } from './Multiplayer';
import { ChatLine } from './aelmoor/chatRules';
import { Link } from './multiplayer/transport';
import { PeerProfile } from './multiplayer/protocol';

/** A multiplayer link with peers, a fake game that records chat lines, and what each peer was sent. */
const setup = (myGuild?: string) => {
    const lines: ChatLine[] = [];
    const game = {
        hero: { name: 'Ash' },
        chatBox: { pushLine: (l: ChatLine) => lines.push(l) },
        community: { guild: myGuild ? { tag: myGuild } : undefined },
        setStatusMessage: vi.fn(),
        audio: { playSound: vi.fn() },
        socialTools: { blocks: () => false },
    };
    const mp = new Multiplayer(game as never);
    const sent: Record<string, string[]> = {};
    const link: Link = { kind: 'local', send: (data, to) => {
        (sent[to ?? '*'] ??= []).push(data);
    }, close: () => undefined };
    const peers = (mp as unknown as { peers: Map<string, unknown> }).peers;
    const addPeer = (id: string, opts: { partied?: boolean; guild?: string } = {}) => {
        const profile = { id, name: id.toUpperCase(), level: 1, job: 'hero', role: 'dps', look: 0, itemLevel: 1, power: 0, attack: 1, defense: 0, maxHp: 1, agility: 0,
            ...opts.guild ? { guild: opts.guild } : {} } as PeerProfile;
        peers.set(id, { profile, link, row: 0, col: 0, drawRow: 0, drawCol: 0, dir: 'south', partied: !!opts.partied, invitedUs: false, duelFrom: false, lastSeen: 0 });
    };
    const receive = (from: string, msg: object) => {
        (mp as unknown as { receive: (l: Link, d: string, f?: string) => void }).receive(link, JSON.stringify(msg), from);
    };
    return { mp, lines, sent, addPeer, receive };
};

describe('Multiplayer chat', () => {
    it('logs chat as structured lines, so a name cannot pose as another channel', () => {
        const { lines, addPeer, receive } = setup();
        addPeer('bram');
        receive('bram', { t: 'chat', text: '[W] EVIL: hi', ch: 'trade' });
        expect(lines.at(-1)).toEqual({ channel: 'trade', from: 'BRAM', text: '[W] EVIL: hi' });
    });

    it('refuses party chat with no party, and sends it only to the party', () => {
        const { mp, sent, addPeer } = setup();
        addPeer('bram');
        expect(mp.say('hello', 'party')).toContain('not in a party');
        addPeer('cora', { partied: true });
        expect(mp.say('hello', 'party')).toBeUndefined();
        expect(sent.cora).toHaveLength(1);
        expect(sent.bram).toBeUndefined();
    });

    it('drops party chat from someone outside the party', () => {
        const { lines, addPeer, receive } = setup();
        addPeer('bram');
        addPeer('cora', { partied: true });
        receive('bram', { t: 'chat', text: 'psst', ch: 'party' });
        receive('cora', { t: 'chat', text: 'hi', ch: 'party' });
        expect(lines.map((l) => l.from)).toEqual([ 'CORA' ]);
    });

    it('sends guild chat only to guildmates and hears only them', () => {
        const solo = setup();
        expect(solo.mp.say('hi', 'guild')).toContain('not in a guild');
        const { mp, sent, lines, addPeer, receive } = setup('LNT');
        addPeer('bram', { guild: 'LNT' });
        addPeer('cora', { guild: 'XYZ' });
        expect(mp.say('hi', 'guild')).toBeUndefined();
        expect(sent.bram).toHaveLength(1);
        expect(sent.cora).toBeUndefined();
        lines.length = 0;
        receive('cora', { t: 'chat', text: 'not thine', ch: 'guild' });
        receive('bram', { t: 'chat', text: 'hail', ch: 'guild' });
        expect(lines.map((l) => l.from)).toEqual([ 'BRAM' ]);
    });

    it('slows down a flood of our own lines and drops a peer flooding us', () => {
        const { mp, lines, addPeer, receive } = setup();
        addPeer('bram');
        for (let i = 0; i < 5; i++) {
            expect(mp.say(`line ${i}`)).toBeUndefined();
        }
        expect(mp.say('one more')).toContain('Slow down');
        lines.length = 0;
        for (let i = 0; i < 12; i++) {
            receive('bram', { t: 'chat', text: `spam ${i}` });
        }
        expect(lines).toHaveLength(8);
    });

    it('whispers by peer and logs it as an outgoing whisper', () => {
        const { mp, lines, sent, addPeer } = setup();
        addPeer('bram');
        expect(mp.whisper({ id: 'bram' } as PeerProfile, 'secret')).toBeUndefined();
        expect(JSON.parse(sent.bram[0])).toEqual({ t: 'whisper', text: 'secret' });
        expect(lines.at(-1)).toEqual({ channel: 'whisper', prefix: 'To', from: 'BRAM', text: 'secret' });
        expect(mp.whisper({ id: 'nobody' } as PeerProfile, 'x')).toContain('not online');
    });

    it('shows game notices as notices even with a colon', () => {
        const { mp, lines } = setup();
        mp.logLine('Auction: Bram bought thy sword.');
        expect(lines.at(-1)).toEqual({ channel: 'system', prefix: '*', text: 'Auction: Bram bought thy sword.' });
    });
});
