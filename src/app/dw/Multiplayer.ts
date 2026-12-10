/* eslint-disable @stylistic/arrow-parens, @stylistic/no-extra-parens, @stylistic/brace-style, @typescript-eslint/array-type, @typescript-eslint/prefer-regexp-exec, @typescript-eslint/no-confusing-void-expression */
/**
 * Real multiplayer with no game server (docs/MULTIPLAYER.md): connect to friends by swapping
 * invite codes (WebRTC) or open a local room across tabs, then see each other on the map,
 * chat, emote, party up (the friend's hero fights beside thee with their real stats), send
 * gifts and duel for arena rating.
 */
import { SpriteSheet } from 'gtp';
import { ChatLine, FloodGate, formatChatLine, parseSystemLine } from './aelmoor/chatRules';
import type { DwGame } from './DwGame';
import { MenuInfo, MenuItem, MenuNodeFactory, MenuResult } from './ExtMenu';
import { playSfx } from './AudioDirector';
import { Direction } from './Direction';
import { Hero } from './Hero';
import { getJob } from './systems/jobs';
import { companionMember, GroupMember, memberMaxHp, OPEN_WORLD_MAX } from './aelmoor/groups';
import { Channel, EMOTES, Emote, Facing, Message, PROTOCOL_VERSION, PeerProfile, parseMessage, randomId } from './multiplayer/protocol';
import { Link, LocalRoom, RealmRoomLink, RtcLink, WorldLink } from './multiplayer/transport';
import { closePanel, openPanel } from './multiplayer/overlay';
import { shouldFailoverWorld, worldReconnectDelay } from './multiplayer/worldReconnect';

const info = (title: string | undefined, ...lines: string[]): MenuInfo => ({ title, lines });
const item = (label: string, run: () => MenuResult, color?: string): MenuItem => ({ label, run, color });

/** Seven remote adventurers plus the local hero make an eight-player room. */
export const MAX_PEERS = 7;
const POS_INTERVAL_MS = 150;
const HELLO_INTERVAL_MS = 5000;

interface Peer {
    profile: PeerProfile;
    link: Link;
    hp: number;
    maxHp: number;
    map?: string;
    row: number;
    col: number;
    /** Smoothed draw position. */
    drawRow: number;
    drawCol: number;
    dir: Facing;
    emote?: { text: string; until: number };
    partied: boolean;
    invitedUs: boolean;
    /** We invited them to our party (only then does their accept add them). */
    invitedThem?: boolean;
    duelFrom: boolean;
    /** We challenged them to a duel, or attacked them in war mode, and await their answer. */
    duelSent?: boolean;
    lastSeen: number;
}

const COLUMN: Record<Facing, number> = { south: 0, west: 2, north: 4, east: 6 };

export class Multiplayer {

    readonly id = randomId();
    private readonly peers = new Map<string, Peer>();
    private readonly links = new Set<Link>();
    private readonly chatLog: string[] = [];
    private readonly pendingTradeInvites = new Map<string, string>();
    private lastWorldState?: Record<string, unknown>;
    /** Explicit opt-in for server-authoritative open-world PvP. */
    private worldPvpEnabled = false;
    private readonly activeTrades = new Map<string, string>();
    /** Our own chat: 5 lines per 10 seconds, like the realm server allows. */
    private readonly outgoing = new FloodGate(5, 10_000);
    /** Each peer's chat: lines past 8 per 10 seconds are dropped. */
    private readonly incoming = new FloodGate(8, 10_000);
    private lastPos = '';
    private lastPosAt = 0;
    private lastHelloAt = 0;
    private worldTarget?: string;
    private worldJoinPending = false;
    private worldJoinGeneration = 0;
    private worldReconnectAttempts = 0;
    private worldReconnectTimer?: ReturnType<typeof setTimeout>;
    private worldStableTimer?: ReturnType<typeof setTimeout>;
    /** The duel in progress, if any (player id). */
    duelWith?: string;

    constructor(private readonly game: DwGame) {}

    get connected(): boolean {
        return this.peers.size > 0;
    }

    /** Sends to one peer by id (social systems). */
    sendTo(id: string, msg: Message) {
        const p = this.peers.get(id);
        if (p) {
            this.send(msg, p);
        }
    }

    broadcast(msg: Message) {
        this.send(msg);
    }

    logLine(line: string | ChatLine) {
        this.log(line);
    }

    /** Whispers a peer. Returns why it could not be sent, or undefined. */
    whisper(peer: Peer | PeerProfile, text: string): string | undefined {
        const target = 'profile' in peer ? peer : this.peers.get(peer.id);
        const clean = text.replace(/[^\x20-\x7e]/g, '').trim().substring(0, 80);
        if (!target) {
            return 'That player is not online.';
        }
        if (!clean) {
            return undefined;
        }
        if (!this.outgoing.allow('me')) {
            return `Slow down: wait ${this.outgoing.wait('me')}s.`;
        }
        this.send({ t: 'whisper', text: clean }, target);
        this.log({ channel: 'whisper', prefix: 'To', from: target.profile.name, text: clean });
        return undefined;
    }

    /**
     * Attacks a peer in war mode. Their game checks the PvP rules with its own state and answers
     * accept (the fight starts) or decline (with the reason).
     */
    attackPeer(id: string) {
        const p = this.peers.get(id);
        if (p) {
            p.duelSent = true;
            this.send({ t: 'duel', op: 'attack' }, p);
            this.log(`Thou attackest ${p.profile.name}!`);
        }
    }

    /** Sends a melee intent for the nearest server-spawned hostile on the current map. */
    attackNearestWorldEntity(): boolean {
        const worldConnected = [ ...this.links ].some(link => link.kind === 'world');
        if (!worldConnected) {
            this.log('Enter a live world before using field attacks.');
            return false;
        }
        const hero = this.game.hero;
        const map = this.game.getMap().name;
        const target = this.game.worldEntities
            .filter((entity) => entity.kind === 'monster' && entity.hostile && entity.hp > 0 && entity.map === map)
            .map((entity) => ({ entity, distance: Math.abs(entity.row - hero.mapRow) + Math.abs(entity.col - hero.mapCol) }))
            .filter(entry => entry.distance <= 2)
            .sort((a, b) => a.distance - b.distance)[0]?.entity;
        if (!target) {
            this.log('No hostile monster is within melee range.');
            this.game.setStatusMessage('No hostile target in range.');
            return false;
        }
        this.sendWorldAction({ t: 'worldAction', op: 'attack', entityId: target.id });
        return true;
    }

    /** Returns world-server peers on this map when our PvP opt-in is enabled. */
    rangedPvpTargets(): Array<{ id: string; row: number; col: number }> {
        if (!this.worldPvpEnabled) return [];
        const map = this.game.getMap().name;
        return [ ...this.peers.values() ]
            .filter((peer) => peer.link.kind === 'world' && peer.map === map)
            .map((peer) => ({ id: peer.profile.id, row: peer.row, col: peer.col }));
    }

    /** Sends a ranged PvP intent; the server checks both players' opt-in and positions. */
    attackRangedPeer(id: string): boolean {
        if (!this.worldPvpEnabled) {
            this.game.setStatusMessage('Enable world PvP before attacking players.');
            return false;
        }
        const target = this.peers.get(id);
        if (target?.link.kind !== 'world' || target?.map !== this.game.getMap().name) {
            this.game.setStatusMessage('That player is no longer in this world or map.');
            return false;
        }
        this.sendWorldAction({ t: 'worldAction', op: 'pvp-ranged-attack', target: id });
        return true;
    }

