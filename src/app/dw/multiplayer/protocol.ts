/**
 * The multiplayer wire protocol (docs/MULTIPLAYER.md). Peers exchange small JSON messages;
 * every incoming message is checked and cleaned here before the game sees it, because it
 * comes from another player's browser.
 */

import type { InspectPiece } from '../systems/pvpRules';

export const PROTOCOL_VERSION = 1;

export type Facing = 'north' | 'south' | 'east' | 'west';

export interface PeerProfile {
    id: string;
    name: string;
    level: number;
    job: string;
    role: 'tank' | 'healer' | 'dps';
    look: number;
    itemLevel: number;
    power: number;
    /** For duels: the hero's fighting numbers. */
    attack: number;
    defense: number;
    maxHp: number;
    agility: number;
    /** The hero's guild tag, if any: guild chat only goes to peers with the same one. */
    guild?: string;
}

export const EMOTES = [ 'WAVE', 'CHEER', 'BOW', 'LAUGH', 'DANCE', 'SALUTE', 'CRY', 'THUMBS UP' ] as const;
export type Emote = typeof EMOTES[number];

export const CHANNELS = [ 'say', 'party', 'trade', 'lfg', 'guild' ] as const;
export type Channel = typeof CHANNELS[number];

/** A piece of gear on the wire: the receiver grants it only if the key exists in its tables. */
export interface WireItem {
    slot: string;
    key: string;
    rarity: number;
}

export type Message =
    | { t: 'hello'; v: number; profile: PeerProfile }
    | { t: 'pos'; map: string; row: number; col: number; dir: Facing }
    | { t: 'chat'; text: string; ch?: Channel }
    | { t: 'whisper'; text: string }
    | { t: 'trade'; op: 'open' | 'offer' | 'lock' | 'cancel' | 'done'; gold?: number; items?: WireItem[] }
    | { t: 'coop'; op: 'start' | 'join' | 'dmg' | 'end'; enemy?: string; amount?: number; won?: boolean }
    | { t: 'war'; on: boolean }
    | { t: 'lfg'; op: 'list' | 'unlist'; role?: 'tank' | 'healer' | 'dps'; activity?: string; since?: number }
    | { t: 'ready'; op: 'check' | 'yes' | 'no' | 'fail' | 'go'; check: string; activity?: string; members?: string[] }
    | { t: 'auction'; op: 'list' | 'unlist' | 'buy' | 'sold'; id: string; item?: WireItem; price?: number }
    | { t: 'emote'; emote: Emote }
    | { t: 'party'; op: 'invite' | 'accept' | 'leave' }
    | { t: 'gift'; gold: number }
    | { t: 'duel'; op: 'challenge' | 'accept' | 'decline' | 'result' | 'attack'; won?: boolean; reason?: string }
    | { t: 'inspect'; op: 'request' }
    | { t: 'inspect'; op: 'reply'; hidden: boolean; pieces: InspectPiece[] }
    | { t: 'worldAction'; op: 'catalog' | 'buy' | 'sell' | 'trade-open' | 'trade-offer' | 'trade-accept' | 'trade-cancel'; requestId: string; itemId?: string; quantity?: number; target?: string; tradeId?: string; gold?: number; items?: Array<{ itemId: string; quantity: number }> }
    | { t: 'worldResult'; ok: boolean; op: string; requestId?: string; error?: string; status?: number; items?: Array<{ id: string; name: string; price: number; sellPrice: number; stackable: boolean }>; state?: Record<string, unknown>; result?: Record<string, unknown>; tradeId?: string; target?: string; complete?: boolean; offers?: Record<string, unknown> }
    | { t: 'worldAction'; op: 'catalog' | 'buy' | 'sell' | 'trade-open' | 'trade-offer' | 'trade-accept' | 'trade-cancel'; requestId?: string; itemId?: string; quantity?: number; target?: string; tradeId?: string; gold?: number; items?: Array<{ itemId: string; quantity: number }> }
    | { t: 'worldResult'; ok: boolean; op: string; requestId?: string; error?: string; status?: number; items?: Array<{ id: string; name: string; price: number; sellPrice: number; stackable: boolean }>; state?: Record<string, unknown>; result?: Record<string, unknown>; tradeId?: string; target?: string; complete?: boolean; offers?: Record<string, unknown> }
    | { t: 'bye' };

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const num = (x: unknown, min: number, max: number): number | undefined =>
    typeof x === 'number' && Number.isFinite(x) ? Math.max(min, Math.min(max, Math.round(x))) : undefined;
