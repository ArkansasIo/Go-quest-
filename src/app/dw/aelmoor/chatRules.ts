/**
 * The chat box's rules (ChatBox.ts): slash commands and channel switching, reading lines from
 * the multiplayer log, and TAB completion. Pure and testable.
 */
import { EMOTE_WHEEL } from './socialTools';
import { ChatChannel } from './social';

export type ChatLineChannel = ChatChannel | 'whisper' | 'system';

export interface ChatLine {
    channel: ChatLineChannel;
    from?: string;
    prefix?: string;
    text: string;
}

export const CHAT_COMMANDS = [ '/say', '/s', '/party', '/p', '/trade', '/t', '/lfg', '/l', '/guild', '/g', '/whisper', '/w', '/tell', '/reply', '/r',
    '/who', '/roll', '/ignore', '/unignore', '/clear', '/help', ...EMOTE_WHEEL.map((e) => `/${e.id}`) ];

const CHANNEL_TAGS: Record<string, ChatChannel> = { PARTY: 'party', TRADE: 'trade', LFG: 'lfg', GUILD: 'guild', SAY: 'say' };

/** Reads a multiplayer log line ("[TRADE] BRAM: wts sword", "[W] BRAM: hi", "Bram joins!"). */
export const parseLogLine = (raw: string): ChatLine => {
    const w = /^\[W\] (to )?([^:]+): (.*)$/.exec(raw);
    if (w) {
        return w[1] ? { channel: 'whisper', prefix: 'To', from: w[2].toUpperCase(), text: w[3] } : { channel: 'whisper', from: w[2].toUpperCase(), text: w[3] };
    }
    const tagged = /^\[([A-Z]+)\] ([^:]{1,20}): (.*)$/.exec(raw);
    if (tagged && CHANNEL_TAGS[tagged[1]]) {
        return { channel: CHANNEL_TAGS[tagged[1]], from: tagged[2].toUpperCase(), text: tagged[3] };
    }
    const said = /^([A-Za-z][A-Za-z0-9 ]{0,15}): (.*)$/.exec(raw);
    if (said) {
        return { channel: 'say', from: said[1].toUpperCase(), text: said[2] };
    }
    const sys = raw.startsWith('* ') ? raw.substring(2) : raw;
    return { channel: raw.startsWith('[LFG]') ? 'lfg' : raw.startsWith('[WORLD]') ? 'guild' : 'say', text: sys, prefix: raw.startsWith('* ') ? undefined : '*' };
};

export type ChatCommand =
    | { kind: 'message'; channel: ChatChannel | 'whisper'; to?: string; text: string; switched: boolean }
    | { kind: 'who' } | { kind: 'help' } | { kind: 'clear' } | { kind: 'roll'; max: number }
    | { kind: 'ignore'; name: string } | { kind: 'unignore'; name: string } | { kind: 'emote'; id: string }
    | { kind: 'error'; message: string };

const SWITCH = new Map<string, ChatChannel>([
    [ '/s', 'say' ], [ '/say', 'say' ], [ '/1', 'say' ], [ '/p', 'party' ], [ '/party', 'party' ], [ '/t', 'trade' ], [ '/trade', 'trade' ], [ '/2', 'trade' ],
    [ '/l', 'lfg' ], [ '/lfg', 'lfg' ], [ '/3', 'lfg' ], [ '/g', 'guild' ], [ '/guild', 'guild' ],
]);