    /** Requests an enemy strike response; server owns the monster's damage and player HP. */
    attackMonsterEntity(entityId: string): boolean {
        const worldConnected = [ ...this.links ].some((link) => link.kind === 'world');
        if (!worldConnected) return false;
        const target = this.game.worldEntities.find((entity) =>
            entity.id === entityId &&
            entity.kind === 'monster' &&
            entity.hostile &&
            entity.hp > 0 &&
            entity.map === this.game.getMap().name,
        );
        if (!target) return false;
        this.sendWorldAction({ t: 'worldAction', op: 'monster-strike', entityId: target.id });
        return true;
    }

    /** Sends a ranged attack intent for a server-spawned hostile; damage and range stay server-owned. */
    attackRangedWorldEntity(entityId: string): boolean {
        const worldConnected = [ ...this.links ].some(link => link.kind === 'world');
        if (!worldConnected) {
            this.log('Enter a live world before casting field attacks.');
            return false;
        }
        const target = this.game.worldEntities.find((entity) =>
            entity.id === entityId &&
            entity.kind === 'monster' &&
            entity.hostile &&
            entity.hp > 0 &&
            entity.map === this.game.getMap().name,
        );
        if (!target) {
            this.game.setStatusMessage('That hostile target is no longer available.');
            return false;
        }
        this.sendWorldAction({ t: 'worldAction', op: 'ranged-attack', entityId: target.id });
        return true;
    }

    /** Where a peer is and whether they are in our party (PvP rules, inspect privacy). */
    peerInfo(id: string): { map?: string; partied: boolean } | undefined {
        const p = this.peers.get(id);
        return p ? { map: p.map, partied: p.partied } : undefined;
    }

    /** Invites a peer to our party. */
    invitePeer(id: string) {
        const p = this.peers.get(id);
        if (p) {
            p.invitedThem = true;
            this.send({ t: 'party', op: 'invite' }, p);
        }
    }

    /** Accepts a peer's party invitation. Returns whether there was one. */
    acceptInvite(id: string): boolean {
        const p = this.peers.get(id);
        if (!p?.invitedUs) {
            return false;
        }
        p.invitedUs = false;
        this.send({ t: 'party', op: 'accept' }, p);
        this.joinParty(p);
        return true;
    }

    declineInvite(id: string) {
        const p = this.peers.get(id);
        if (p) {
            p.invitedUs = false;
        }
    }

    /** Asks a peer for their worn gear; the answer opens an inspect window. */
    inspectPeer(id: string) {
        const p = this.peers.get(id);
        if (p) {
            this.send({ t: 'inspect', op: 'request' }, p);
        }
    }

    peerList(): Peer[] {
        return [ ...this.peers.values() ];
    }

    // ------------------------------------------------------------------------------ profile and messages

    private profile(): PeerProfile {
        const hero = this.game.hero;
        const job = this.game.ext.save.job;
        return {
            id: this.id, name: hero.name.toUpperCase().substring(0, 12), level: hero.level, job, role: getJob(job).role,
            look: this.game.heroLook, itemLevel: this.game.workshop.heroItemLevel(), power: this.game.workshop.power().total,
            attack: hero.getStrength(), defense: hero.getDefense(), maxHp: hero.maxHp, agility: hero.agility,
            ...this.guildTag() ? { guild: this.guildTag() } : {},
        };
    }

    /** The hero's guild tag, if in a guild. */
    guildTag(): string | undefined {
        const community = (this.game as Partial<DwGame>).community;
        return typeof community === 'object' ? community.guild?.tag.toUpperCase().substring(0, 24) : undefined;
    }

    private send(msg: Message, to?: Peer) {
        const data = JSON.stringify(msg);
        if (to) {
            to.link.send(data, to.profile.id);
            return;
        }
        for (const link of this.links) {
            link.send(data);
        }
    }

    /** Sends economy actions only to the authenticated world server, never peer relays. */
    private sendWorldAction(msg: Omit<Extract<Message, { t: 'worldAction' }>, 'requestId'>) {
        const data = JSON.stringify({ ...msg, requestId: randomId() });
        const worlds = [ ...this.links ].filter(link => link.kind === 'world');
        if (!worlds.length) {
            this.log('Enter a live world before using world services.');
            return false;
        }
        worlds.forEach(link => link.send(data));
        return true;
    }

    private tradeRequestsMenu(): MenuNodeFactory {
        return () => ({
            title: 'TRADE REQUESTS',
            items: this.pendingTradeInvites.size ? [ ...this.pendingTradeInvites ].map(([ tradeId, target ]) => item(`REVIEW FROM ${target}`, () => {
                this.pendingTradeInvites.delete(tradeId);
                this.activeTrades.set(tradeId, target);
                this.sendWorldAction({ t: 'worldAction', op: 'trade-offer', tradeId, gold: 0, items: [] });
                return info(undefined, `Trade with ${target} opened. Use TRADE SESSIONS to set an offer and accept or cancel.`);
            })) : [ item('NO PENDING REQUESTS', () => info(undefined, 'Trade invitations from players in this world appear here.')) ],
        });
    }

    private tradeSessionsMenu(): MenuNodeFactory {
        return () => ({
            title: 'TRADE SESSIONS',
            items: this.activeTrades.size ? [ ...this.activeTrades ].flatMap(([ tradeId, target ]) => [
                item(`SET OFFER TO ${target}`, () => {
                    openPanel({
                        title: 'TRADE OFFER',
                        lines: [ 'Enter gold and optional item stacks.', 'Example: gold=100, healing-herb=2, iron-ore=4' ],
                        input: { label: 'Offer:', submit: 'SEND OFFER', onSubmit: value => {
                            let gold = 0;
                            const items: Array<{ itemId: string; quantity: number }> = [];
                            for (const part of value.split(',').map(entry => entry.trim()).filter(Boolean)) {
                                const goldMatch = part.match(/^gold=(\\d+)$/i);
                                const itemMatch = part.match(/^([a-z0-9][a-z0-9-]{0,63})=(\\d+)$/i);
                                if (goldMatch) gold = Number(goldMatch[1]);
                                else if (itemMatch) items.push({ itemId: itemMatch[1], quantity: Number(itemMatch[2]) });
                                else { this.log('Use gold=amount and item-id=quantity, separated by commas.'); return; }
                            }
                            if (!Number.isSafeInteger(gold) || gold < 0 || gold > 1_000_000_000 ||
                                items.length > 20 || items.some(entry => !Number.isInteger(entry.quantity) || entry.quantity < 1 || entry.quantity > 999)) {
                                this.log('Trade offer exceeds the allowed gold, item or stack limits.');
                                return;
                            }
                            this.sendWorldAction({ t: 'worldAction', op: 'trade-offer', tradeId, gold, items });
                        } },
                    });
                    return 'close';
                }),
                item(`ACCEPT TRADE WITH ${target}`, () => {
                    this.sendWorldAction({ t: 'worldAction', op: 'trade-accept', tradeId });
                    return info(undefined, 'Trade acceptance sent. Both players must accept the current offers.');
                }),
                item(`CANCEL TRADE WITH ${target}`, () => {
                    this.sendWorldAction({ t: 'worldAction', op: 'trade-cancel', tradeId });
                    this.activeTrades.delete(tradeId);
                    return info(undefined, 'Trade cancellation sent.');
                }),
            ]) : [ item('NO ACTIVE TRADES', () => info(undefined, 'Open a trade from a player menu or accept an invitation.')) ],
        });
    }