/** Printable text only, trimmed to a length. */
export const cleanText = (x: unknown, max: number): string | undefined =>
    typeof x === 'string' ? x.replace(/[^\x20-\x7e]/g, '').trim().substring(0, max) || undefined : undefined;
const oneOf = <T extends string>(x: unknown, options: readonly T[]): T | undefined =>
    typeof x === 'string' && (options as readonly string[]).includes(x) ? x as T : undefined;

const FACINGS: Facing[] = [ 'north', 'south', 'east', 'west' ];
const ROLES = [ 'tank', 'healer', 'dps' ] as const;

const parseItem = (x: unknown): WireItem | undefined => {
    if (!isObj(x)) {
        return undefined;
    }
    const slot = cleanText(x.slot, 12);
    const key = cleanText(x.key, 40);
    const rarity = num(x.rarity, 1, 8);
    return slot && key && rarity !== undefined ? { slot, key, rarity } : undefined;
};

const parseInspectPiece = (x: unknown): InspectPiece | undefined => {
    if (!isObj(x)) {
        return undefined;
    }
    const slot = cleanText(x.slot, 12);
    const name = cleanText(x.name, 32);
    const rarity = num(x.rarity, 1, 9);
    return slot && name && rarity !== undefined ? { slot, name, rarity } : undefined;
};

const parseItems = (x: unknown): WireItem[] => Array.isArray(x) ? x.slice(0, 6).map(parseItem).filter((i): i is WireItem => !!i) : [];

const parseProfile = (x: unknown): PeerProfile | undefined => {
    if (!isObj(x)) {
        return undefined;
    }
    const id = cleanText(x.id, 64);
    const name = cleanText(x.name, 12);
    const level = num(x.level, 1, 720);
    const role = oneOf(x.role, ROLES);
    if (!id || !name || level === undefined || !role) {
        return undefined;
    }
    return {
        id, name: name.toUpperCase(), level, role,
        job: cleanText(x.job, 16) ?? 'hero',
        look: num(x.look, 0, 7) ?? 0,
        itemLevel: num(x.itemLevel, 1, 800) ?? 1,
        power: num(x.power, 0, 10_000_000) ?? 0,
        attack: num(x.attack, 1, 100_000) ?? 1,
        defense: num(x.defense, 0, 100_000) ?? 0,
        maxHp: num(x.maxHp, 1, 1_000_000) ?? 1,
        agility: num(x.agility, 0, 100_000) ?? 0,
        ...cleanText(x.guild, 24) ? { guild: cleanText(x.guild, 24) } : {},
    };
};

