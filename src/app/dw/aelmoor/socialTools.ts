/**
 * Social tools: an ignore list (ignored players' chat, emotes, whispers and invites never reach
 * thee, and the Group Finder skips them), inspect cards, an emote wheel and a feed of what thy
 * friends have been up to.
 */
import { hashString, seededRng } from '../systems/rng';
import type { Emote, Message } from '../multiplayer/protocol';

export const MAX_IGNORED = 50;

export const normalizeName = (name: string): string => name.trim().toUpperCase();

export interface SocialToolsState {
    ignored: string[];
    /** Emotes performed, by id. */
    emotes: Record<string, number>;
    /** Feed entries already read (in-game day). */
    feedReadDay: number;
}

export const createSocialToolsState = (): SocialToolsState => ({ ignored: [], emotes: {}, feedReadDay: 0 });

export const isIgnored = (state: SocialToolsState, name: string): boolean => state.ignored.includes(normalizeName(name));

export const ignore = (state: SocialToolsState, name: string, self: string): string => {
    const n = normalizeName(name);
    if (!n) {
        return 'Ignore whom?';
    }
    if (n === normalizeName(self)) {
        return 'Thou canst not ignore thyself.';
    }
    if (state.ignored.includes(n)) {
        return `${n} is already ignored.`;
    }
    if (state.ignored.length >= MAX_IGNORED) {
        return `Thy ignore list is full (${MAX_IGNORED}).`;
    }
    state.ignored.push(n);
    return `${n} is now ignored: their chat, emotes, whispers and invites will not reach thee.`;
};

export const unignore = (state: SocialToolsState, name: string): string => {
    const n = normalizeName(name);
    if (!state.ignored.includes(n)) {
        return `${n} is not ignored.`;
    }
    state.ignored = state.ignored.filter((x) => x !== n);
    return `${n} is no longer ignored.`;
};

/** Messages an ignored player cannot send thee. Replies to thine own requests still arrive. */
export const blockedFromIgnored = (msg: Message): boolean => {
    switch (msg.t) {
        case 'chat':
        case 'whisper':
        case 'emote':
            return true;
        case 'party':
            return msg.op === 'invite';
        case 'duel':
            return msg.op === 'challenge';
        case 'trade':
            return msg.op === 'open';
        case 'coop':
            return msg.op === 'start';
        default:
            return false;
    }
};

// ------------------------------------------------------------------------------ emotes

export interface EmoteDef {
    id: string;
    label: string;
    /** What the log says ("Ash waves."). */
    self: string;
    /** Sent to other players when it is one of the protocol's emotes. */
    wire?: Emote;
    mood: 'friendly' | 'funny' | 'rude' | 'sad' | 'proud';
}

export const EMOTE_WHEEL: EmoteDef[] = [
    { id: 'wave', label: 'WAVE', self: 'waves', wire: 'WAVE', mood: 'friendly' },
    { id: 'bow', label: 'BOW', self: 'bows deeply', wire: 'BOW', mood: 'friendly' },
    { id: 'cheer', label: 'CHEER', self: 'cheers', wire: 'CHEER', mood: 'proud' },
    { id: 'laugh', label: 'LAUGH', self: 'laughs', wire: 'LAUGH', mood: 'funny' },
    { id: 'dance', label: 'DANCE', self: 'bursts into dance', wire: 'DANCE', mood: 'funny' },
    { id: 'salute', label: 'SALUTE', self: 'salutes', wire: 'SALUTE', mood: 'proud' },
    { id: 'cry', label: 'CRY', self: 'weeps', wire: 'CRY', mood: 'sad' },
    { id: 'thumbsup', label: 'THUMBS UP', self: 'gives a thumbs up', wire: 'THUMBS UP', mood: 'friendly' },
    { id: 'hug', label: 'HUG', self: 'offers a hug', mood: 'friendly' },
    { id: 'thank', label: 'THANK', self: 'gives thanks', mood: 'friendly' },
    { id: 'flex', label: 'FLEX', self: 'flexes mightily', mood: 'proud' },
    { id: 'shrug', label: 'SHRUG', self: 'shrugs', mood: 'funny' },
    { id: 'sit', label: 'SIT', self: 'sits down', mood: 'friendly' },
    { id: 'kneel', label: 'KNEEL', self: 'kneels', mood: 'friendly' },
    { id: 'roar', label: 'ROAR', self: 'roars', mood: 'rude' },
    { id: 'taunt', label: 'TAUNT', self: 'taunts', mood: 'rude' },
];