    private worldEncounterMenu(): MenuNodeFactory {
        return () => {
            const mapName = this.game.getMap().name;
            const hero = this.game.hero;
            const monsters = this.game.worldEntities
                .filter((entity) => entity.kind === 'monster' && entity.hostile && entity.map === mapName && entity.hp > 0)
                .sort((a, b) => (Math.abs(a.row - hero.mapRow) + Math.abs(a.col - hero.mapCol)) -
                    (Math.abs(b.row - hero.mapRow) + Math.abs(b.col - hero.mapCol)));
            return {
                title: 'WORLD ENCOUNTERS',
                items: monsters.length ? monsters.map((entity) => {
                    const distance = Math.abs(entity.row - hero.mapRow) + Math.abs(entity.col - hero.mapCol);
                    return item(`${entity.name} LV${entity.level} HP${entity.hp}/${entity.maxHp} D${distance}`.substring(0, 28), () => {
                        if (distance > 2) return info(undefined, `${entity.name} is ${distance} tiles away. Move within 2 tiles to attack.`);
                        this.sendWorldAction({ t: 'worldAction', op: 'attack', entityId: entity.id });
                        return info(undefined, `Attack request sent for ${entity.name}. The server verifies your position, stats and target.`);
                    });
                }) : [ item('NO HOSTILE MONSTERS IN VIEW', () => info(undefined, 'Walk into the wilds to receive the server-owned monster locations.')) ],
            };
        };
    }

    private worldNpcMenu(): MenuNodeFactory {
        return () => {
            const mapName = this.game.getMap().name;
            const hero = this.game.hero;
            const npcs = this.game.worldEntities
                .filter((entity) => entity.kind === 'npc' && entity.map === mapName)
                .sort((a, b) => (Math.abs(a.row - hero.mapRow) + Math.abs(a.col - hero.mapCol)) -
                    (Math.abs(b.row - hero.mapRow) + Math.abs(b.col - hero.mapCol)));
            return {
                title: 'NEARBY NPCS',
                items: npcs.length ? npcs.map((entity) => {
                    const distance = Math.abs(entity.row - hero.mapRow) + Math.abs(entity.col - hero.mapCol);
                    return item(`${entity.name} [${entity.rank}] D${distance}`.substring(0, 28), () => {
                        if (distance > 2) return info(undefined, `${entity.name} is ${distance} tiles away. Move within 2 tiles to speak.`);
                        this.sendWorldAction({ t: 'worldAction', op: 'interact', entityId: entity.id });
                        return info(undefined, `Speaking with ${entity.name}...`);
                    });
                }) : [ item('NO NPCS IN VIEW', () => info(undefined, 'Enter a settlement or explore the overworld to find nearby characters.')) ],
            };
        };
    }

    private worldInventoryMenu(): MenuNodeFactory {
        return () => {
            if (!this.lastWorldState) this.sendWorldAction({ t: 'worldAction', op: 'catalog' });
            const state = this.lastWorldState ?? {};
            const inventory = Array.isArray(state.inventory) ? state.inventory.filter((entry): entry is Record<string, unknown> =>
                !!entry && typeof entry === 'object' && !Array.isArray(entry)) : [];
            const gold = typeof state.gold === 'number' ? state.gold : this.game.party.gold;
            const items = [
                item(`WORLD GOLD: ${gold}`, () => info('WORLD GOLD', `Server-persisted balance: ${gold} gold.`)),
                ...inventory.map(entry => {
                    const itemId = typeof entry.itemId === 'string' ? entry.itemId : '';
                    const quantity = typeof entry.quantity === 'number' ? entry.quantity : 0;
                    return item(`SELL 1 ${itemId.toUpperCase()} (x${quantity})`.substring(0, 28), () => {
                        if (!itemId || quantity < 1) return info(undefined, 'This inventory entry cannot be sold.');
                        this.sendWorldAction({ t: 'worldAction', op: 'sell', itemId, quantity: 1 });
                        return info(undefined, `Sale request sent for ${itemId}. The world server checks ownership and pays its catalog price.`);
                    });
                }),
            ];
            if (!inventory.length) items.push(item('NO WORLD ITEMS', () => info(undefined, 'Buy items from WORLD SHOP or receive them through a player trade.')));
            return { title: 'WORLD INVENTORY', items };
        };
    }

    private worldShopMenu(): MenuNodeFactory {
        const stock = [
            { id: 'healing-herb', name: 'Healing Herb', price: 12 },
            { id: 'iron-ore', name: 'Iron Ore', price: 8 },
            { id: 'wolf-pelt', name: 'Wolf Pelt', price: 25 },
            { id: 'iron-sword', name: 'Iron Sword', price: 180 },
            { id: 'oak-shield', name: 'Oak Shield', price: 140 },
        ];
        return () => {
            this.sendWorldAction({ t: 'worldAction', op: 'catalog' });
            return {
                title: 'WORLD SHOP',
                items: stock.map(itemDef => item(`BUY ${itemDef.name} - ${itemDef.price}G`, () => {
                    this.sendWorldAction({ t: 'worldAction', op: 'buy', itemId: itemDef.id, quantity: 1 });
                    return info(undefined, `Purchase request sent for ${itemDef.name}. The world server validates the price and your balance.`);
                })),
            };
        };
    }

    private addLink(link: Link, worldName?: string) {
        this.links.add(link);
        link.onOpen = () => {
            if (link.kind === 'world') {
                this.game.setWorldEntities(this.game.getMap().name, []);
                if (this.worldStableTimer) clearTimeout(this.worldStableTimer);
                this.worldStableTimer = setTimeout(() => {
                    this.worldReconnectAttempts = 0;
                    this.worldStableTimer = undefined;
                }, 30_000);
            }
            this.send({ t: 'hello', v: PROTOCOL_VERSION, profile: this.profile() });
            this.lastPos = '';
            if (link.kind === 'realm') {
                openPanel({ title: 'ROOM JOINED', lines: [ 'Thou art connected to the realm room.' ] });
                setTimeout(closePanel, 2000);
            }
            if (link instanceof WorldLink) {
                const note = `Entered ${link.worldName ?? worldName ?? 'the world'} (${link.players ?? '?'}/${link.maxPlayers ?? '?'}).`;
                this.log(note);
                this.game.setStatusMessage(note.substring(0, 33));
                openPanel({ title: 'WORLD', lines: [ note, 'Players near thee on thy map appear as thou walkest.' ] });
                setTimeout(closePanel, 3000);
            }
        };
        link.onMessage = (data, from) => {
            this.receive(link, data, from);
        };
        link.onClose = () => {
            this.links.delete(link);
            for (const [ id, p ] of this.peers) {
                if (p.link === link) {
                    this.dropPeer(id, `${p.profile.name} has left.`);
                }
            }
            if (link.kind === 'world') {
                if (this.worldStableTimer) clearTimeout(this.worldStableTimer);
                this.worldStableTimer = undefined;
                if (this.worldTarget) this.scheduleWorldReconnect();
            }
        };
        link.onError = (error) => {
            openPanel({ title: link.kind === 'world' ? 'WORLD CONNECTION FAILED' : 'REALM CONNECTION FAILED', lines: [ error ] });
        };
    }

    private dropPeer(id: string, note: string) {
        const p = this.peers.get(id);
        if (!p) {
            return;
        }
        this.peers.delete(id);
        this.removeFromParty(id);
        this.log(note);
        this.game.setStatusMessage(note.substring(0, 33));
    }