/** Parses and cleans a message from a peer; anything malformed is dropped (undefined). */
export const parseMessage = (raw: unknown): Message | undefined => {
    let x = raw;
    if (typeof raw === 'string') {
        if (raw.length > 4000) {
            return undefined;
        }
        try {
            x = JSON.parse(raw);
        } catch {
            return undefined;
        }
    }
    if (!isObj(x)) {
        return undefined;
    }
    switch (x.t) {
        case 'hello': {
            const profile = parseProfile(x.profile);
            return profile ? { t: 'hello', v: num(x.v, 0, 99) ?? 0, profile } : undefined;
        }
        case 'pos': {
            const map = cleanText(x.map, 40);
            const row = num(x.row, 0, 1000);
            const col = num(x.col, 0, 1000);
            const dir = oneOf(x.dir, FACINGS);
            return map && row !== undefined && col !== undefined && dir ? { t: 'pos', map, row, col, dir } : undefined;
        }
        case 'chat': {
            const text = cleanText(x.text, 80);
            const ch = x.ch === undefined ? undefined : oneOf(x.ch, CHANNELS);
            // An unknown explicit channel must not silently become public SAY chat.
            return text && (x.ch === undefined || ch !== undefined) ? { t: 'chat', text, ...ch ? { ch } : {} } : undefined;
        }
        case 'whisper': {
            const text = cleanText(x.text, 80);
            return text ? { t: 'whisper', text } : undefined;
        }
        case 'trade': {
            const op = oneOf(x.op, [ 'open', 'offer', 'lock', 'cancel', 'done' ] as const);
            return op ? { t: 'trade', op, gold: num(x.gold, 0, 1_000_000) ?? 0, items: parseItems(x.items) } : undefined;
        }
        case 'coop': {
            const op = oneOf(x.op, [ 'start', 'join', 'dmg', 'end' ] as const);
            if (!op) {
                return undefined;
            }
            const enemy = cleanText(x.enemy, 30);
            const amount = num(x.amount, 0, 10_000_000);
            return { t: 'coop', op, ...enemy ? { enemy } : {}, ...amount !== undefined ? { amount } : {}, ...typeof x.won === 'boolean' ? { won: x.won } : {} };
        }
        case 'war':
            return typeof x.on === 'boolean' ? { t: 'war', on: x.on } : undefined;
        case 'lfg': {
            const op = oneOf(x.op, [ 'list', 'unlist' ] as const);
            const role = oneOf(x.role, ROLES);
            const activity = cleanText(x.activity, 30);
            const since = num(x.since, 0, 9e15);
            return op ? { t: 'lfg', op, ...role ? { role } : {}, ...activity ? { activity } : {}, ...since !== undefined ? { since } : {} } : undefined;
        }
        case 'ready': {
            const op = oneOf(x.op, [ 'check', 'yes', 'no', 'fail', 'go' ] as const);
            const check = cleanText(x.check, 40);
            if (!op || !check) {
                return undefined;
            }
            const activity = cleanText(x.activity, 30);
            const members = Array.isArray(x.members) ? x.members.slice(0, 12).map((m) => cleanText(m, 24)).filter((m): m is string => !!m) : undefined;
            return { t: 'ready', op, check, ...activity ? { activity } : {}, ...members ? { members } : {} };
        }
        case 'auction': {
            const op = oneOf(x.op, [ 'list', 'unlist', 'buy', 'sold' ] as const);
            const id = cleanText(x.id, 40);
            if (!op || !id) {
                return undefined;
            }
            const item = parseItem(x.item);
            const price = num(x.price, 1, 10_000_000);
            return { t: 'auction', op, id, ...item ? { item } : {}, ...price ? { price } : {} };
        }
        case 'emote': {
            const emote = oneOf(x.emote, EMOTES);
            return emote ? { t: 'emote', emote } : undefined;
        }
        case 'party': {
            const op = oneOf(x.op, [ 'invite', 'accept', 'leave' ] as const);
            return op ? { t: 'party', op } : undefined;
        }
        case 'gift': {
            const gold = num(x.gold, 1, 9999);
            return gold ? { t: 'gift', gold } : undefined;
        }
        case 'duel': {
            const op = oneOf(x.op, [ 'challenge', 'accept', 'decline', 'result', 'attack' ] as const);
            const reason = cleanText(x.reason, 60);
            return op ? { t: 'duel', op, ...typeof x.won === 'boolean' ? { won: x.won } : {}, ...reason ? { reason } : {} } : undefined;
        }
        case 'inspect': {
            if (x.op === 'request') {
                return { t: 'inspect', op: 'request' };
            }
            if (x.op !== 'reply') {
                return undefined;
            }
            const pieces = Array.isArray(x.pieces) ? x.pieces.slice(0, 12).map(parseInspectPiece).filter((p): p is InspectPiece => !!p) : [];
            return { t: 'inspect', op: 'reply', hidden: x.hidden === true, pieces };
        }
        case 'worldAction': {
            const op = oneOf(x.op, [ 'catalog', 'buy', 'sell', 'trade-open', 'trade-offer', 'trade-accept', 'trade-cancel' ] as const);
            const requestId = cleanText(x.requestId, 40);
            if (!op || !requestId || !/^[a-z0-9]{6,40}$/i.test(requestId)) return undefined;
            if (op === 'buy' || op === 'sell') {
                const itemId = cleanText(x.itemId, 64);
                const quantity = num(x.quantity, 1, 99);
                return itemId && quantity !== undefined ? { t: 'worldAction', op, requestId, itemId, quantity } : undefined;
            }
            if (op === 'trade-open') {
                const target = cleanText(x.target, 64);
                return target ? { t: 'worldAction', op, requestId, target } : undefined;
            }
            if (op === 'trade-offer') {
                const tradeId = cleanText(x.tradeId, 64);
                const gold = num(x.gold, 0, 1_000_000_000);
                const items = Array.isArray(x.items) ? x.items.slice(0, 20).flatMap(entry => {
                    if (!isObj(entry)) return [];
                    const itemId = cleanText(entry.itemId, 64);
                    const quantity = num(entry.quantity, 1, 999);
                    return itemId && quantity !== undefined ? [{ itemId, quantity }] : [];
                }) : undefined;
                return tradeId && gold !== undefined && items ? { t: 'worldAction', op, requestId, tradeId, gold, items } : undefined;
            }
            if (op === 'trade-accept' || op === 'trade-cancel') {
                const tradeId = cleanText(x.tradeId, 64);
                return tradeId ? { t: 'worldAction', op, requestId, tradeId } : undefined;
            }
            return { t: 'worldAction', op, requestId };
        }
        case 'worldResult': {
            const op = cleanText(x.op, 32);
            if (typeof x.ok !== 'boolean' || !op) return undefined;
            const requestId = cleanText(x.requestId, 40);
            const error = cleanText(x.error, 160);
            const status = num(x.status, 100, 599);
            const items = Array.isArray(x.items) ? x.items.slice(0, 100).flatMap(entry => {
                if (!isObj(entry)) return [];
                const id = cleanText(entry.id, 64), name = cleanText(entry.name, 64);
                const price = num(entry.price, 0, 1_000_000_000), sellPrice = num(entry.sellPrice, 0, 1_000_000_000);
                return id && name && price !== undefined && sellPrice !== undefined && typeof entry.stackable === 'boolean'
                    ? [{ id, name, price, sellPrice, stackable: entry.stackable }] : [];
            }) : undefined;
            const state = isObj(x.state) ? x.state : undefined;
            const result = isObj(x.result) ? x.result : undefined;
            const tradeId = cleanText(x.tradeId, 64);
            const target = cleanText(x.target, 64);
            const offers = isObj(x.offers) ? x.offers : undefined;
            return { t: 'worldResult', ok: x.ok, op, ...(requestId ? { requestId } : {}),
                ...(error ? { error } : {}), ...(status !== undefined ? { status } : {}),
                ...(items ? { items } : {}), ...(state ? { state } : {}), ...(result ? { result } : {}),
                ...(tradeId ? { tradeId } : {}), ...(target ? { target } : {}),
                ...(typeof x.complete === 'boolean' ? { complete: x.complete } : {}), ...(offers ? { offers } : {}) };
        }
        case 'worldAction': {
            const op = oneOf(x.op, [ 'catalog', 'buy', 'sell', 'trade-open', 'trade-offer', 'trade-accept', 'trade-cancel' ] as const);
            const requestId = cleanText(x.requestId, 40);
            if (!op || (x.requestId !== undefined && !requestId)) return undefined;
            if (op === 'buy' || op === 'sell') {
                const itemId = cleanText(x.itemId, 64);
                const quantity = num(x.quantity, 1, 99);
                return itemId && quantity !== undefined ? { t: 'worldAction', op, ...(requestId ? { requestId } : {}), itemId, quantity } : undefined;
            }
            if (op === 'trade-open') {
                const target = cleanText(x.target, 64);
                return target ? { t: 'worldAction', op, ...(requestId ? { requestId } : {}), target } : undefined;
            }
            if (op === 'trade-offer') {
                const tradeId = cleanText(x.tradeId, 64);
                const gold = num(x.gold, 0, 1_000_000_000);
                const items = Array.isArray(x.items) ? x.items.slice(0, 20).flatMap(entry => {
                    if (!isObj(entry)) return [];
                    const itemId = cleanText(entry.itemId, 64);
                    const quantity = num(entry.quantity, 1, 999);
                    return itemId && quantity !== undefined ? [{ itemId, quantity }] : [];
                }) : undefined;
                return tradeId && gold !== undefined && items ? { t: 'worldAction', op, ...(requestId ? { requestId } : {}), tradeId, gold, items } : undefined;
            }
            if (op === 'trade-accept' || op === 'trade-cancel') {
                const tradeId = cleanText(x.tradeId, 64);
                return tradeId ? { t: 'worldAction', op, ...(requestId ? { requestId } : {}), tradeId } : undefined;
            }
            return { t: 'worldAction', op, ...(requestId ? { requestId } : {}) };
        }
        case 'worldResult': {
            const op = cleanText(x.op, 32);
            if (typeof x.ok !== 'boolean' || !op) return undefined;
            const requestId = cleanText(x.requestId, 40);
            const error = cleanText(x.error, 160);
            const status = num(x.status, 100, 599);
            const items = Array.isArray(x.items) ? x.items.slice(0, 100).flatMap(entry => {
                if (!isObj(entry)) return [];
                const id = cleanText(entry.id, 64), name = cleanText(entry.name, 64);
                const price = num(entry.price, 0, 1_000_000_000), sellPrice = num(entry.sellPrice, 0, 1_000_000_000);
                return id && name && price !== undefined && sellPrice !== undefined && typeof entry.stackable === 'boolean'
                    ? [{ id, name, price, sellPrice, stackable: entry.stackable }] : [];
            }) : undefined;
            const state = isObj(x.state) ? x.state : undefined;
            const result = isObj(x.result) ? x.result : undefined;
            const tradeId = cleanText(x.tradeId, 64);
            const target = cleanText(x.target, 64);
            const offers = isObj(x.offers) ? x.offers : undefined;
            return { t: 'worldResult', ok: x.ok, op, ...(requestId ? { requestId } : {}),
                ...(error ? { error } : {}), ...(status !== undefined ? { status } : {}),
                ...(items ? { items } : {}), ...(state ? { state } : {}), ...(result ? { result } : {}),
                ...(tradeId ? { tradeId } : {}), ...(target ? { target } : {}),
                ...(typeof x.complete === 'boolean' ? { complete: x.complete } : {}), ...(offers ? { offers } : {}) };
        }
        default:
            return undefined;
    }
};