/** What a line typed in the box means, given the sticky channel and whisper targets. */
export const parseChatInput = (raw: string, channel: ChatChannel, whisperTo?: string, replyTo?: string): ChatCommand => {
    const text = raw.trim();
    if (!text.startsWith('/')) {
        return whisperTo ? { kind: 'message', channel: 'whisper', to: whisperTo, text, switched: false } : { kind: 'message', channel, text, switched: false };
    }
    const [ cmd, ...rest ] = text.split(/\s+/);
    const c = cmd.toLowerCase();
    const body = rest.join(' ');
    const sw = SWITCH.get(c);
    if (sw) {
        return { kind: 'message', channel: sw, text: body, switched: true };
    }
    if (c === '/w' || c === '/whisper' || c === '/tell') {
        const [ to, ...msg ] = rest;
        return to ? { kind: 'message', channel: 'whisper', to: to.toUpperCase(), text: msg.join(' '), switched: true } : { kind: 'error', message: 'Whisper whom? /w NAME message' };
    }
    if (c === '/r' || c === '/reply') {
        return replyTo ? { kind: 'message', channel: 'whisper', to: replyTo, text: body, switched: true } : { kind: 'error', message: 'Nobody has whispered thee yet.' };
    }
    if (c === '/who') {
        return { kind: 'who' };
    }
    if (c === '/help') {
        return { kind: 'help' };
    }
    if (c === '/clear') {
        return { kind: 'clear' };
    }
    if (c === '/roll') {
        const max = parseInt(rest[0] ?? '100', 10);
        return { kind: 'roll', max: Number.isFinite(max) && max > 1 ? Math.min(max, 1_000_000) : 100 };
    }
    if (c === '/ignore' || c === '/unignore') {
        return rest[0] ? { kind: c === '/ignore' ? 'ignore' : 'unignore', name: rest[0].toUpperCase() } : { kind: 'error', message: `${c} NAME` };
    }
    const emote = EMOTE_WHEEL.find((e) => `/${e.id}` === c);
    if (emote) {
        return { kind: 'emote', id: emote.id };
    }
    return { kind: 'error', message: `Unknown command ${cmd}. Type /help.` };
};

/** Completions for a word: commands or names that start with it (case-insensitive), in order. */
export const completeWord = (word: string, options: string[]): string[] => {
    const w = word.toLowerCase();
    return options.filter((o) => o.toLowerCase().startsWith(w));
};

/**
 * A game notice for the chat box ("[LFG] A group is ready", "Auction: sold", "Bram joins!").
 * Notices never carry a speaker, so a notice with a colon can't pose as a player's line.
 */
export const parseSystemLine = (raw: string): ChatLine => {
    const lfg = /^\[LFG\] ?(.*)$/.exec(raw);
    if (lfg) {
        return { channel: 'lfg', prefix: '*', text: lfg[1] };
    }
    const world = /^\[WORLD\] ?(.*)$/.exec(raw);
    if (world) {
        return { channel: 'system', prefix: 'WORLD:', text: world[1] };
    }
    return raw.startsWith('* ') ? { channel: 'system', text: raw.substring(2) } : { channel: 'system', prefix: '*', text: raw };
};

/** A chat line as plain text (the CHAT LOG menu). */
export const formatChatLine = (line: ChatLine): string => {
    const tag = line.channel === 'whisper' ? '[W] ' : line.channel !== 'say' && line.channel !== 'system' && line.from ? `[${line.channel.toUpperCase()}] ` : '';
    const who = line.from ? `${line.prefix ? `${line.prefix} ` : ''}${line.from}: ` : line.prefix && line.prefix !== '*' ? `${line.prefix} ` : '';
    return `${tag}${who}${line.text}`;
};

/**
 * Who "/w ..." is for: the longest run of words that names someone known (names can have
 * spaces), or a name that starts with the first word, else just the first word.
 */
export const resolveWhisperTarget = (words: string[], names: string[]): { to: string; text: string } | undefined => {
    if (!words.length) {
        return undefined;
    }
    const known = names.map((n) => n.toUpperCase());
    for (let n = words.length; n >= 1; n--) {
        const candidate = words.slice(0, n).join(' ').toUpperCase();
        if (known.includes(candidate)) {
            return { to: candidate, text: words.slice(n).join(' ') };
        }
    }
    const first = words[0].toUpperCase();
    const starts = known.filter((k) => k.startsWith(first));
    return { to: starts.length === 1 ? starts[0] : first, text: words.slice(1).join(' ') };
};

/** Sliding-window flood control: at most `limit` messages per `windowMs` for each sender. */
export class FloodGate {
    private readonly sent = new Map<string, number[]>();

    constructor(private readonly limit: number, private readonly windowMs: number) {}

    /** Records a message and says whether it may pass. */
    allow(key: string, now = Date.now()): boolean {
        const recent = (this.sent.get(key) ?? []).filter((t) => t > now - this.windowMs);
        if (recent.length >= this.limit) {
            this.sent.set(key, recent);
            return false;
        }
        recent.push(now);
        this.sent.set(key, recent);
        return true;
    }

    /** Seconds until the sender may speak again (0 if now). */
    wait(key: string, now = Date.now()): number {
        const recent = (this.sent.get(key) ?? []).filter((t) => t > now - this.windowMs);
        return recent.length < this.limit ? 0 : Math.ceil((recent[0] + this.windowMs - now) / 1000);
    }
}