    /** A player's chat line (structured) or a game notice (text) for the chat box and CHAT LOG. */
    private log(line: string | ChatLine) {
        const structured = typeof line === 'string' ? parseSystemLine(line) : line;
        if (typeof this.game.chatBox === 'object') {
            this.game.chatBox.pushLine(structured);
        }
        this.chatLog.unshift(formatChatLine(structured));
        this.chatLog.length = Math.min(this.chatLog.length, 30);
    }

    private receive(link: Link, data: string, from?: string) {
        const msg = parseMessage(data);
        if (!msg) {
            return;
        }
        if (msg.t === 'worldEntities' && link.kind === 'world') {
            this.game.setWorldEntities(msg.map, msg.entities);
            return;
        }
        if (msg.t === 'worldResult' && link.kind === 'world') {
            if (!msg.ok) {
                this.log(`WORLD SERVICE: ${msg.error ?? 'Request rejected.'}`);
                this.game.setStatusMessage('World service request failed.');
                return;
            }
            if (msg.state) {
                this.lastWorldState = msg.state;
            }
            if (msg.state && typeof msg.state.gold === 'number') {
                this.game.party.gold = Math.max(0, Math.floor(msg.state.gold));
            }
            if (msg.op === 'catalog') {
                this.log('World shop catalog received.');
            } else if (msg.op === 'buy' || msg.op === 'sell') {
                const result = msg.result ?? {};
                const label = typeof result.purchased === 'string' || typeof result.purchased === 'number'
                    ? String(result.purchased)
                    : typeof result.sold === 'string' || typeof result.sold === 'number' ? String(result.sold) : 'Transaction';
                const balance = typeof result.gold === 'number' ? result.gold : this.game.party.gold;
                this.log(`WORLD SHOP: ${label} completed. Gold: ${balance}.`);
                this.game.setStatusMessage(`World gold: ${this.game.party.gold}`);
                playSfx(this.game, 'coin');
            } else if (msg.op === 'npc-interact') {
                const result = msg.result ?? {};
                const name = typeof result.name === 'string' ? result.name : 'NPC';
                const dialogue = Array.isArray(result.dialogue) ? result.dialogue.filter((line): line is string => typeof line === 'string').slice(0, 4) : [];
                this.log(`— ${name} —`);
                dialogue.forEach(line => this.log(line));
                const service = typeof result.service === 'string' ? result.service : 'none';
                if (service === 'shop') this.log('Quartermaster service: open MULTIPLAYER > WORLD SHOP.');
                this.game.setStatusMessage(`Spoke with ${name}.`);
            } else if (msg.op === 'attack') {
                const result = msg.result ?? {};
                const enemyId = typeof result.enemyId === 'string' ? result.enemyId : 'monster';
                if (result.defeated === true) {
                    const reward = (result.reward && typeof result.reward === 'object' ? result.reward : {}) as Record<string, unknown>;
                    const xp = typeof reward.xp === 'number' ? reward.xp : 0;
                    const gold = typeof reward.gold === 'number' ? reward.gold : 0;
                    this.log(`DEFEATED ${enemyId.toUpperCase()}: +${xp} XP, +${gold} gold.`);
                    this.game.setStatusMessage(`Monster defeated: +${xp} XP`);
                    playSfx(this.game, 'lootRoll');
                } else {
                    const damage = typeof result.damage === 'number' ? result.damage : 0;
                    const hp = typeof result.hp === 'number' ? result.hp : '?';
                    this.log(`HIT ${enemyId.toUpperCase()} for ${damage}. ${hp} HP remain.`);
                    this.game.setStatusMessage(`Hit for ${typeof result.damage === 'number' ? result.damage : 0} damage.`);
                }
            } else if (msg.op === 'monster-strike') {
                const result = msg.result ?? {};
                if (typeof result.hp === 'number') {
                    this.game.hero.hp = Math.max(0, Math.min(this.game.hero.maxHp, result.hp));
                }
                const damage = typeof result.damage === 'number' ? result.damage : 0;
                const knockedOut = result.knockedOut === true;
                this.log(`MONSTER STRIKE: ${damage} damage. ${typeof result.hp === 'number' ? result.hp : '?'} HP remain.`);
                this.game.setStatusMessage(knockedOut ? 'You have been knocked out.' : `Monster hit you for ${damage} damage.`);
                playSfx(this.game, 'hit');
            } else if (msg.op === 'pvp-toggle') {
                this.worldPvpEnabled = msg.result?.enabled === true;
                this.log(this.worldPvpEnabled ? 'World PvP enabled. Other players must also opt in.' : 'World PvP disabled.');
            } else if (msg.op === 'pvp-hit') {
                const result = msg.result ?? {};
                const damage = typeof result.damage === 'number' ? result.damage : 0;
                const hp = typeof result.hp === 'number' ? result.hp : '?';
                const knockedOut = result.knockedOut === true;
                if (typeof result.hp === 'number') {
                    if (msg.role === 'target') {
                        this.game.hero.hp = Math.max(0, Math.min(this.game.hero.maxHp, result.hp));
                    } else if (msg.role === 'attacker' && typeof result.target === 'string') {
                        const targetPeer = this.peers.get(result.target);
                        if (targetPeer) {
                            targetPeer.maxHp = typeof result.maxHp === 'number' ? result.maxHp : targetPeer.maxHp;
                            targetPeer.hp = Math.max(0, Math.min(targetPeer.maxHp, result.hp));
                            this.syncPartyMember(targetPeer);
                        }
                    }
                }
                this.log(`PVP HIT: ${damage} damage. ${hp} HP remain.${knockedOut ? ' PLAYER KNOCKED OUT.' : ''}`);
                this.game.setStatusMessage(knockedOut ? 'PvP opponent knocked out.' : `PvP hit: ${damage} damage.`);
                playSfx(this.game, 'hit');
            } else if (msg.op === 'trade-open' && msg.tradeId) {
                this.activeTrades.set(msg.tradeId, msg.target ?? 'Adventurer');
                this.log('Trade opened. Use MULTIPLAYER > TRADE SESSIONS to make an offer.');
            } else if (msg.op === 'trade-invite' && msg.tradeId) {
                this.pendingTradeInvites.set(msg.tradeId, msg.target ?? 'Adventurer');
                this.log(`Trade invitation received from ${msg.target ?? 'another player'}. Open MULTIPLAYER > TRADE REQUESTS to respond.`);
                this.game.setStatusMessage('Trade invitation received.');
            } else if (msg.op === 'trade-complete') {
                if (msg.tradeId) { this.pendingTradeInvites.delete(msg.tradeId); this.activeTrades.delete(msg.tradeId); }
                this.log('Trade completed. The world server saved the trade and refreshed your gold balance.');
            } else if (msg.op === 'trade-cancel') {
                if (msg.tradeId) { this.pendingTradeInvites.delete(msg.tradeId); this.activeTrades.delete(msg.tradeId); }
                this.log('Trade cancelled.');
            } else {
                this.log(`WORLD SERVICE: ${msg.op} accepted.`);
            }
            return;
        }
        if (msg.t === 'hello') {
            const id = msg.profile.id;
            if (id === this.id) {
                return;
            }
            const known = this.peers.get(id);
            if (!known && this.peers.size >= MAX_PEERS) {
                return;
            }
            if (known) {
                known.profile = msg.profile;
                known.maxHp = msg.profile.maxHp;
                known.hp = Math.min(known.hp, known.maxHp);
                known.lastSeen = Date.now();
                this.syncPartyMember(known);
            } else {
                this.peers.set(id, {
                    profile: msg.profile, link, hp: msg.profile.maxHp, maxHp: msg.profile.maxHp, row: 0, col: 0, drawRow: 0, drawCol: 0, dir: 'south',
                    partied: false, invitedUs: false, duelFrom: false, lastSeen: Date.now(),
                });
                closePanel(); // the code panel is done once someone arrives
                const note = `${msg.profile.name} (LV ${msg.profile.level}) joins thee!`;
                this.log(note);
                this.game.setStatusMessage(note.substring(0, 33));
                playSfx(this.game, 'partyJoin');
                // answer so they know us too (local rooms hear everyone)
                this.send({ t: 'hello', v: PROTOCOL_VERSION, profile: this.profile() }, this.peers.get(id));
                this.lastPos = '';
            }
            return;
        }
        // every other message needs a known sender
        const peer = from ? this.peers.get(from) : this.peerList().find((p) => p.link === link);
        if (!peer) {
            return;
        }
        peer.lastSeen = Date.now();
        const name = peer.profile.name;
        // the ignore list: their chat, emotes, whispers and invites never reach us
        if (typeof this.game.socialTools === 'object' && this.game.socialTools.blocks(name, msg)) {
            return;
        }
        switch (msg.t) {
            case 'pos': {
                const jump = peer.map !== msg.map || Math.abs(peer.row - msg.row) + Math.abs(peer.col - msg.col) > 2;
                peer.map = msg.map;
                peer.row = msg.row;
                peer.col = msg.col;
                peer.dir = msg.dir;
                if (jump) {
                    peer.drawRow = msg.row;
                    peer.drawCol = msg.col;
                }
                break;
            }
            case 'chat': {
                const ch = msg.ch ?? 'say';
                // party and guild lines only count from our own party and guild, and floods are dropped
                if (ch === 'party' && !peer.partied || ch === 'guild' && (!this.guildTag() || peer.profile.guild !== this.guildTag()) ||
                    !this.incoming.allow(peer.profile.id)) {
                    break;
                }
                this.log({ channel: ch, from: name, text: msg.text });
                this.game.setStatusMessage(`${name}: ${msg.text}`.substring(0, 33));
                playSfx(this.game, 'talk');
                break;
            }
            case 'emote':
                peer.emote = { text: msg.emote, until: Date.now() + 2500 };
                this.log(`${name} ${msg.emote.toLowerCase()}s.`);
                break;
            case 'party':
                if (msg.op === 'invite') {
                    peer.invitedUs = true;
                    if (typeof this.game.social === 'object' && this.game.social.onPartyInvite(peer.profile)) {
                        break; // a ready group's leader: accepted automatically
                    }
                    this.game.setStatusMessage(`${name} invites thee to party!`.substring(0, 33));
                    this.log(`${name} invites thee to a party (SOCIAL > GROUP FINDER > INVITES).`);
                } else if (msg.op === 'accept') {
                    // only someone we invited: a stray accept cannot push a player into our party
                    if (peer.invitedThem) {
                        peer.invitedThem = false;
                        this.joinParty(peer);
                    }
                } else {
                    peer.partied = false;
                    this.removeFromParty(peer.profile.id);
                    this.log(`${name} left thy party.`);
                }
                break;
            case 'gift':
                this.game.ext.addGold(this.game.party, msg.gold);
                this.log(`${name} sends thee ${msg.gold} gold!`);
                this.game.setStatusMessage(`${name} sent ${msg.gold} gold!`.substring(0, 33));
                playSfx(this.game, 'coin');
                break;
            case 'duel':
                if (msg.op === 'challenge') {
                    peer.duelFrom = true;
                    this.game.setStatusMessage(`${name} challenges thee!`.substring(0, 33));
                    this.log(`${name} challenges thee to a duel (MULTIPLAYER > PLAYERS).`);
                } else if (msg.op === 'accept') {
                    // only a fight we asked for: a stray accept cannot force a duel on us
                    if (peer.duelSent) {
                        peer.duelSent = false;
                        this.startDuel(peer);
                    }
                } else if (msg.op === 'attack') {
                    const verdict = typeof this.game.social === 'object' ? this.game.social.checkIncomingAttack(peer.profile) : { ok: false, reason: 'No war mode here.' };
                    if (verdict.ok) {
                        this.log(`${name} attacks thee!`);
                        this.game.setStatusMessage(`${name} attacks thee!`.substring(0, 33));
                        this.send({ t: 'duel', op: 'accept' }, peer);
                        this.startDuel(peer);
                    } else {
                        this.send({ t: 'duel', op: 'decline', reason: verdict.reason }, peer);
                    }
                } else if (msg.op === 'decline') {
                    peer.duelSent = false;
                    this.log(msg.reason ? `${name} cannot be attacked: ${msg.reason}` : `${name} declines the duel.`);
                } else if (msg.op === 'result') {
                    this.log(`${name} ${msg.won ? 'won' : 'lost'} their side of the duel.`);
                }
                break;
            case 'inspect':
                if (msg.op === 'request') {
                    if (typeof this.game.social === 'object') {
                        this.send(this.game.social.inspectReply(peer.partied), peer);
                    }
                } else if (typeof this.game.social === 'object') {
                    this.game.social.showInspect(peer.profile, msg.hidden, msg.pieces);
                }
                break;
            case 'whisper':
                if (!this.incoming.allow(peer.profile.id)) {
                    break;
                }
                this.log({ channel: 'whisper', from: name, text: msg.text });
                this.game.setStatusMessage(`${name} whispers: ${msg.text}`.substring(0, 33));
                playSfx(this.game, 'talk');
                break;
            case 'bye':
                // in a world, bye also means they walked out of sight (the server picks who thou seest)
                this.dropPeer(peer.profile.id, peer.link.kind === 'world' ? `${name} is out of sight.` : `${name} has left.`);
                break;
            default:
                if (typeof this.game.social === 'object') {
                    this.game.social.receive(peer.profile, msg);
                }
        }
    }

