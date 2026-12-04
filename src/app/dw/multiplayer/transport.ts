/**
 * Links between players (docs/MULTIPLAYER.md), with no game server:
 *
 * - RtcLink: a WebRTC data channel between two browsers anywhere. Players connect by swapping
 *   two codes by hand (chat, text, email): the host's INVITE code and the guest's REPLY code.
 *   A public STUN server helps browsers find each other; no game data passes through it.
 * - LocalRoom: a BroadcastChannel joining every tab of this browser that opens the same room,
 *   for trying multiplayer on one machine.
 */
import { packCode, unpackCode } from './protocol';

export interface Link {
    readonly kind: 'rtc' | 'local';
    send(data: string): void;
    close(): void;
    onMessage?: (data: string, from?: string) => void;
    onOpen?: () => void;
    onClose?: () => void;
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
        this.channel.onmessage = (e: MessageEvent<{ from?: string; data?: string }>) => {
            const { from, data } = e.data;
            if (typeof from === 'string' && typeof data === 'string' && from !== this.selfId) {
                this.onMessage?.(data, from);
            }
        };
        setTimeout(() => this.onOpen?.(), 0);
    }

    send(data: string) {
        this.channel.postMessage({ from: this.selfId, data });
    }

    close() {
        this.channel.close();
        this.onClose?.();
    }
}
