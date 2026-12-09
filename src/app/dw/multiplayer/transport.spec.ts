import { afterEach, describe, expect, it, vi } from 'vitest';
import { RealmRoomLink, WorldLink } from './transport';

class MockWebSocket {
    static readonly OPEN = 1;
    static readonly CONNECTING = 0;
    static last?: MockWebSocket;
    readyState = MockWebSocket.CONNECTING;
    onopen: ((event: Event) => void) | null = null;
    onmessage: ((event: MessageEvent) => void) | null = null;
    onclose: ((event: CloseEvent) => void) | null = null;
    onerror: ((event: Event) => void) | null = null;
    readonly sent: string[] = [];

    constructor(readonly url: string) {
        MockWebSocket.last = this;
    }

    send(data: string) {
        this.sent.push(data);
    }

    open() {
        this.readyState = MockWebSocket.OPEN;
        this.onopen?.(new Event('open'));
    }

    receive(data: object) {
        this.onmessage?.(new MessageEvent('message', { data: JSON.stringify(data) }));
    }

    close() {
        this.readyState = 3;
        this.onclose?.(new CloseEvent('close'));
    }
}

describe('RealmRoomLink', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
        MockWebSocket.last = undefined;
    });

    it('authenticates, relays broadcast and direct frames, and closes once', () => {
        vi.stubGlobal('WebSocket', MockWebSocket);
        const link = new RealmRoomLink('wss://realm.example/ws', 'session', 'archive');
        const socket = MockWebSocket.last!;
        const onOpen = vi.fn();
        const onClose = vi.fn();
        const onMessage = vi.fn();
        link.onOpen = onOpen;
        link.onClose = onClose;
        link.onMessage = onMessage;

        socket.open();
        expect(JSON.parse(socket.sent[0])).toEqual({ type: 'authenticate', token: 'session', room: 'archive' });
        link.send('early');
        expect(socket.sent).toHaveLength(1);

        socket.receive({ type: 'ready', room: 'archive' });
        expect(onOpen).toHaveBeenCalledOnce();
        link.send('broadcast');
        link.send('direct', 'peer-1');
        expect(socket.sent.slice(1).map((frame) => JSON.parse(frame) as { type: string; to?: string; data: string })).toEqual([
            { type: 'broadcast', data: 'broadcast' },
            { type: 'direct', to: 'peer-1', data: 'direct' },
        ]);

        socket.receive({ type: 'message', from: 'peer-1', data: 'hello' });
        expect(onMessage).toHaveBeenCalledWith('hello', 'peer-1');
        link.close();
        expect(onClose).toHaveBeenCalledOnce();
    });

    it('times out when the relay never completes its ready handshake', async() => {
        vi.useFakeTimers();
        vi.stubGlobal('WebSocket', MockWebSocket);
        const link = new RealmRoomLink('wss://realm.example/ws', 'session', 'archive');
        const onError = vi.fn();
        const onClose = vi.fn();
        link.onError = onError;
        link.onClose = onClose;
        MockWebSocket.last!.open();

        await vi.advanceTimersByTimeAsync(15_000);

        expect(onError).toHaveBeenCalledWith('The realm connection timed out. Check the server address and try again.');
        expect(onClose).toHaveBeenCalledOnce();
        expect(MockWebSocket.last!.readyState).toBe(3);
        vi.useRealTimers();
    });

    it('reports server authentication errors and closes the link', () => {
        vi.stubGlobal('WebSocket', MockWebSocket);
        const link = new RealmRoomLink('wss://realm.example/ws', 'bad', 'archive');
        const socket = MockWebSocket.last!;
        const onError = vi.fn();
        const onClose = vi.fn();
        link.onError = onError;
        link.onClose = onClose;
        socket.open();
        socket.receive({ type: 'error', error: 'Log in first.' });
        expect(onError).toHaveBeenCalledWith('Log in first.');
        expect(onClose).toHaveBeenCalledOnce();
        expect(socket.readyState).toBe(3);
    });
});

describe('WorldLink', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
        MockWebSocket.last = undefined;
    });

    it('joins with its ticket, opens on the asked-for world and relays frames', () => {
        vi.stubGlobal('WebSocket', MockWebSocket);
        const link = new WorldLink('ws://world.example/ws', 'ticket.sig', 'ardenhold-world-01');
        const socket = MockWebSocket.last!;
        const onOpen = vi.fn();
        const onMessage = vi.fn();
        link.onOpen = onOpen;
        link.onMessage = onMessage;
        expect(link.kind).toBe('world');
        socket.open();
        expect(JSON.parse(socket.sent[0])).toEqual({ type: 'join', ticket: 'ticket.sig' });
        socket.receive({ type: 'ready', world: 'ardenhold-world-01', worldName: 'Ardenhold 1', players: 3, maxPlayers: 100 });
        expect(onOpen).toHaveBeenCalledOnce();
        expect([ link.worldName, link.players, link.maxPlayers ]).toEqual([ 'Ardenhold 1', 3, 100 ]);
        link.send('hi', 'peer-2');
        expect(JSON.parse(socket.sent[1])).toEqual({ type: 'direct', to: 'peer-2', data: 'hi' });
        socket.receive({ type: 'message', from: 'peer-2', data: 'yo' });
        expect(onMessage).toHaveBeenCalledWith('yo', 'peer-2');
    });

    it('refuses a ready frame for another world, and reports ticket errors', () => {
        vi.stubGlobal('WebSocket', MockWebSocket);
        const wrong = new WorldLink('ws://world.example/ws', 't.s', 'ardenhold-world-01');
        const onError = vi.fn();
        wrong.onError = onError;
        MockWebSocket.last!.open();
        MockWebSocket.last!.receive({ type: 'ready', world: 'ardenhold-world-02' });
        expect(onError).toHaveBeenCalledWith('The world server put thee in a different world than requested.');

        const stale = new WorldLink('ws://world.example/ws', 't.s', 'ardenhold-world-01');
        const onStaleError = vi.fn();
        stale.onError = onStaleError;
        MockWebSocket.last!.open();
        MockWebSocket.last!.receive({ type: 'error', error: 'That ticket was already used; ask the realm for a new one.' });
        expect(onStaleError).toHaveBeenCalledWith('That ticket was already used; ask the realm for a new one.');
    });
});