    // ------------------------------------------------------------------------------ party

    private memberFor(peer: Peer): GroupMember {
        const p = peer.profile;
        const m = companionMember(`peer_${p.id}`, p.name, p.job, Math.min(p.level, 720), p.itemLevel);
        const maxHp = Math.max(memberMaxHp(p.level, p.role), p.maxHp);
        return { ...m, id: `peer:${p.id}`, role: p.role, look: p.look, source: 'friend', hp: Math.max(0, Math.min(maxHp, peer.hp)), maxHp, skill: 0.9 };
    }

    private joinParty(peer: Peer) {
        const party = this.game.groups.party;
        if (party.some((m) => m.id === `peer:${peer.profile.id}`)) {
            return;
        }
        if (party.length >= OPEN_WORLD_MAX - 1) {
            this.log('Thy party is full. Leave a place open before inviting another adventurer.');
            return;
        }
        peer.partied = true;
        party.push(this.memberFor(peer));
        this.log(`${peer.profile.name} is in thy party: they fight beside thee.`);
        playSfx(this.game, 'partyJoin');
    }

    private syncPartyMember(peer: Peer) {
        const party = this.game.groups.party;
        const i = party.findIndex((m) => m.id === `peer:${peer.profile.id}`);
        if (i >= 0) {
            party[i] = this.memberFor(peer);
        }
    }

    private removeFromParty(id: string) {
        if ((this.game.story as unknown) && typeof this.game.groups === 'object') {
            this.game.groups.state.party = this.game.groups.party.filter((m) => m.id !== `peer:${id}`);
        }
    }

    // ------------------------------------------------------------------------------ duels