export const getEmote = (id: string): EmoteDef | undefined => EMOTE_WHEEL.find((e) => e.id === id);

const REACTIONS: Record<EmoteDef['mood'], string[]> = {
    friendly: [ 'smiles back at thee.', 'nods warmly.', 'returns the gesture.' ],
    funny: [ 'chuckles.', 'shakes their head, grinning.', 'snorts with laughter.' ],
    rude: [ 'glares at thee.', 'mutters something unkind.', 'takes a step back.' ],
    sad: [ 'pats thy shoulder.', 'looks concerned.', 'offers a kind word.' ],
    proud: [ 'applauds.', 'looks impressed.', 'raises an eyebrow, impressed.' ],
};

/** How a townsperson answers an emote (the same answer each day). */
export const npcReaction = (emote: EmoteDef, npcName: string, day: number): string => {
    const list = REACTIONS[emote.mood];
    return list[hashString(`${npcName}:${emote.id}:${day}`) % list.length];
};

// ------------------------------------------------------------------------------ inspect & feed

/** What we know of another adventurer for an inspect card. */
export interface InspectSubject {
    id: string;
    name: string;
    job: string;
    role: string;
    level: number;
    itemLevel: number;
}

const GUILDS = [ 'Lantern Wardens', 'Ashen Blades', 'Silver Tide', 'The Dawnforged', 'Moonlit Court', 'Hollow Crows', 'Ember Pact', 'Greypeak Climbers' ];
const TITLES = [ 'the Brave', 'Wanderer', 'of the Wilds', 'Lanternbearer', 'the Steadfast', 'Dragonsbane', 'the Swift', 'Hearthkeeper' ];
const PASTIMES = [ 'fishing at dawn', 'raiding on weekends', 'the auction house', 'duelling in the arena', 'hunting rare spawns', 'collecting looks',
    'cooking feasts', 'exploring ruins' ];

export const inspectCard = (who: InspectSubject): string[] => {
    const h = hashString(`inspect:${who.id}`) >>> 0;
    const points = 100 + h % 2400;
    return [
        `${who.name} ${TITLES[h % TITLES.length]}`,
        `Level ${who.level} ${who.job} (${who.role.toUpperCase()}), item level ${who.itemLevel}.`,
        `Guild: <${GUILDS[(h >>> 3) % GUILDS.length]}>.`,
        `Achievement points: ${points}.`,
        `Often seen ${PASTIMES[(h >>> 6) % PASTIMES.length]}.`,
    ];
};

const FEED_EVENTS = [
    (n: string, lvl: number) => `${n} reached level ${lvl + 1}.`,
    (n: string) => `${n} cleared a dungeon with a pick-up group.`,
    (n: string) => `${n} caught a fine Silver Carp.`,
    (n: string) => `${n} won a duel in the arena.`,
    (n: string) => `${n} earned the achievement "Lanternlighter".`,
    (n: string) => `${n} crafted a rare blade.`,
    (n: string) => `${n} defeated a world boss.`,
    (n: string) => `${n} found a new mount.`,
    (n: string) => `${n} finished a weekly quest.`,
    (n: string) => `${n} is looking for a group for a raid.`,
];

export interface FeedEntry {
    day: number;
    text: string;
}

/** What thy friends did on recent in-game days (deterministic: the same feed for the same day). */
export const friendsFeed = (friends: { id: string; name: string; level: number }[], today: number, days = 3): FeedEntry[] => {
    const out: FeedEntry[] = [];
    for (let d = today; d > Math.max(0, today - days); d--) {
        friends.forEach((f) => {
            const rng = seededRng(hashString(`feed:${f.id}:${d}`));
            const count = rng() < 0.55 ? rng() < 0.3 ? 2 : 1 : 0;
            for (let i = 0; i < count; i++) {
                out.push({ day: d, text: FEED_EVENTS[Math.floor(rng() * FEED_EVENTS.length)](f.name, f.level) });
            }
        });
    }
    return out;
};
