/**
 * Links between players (docs/MULTIPLAYER.md):
 *
 * - RtcLink: a WebRTC data channel between two browsers anywhere. Players connect by swapping
 *   two codes by hand (chat, text, email): the host's INVITE code and the guest's REPLY code.
 *   A public STUN server helps browsers find each other; no game data passes through it.
 * - LocalRoom: a BroadcastChannel joining every tab of this browser that opens the same room,
 *   for trying multiplayer on one machine.
 * - RealmRoomLink: an authenticated relay through the optional realm server.
 * - WorldLink: a live world on a world server (docs/WORLD_SERVER.md), entered with a one-use
 *   ticket from the realm. The world server shows each player the nearest others.
 */
import { packCode, unpackCode } from './protocol';

export interface Link {
    readonly kind: 'rtc' | 'local' | 'realm' | 'world';
    send(data: string, to?: string): void;
    close(): void;
    onMessage?: (data: string, from?: string) => void;
    onOpen?: () => void;
    onClose?: () => void;
    onError?: (error: string) => void;
}

const ICE: RTCConfiguration = { iceServers: [ { urls: 'stun:stun.l.google.com:19302' } ] };

/** Waits until ICE gathering finishes (or a timeout), so one code carries every candidate. */
const gathered = (pc: RTCPeerConnection, timeoutMs = 4000): Promise<void> => new Promise((resolve) => {
    if (pc.iceGatheringState === 'complete') {
        resolve();
        return;
    }
    const done = () => {
        pc.removeEventListener('icegatheringstatechange', check);
        resolve();
    };
    const check = () => {
        if (pc.iceGatheringState === 'complete') {
            done();
        }
    };
    pc.addEventListener('icegatheringstatechange', check);
    setTimeout(done, timeoutMs);
});

export class RtcLink implements Link {
    readonly kind = 'rtc';
    onMessage?: (data: string) => void;
    onOpen?: () => void;
    onClose?: () => void;
    private readonly pc: RTCPeerConnection;
    private channel?: RTCDataChannel;
    private closed = false;

    constructor() {
        this.pc = new RTCPeerConnection(ICE);
        this.pc.ondatachannel = (e) => {
            this.attach(e.channel);
        };
        this.pc.onconnectionstatechange = () => {
            if ([ 'failed', 'closed', 'disconnected' ].includes(this.pc.connectionState)) {
                this.finish();
            }
        };
    }

    private attach(ch: RTCDataChannel) {
        this.channel = ch;
        ch.onopen = () => this.onOpen?.();
        ch.onmessage = (e) => {
            if (typeof e.data === 'string') {
                this.onMessage?.(e.data);
            }
        };
        ch.onclose = () => {
            this.finish();
        };
    }

    private finish() {
        if (!this.closed) {
            this.closed = true;
            this.onClose?.();
        }
    }

    /** Host: makes the INVITE code. */
    async createInvite(): Promise<string> {
        this.attach(this.pc.createDataChannel('aelmoor', { ordered: true }));
        await this.pc.setLocalDescription(await this.pc.createOffer());
        await gathered(this.pc);
        return packCode({ k: 'offer', sdp: this.pc.localDescription?.sdp });
    }

    /** Guest: reads the INVITE code and makes the REPLY code. */
    async acceptInvite(code: string): Promise<string> {
        const data = await unpackCode(code) as { k?: string; sdp?: string };
        if (data.k !== 'offer' || typeof data.sdp !== 'string') {
            throw new Error('That is not an INVITE code.');
        }
        await this.pc.setRemoteDescription({ type: 'offer', sdp: data.sdp });
        await this.pc.setLocalDescription(await this.pc.createAnswer());
        await gathered(this.pc);
        return packCode({ k: 'answer', sdp: this.pc.localDescription?.sdp });
    }

    /** Host: reads the guest's REPLY code; the link opens shortly after. */
    async completeInvite(code: string): Promise<void> {
        const data = await unpackCode(code) as { k?: string; sdp?: string };
        if (data.k !== 'answer' || typeof data.sdp !== 'string') {
            throw new Error('That is not a REPLY code.');
        }
        await this.pc.setRemoteDescription({ type: 'answer', sdp: data.sdp });
    }

    send(data: string) {
        if (this.channel?.readyState === 'open') {
            this.channel.send(data);
        }
    }

    close() {
        try {
            this.channel?.close();
            this.pc.close();
        } finally {
            this.finish();
        }
    }
}

/** Every tab of this browser in the same room hears every message. */
export class LocalRoom implements Link {
    readonly kind = 'local';
    onMessage?: (data: string, from?: string) => void;
    onOpen?: () => void;
    onClose?: () => void;
    private readonly channel: BroadcastChannel;

    constructor(room: string, private readonly selfId: string) {
        this.channel = new BroadcastChannel(`aelmoor-room-${room}`);
        this.channel.onmessage = (e: MessageEvent<{ from?: string; to?: string; data?: string }>) => {
            const { from, to, data } = e.data;
            if (typeof from === 'string' && typeof data === 'string' && from !== this.selfId && (!to || to === this.selfId)) {
                this.onMessage?.(data, from);
            }
        };
        setTimeout(() => this.onOpen?.(), 0);
    }