    private startDuel(peer: Peer) {
        const p = peer.profile;
        const hero = this.game.hero;
        hero.hp = hero.maxHp;
        hero.mp = hero.maxMp;
        this.duelWith = p.id;
        peer.duelFrom = false;
        this.game.startEncounter('Knight', {
            bossName: p.name, arena: `peer:${p.id}`,
            baseStats: {
                hp: Math.round(p.maxHp * 1.6), str: Math.round(Math.max(p.attack * 0.85, p.defense * 1.1)), agility: p.agility, xp: 0, gp: 0,
            },
        });
    }

    /** Called after an arena battle: reports the result of a duel with a player. */
    onArenaEnd(arenaId: string | undefined, won: boolean) {
        if (!arenaId?.startsWith('peer:')) {
            return;
        }
        const peer = this.peers.get(arenaId.substring(5));
        if (peer) {
            this.send({ t: 'duel', op: 'result', won }, peer);
            this.log(`Duel with ${peer.profile.name}: thou ${won ? 'wonnest' : 'yieldest'}.`);
        }
        this.duelWith = undefined;
    }

    // ------------------------------------------------------------------------------ per frame

    /** Sends position updates and keeps profiles fresh; call every frame while roaming. */
    tick(now: number) {
        if (!this.connected) {
            return;
        }
        const hero = this.game.hero;
        const dir: Facing = hero.direction === Direction.NORTH ? 'north' : hero.direction === Direction.EAST ? 'east' :
            hero.direction === Direction.WEST ? 'west' : 'south';
        const map = this.game.getMap().name;
        const key = `${map}:${hero.mapRow}:${hero.mapCol}:${dir}`;
        if (key !== this.lastPos && now - this.lastPosAt >= POS_INTERVAL_MS) {
            this.lastPos = key;
            this.lastPosAt = now;
            this.send({ t: 'pos', map, row: hero.mapRow, col: hero.mapCol, dir });
        }
        if (now - this.lastHelloAt > HELLO_INTERVAL_MS) {
            this.lastHelloAt = now;
            this.send({ t: 'hello', v: PROTOCOL_VERSION, profile: this.profile() });
        }
        for (const [ id, p ] of this.peers) {
            if (p.link.kind === 'local' && Date.now() - p.lastSeen > 20000) {
                this.dropPeer(id, `${p.profile.name} timed out.`);
            }
        }
    }

    /** Draws other players on this map, with their names and emotes. */
    render(ctx: CanvasRenderingContext2D) {
        if (!this.connected) {
            return;
        }
        const game = this.game;
        const map = game.getMap().name;
        const ts = game.getTileSize();
        const sheet: SpriteSheet = game.assets.get('hero');
        for (const p of this.peers.values()) {
            if (p.map !== map) {
                continue;
            }
            // glide toward the latest position
            p.drawRow += (p.row - p.drawRow) * 0.25;
            p.drawCol += (p.col - p.drawCol) * 0.25;
            const x = p.drawCol * ts - game.getMapXOffs();
            const y = p.drawRow * ts - game.getMapYOffs();
            if (x < -ts || y < -ts || x > game.getWidth() || y > game.getHeight()) {
                continue;
            }
            const moving = Math.abs(p.row - p.drawRow) + Math.abs(p.col - p.drawCol) > 0.05;
            sheet.drawSprite(ctx, x, y, p.profile.look % 8, COLUMN[p.dir] + (moving ? Hero.stepInc : 0));
            ctx.save();
            ctx.font = `${Math.round(6 * game.scale)}px monospace`;
            ctx.textAlign = 'center';
            const label = p.emote && p.emote.until > Date.now() ? `*${p.emote.text}*` : p.profile.name;
            const w = ctx.measureText(label).width + 4 * game.scale;
            ctx.fillStyle = 'rgba(0,0,0,0.7)';
            ctx.fillRect(x + ts / 2 - w / 2, y - 8 * game.scale, w, 7 * game.scale);
            ctx.fillStyle = p.partied ? '#9fe8ff' : '#ffe27a';
            ctx.fillText(label, x + ts / 2, y - 2.5 * game.scale);
            const barWidth = ts * 0.9, barHeight = Math.max(2, game.scale * 1.5);
            ctx.fillStyle = '#310f12';
            ctx.fillRect(x + ts * 0.05, y + ts * 0.9, barWidth, barHeight);
            ctx.fillStyle = '#64c96b';
            ctx.fillRect(x + ts * 0.05, y + ts * 0.9, barWidth * Math.max(0, Math.min(1, p.hp / Math.max(1, p.maxHp))), barHeight);
            ctx.restore();
        }
    }

    // ------------------------------------------------------------------------------ connecting

    host() {
        if (this.peers.size >= MAX_PEERS) {
            openPanel({ title: 'ROOM FULL', lines: [ `Up to ${MAX_PEERS} other players can join thee.` ] });
            return;
        }
        if (typeof RTCPeerConnection === 'undefined') {
            openPanel({ title: 'NOT SUPPORTED', lines: [ 'This browser cannot make direct connections. Try a LOCAL ROOM.' ] });
            return;
        }
        const link = new RtcLink();
        openPanel({ title: 'INVITE A PLAYER', lines: [ 'Making thy invite code...' ] });
        link.createInvite().then((code) => {
            openPanel({
                title: 'INVITE A PLAYER (1/2)',
                lines: [ '1. Send this INVITE code to thy friend (chat, text, email).', '2. They choose JOIN WITH A CODE and send thee back a REPLY code.' ],
                code,
                input: {
                    label: '3. Paste their REPLY code here:', multiline: true, submit: 'CONNECT',
                    onSubmit: (reply) => {
                        this.addLink(link);
                        link.completeInvite(reply).then(() => {
                            openPanel({ title: 'CONNECTING', lines: [ 'Linking up... a message appears when thy friend arrives.' ] });
                            setTimeout(closePanel, 2500);
                        }).catch((e: unknown) => {
                            openPanel({ title: 'COULD NOT CONNECT', lines: [ e instanceof Error ? e.message : 'That reply code did not work.' ] });
                        });
                    },
                },
            });
        }).catch(() => {
            openPanel({ title: 'COULD NOT CONNECT', lines: [ 'The invite could not be made.' ] });
        });
    }

    join() {
        if (typeof RTCPeerConnection === 'undefined') {
            openPanel({ title: 'NOT SUPPORTED', lines: [ 'This browser cannot make direct connections. Try a LOCAL ROOM.' ] });
            return;
        }
        openPanel({
            title: 'JOIN WITH A CODE (1/2)',
            lines: [ 'Paste the INVITE code thy friend sent thee.' ],
            input: {
                label: 'INVITE code:', multiline: true, submit: 'MAKE REPLY',
                onSubmit: (invite) => {
                    const link = new RtcLink();
                    this.addLink(link);
                    openPanel({ title: 'JOINING', lines: [ 'Making thy reply code...' ] });
                    link.acceptInvite(invite).then((reply) => {
                        openPanel({
                            title: 'JOIN WITH A CODE (2/2)',
                            lines: [ 'Send this REPLY code back to thy friend.', 'When they paste it, thou wilt join them.' ],
                            code: reply,
                        });
                    }).catch((e: unknown) => {
                        link.close();
                        openPanel({ title: 'COULD NOT JOIN', lines: [ e instanceof Error ? e.message : 'That invite code did not work.' ] });
                    });
                },
            },
        });
    }