// ------------------------------------------------------------------------------ invite codes

const toBase64Url = (bytes: Uint8Array): string => {
    let s = '';
    bytes.forEach((b) => {
        s += String.fromCharCode(b);
    });
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

const fromBase64Url = (code: string): Uint8Array => {
    const b64 = code.replace(/-/g, '+').replace(/_/g, '/');
    const bin = atob(b64 + '='.repeat((4 - b64.length % 4) % 4));
    return Uint8Array.from(bin, (c) => c.charCodeAt(0));
};

const pipe = async(data: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> => {
    const body = new Response(new Uint8Array(data)).body;
    if (!body) {
        throw new Error('No stream support.');
    }
    const out = new Response(body.pipeThrough(stream));
    return new Uint8Array(await out.arrayBuffer());
};

const CODE_PREFIX = 'AEL1.';

/** Packs a signalling object into a short shareable code (deflated where the browser can). */
export const packCode = async(obj: unknown): Promise<string> => {
    const raw = new TextEncoder().encode(JSON.stringify(obj));
    if (typeof CompressionStream === 'function') {
        return `${CODE_PREFIX}z${toBase64Url(await pipe(raw, new CompressionStream('deflate-raw')))}`;
    }
    return `${CODE_PREFIX}p${toBase64Url(raw)}`;
};

export const unpackCode = async(code: string): Promise<unknown> => {
    const c = code.trim().replace(/\s+/g, '');
    if (!c.startsWith(CODE_PREFIX) || c.length > 20000) {
        throw new Error('That is not an Aelmoor invite code.');
    }
    const kind = c[CODE_PREFIX.length];
    const bytes = fromBase64Url(c.substring(CODE_PREFIX.length + 1));
    const raw = kind === 'z' ? await pipe(bytes, new DecompressionStream('deflate-raw')) : bytes;
    return JSON.parse(new TextDecoder().decode(raw)) as unknown;
};

/** A short random id for this browser's player. */
export const randomId = (): string => Math.random().toString(36).substring(2, 10) + Date.now().toString(36).substring(4);