    send(data: string, to?: string) {
        this.channel.postMessage({ from: this.selfId, to, data });
    }

    close() {
        this.channel.close();
        this.onClose?.();
    }
}

interface RelayEnvelope {
    type?: string;
    room?: string;
    world?: string;
    worldName?: string;
    players?: number;
    maxPlayers?: number;
    data?: string;
    from?: string;
    error?: string;
}

/**
 * A WebSocket relay: the first frame authenticates, a `ready` frame opens the link, then
 * `broadcast` / `direct` frames go out and `message` frames come in.
 */
const RELAY_CONNECT_TIMEOUT_MS = 15_000;

abstract class RelayLink implements Link {
    abstract readonly kind: 'realm' | 'world';
    onMessage?: (data: string, from?: string) => void;
    onOpen?: () => void;
    onClose?: () => void;
    onError?: (error: string) => void;
    private readonly socket: WebSocket;
    private ready = false;
    private closed = false;
    private readonly connectTimer: ReturnType<typeof setTimeout>;

    protected constructor(url: string, authFrame: object, private readonly place: string) {
        this.socket = new WebSocket(url);
        this.connectTimer = setTimeout(() => {
            if (!this.ready && !this.closed) {
                this.fail(`The ${this.place} connection timed out. Check the server address and try again.`);
            }
        }, RELAY_CONNECT_TIMEOUT_MS);
        this.socket.onopen = () => {
            this.socket.send(JSON.stringify(authFrame));
        };
        this.socket.onmessage = (event: MessageEvent) => {
            if (typeof event.data !== 'string') {
                this.fail(`The ${this.place} sent an invalid message.`);
                return;
            }
            let envelope: RelayEnvelope;
            try {
                envelope = JSON.parse(event.data) as RelayEnvelope;
            } catch {
                this.fail(`The ${this.place} sent an invalid message.`);
                return;
            }
            if (envelope.type === 'ready') {
                const mismatch = this.checkReady(envelope);
                if (mismatch) {
                    this.fail(mismatch);
                } else if (!this.ready) {
                    this.ready = true;
                    clearTimeout(this.connectTimer);
                    this.onOpen?.();
                }
            } else if (envelope.type === 'message' && typeof envelope.data === 'string') {
                this.onMessage?.(envelope.data, envelope.from);
            } else if (envelope.type === 'error') {
                this.fail(envelope.error ?? `The ${this.place} rejected the connection.`);
            } else {
                this.fail(`The ${this.place} sent an invalid message.`);
            }
        };
        this.socket.onerror = () => {
            this.fail(`Could not connect to the ${this.place} server.`);
        };
        this.socket.onclose = () => {
            this.finish();
        };
    }

    /** An error message when the ready frame is not for what was asked, else undefined. */
    protected abstract checkReady(envelope: RelayEnvelope): string | undefined;

    send(data: string, to?: string) {
        if (!this.ready || this.socket.readyState !== WebSocket.OPEN) return;
        const frame = to ? { type: 'direct', to, data } : { type: 'broadcast', data };
        try {
            this.socket.send(JSON.stringify(frame));
        } catch {
            this.fail(`The ${this.place} connection could not send data.`);
        }
    }

    close() {
        if (this.socket.readyState === WebSocket.OPEN || this.socket.readyState === WebSocket.CONNECTING) {
            this.socket.close();
        }
        this.finish();
    }

    private fail(error: string) {
        this.onError?.(error);
        this.close();
    }

    private finish() {
        if (!this.closed) {
            clearTimeout(this.connectTimer);
            this.closed = true;
            this.onClose?.();
        }
    }
}

/** Authenticated relay link to a room on the MySQL realm server. */
export class RealmRoomLink extends RelayLink {
    readonly kind = 'realm';

    constructor(url: string, token: string, private readonly room: string) {
        super(url, { type: 'authenticate', token, room }, 'realm');
    }

    protected checkReady(envelope: RelayEnvelope): string | undefined {
        return envelope.room === this.room ? undefined : 'The realm joined a different room than requested.';
    }
}

/** A live world on a world server, entered with a one-use join ticket from the realm. */
export class WorldLink extends RelayLink {
    readonly kind = 'world';
    /** Filled in when the world server lets us in. */
    worldName?: string;
    players?: number;
    maxPlayers?: number;

    constructor(url: string, ticket: string, private readonly worldId: string) {
        super(url, { type: 'join', ticket }, 'world');
    }

    protected checkReady(envelope: RelayEnvelope): string | undefined {
        if (envelope.world !== this.worldId) {
            return 'The world server put thee in a different world than requested.';
        }
        this.worldName = envelope.worldName;
        this.players = envelope.players;
        this.maxPlayers = envelope.maxPlayers;
        return undefined;
    }
}