    local(room: string) {
        const clean = room.toUpperCase().replace(/[^A-Z0-9]/g, '').substring(0, 12) || 'AELMOOR';
        if (typeof BroadcastChannel === 'undefined') {
            openPanel({ title: 'NOT SUPPORTED', lines: [ 'This browser has no local rooms.' ] });
            return;
        }
        this.addLink(new LocalRoom(clean, this.id));
        this.log(`Opened local room ${clean}. Other tabs that open it will appear.`);
        this.game.setStatusMessage(`Local room ${clean} open.`);
    }

    joinRealm(room: string) {
        const realm = this.game.ui.realm;
        if (!realm.signedIn || !realm.token) {
            openPanel({ title: 'SIGN IN FIRST', lines: [ 'Sign in under ONLINE before joining a realm room.' ] });
            return;
        }
        if (this.links.size >= MAX_PEERS) {
            openPanel({ title: 'ROOM FULL', lines: [ `Up to ${MAX_PEERS} other players can join thee.` ] });
            return;
        }
        const clean = room.trim();
        if (!/^[A-Za-z0-9_-]{1,32}$/.test(clean)) {
            openPanel({ title: 'INVALID ROOM', lines: [ 'Use 1-32 letters, numbers, _ or -.' ] });
            return;
        }
        const link = new RealmRoomLink(realm.websocketUrl, realm.token, clean);
        this.addLink(link);
        openPanel({ title: 'CONNECTING', lines: [ `Joining realm room ${clean}...` ] });
    }

    /**
     * Enters a live world. Reconnects with a fresh one-use ticket after a dropped connection;
     * the previous ticket is never reused. Retries are bounded and back off to avoid hammering
     * an unavailable realm or world host.
     */
    joinWorld(worldId?: string) {
        const realm = this.game.ui.realm;
        if (!realm.signedIn) {
            openPanel({ title: 'SIGN IN FIRST', lines: [ 'Sign in under ONLINE before entering a world.' ] });
            return;
        }
        if ([ ...this.links ].some((l) => l.kind === 'world') || this.worldJoinPending || this.worldReconnectTimer) {
            openPanel({ title: 'ALREADY CONNECTED', lines: [ 'A world connection is already active or reconnecting.' ] });
            return;
        }
        this.worldTarget = worldId;
        this.worldReconnectAttempts = 0;
        this.worldJoinGeneration++;
        openPanel({ title: 'CONNECTING', lines: [ 'Asking the realm for a place in a world...' ] });
        void this.requestWorldConnection(this.worldJoinGeneration, false);
    }

    private async requestWorldConnection(generation: number, reconnect: boolean): Promise<void> {
        if (generation !== this.worldJoinGeneration || this.worldJoinPending) return;
        const realm = this.game.ui.realm;
        if (!realm.signedIn) {
            this.stopWorldReconnect();
            openPanel({ title: 'SIGN IN FIRST', lines: [ 'Sign in again before reconnecting to the world.' ] });
            return;
        }
        this.worldJoinPending = true;
        try {
            let result = await realm.joinWorld(undefined, this.worldTarget);
            if (generation !== this.worldJoinGeneration) return;
            // If the selected world went offline or filled up, ask matchmaking for another live world.
            if (!result.ok && reconnect && this.worldTarget && shouldFailoverWorld(result.status)) {
                result = await realm.joinWorld();
                if (generation !== this.worldJoinGeneration) return;
            }
            if (!result.ok) {
                if (reconnect && (result.status === undefined || result.status >= 500)) {
                    this.scheduleWorldReconnect();
                } else {
                    this.stopWorldReconnect();
                    openPanel({ title: 'NO WORLD', lines: [ result.status === 501 ? 'This realm has no world servers yet. Try a realm room instead.' : result.error ] });
                }
                return;
            }
            this.worldTarget = result.value.world.id;
            this.addLink(new WorldLink(result.value.endpoint, result.value.ticket, result.value.world.id), result.value.world.name);
        } catch (error) {
            if (generation === this.worldJoinGeneration) {
                if (reconnect) this.scheduleWorldReconnect();
                else {
                    this.stopWorldReconnect();
                    openPanel({ title: 'WORLD CONNECTION FAILED', lines: [ error instanceof Error ? error.message : 'Could not create the world connection.' ] });
                }
            }
        } finally {
            if (generation === this.worldJoinGeneration) this.worldJoinPending = false;
        }
    }

    private scheduleWorldReconnect(): void {
        if (!this.worldTarget || this.worldReconnectTimer) return;
        const delay = worldReconnectDelay(this.worldReconnectAttempts);
        if (delay === undefined) {
            this.stopWorldReconnect();
            openPanel({ title: 'WORLD OFFLINE', lines: [ 'Could not reconnect after several attempts. Check the server and try JOIN A WORLD again.' ] });
            return;
        }
        this.worldReconnectAttempts++;
        this.game.setStatusMessage('World connection lost; reconnecting...');
        this.worldReconnectTimer = setTimeout(() => {
            this.worldReconnectTimer = undefined;
            void this.requestWorldConnection(this.worldJoinGeneration, true);
        }, delay);
    }

    private stopWorldReconnect(): void {
        if (this.worldReconnectTimer) clearTimeout(this.worldReconnectTimer);
        if (this.worldStableTimer) clearTimeout(this.worldStableTimer);
        this.worldReconnectTimer = undefined;
        this.worldStableTimer = undefined;
        this.worldTarget = undefined;
        this.worldJoinPending = false;
        this.worldReconnectAttempts = 0;
        this.worldJoinGeneration++;
    }

    disconnect() {
        this.stopWorldReconnect();
        this.send({ t: 'bye' });
        for (const link of [ ...this.links ]) {
            link.close();
        }
        for (const id of [ ...this.peers.keys() ]) {
            this.dropPeer(id, 'Disconnected.');
        }
    }

    // ------------------------------------------------------------------------------ menus

    root(): MenuNodeFactory {
        return () => ({
            title: `MULTIPLAYER (${this.peers.size}/${MAX_PEERS})`,
            items: [
                item('INVITE A PLAYER', () => {
                    this.host();
                    return 'close';
                }),
                item('JOIN WITH A CODE', () => {
                    this.join();
                    return 'close';
                }),
                item('JOIN A WORLD', () => {
                    this.joinWorld();
                    return 'close';
                }),
                item('WORLD SHOP', () => this.worldShopMenu()),
                item('NEARBY NPCS', () => this.worldNpcMenu()),
                item('WORLD ENCOUNTERS', () => this.worldEncounterMenu()),
                item('WORLD INVENTORY', () => this.worldInventoryMenu()),
                ...(this.pendingTradeInvites.size ? [ item(`TRADE REQUESTS (${this.pendingTradeInvites.size})`, () => this.tradeRequestsMenu()) ] : []),
                ...(this.activeTrades.size ? [ item(`TRADE SESSIONS (${this.activeTrades.size})`, () => this.tradeSessionsMenu()) ] : []),
                item('JOIN REALM ROOM', () => {
                    if (!this.game.ui.realm.signedIn) {
                        this.joinRealm('');
                    } else {
                        openPanel({
                            title: 'JOIN REALM ROOM',
                            lines: [ 'Connect to this room through the signed-in realm server.' ],
                            input: { label: 'Room (1-32 letters, numbers, _ or -):', submit: 'JOIN', onSubmit: (room) => {
                                this.joinRealm(room);
                            } },
                        });
                    }
                    return 'close';
                }),
                item('LOCAL ROOM (TABS)', () => {
                    openPanel({ title: 'LOCAL ROOM', lines: [ 'Every tab of this browser that opens the same room name joins together.' ],
                        input: { label: 'Room name:', submit: 'OPEN', onSubmit: (room) => {
                            this.local(room);
                        } } });
                    return 'close';
                }),
                item(`PLAYERS (${this.peers.size})`, () => this.playersMenu()),
                item('SAY...', () => {
                    this.openChat();
                    return 'close';
                }),
                item('EMOTE', () => () => ({
                    title: 'EMOTE',
                    items: EMOTES.map((e) => item(e, () => {
                        this.emote(e);
                        return 'close';
                    })),
                })),
                item('CHAT LOG', () => info('CHAT LOG', ...this.chatLog.length ? this.chatLog.slice(0, 10) : [ 'Nothing yet.' ])),
                item('DISCONNECT', () => {
                    this.disconnect();
                    return info(undefined, 'Thou art playing alone again.');
                }, 'blue'),
                item('ABOUT', () => info('MULTIPLAYER', 'Connect straight to friends, no server: swap an INVITE code and a REPLY code.',
                    'See each other on the map, chat and emote, party up (their hero fights beside thee with their real stats), send gold and duel for arena rating.',
                    'Each player still plays in their own world and save; only these messages travel between you.')),
            ],
        });
    }

