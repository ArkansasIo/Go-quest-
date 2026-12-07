import { afterEach, describe, expect, it, vi } from 'vitest';
import { RealmRoomLink } from './transport';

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
