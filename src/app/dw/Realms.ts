/**
 * Realm presence and realm rules in the game. Every running game announces its realm on a
 * browser channel every few seconds, so the realm list can show who is online; entering a
 * realm also opens its multiplayer room so players on the same realm meet.
 */
import type { DwGame } from './DwGame';
import { KeyStore, getRealm, getSession, realmMods, realmRoom } from './aelmoor/accounts';
import { StatMods, addMods } from './systems/stats';
import { blessingFor, blessingMods, blessingRank, inCurrentSeason } from './aelmoor/seasonRealms';

const CHANNEL = 'aelmoor-realm-presence';
const HEARTBEAT_MS = 4000;
const EXPIRE_MS = 12_000;

export interface PresencePing {
    realm: string;
    id: string;
    name: string;
    level: number;
    at: number;
}

const store = (): KeyStore | undefined => {
    try {
        return typeof localStorage === 'undefined' ? undefined : localStorage;
    } catch {
        return undefined;
    }
};

/** Listens for realm pings (the title screen's realm list). */
export class RealmWatcher {
    private readonly seen = new Map<string, PresencePing>();
    private channel?: BroadcastChannel;

    start() {
        if (typeof BroadcastChannel === 'undefined' || this.channel) {
            return;
        }
        this.channel = new BroadcastChannel(CHANNEL);
        this.channel.onmessage = (e: MessageEvent<unknown>) => {
            const p = e.data as Partial<PresencePing> | null;
            if (p && typeof p.realm === 'string' && typeof p.id === 'string') {
                this.seen.set(p.id, { realm: p.realm, id: p.id, name: (typeof p.name === 'string' ? p.name : '?').substring(0, 12), level: Number(p.level) || 1, at: Date.now() });
            }
        };
    }

    stop() {
        this.channel?.close();
        this.channel = undefined;
    }

    online(realm: string): PresencePing[] {
        const now = Date.now();
        return [ ...this.seen.values() ].filter((p) => p.realm === realm && now - p.at < EXPIRE_MS);
    }
}

export class Realms {
    private channel?: BroadcastChannel;
    private timer?: ReturnType<typeof setInterval>;
    private joined?: string;
    private readonly id = Math.random().toString(36).substring(2, 10);

    constructor(private readonly game: DwGame) {}

    /** The realm of the character being played. */
    current(): string {
        const log = (this.game as unknown as { adventureLog?: { realm?: string } }).adventureLog;
        return log?.realm ?? getSession(store() ?? { getItem: () => null, setItem: () => undefined, removeItem: () => undefined })?.realm ?? 'emberfall';
    }

    /** The season the character being played belongs to, if it is a seasonal hero. */
    private season(): string | undefined {
        return (this.game as unknown as { adventureLog?: { season?: string } }).adventureLog?.season;
    }

    /** Whether the hero is a seasonal hero in the season running now. */
    seasonal(date = new Date()): boolean {
        return inCurrentSeason({ realm: this.current(), season: this.season() }, date);
    }

    /** The season blessing's rank now (0 off the seasonal realm). */
    blessingRank(): number {
        const ext = (this.game as Partial<DwGame>).ext;
        return this.seasonal() && ext ? blessingRank(ext.save.season.claimedChapters.length) : 0;
    }

    mods(): StatMods {
        const base = realmMods(this.current());
        return this.seasonal() ? addMods(base, blessingMods(blessingFor(new Date()), this.blessingRank())) : base;
    }

    /** Called when a character enters the world: apply realm rules, open the realm room, announce. */
    enter() {
        const realm = getRealm(this.current());
        const story = this.game.story as Partial<typeof this.game.story> | undefined;
        if (story?.flags) {
            if (realm.type === 'PVP') {
                this.game.social.state.warMode = true;
            }
            if (realm.type === 'HARDCORE') {
                this.game.combatPlus.state.hardcore = true;
            }
        }
        if (this.joined !== realm.id && typeof BroadcastChannel !== 'undefined') {
            this.joined = realm.id;
            this.game.multiplayer.local(realmRoom(realm.id));
            this.game.setStatusMessage(`Welcome to ${realm.name}.`);
        }
        this.startHeartbeat(realm.id);
    }

    private startHeartbeat(realm: string) {
        if (typeof BroadcastChannel === 'undefined') {
            return;
        }
        this.channel ??= new BroadcastChannel(CHANNEL);
        if (this.timer) {
            clearInterval(this.timer);
        }
        const ping = () => {
            this.channel?.postMessage({ realm, id: this.id, name: this.game.hero.name, level: this.game.hero.level, at: Date.now() });
        };
        ping();
        this.timer = setInterval(ping, HEARTBEAT_MS);
    }

    /** True when realm rules forbid turning war mode off. */
    warModeLocked(): boolean {
        return getRealm(this.current()).type === 'PVP';
    }
}