    private playersMenu(): MenuNodeFactory {
        return () => ({
            title: 'PLAYERS',
            items: this.peers.size ? this.peerList().map((p) => item(`${p.partied ? '*' : ' '}${p.profile.name} LV${p.profile.level}${p.invitedUs || p.duelFrom ? ' !' : ''}`.substring(0, 26),
                () => this.peerMenu(p))) : [ item('NOBODY YET', () => info(undefined, 'INVITE A PLAYER or JOIN WITH A CODE.')) ],
        });
    }

    private peerMenu(p: Peer): MenuNodeFactory {
        return () => ({
            title: p.profile.name,
            items: [
                ...[ ...this.links ].some(link => link.kind === 'world') ? [
                    item(this.worldPvpEnabled ? 'DISABLE WORLD PVP' : 'ENABLE WORLD PVP', () => {
                        this.sendWorldAction({ t: 'worldAction', op: 'pvp-toggle', enabled: !this.worldPvpEnabled });
                        return info('WORLD PVP', this.worldPvpEnabled ? 'Disabling your PvP participation.' : 'Enabling PvP. The other player must also opt in before attacks can land.');
                    }),
                    ...(this.worldPvpEnabled && p.map === this.game.getMap().name ? [ item(`ATTACK ${p.profile.name.toUpperCase()}`, () => {
                        this.sendWorldAction({ t: 'worldAction', op: 'pvp-attack', target: p.profile.id });
                        return info('PVP ATTACK', 'The world server checks mutual opt-in, map, distance, cooldown and both players’ combat stats.');
                    }, 'red') ] : []),
                ] : [],
                item('PROFILE', () => info(p.profile.name, `Level ${p.profile.level} ${getJob(p.profile.job).name} (${p.profile.role.toUpperCase()})`,
                    `Item level ${p.profile.itemLevel}, power ${p.profile.power}.`, p.map ? `Now in: ${p.map === this.game.getMap().name ? 'here' : p.map}.` : '')),
                p.invitedUs ? item('ACCEPT PARTY INVITE', () => {
                    p.invitedUs = false;
                    this.send({ t: 'party', op: 'accept' }, p);
                    this.joinParty(p);
                    return info(undefined, `Thou joinest ${p.profile.name}'s party.`);
                }, 'blue') : p.partied ? item('LEAVE PARTY', () => {
                    p.partied = false;
                    this.removeFromParty(p.profile.id);
                    this.send({ t: 'party', op: 'leave' }, p);
                    return info(undefined, 'Thou leavest the party.');
                }) : item('INVITE TO PARTY', () => {
                    p.invitedThem = true;
                    this.send({ t: 'party', op: 'invite' }, p);
                    return info(undefined, `Invite sent to ${p.profile.name}.`);
                }),
                ...p.duelFrom ? [ item('ACCEPT DUEL', () => {
                    p.duelFrom = false;
                    this.send({ t: 'duel', op: 'accept' }, p);
                    this.startDuel(p);
                    return 'close';
                }, 'blue'), item('DECLINE DUEL', () => {
                    p.duelFrom = false;
                    this.send({ t: 'duel', op: 'decline' }, p);
                    return info(undefined, 'Duel declined.');
                }) ] : [ item('CHALLENGE TO DUEL', () => {
                    p.duelSent = true;
                    this.send({ t: 'duel', op: 'challenge' }, p);
                    return info(undefined, `Challenge sent. When ${p.profile.name} accepts, the duel begins.`);
                }) ],
                ...[ ...this.links ].some(link => link.kind === 'world') ? [ item('REQUEST TRADE', () => {
                    this.sendWorldAction({ t: 'worldAction', op: 'trade-open', target: p.profile.id });
                    return info(undefined, `Trade request sent to ${p.profile.name}.`);
                }) ] : [],
                ...typeof this.game.social === 'object' ? this.game.social.peerItems(p.profile) : [],
                ...[ 50, 200, 1000 ].map((g) => item(`SEND ${g} GOLD`, () => {
                    if (this.game.party.gold < g) {
                        return info(undefined, `Thou hast only ${this.game.party.gold} gold.`);
                    }
                    this.game.party.gold -= g;
                    this.send({ t: 'gift', gold: g }, p);
                    playSfx(this.game, 'coin');
                    return info(undefined, `Sent ${g} gold to ${p.profile.name}.`);
                })),
            ],
        });
    }

    openChat() {
        if (!this.connected) {
            openPanel({ title: 'SAY', lines: [ 'Nobody is connected yet.' ] });
            return;
        }
        openPanel({
            title: 'SAY', lines: [ 'Everyone connected will see it.' ],
            input: { label: 'Message:', submit: 'SEND', onSubmit: (text) => {
                const error = this.say(text);
                if (error) {
                    this.log(error);
                }
            } },
        });
    }

    /**
     * Says something on a channel: say, trade and LFG reach everyone connected, party only the
     * party, guild only peers with the same guild. Returns why it could not be sent, or undefined.
     */
    say(text: string, ch: Channel = 'say'): string | undefined {
        const clean = text.replace(/[^\x20-\x7e]/g, '').trim().substring(0, 80);
        if (!clean) {
            return undefined;
        }
        let to: Peer[] | undefined;
        if (ch === 'party') {
            to = this.peerList().filter((p) => p.partied);
            if (!to.length) {
                return 'Thou art not in a party.';
            }
        } else if (ch === 'guild') {
            const tag = this.guildTag();
            if (!tag) {
                return 'Thou art not in a guild.';
            }
            to = this.peerList().filter((p) => p.profile.guild === tag);
        }
        if (!this.outgoing.allow('me')) {
            return `Slow down: wait ${this.outgoing.wait('me')}s.`;
        }
        if (to) {
            to.forEach((p) => {
                this.send({ t: 'chat', text: clean, ch }, p);
            });
        } else {
            this.send({ t: 'chat', text: clean, ch });
        }
        this.log({ channel: ch, from: this.game.hero.name.toUpperCase(), text: clean });
        this.game.setStatusMessage(`YOU: ${clean}`.substring(0, 33));
        if (ch === 'guild' && !to?.length) {
            this.log('No guildmates are online to hear thee.');
        }
        return undefined;
    }

    emote(e: Emote) {
        this.send({ t: 'emote', emote: e });
        this.log(`Thou ${e.toLowerCase()}.`);
        this.game.setStatusMessage(`* ${e} *`);
    }
}
