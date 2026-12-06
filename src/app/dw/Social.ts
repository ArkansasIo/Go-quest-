/**
 * Part 3 of the backlog in the game: chat channels and whispers, the trade window, co-op
 * battles, war mode, the group finder board, the auction house, guild sieges, profession
 * specializations and crafting orders, pet expeditions, mercenaries, account-wide progress,
 * pet battles and follower missions. See aelmoor/social.ts and Multiplayer.ts.
 */
import {
    ACTIVITIES, Invitation, QueueEntry, READY_SECONDS, ReadyCheck, getActivity, groupLeader, ineligibleReason, matchGroup, missing, openInvitations,
    readyStatus, roleCounts, startReadyCheck, waitEstimate,
} from './systems/groupFinder';
import type { DwGame } from './DwGame';
import type { BattleOptions } from './BattleState';
import { MenuInfo, MenuItem, MenuNodeFactory, MenuResult } from './ExtMenu';
import { playSfx } from './AudioDirector';
import { defaultRng, hashString } from './systems/rng';
import { StatMods, SUBSTATS, addMods } from './systems/stats';
import { getJob } from './systems/jobs';
import { PROFESSIONS } from './systems/professions';
import { gearTable, GearSlot } from './aelmoor/gearSystem';
import { materialName, materialSlotForLevel } from './aelmoor/crafting';
import { bossBaseStats } from './aelmoor/worldBosses';
import { paragonGrowth } from './systems/progression';
import { companionMember } from './aelmoor/groups';
import { PETS, feedPetXp, getPet } from './aelmoor/pets';
import { closePanel, openPanel } from './multiplayer/overlay';
import { GUEST, getSession } from './aelmoor/accounts';
import { Message, PeerProfile, WireItem } from './multiplayer/protocol';
import {
    AttackVerdict, InspectPiece, InspectPrivacy, PRIVACY_LABEL, PvpZone, ZONE_HINT, ZONE_LABEL, canAttack, canInspect, nextPrivacy, pvpZoneFor,
    stricterZone,
} from './systems/pvpRules';
import { isSettlementMap } from './Workshop';
import {
    ACCOUNT_KEY, AH_CUT, AccountData, ActiveExpedition, AuctionListing, BattlePet, CASTLES, CHAT_CHANNELS, CraftOrder, EXPEDITIONS, FOLLOWER_COST,
    Follower, MAX_FOLLOWERS, MAX_OWN_LISTINGS, MAX_TRADE_ITEMS, MERCS, PET_MOVES, PetMove, RAPPORT_BONUS, RAPPORT_LEVELS, SIEGE_ART, SIEGE_PHASES,
    TRAINERS, TradeOffer, WAR_MODE_MODS, accountMods, battlePet, dailyMissions, dailyOrders, emptyOffer, expeditionReward, fairPrice, getSpec,
    guildSiegeScore, mergeAccount, missionChance, npcListings, parseAccount, petRound, rapportLevel, recruitFollower, sellChance, siegeWon,
    specPoints, specsFor, trainerMove, trainerTeam,
} from './aelmoor/social';

const info = (title: string | undefined, ...lines: string[]): MenuInfo => ({ title, lines });
const item = (label: string, run: () => MenuResult, color?: string): MenuItem => ({ label, run, color });
const pad = (text: string, width: number): string => text.length >= width ? text.substring(0, width) : text + ' '.repeat(width - text.length);
const modsLine = (m: StatMods) => Object.entries(m).map(([ k, v ]) => `${SUBSTATS[k as keyof typeof SUBSTATS].name} +${v}`).join(', ');
const DAY_MS = 86_400_000;
const WEEK_MS = 7 * DAY_MS;

export interface SocialState {
    warMode: boolean;
    /** Who may see this character's worn gear (default everyone). */
    inspectPrivacy?: InspectPrivacy;
    ah: { own: AuctionListing[]; collect: number; bought: string[] };
    siege: { week: number; castle?: string; phase: number; held?: string; heldWeek: number; lastTax: number };
    renown: number;
    specs: string[];
    orders: { day: number; done: string[] };
    expeditions: ActiveExpedition[];
    mercs: Record<string, number | undefined>;
    petBattle?: { trainer: string; mine: BattlePet[]; foes: BattlePet[]; log: string[] };
    petWins: string[];
    followers: Follower[];
    missions: { day: number; active: { id: string; team: string[]; ends: number }[]; done: string[] };
}

export const createSocialState = (): SocialState => ({
    warMode: false, ah: { own: [], collect: 0, bought: [] }, siege: { week: -1, phase: 0, heldWeek: -1, lastTax: -1 }, renown: 0, specs: [],
    orders: { day: -1, done: [] }, expeditions: [], mercs: {}, petWins: [], followers: [], missions: { day: -1, active: [], done: [] },
});

interface Trade { peer: string; name: string; mine: TradeOffer; theirs: TradeOffer }
interface PeerListing extends AuctionListing { peer: string }

export class Social {

    /** Live, per-session state for the player-to-player parts. */
    private trade?: Trade;
    private readonly warPeers = new Set<string>();
    private readonly lfg = new Map<string, QueueEntry>();
    private readonly peerListings = new Map<string, PeerListing>();
    private readonly pendingBuys = new Map<string, number>();
    private coopInvite?: { peer: string; name: string; enemy: string };
    private readonly coopPeers = new Set<string>();
    private coopIncoming = 0;

    constructor(private readonly game: DwGame, private readonly now: () => number = () => Date.now()) {}

    private hasStory(): boolean {
        return !!(this.game.story as Partial<typeof this.game.story> | undefined)?.flags;
    }

    get state(): SocialState {
        const story = this.game.story;
        story.social ??= createSocialState();
        return story.social;
    }

    private get mp() {
        return this.game.multiplayer;
    }

    private day() {
        return Math.floor(this.now() / DAY_MS);
    }

    private week() {
        return Math.floor((this.now() + 2 * DAY_MS) / WEEK_MS);
    }

    private pay(n: number): boolean {
        if (this.game.party.gold < n) {
            return false;
        }
        this.game.party.gold -= n;
        return true;
    }

    private gold(n: number): string {
        this.game.ext.addGold(this.game.party, n);
        return `${n} gold`;
    }

    private gearName(slot: string, key: string): string {
        try {
            return gearTable(this.game.getEquipment(), slot as GearSlot)[key]?.displayName ?? key;
        } catch {
            return key;
        }
    }

    mods(): StatMods {
        if (!this.hasStory()) {
            return {};
        }
        const s = this.state;
        const castle = s.siege.held && s.siege.heldWeek >= this.week() - 1 ? CASTLES.find((c) => c.id === s.siege.held)?.mods ?? {} : {};
        const mercs = MERCS.filter((m) => this.mercInParty(m.id)).map((m) => RAPPORT_BONUS[rapportLevel(s.mercs[m.id] ?? 0)]);
        const specs = s.specs.map((id) => getSpec(id)?.mods ?? {});
        return addMods(s.warMode ? WAR_MODE_MODS : {}, castle, accountMods(this.account()), ...mercs, ...specs);
    }

    // ------------------------------------------------------------------------------ multiplayer messages

    receive(from: PeerProfile, msg: Message) {
        const name = from.name;
        switch (msg.t) {
            case 'trade':
                this.receiveTrade(from, msg.op, msg.gold ?? 0, msg.items ?? []);
                break;
            case 'coop':
                if (msg.op === 'start' && msg.enemy) {
                    this.coopInvite = { peer: from.id, name, enemy: msg.enemy };
                    this.mp.logLine(`${name} is fighting a ${msg.enemy}! (SOCIAL > JOIN CO-OP BATTLE)`);
                    this.game.setStatusMessage(`${name} needs help! Join?`.substring(0, 33));
                } else if (msg.op === 'join') {
                    this.coopPeers.add(from.id);
                    this.mp.logLine(`${name} joins thy battle!`);
                } else if (msg.op === 'dmg' && msg.amount && this.coopPeers.has(from.id)) {
                    this.coopIncoming += msg.amount;
                } else if (msg.op === 'end') {
                    this.coopPeers.delete(from.id);
                }
                break;
            case 'war':
                if (msg.on) {
                    this.warPeers.add(from.id);
                } else {
                    this.warPeers.delete(from.id);
                }
                this.mp.logLine(`${name} ${msg.on ? 'enters' : 'leaves'} WAR MODE.`);
                break;
            case 'lfg':
                if (msg.op === 'list') {
                    const act = getActivity(msg.activity ?? '');
                    this.lfg.set(from.id, { id: from.id, name, role: msg.role ?? from.role, level: from.level, itemLevel: from.itemLevel,
                        activity: act?.id ?? msg.activity ?? 'any', since: msg.since ?? Date.now() });
                    this.mp.logLine(`[LFG] ${name} (${(msg.role ?? from.role).toUpperCase()}) looks for: ${act?.name ?? msg.activity ?? 'anything'}.`);
                    this.tryMatch();
                } else {
                    this.lfg.delete(from.id);
                }
                break;
            case 'ready':
                this.receiveReady(from, msg);
                break;
            case 'auction':
                this.receiveAuction(from, msg.op, msg.id, msg.item, msg.price);
                break;
            default:
                break;
        }
    }

    /** Items on the multiplayer PLAYERS > name menu. */
    peerItems(p: PeerProfile): MenuItem[] {
        return [
            item('WHISPER', () => {
                openPanel({ title: `WHISPER ${p.name}`, lines: [ 'Only they will see it.' ], input: { label: 'Message:', submit: 'SEND', onSubmit: (text) => {
                    const clean = text.replace(/[^\x20-\x7e]/g, '').trim().substring(0, 80);
                    if (clean) {
                        this.mp.sendTo(p.id, { t: 'whisper', text: clean });
                        this.mp.logLine(`[W] to ${p.name}: ${clean}`);
                    }
                    closePanel();
                } } });
                return 'close';
            }),
            item('TRADE', () => {
                this.trade = { peer: p.id, name: p.name, mine: emptyOffer(), theirs: emptyOffer() };
                this.mp.sendTo(p.id, { t: 'trade', op: 'open' });
                return this.tradeMenu();
            }),
            item('INSPECT', () => {
                this.mp.inspectPeer(p.id);
                return info(undefined, `Asking to see ${p.name}'s gear...`);
            }),
            ...this.attackVerdict(p).ok ? [ item('ATTACK (WAR MODE)', () => {
                const verdict = this.attackVerdict(p);
                if (!verdict.ok) {
                    return info(undefined, verdict.reason ?? 'Thou canst not attack them.');
                }
                this.mp.attackPeer(p.id);
                return 'close';
            }, 'red') ] : [],
        ];
    }

    // ------------------------------------------------------------------------------ PvP rules

    /** The PvP zone of a map: sanctuary in settlements, hostile on a PvP realm, else contested. */
    zoneOf(mapName: string): PvpZone {
        const pvpRealm = typeof this.game.realms === 'object' && this.game.realms.warModeLocked();
        return pvpZoneFor({ settlement: isSettlementMap(mapName), pvpRealm });
    }

    /** The PvP zone the hero is in. */
    currentZone(): PvpZone {
        try {
            return this.zoneOf(this.game.getMap().name);
        } catch {
            return 'sanctuary';
        }
    }

    private verdictWith(p: PeerProfile, attackerFlagged: boolean, defenderFlagged: boolean, attackerLevel: number, defenderLevel: number): AttackVerdict {
        const peer = this.mp.peerInfo(p.id);
        let here: string | undefined;
        try {
            here = this.game.getMap().name;
        } catch {
            here = undefined;
        }
        const sameMap = !!peer?.map && peer.map === here;
        const zone = sameMap && here ? stricterZone(this.zoneOf(here), this.zoneOf(peer.map ?? here)) : 'sanctuary';
        return canAttack({ attackerFlagged, defenderFlagged, attackerLevel, defenderLevel, zone, sameMap, partied: !!peer?.partied });
    }

    /** Whether we may attack a peer now. */
    attackVerdict(p: PeerProfile): AttackVerdict {
        return this.verdictWith(p, this.state.warMode, this.warPeers.has(p.id), this.game.hero.level, p.level);
    }

    /** A peer attacks us: checked with our own war mode, zone and party, never theirs. */
    checkIncomingAttack(from: PeerProfile): AttackVerdict {
        return this.verdictWith(from, this.warPeers.has(from.id), this.state.warMode, from.level, this.game.hero.level);
    }

    private lastZone?: PvpZone;

    /** Called on every map change: says when the hero crosses into a different PvP zone. */
    onMapEntered() {
        const zone = this.currentZone();
        if (this.lastZone !== undefined && zone !== this.lastZone && (this.state.warMode || zone === 'hostile' || this.lastZone === 'hostile')) {
            this.game.setStatusMessage(`${ZONE_LABEL[zone]}: ${ZONE_HINT[zone]}`.substring(0, 60));
        }
        this.lastZone = zone;
    }

    // ------------------------------------------------------------------------------ inspect

    get inspectPrivacy(): InspectPrivacy {
        return this.state.inspectPrivacy ?? 'everyone';
    }

    /** Our worn gear as an inspect window shows it. */
    wornPieces(): InspectPiece[] {
        const g = this.game;
        return g.equippedGear().map((owned) => {
            let name = owned.key;
            try {
                name = gearTable(g.getEquipment(), owned.slot)[owned.key]?.displayName ?? owned.key;
            } catch {
                // equipment tables not loaded
            }
            return { slot: owned.slot, name: name.toUpperCase().substring(0, 32), rarity: g.rarityOf(owned) };
        });
    }

    /** The answer to a peer asking to inspect us, respecting our privacy setting. */
    inspectReply(partied: boolean): Message {
        return canInspect(this.inspectPrivacy, partied) ?
            { t: 'inspect', op: 'reply', hidden: false, pieces: this.wornPieces() } :
            { t: 'inspect', op: 'reply', hidden: true, pieces: [] };
    }

    /** Opens the inspect window for a peer's answer. */
    showInspect(from: PeerProfile, hidden: boolean, pieces: InspectPiece[]) {
        const head = `${from.name}  LV ${from.level} ${getJob(from.job).name}  ILVL ${from.itemLevel}`;
        const lines = hidden ? [ head, 'They keep their gear private.' ] :
            [ head, ...pieces.length ? pieces.map((pc) => `${pc.slot.toUpperCase().padEnd(10)} ${pc.name} (R${pc.rarity})`) : [ 'Nothing worn.' ] ];
        openPanel({ title: `INSPECT ${from.name}`, lines });
    }

    // ------------------------------------------------------------------------------ trade window

    private sendOffer() {
        const t = this.trade;
        if (t) {
            this.mp.sendTo(t.peer, { t: 'trade', op: 'offer', gold: t.mine.gold, items: t.mine.items });
        }
    }

    private receiveTrade(from: PeerProfile, op: string, gold: number, items: WireItem[]) {
        if (op === 'open') {
            this.trade = { peer: from.id, name: from.name, mine: emptyOffer(), theirs: emptyOffer() };
            this.mp.logLine(`${from.name} opens a trade with thee (SOCIAL > TRADE WINDOW).`);
            this.game.setStatusMessage(`${from.name} wants to trade.`.substring(0, 33));
            return;
        }
        const t = this.trade;
        if (t?.peer !== from.id) {
            return;
        }
        if (op === 'offer') {
            t.theirs = { gold, items: items.slice(0, MAX_TRADE_ITEMS), locked: false };
            t.mine.locked = false;
        } else if (op === 'lock') {
            t.theirs.locked = true;
            this.tryCompleteTrade();
        } else if (op === 'cancel') {
            this.trade = undefined;
            this.mp.logLine(`${from.name} cancelled the trade.`);
        }
    }

    private tryCompleteTrade(): string | undefined {
        const t = this.trade;
        if (!t?.mine.locked || !t.theirs.locked) {
            return undefined;
        }
        // own side must still be there
        const armory = this.game.armory;
        const idx = t.mine.items.map((it) => armory.findIndex((g) => g.slot === it.slot && g.key === it.key && (g.rarity ?? 2) === it.rarity));
        if (idx.some((i) => i < 0) || this.game.party.gold < t.mine.gold) {
            this.mp.sendTo(t.peer, { t: 'trade', op: 'cancel' });
            this.trade = undefined;
            return 'Thy side of the trade is no longer there; trade cancelled.';
        }
        [ ...idx ].sort((a, b) => b - a).forEach((i) => armory.splice(i, 1));
        this.game.party.gold -= t.mine.gold;
        const got = t.theirs.items.map((it) => this.game.grantGear(it.key, it.rarity)).filter((x): x is string => !!x);
        if (t.theirs.gold) {
            this.game.ext.addGold(this.game.party, t.theirs.gold);
        }
        this.mp.sendTo(t.peer, { t: 'trade', op: 'done' });
        this.trade = undefined;
        playSfx(this.game, 'coin');
        const line = `Trade with ${t.name} done: got ${[ ...got, ...t.theirs.gold ? [ `${t.theirs.gold} gold` ] : [] ].join(', ') || 'nothing'}.`;
        this.mp.logLine(line);
        return line;
    }

    tradeMenu(): MenuNodeFactory {
        return () => {
            const t = this.trade;
            if (!t) {
                return { title: 'TRADE', items: [ item('NO TRADE OPEN', () => info(undefined, 'Open a trade from MULTIPLAYER > PLAYERS.')) ] };
            }
            const line = (o: TradeOffer) => [ `${o.gold} gold`, ...o.items.map((i) => this.gearName(i.slot, i.key)) ].join(', ');
            const change = () => {
                t.mine.locked = false;
                t.theirs.locked = false;
                this.sendOffer();
            };
            return {
                title: `TRADE: ${t.name}`,
                items: [
                    item(`THEY GIVE${t.theirs.locked ? ' (LOCKED)' : ''}`, () => info(t.name, line(t.theirs))),
                    item(`YOU GIVE${t.mine.locked ? ' (LOCKED)' : ''}`, () => info('YOU', line(t.mine))),
                    item('ADD ITEM', () => () => ({
                        title: 'ADD FROM ARMORY',
                        items: this.game.armory.filter((g) => !t.mine.items.some((i) => i.key === g.key && i.slot === g.slot)).slice(0, 20)
                            .map((g) => item(this.gearName(g.slot, g.key).substring(0, 26), () => {
                                if (t.mine.items.length >= MAX_TRADE_ITEMS) {
                                    return info(undefined, `At most ${MAX_TRADE_ITEMS} items.`);
                                }
                                t.mine.items.push({ slot: g.slot, key: g.key, rarity: g.rarity ?? 2 });
                                change();
                                return info(undefined, 'Added.');
                            })),
                    })),
                    ...[ 100, 1000, 10000 ].map((g) => item(`ADD ${g} GOLD`, () => {
                        if (this.game.party.gold < t.mine.gold + g) {
                            return info(undefined, 'Not enough gold.');
                        }
                        t.mine.gold += g;
                        change();
                        return undefined;
                    })),
                    item('CLEAR MY OFFER', () => {
                        t.mine = emptyOffer();
                        change();
                        return undefined;
                    }),
                    item('LOCK & ACCEPT', () => {
                        t.mine.locked = true;
                        this.mp.sendTo(t.peer, { t: 'trade', op: 'lock' });
                        return info(undefined, this.tryCompleteTrade() ?? 'Locked. The trade completes when both sides lock.');
                    }, 'yellow'),
                    item('CANCEL TRADE', () => {
                        this.mp.sendTo(t.peer, { t: 'trade', op: 'cancel' });
                        this.trade = undefined;
                        return info(undefined, 'Trade cancelled.');
                    }, 'red'),
                ],
            };
        };
    }

    // ------------------------------------------------------------------------------ co-op battles

    /** A battle begins: partied friends are told and may join it. */
    onBattleStart(enemy: string, o: BattleOptions) {
        if (!this.mp.connected || o.arena || o.coop) {
            return;
        }
        this.coopPeers.clear();
        this.coopIncoming = 0;
        for (const p of this.mp.peerList().filter((x) => x.partied)) {
            this.mp.sendTo(p.profile.id, { t: 'coop', op: 'start', enemy });
        }
    }

    /** The hero dealt damage: tell everyone in the shared battle. */
    coopDamage(amount: number) {
        for (const id of this.coopPeers) {
            this.mp.sendTo(id, { t: 'coop', op: 'dmg', amount });
        }
    }

    /** Damage friends dealt since last asked. */
    takeCoopDamage(): number {
        const n = this.coopIncoming;
        this.coopIncoming = 0;
        return n;
    }

    onBattleEnd(won: boolean) {
        for (const id of this.coopPeers) {
            this.mp.sendTo(id, { t: 'coop', op: 'end', won });
        }
        this.coopPeers.clear();
    }

    private joinCoop(): MenuResult {
        const inv = this.coopInvite;
        if (!inv) {
            return info(undefined, 'Nobody has asked for help.');
        }
        this.coopInvite = undefined;
        this.coopPeers.clear();
        this.coopPeers.add(inv.peer);
        this.mp.sendTo(inv.peer, { t: 'coop', op: 'join' });
        this.game.startEncounter(inv.enemy, { coop: inv.peer });
        return 'close';
    }

    // ------------------------------------------------------------------------------ battle hooks

    private foe(scale: number, tag: string, bossName?: string): BattleOptions {
        const level = this.game.hero.level;
        return { baseStats: bossBaseStats(Math.min(30, level)), paragon: paragonGrowth(level), scale, endgame: tag, bossName };
    }

    onVictory(o: BattleOptions): { lines: string[]; next?: { enemy: string; options: BattleOptions } } {
        if (!this.hasStory()) {
            return { lines: [] };
        }
        const s = this.state;
        const lines: string[] = [];
        // own auction listings may sell
        const level = Math.min(30, this.game.hero.level);
        for (const l of [ ...s.ah.own ]) {
            if (defaultRng() < sellChance(l.price, l.rarity, level)) {
                s.ah.own = s.ah.own.filter((x) => x.id !== l.id);
                s.ah.collect += Math.round(l.price * (1 - AH_CUT));
                lines.push(`Auction: thy ${this.gearName(l.slot, l.key ?? '')} sold for ${l.price} gold!`);
                this.mp.broadcast({ t: 'auction', op: 'unlist', id: l.id });
            }
        }
        // mercenary rapport
        for (const m of MERCS.filter((x) => this.mercInParty(x.id))) {
            const before = rapportLevel(s.mercs[m.id] ?? 0);
            s.mercs[m.id] = (s.mercs[m.id] ?? 0) + 1;
            if (rapportLevel(s.mercs[m.id] ?? 0) > before) {
                lines.push(`${m.name}'s rapport rises to ${rapportLevel(s.mercs[m.id] ?? 0)}!`);
            }
        }
        this.onBattleEnd(true);
        // guild siege phases
        const [ kind, castleId, phase ] = (o.endgame ?? '').split(':');
        if (kind === 'siege') {
            return { lines, next: this.siegeStep(castleId, parseInt(phase, 10), lines) };
        }
        return { lines };
    }

    // ------------------------------------------------------------------------------ guild siege

    private siegeFight(castle: string, phase: number) {
        const c = CASTLES.find((x) => x.id === castle);
        return { enemy: SIEGE_ART[phase], options: this.foe(0.9 + phase * 0.4, `siege:${castle}:${phase}`, `${c?.rival ?? 'Rival'} ${[ 'Gatebreaker', 'Wallguard', 'Warlord' ][phase]}`) };
    }

    private siegeStep(castle: string, phase: number, lines: string[]) {
        const s = this.state.siege;
        const c = CASTLES.find((x) => x.id === castle);
        if (!c) {
            return undefined;
        }
        s.phase = phase + 1;
        if (phase + 1 < SIEGE_PHASES.length) {
            lines.push(`${SIEGE_PHASES[phase]} taken! On to ${SIEGE_PHASES[phase + 1]}.`);
            return this.siegeFight(castle, phase + 1);
        }
        const guild = this.game.community.guild;
        const score = guildSiegeScore(guild?.members.length ?? 0, guild?.level ?? 1, `${this.week()}:${castle}`);
        if (siegeWon(s.phase, score)) {
            s.held = castle;
            s.heldWeek = this.week();
            lines.push(`${c.name} is thine! Thy guild held the line (${score}/100).`, `Castle boon this week: ${modsLine(c.mods)}; tax ${c.tax} gold a day.`);
        } else {
            lines.push(`Thou tookest the keep, but thy guild broke (${score}/100). The siege is lost.`);
        }
        return undefined;
    }

    // ------------------------------------------------------------------------------ mercenaries

    private mercInParty(id: string): boolean {
        const party = (this.game as Partial<DwGame>).groups?.party ?? [];
        return party.some((m) => m.id === `merc:${id}`);
    }

    // ------------------------------------------------------------------------------ account-wide

    /** Account-wide data is kept per account (guests share the plain key). */
    private accountKey(): string {
        try {
            const account = getSession(localStorage)?.account;
            return account && account !== GUEST ? `${ACCOUNT_KEY}.${account}` : ACCOUNT_KEY;
        } catch {
            return ACCOUNT_KEY;
        }
    }

    account(): AccountData {
        try {
            return parseAccount(localStorage.getItem(this.accountKey()));
        } catch {
            return parseAccount(null);
        }
    }

    /** Records this hero in the account and shares unlocks (called on save). */
    syncAccount(saveId: string) {
        if (!this.hasStory()) {
            return;
        }
        try {
            const pets = Object.keys(this.game.heroSystems.state.pets.owned);
            const acc = mergeAccount(this.account(), saveId, { name: this.game.hero.name, level: this.game.hero.level, job: this.game.ext.save.job },
                this.game.ext.save.extraTitles, pets, this.game.endgame.state.forms);
            localStorage.setItem(this.accountKey(), JSON.stringify(acc));
        } catch {
            // storage may be unavailable
        }
    }

    // ------------------------------------------------------------------------------ menus

    root(): MenuNodeFactory {
        return () => {
            const s = this.state;
            return {
                title: 'SOCIAL & ECONOMY',
                items: [
                    ...this.coopInvite ? [ item(`JOIN ${this.coopInvite.name}'S BATTLE`.substring(0, 28), () => this.joinCoop(), 'yellow') ] : [],
                    item('CHAT CHANNELS', () => this.chatMenu()),
                    item(this.trade ? `TRADE WINDOW: ${this.trade.name}` : 'TRADE WINDOW', () => this.tradeMenu()),
                    item(`GROUP FINDER (${this.lfg.size})`, () => this.lfgMenu()),
                    item(`WAR MODE: ${s.warMode ? 'ON' : 'OFF'}`, () => this.warMenu(), s.warMode ? 'red' : undefined),
                    item(`AUCTION HOUSE${s.ah.collect ? ' !' : ''}`, () => this.ahMenu()),
                    item('GUILD SIEGE', () => this.siegeMenu()),
                    item('PROFESSION SPECS & ORDERS', () => this.professionMenu()),
                    item(`PET EXPEDITIONS (${s.expeditions.length})`, () => this.expeditionMenu()),
                    item('PET BATTLES', () => this.petBattleMenu()),
                    item('MERCENARIES', () => this.mercMenu()),
                    item(`FOLLOWER MISSIONS (${s.followers.length})`, () => this.missionMenu()),
                    item('ACCOUNT', () => this.accountMenu()),
                ],
            };
        };
    }

    chatMenu(): MenuNodeFactory {
        return () => ({
            title: 'CHAT CHANNELS',
            items: [
                ...CHAT_CHANNELS.map((ch) => item(`SAY IN /${ch.toUpperCase()}`, () => {
                    if (!this.mp.connected) {
                        return info(undefined, 'Connect with MULTIPLAYER first.');
                    }
                    openPanel({ title: `/${ch.toUpperCase()}`, lines: [ ch === 'party' ? 'Only thy party sees it.' : 'Everyone connected sees it.' ],
                        input: { label: 'Message:', submit: 'SEND', onSubmit: (text) => {
                            this.mp.say(text, ch);
                            closePanel();
                        } } });
                    return 'close';
                })),
                item('WHISPER: PLAYERS MENU', () => info(undefined, 'Whisper from MULTIPLAYER > PLAYERS > a name.')),
            ],
        });
    }

    // ------------------------------------------------------------------------------ group finder

    /** Our own place in the queue. */
    private queue?: { activity: string; since: number };
    /** A ready check we lead or were asked to answer. */
    private check?: ReadyCheck;
    private checkTimer?: ReturnType<typeof setTimeout>;
    /** Leaders of ready checks we passed: their party invite is accepted automatically. */
    private readonly readyLeaders = new Set<string>();
    /** Party invitations waiting for an answer. */
    private inbox: Invitation[] = [];

    private selfEntry(): QueueEntry | undefined {
        const q = this.queue;
        if (!q) {
            return undefined;
        }
        const hero = this.game.hero;
        return { id: this.mp.id, name: hero.name.toUpperCase().substring(0, 12), role: getJob(this.game.ext.save.job).role, level: hero.level,
            itemLevel: this.game.workshop.heroItemLevel(), activity: q.activity, since: q.since };
    }

    /** Everyone queued, us included. */
    queueEntries(): QueueEntry[] {
        const self = this.selfEntry();
        return [ ...self ? [ self ] : [], ...this.lfg.values() ];
    }

    joinQueue(activityId: string): string {
        const a = getActivity(activityId);
        if (!a) {
            return 'No such activity.';
        }
        const why = ineligibleReason(a, this.game.hero.level, this.game.workshop.heroItemLevel());
        if (why) {
            return why;
        }
        if (!this.mp.connected) {
            return 'Connect with MULTIPLAYER first: the group finder matches connected players.';
        }
        this.queue = { activity: a.id, since: Date.now() };
        const role = getJob(this.game.ext.save.job).role;
        this.mp.broadcast({ t: 'lfg', op: 'list', role, activity: a.id, since: this.queue.since });
        this.tryMatch();
        return `Queued as ${role.toUpperCase()} for ${a.name}.`;
    }

    leaveQueue() {
        if (this.queue) {
            this.mp.broadcast({ t: 'lfg', op: 'unlist' });
        }
        this.queue = undefined;
    }

    /** If a full group can be made and we lead it, start a ready check. */
    private tryMatch() {
        const q = this.queue;
        const a = q ? getActivity(q.activity) : undefined;
        if (!a || this.check) {
            return;
        }
        const group = matchGroup(a, this.queueEntries(), this.mp.id);
        if (!group || groupLeader(group).id !== this.mp.id) {
            return;
        }
        const id = `${this.mp.id}:${Date.now()}`;
        const members = group.map((e) => e.id);
        this.check = startReadyCheck(id, a.id, this.mp.id, members, Date.now());
        for (const m of members.filter((x) => x !== this.mp.id)) {
            this.mp.sendTo(m, { t: 'ready', op: 'check', check: id, activity: a.id, members });
        }
        this.mp.logLine(`[LFG] A ${a.name} group is ready: waiting for everyone to say READY.`);
        this.armCheckTimer();
    }

    private armCheckTimer() {
        if (this.checkTimer) {
            clearTimeout(this.checkTimer);
        }
        this.checkTimer = setTimeout(() => {
            this.settleCheck();
        }, READY_SECONDS * 1000 + 500);
    }

    /** The leader acts on a ready check's outcome. */
    private settleCheck() {
        const c = this.check;
        if (c?.leader !== this.mp.id) {
            return;
        }
        const status = readyStatus(c, Date.now());
        if (status === 'waiting') {
            return;
        }
        const others = c.members.filter((m) => m !== this.mp.id);
        if (status === 'ready') {
            for (const m of others) {
                this.mp.sendTo(m, { t: 'ready', op: 'go', check: c.id });
                this.mp.invitePeer(m);
            }
            this.mp.logLine('[LFG] Everyone is ready. Invites sent.');
            this.leaveQueue();
        } else {
            for (const m of others) {
                this.mp.sendTo(m, { t: 'ready', op: 'fail', check: c.id });
            }
            // anyone who declined or never answered drops out of our view of the queue
            for (const m of others.filter((x) => c.answers[x] !== 'ready')) {
                this.lfg.delete(m);
            }
            this.mp.logLine('[LFG] The ready check failed. Still queued.');
        }
        this.check = undefined;
        if (this.checkTimer) {
            clearTimeout(this.checkTimer);
        }
        this.tryMatch();
    }

    /** Our answer to a ready check. */
    answerReady(yes: boolean) {
        const c = this.check;
        if (!c || c.leader === this.mp.id) {
            return;
        }
        this.mp.sendTo(c.leader, { t: 'ready', op: yes ? 'yes' : 'no', check: c.id });
        if (yes) {
            this.readyLeaders.add(c.leader);
        } else {
            this.leaveQueue();
            this.check = undefined;
        }
    }

    private receiveReady(from: PeerProfile, msg: Extract<Message, { t: 'ready' }>) {
        const c = this.check;
        if (msg.op === 'check') {
            const a = msg.activity ? getActivity(msg.activity) : undefined;
            if (!a || this.queue?.activity !== a.id || !msg.members?.includes(this.mp.id)) {
                this.mp.sendTo(from.id, { t: 'ready', op: 'no', check: msg.check });
                return;
            }
            this.check = startReadyCheck(msg.check, a.id, from.id, msg.members, Date.now());
            playSfx(this.game, 'talk');
            openPanel({ title: `READY CHECK: ${a.name}`, lines: [ `A ${a.size}-player group has formed, led by ${from.name}.`, `Answer within ${READY_SECONDS} seconds.` ],
                actions: [ { label: 'READY', run: () => {
                    this.answerReady(true);
                } }, { label: 'DECLINE', run: () => {
                    this.answerReady(false);
                } } ] });
            return;
        }
        if (c?.id !== msg.check) {
            return;
        }
        if (msg.op === 'yes' || msg.op === 'no') {
            if (c.leader === this.mp.id && c.members.includes(from.id)) {
                c.answers[from.id] = msg.op === 'yes' ? 'ready' : 'declined';
                this.settleCheck();
            }
        } else if (from.id === c.leader) {
            if (msg.op === 'go') {
                this.queue = undefined;
                this.mp.logLine('[LFG] Everyone is ready! Joining the group.');
            } else {
                this.readyLeaders.delete(from.id);
                this.mp.logLine('[LFG] The ready check failed. Thou art still queued.');
            }
            this.check = undefined;
        }
    }

    /** A party invitation arrived. Returns true if it was accepted automatically. */
    onPartyInvite(from: PeerProfile): boolean {
        if (this.readyLeaders.has(from.id)) {
            this.readyLeaders.delete(from.id);
            return this.mp.acceptInvite(from.id);
        }
        this.inbox = [ { from: from.id, name: from.name, at: Date.now() }, ...this.inbox.filter((i) => i.from !== from.id) ].slice(0, 20);
        return false;
    }

    lfgMenu(): MenuNodeFactory {
        return () => {
            const invites = openInvitations(this.inbox, Date.now());
            const q = this.queue;
            const a = q ? getActivity(q.activity) : undefined;
            return {
                title: 'GROUP FINDER',
                items: [
                    ...a ? [
                        item(`QUEUE: ${a.name}`, () => this.queueInfo()),
                        item('LEAVE QUEUE', () => {
                            this.leaveQueue();
                            return info(undefined, 'Thou hast left the queue.');
                        }),
                    ] : ACTIVITIES.map((act) => {
                        const why = ineligibleReason(act, this.game.hero.level, this.game.workshop.heroItemLevel());
                        return item(`JOIN: ${act.name} (${act.size})`, () => info(undefined, this.joinQueue(act.id)), why ? 'red' : undefined);
                    }),
                    item(`INVITES (${invites.length})`, () => this.inboxMenu(), invites.length ? 'yellow' : undefined),
                    ...[ ...this.lfg.entries() ].filter(([ , l ]) => l.activity !== q?.activity).map(([ id, l ]) => item(`INVITE ${l.name} ${l.role.toUpperCase()}`.substring(0, 28), () => {
                        this.mp.invitePeer(id);
                        return info(undefined, `Invite sent to ${l.name} (${getActivity(l.activity)?.name ?? l.activity}).`);
                    })),
                    item('QUICK GROUP (NPC HEROES)', () => info(undefined, this.game.groups.quickParty())),
                ],
            };
        };
    }

    private queueInfo(): MenuInfo {
        const q = this.queue;
        const a = q ? getActivity(q.activity) : undefined;
        if (!q || !a) {
            return info(undefined, 'Not queued.');
        }
        const counts = roleCounts(this.queueEntries(), a.id);
        const need = missing(a, counts);
        const needLine = Object.entries(need).map(([ r, n ]) => `${n} ${r.toUpperCase()}`).join(', ');
        const waited = Math.floor((Date.now() - q.since) / 60000);
        return info(a.name,
            a.roles ? `In queue: ${counts.tank}/${a.roles.tank} TANK, ${counts.healer}/${a.roles.healer} HEALER, ${counts.dps}/${a.roles.dps} DPS` :
                `In queue: ${counts.tank + counts.healer + counts.dps}/${a.size} players`,
            needLine ? `Still needed: ${needLine}` : 'A group can form now.',
            `Waited ${waited} min. Estimated: ${needLine ? `about ${waitEstimate(need)} min more` : 'any moment'}.`,
            this.check ? 'A ready check is running.' : 'The first to queue leads the group and starts the ready check.');
    }

    private inboxMenu(): MenuNodeFactory {
        return () => {
            const invites = openInvitations(this.inbox, Date.now());
            return {
                title: 'INVITES',
                items: invites.length ? invites.map((inv) => item(`${inv.name} (${Math.floor((Date.now() - inv.at) / 1000)}s ago)`.substring(0, 28), () => () => ({
                    title: `${inv.name}'S PARTY`,
                    items: [
                        item('ACCEPT', () => {
                            this.inbox = this.inbox.filter((i) => i !== inv);
                            return info(undefined, this.mp.acceptInvite(inv.from) ? `Thou joinest ${inv.name}'s party.` : 'That invitation is gone.');
                        }, 'blue'),
                        item('DECLINE', () => {
                            this.inbox = this.inbox.filter((i) => i !== inv);
                            this.mp.declineInvite(inv.from);
                            return info(undefined, 'Declined.');
                        }),
                    ],
                }))) : [ item('No invitations.', () => undefined) ],
            };
        };
    }

    warMenu(): MenuNodeFactory {
        return () => ({
            title: 'WAR MODE',
            items: [
                item(this.state.warMode ? 'TURN OFF' : 'TURN ON', () => {
                    if (!this.game.workshop.atSettlement()) {
                        return info(undefined, 'Toggle war mode in a town.');
                    }
                    if (this.state.warMode && this.game.realms.warModeLocked()) {
                        return info(undefined, 'This is a PvP realm: war mode is always on.');
                    }
                    this.state.warMode = !this.state.warMode;
                    if (this.mp.connected) {
                        this.mp.broadcast({ t: 'war', on: this.state.warMode });
                    }
                    return info(undefined, this.state.warMode ? 'WAR MODE ON: +10% XP and gold. Other war-mode players may attack thee.' : 'War mode off.');
                }),
                item(`ZONE: ${ZONE_LABEL[this.currentZone()]}`, () => info('PVP ZONES', `Here: ${ZONE_HINT[this.currentZone()]}`,
                    'SANCTUARY: towns, settlements, the Gatehall. Nobody can be attacked.',
                    'CONTESTED: both players need war mode; no attacking anyone 10+ levels below thee.',
                    'HOSTILE: PvP realms outside sanctuaries. Anyone, any level.', 'Party members can never attack each other.')),
                item(`FOES IN WAR MODE: ${this.warPeers.size}`, () => info('WAR MODE', 'Players in war mode can attack each other at will (PLAYERS > ATTACK).',
                    'Bonus while on: +10% experience and gold.')),
                item(`INSPECT PRIVACY: ${PRIVACY_LABEL[this.inspectPrivacy]}`, () => {
                    this.state.inspectPrivacy = nextPrivacy(this.inspectPrivacy);
                    return info(undefined, `Thy gear is now visible to: ${PRIVACY_LABEL[this.inspectPrivacy]}.`);
                }),
            ],
        });
    }

    private receiveAuction(from: PeerProfile, op: string, id: string, it?: WireItem, price?: number) {
        const s = this.state;
        if (op === 'list' && it && price) {
            this.peerListings.set(id, { id, seller: from.name, slot: it.slot, rarity: it.rarity, key: it.key, price, peer: from.id });
        } else if (op === 'unlist') {
            this.peerListings.delete(id);
            const refund = this.pendingBuys.get(id);
            if (refund) {
                this.pendingBuys.delete(id);
                this.game.ext.addGold(this.game.party, refund);
                this.mp.logLine('Auction: that item was already gone. Refunded.');
            }
        } else if (op === 'buy') {
            const own = s.ah.own.find((l) => l.id === id);
            if (!own) {
                this.mp.sendTo(from.id, { t: 'auction', op: 'unlist', id });
                return;
            }
            s.ah.own = s.ah.own.filter((l) => l.id !== id);
            s.ah.collect += Math.round(own.price * (1 - AH_CUT));
            this.mp.sendTo(from.id, { t: 'auction', op: 'sold', id });
            this.mp.broadcast({ t: 'auction', op: 'unlist', id });
            this.mp.logLine(`Auction: ${from.name} bought thy ${this.gearName(own.slot, own.key ?? '')}.`);
        } else if (op === 'sold') {
            const l = this.peerListings.get(id);
            if (this.pendingBuys.has(id) && l?.key) {
                this.pendingBuys.delete(id);
                this.peerListings.delete(id);
                this.mp.logLine(`Auction: bought ${this.game.grantGear(l.key, l.rarity) ?? l.key}.`);
            }
        }
    }

    ahMenu(): MenuNodeFactory {
        return () => {
            const s = this.state;
            const level = Math.min(30, this.game.hero.level);
            const npc = npcListings(this.day(), level).filter((l) => !s.ah.bought.includes(l.id));
            return {
                title: `AUCTION ${this.game.party.gold}G`,
                items: [
                    ...s.ah.collect ? [ item(`COLLECT ${s.ah.collect} GOLD`, () => {
                        const n = s.ah.collect;
                        s.ah.collect = 0;
                        return info(undefined, `Collected ${this.gold(n)}.`);
                    }, 'yellow') ] : [],
                    item(`BROWSE (${npc.length + this.peerListings.size})`, () => () => ({
                        title: 'BROWSE',
                        items: [
                            ...[ ...this.peerListings.values() ].map((l) => item(`${l.seller.substring(0, 6)} ${this.gearName(l.slot, l.key ?? '').substring(0, 12)} ${l.price}`, () => {
                                if (!this.pay(l.price)) {
                                    return info(undefined, `Costs ${l.price} gold.`);
                                }
                                this.pendingBuys.set(l.id, l.price);
                                this.mp.sendTo(l.peer, { t: 'auction', op: 'buy', id: l.id });
                                return info(undefined, 'Bid sent; the item arrives when the seller confirms.');
                            }, 'yellow')),
                            ...npc.map((l) => item(`${pad(l.slot.toUpperCase(), 9)} R${l.rarity} ${l.price}G`, () => {
                                if (!this.pay(l.price)) {
                                    return info(undefined, `Costs ${l.price} gold.`);
                                }
                                s.ah.bought.push(l.id);
                                s.ah.bought = s.ah.bought.filter((x) => x.includes(`:${this.day()}:`));
                                return info(`FROM ${l.seller.toUpperCase()}`, this.game.endgame.giveGear(l.rarity, l.slot));
                            })),
                        ],
                    })),
                    item(`SELL (${s.ah.own.length}/${MAX_OWN_LISTINGS})`, () => () => ({
                        title: 'LIST AN ITEM',
                        items: this.game.armory.slice(0, 20).map((g) => {
                            const price = fairPrice(g.rarity ?? 2, level);
                            return item(`${this.gearName(g.slot, g.key).substring(0, 18)} ${price}G`, () => {
                                if (s.ah.own.length >= MAX_OWN_LISTINGS) {
                                    return info(undefined, 'Too many listings.');
                                }
                                this.game.armory.splice(this.game.armory.indexOf(g), 1);
                                const l: AuctionListing = { id: `own:${hashString(`${this.now()}:${g.key}`)}`, seller: this.game.hero.name, slot: g.slot, rarity: g.rarity ?? 2, price, key: g.key };
                                s.ah.own.push(l);
                                if (this.mp.connected) {
                                    this.mp.broadcast({ t: 'auction', op: 'list', id: l.id, item: { slot: l.slot, key: g.key, rarity: l.rarity }, price });
                                }
                                return info(undefined, `Listed for ${price} gold (5% cut). It may sell after any fight, or to a connected player.`);
                            });
                        }),
                    })),
                    item('MY LISTINGS', () => () => ({
                        title: 'MY LISTINGS',
                        items: s.ah.own.map((l) => item(`CANCEL ${this.gearName(l.slot, l.key ?? '').substring(0, 14)} ${l.price}`, () => {
                            s.ah.own = s.ah.own.filter((x) => x.id !== l.id);
                            if (l.key) {
                                this.game.grantGear(l.key, l.rarity);
                            }
                            this.mp.broadcast({ t: 'auction', op: 'unlist', id: l.id });
                            return info(undefined, 'Listing cancelled; the item is back.');
                        })),
                    })),
                ],
            };
        };
    }

    siegeMenu(): MenuNodeFactory {
        return () => {
            const s = this.state.siege;
            const guild = this.game.community.guild;
            const holding = s.held && s.heldWeek >= this.week() - 1 ? CASTLES.find((c) => c.id === s.held) : undefined;
            return {
                title: 'GUILD SIEGE',
                items: [
                    ...holding ? [ item(`COLLECT TAX: ${holding.name}`, () => {
                        if (s.lastTax === this.day()) {
                            return info(undefined, 'Tax is collected once a day.');
                        }
                        s.lastTax = this.day();
                        return info(undefined, `Tax: ${this.gold(holding.tax)}.`);
                    }, 'yellow') ] : [],
                    ...CASTLES.map((c) => item(`${pad(c.name, 11)} LV${c.level} ${c.rival.substring(0, 10)}`, () => {
                        if (!guild) {
                            return info(undefined, 'Join or found a guild first (GUILD, HOME & MAIL).');
                        }
                        if (this.game.hero.level < c.level) {
                            return info(undefined, `${c.name} is besieged from level ${c.level}.`);
                        }
                        if (s.week === this.week() && s.castle) {
                            return info(undefined, 'Thy guild has already sieged this week.');
                        }
                        s.week = this.week();
                        s.castle = c.id;
                        s.phase = 0;
                        const f = this.siegeFight(c.id, 0);
                        this.game.startEncounter(f.enemy, f.options);
                        return 'close';
                    })),
                    item('ABOUT', () => info('GUILD SIEGE', 'Once a week thy guild may besiege a castle: take the gate, the walls and the keep.',
                        'Thy guildmates fight the rest; a bigger, higher guild holds better.', 'Hold a castle for its boon and daily tax until next week ends.')),
                ],
            };
        };
    }

    professionMenu(): MenuNodeFactory {
        return () => {
            const s = this.state;
            const primaries = this.game.workshop.state.primaries;
            const level = Math.round(Math.min(720, this.game.hero.level));
            const families = PROFESSIONS.filter((p) => p.family).map((p) => p.family as string);
            const day = this.day();
            if (s.orders.day !== day) {
                s.orders = { day, done: [] };
            }
            const orders = dailyOrders(day, materialSlotForLevel(level), families);
            return {
                title: `RENOWN ${s.renown}  SPECS ${s.specs.length}/${specPoints(s.renown)}`,
                items: [
                    ...orders.map((o: CraftOrder) => {
                        const have = this.game.ext.save.materials[o.material] ?? 0;
                        const done = s.orders.done.includes(o.id);
                        return item(`${done ? '*' : ' '}${materialName(o.material).substring(0, 14)} ${have}/${o.count}`, () => {
                            if (done) {
                                return info(undefined, 'Delivered.');
                            }
                            if (have < o.count) {
                                return info(o.patron.toUpperCase(), `Wants ${o.count} ${materialName(o.material)} (thou hast ${have}).`, `Pays ${o.gold} gold and ${o.renown} renown.`);
                            }
                            this.game.ext.save.materials[o.material] = have - o.count;
                            s.orders.done.push(o.id);
                            s.renown += o.renown;
                            return info(o.patron.toUpperCase(), `Order filled: ${this.gold(o.gold)}, +${o.renown} renown.`);
                        });
                    }),
                    ...primaries.map((pid) => item(`SPECIALIZE: ${PROFESSIONS.find((p) => p.id === pid)?.name ?? pid}`.substring(0, 28), () => () => ({
                        title: 'SPECIALIZATIONS',
                        items: specsFor(pid).map((sp) => item(`${s.specs.includes(sp.id) ? '*' : ' '}${sp.name}`, () => {
                            if (s.specs.includes(sp.id)) {
                                return info(sp.name, sp.blurb, modsLine(sp.mods));
                            }
                            if (s.specs.length >= specPoints(s.renown)) {
                                return info(undefined, 'Earn renown from crafting orders for a specialization point (50, 200, 500).');
                            }
                            s.specs.push(sp.id);
                            return info(sp.name, sp.blurb, modsLine(sp.mods));
                        })),
                    }))),
                    ...primaries.length ? [] : [ item('LEARN A PROFESSION FIRST', () => info(undefined, 'Learn professions in CRAFTING.')) ],
                ],
            };
        };
    }

    expeditionMenu(): MenuNodeFactory {
        return () => {
            const s = this.state;
            const pets = this.game.heroSystems.state.pets;
            const now = this.now();
            return {
                title: 'PET EXPEDITIONS',
                items: [
                    ...s.expeditions.map((x) => {
                        const left = Math.max(0, Math.ceil((x.ends - now) / 60_000));
                        return item(`${getPet(x.pet)?.name ?? x.pet} ${left ? `${left}M` : 'BACK!'}`, () => {
                            if (left) {
                                return info(undefined, `Back in ${left} minutes.`);
                            }
                            const e = EXPEDITIONS.find((y) => y.id === x.expedition);
                            const def = getPet(x.pet);
                            s.expeditions = s.expeditions.filter((y) => y !== x);
                            if (!e || !def) {
                                return info(undefined, 'Welcome back.');
                            }
                            const r = expeditionReward(e, def, pets.owned[x.pet]?.level ?? 1);
                            const mat = `${e.materials.toLowerCase()}_${materialSlotForLevel(this.game.hero.level)}`;
                            this.game.ext.save.materials[mat] = (this.game.ext.save.materials[mat] ?? 0) + r.count;
                            const prev = pets.active;
                            pets.active = x.pet;
                            feedPetXp(pets, r.xp);
                            pets.active = prev;
                            return info(`${def.name} RETURNS`, `${this.gold(r.gold)}, ${materialName(mat)} x${r.count}.`, `+${r.xp} pet experience.`);
                        }, left ? undefined : 'yellow');
                    }),
                    ...EXPEDITIONS.map((e) => item(`${pad(e.name, 17)} ${e.minutes}M`, () => () => ({
                        title: `SEND TO ${e.name}`.substring(0, 24),
                        items: Object.entries(pets.owned).filter(([ id, p ]) => p && p.level >= e.minLevel && !s.expeditions.some((x) => x.pet === id))
                            .map(([ id, p ]) => item(`${getPet(id)?.name ?? id} LV${p?.level ?? 1}`, () => {
                                s.expeditions.push({ pet: id, expedition: e.id, ends: now + e.minutes * 60_000 });
                                return info(undefined, `${getPet(id)?.name ?? id} sets off for ${e.minutes} minutes (real time).`);
                            })).concat([ item(`PETS LV${e.minLevel}+ ONLY`, () => info(undefined, 'Level pets by keeping them active or sending them out.')) ]),
                    }))),
                ],
            };
        };
    }

    petBattleMenu(): MenuNodeFactory {
        return () => {
            const s = this.state;
            const b = s.petBattle;
            if (b) {
                const me = b.mine.find((p) => p.hp > 0);
                const foe = b.foes.find((p) => p.hp > 0);
                const end = (won: boolean): MenuResult => {
                    s.petBattle = undefined;
                    const t = TRAINERS.find((x) => x.id === b.trainer);
                    if (!won || !t) {
                        return info('DEFEAT', 'Thy pets are beaten. Train and try again.');
                    }
                    const first = !s.petWins.includes(t.id);
                    if (first) {
                        s.petWins.push(t.id);
                    }
                    return info('VICTORY', `${t.name} is beaten! ${this.gold(first ? t.gold * 3 : t.gold)}.`, 'Thy pets gain experience.');
                };
                if (!me || !foe) {
                    return { title: 'PET BATTLE', items: [ item('FINISH', () => end(!!me)) ] };
                }
                return {
                    title: `${me.name} ${me.hp}/${me.maxHp} VS ${foe.name} ${foe.hp}`.substring(0, 28),
                    items: [
                        ...PET_MOVES.map((m: PetMove) => item(`${m.toUpperCase()}${m === 'special' && me.cooldown ? ` (${me.cooldown})` : ''}`, () => {
                            b.log = petRound(me, m, foe, trainerMove(foe, defaultRng), defaultRng);
                            if (me.hp <= 0) {
                                b.log.push(`${me.name} is out!`);
                            }
                            if (foe.hp <= 0) {
                                b.log.push(`${foe.name} is out!`);
                                b.mine.forEach((p) => {
                                    const prev = this.game.heroSystems.state.pets.active;
                                    this.game.heroSystems.state.pets.active = p.id;
                                    feedPetXp(this.game.heroSystems.state.pets, 15);
                                    this.game.heroSystems.state.pets.active = prev;
                                });
                            }
                            return info(undefined, ...b.log);
                        })),
                        item('FORFEIT', () => end(false), 'red'),
                    ],
                };
            }
            const owned = Object.entries(this.game.heroSystems.state.pets.owned).filter(([ , p ]) => !!p)
                .sort((x, y) => (y[1]?.level ?? 0) - (x[1]?.level ?? 0)).slice(0, 3);
            return {
                title: 'PET BATTLES',
                items: [
                    ...TRAINERS.map((t) => item(`${s.petWins.includes(t.id) ? '*' : ' '}${pad(t.name, 16)} LV${t.level}`, () => {
                        if (!owned.length) {
                            return info(undefined, 'Thou hast no pets yet (DAILY REWARDS, eggs and lucky drops).');
                        }
                        const mine = owned.map(([ id, p ]) => {
                            const def = PETS.find((x) => x.id === id);
                            return def ? battlePet(def, p?.level ?? 1) : undefined;
                        }).filter((x): x is BattlePet => !!x);
                        s.petBattle = { trainer: t.id, mine, foes: trainerTeam(t), log: [] };
                        return this.petBattleMenu();
                    })),
                    item('ABOUT', () => info('PET BATTLES', 'Thy three best pets fight a trainer\'s team, one at a time.',
                        'ATTACK, SPECIAL (double, every 3 rounds) or GUARD (takes a third).', 'First wins pay triple.')),
                ],
            };
        };
    }

    mercMenu(): MenuNodeFactory {
        return () => ({
            title: 'MERCENARIES',
            items: MERCS.map((m) => {
                const rapport = this.state.mercs[m.id] ?? 0;
                const lvl = rapportLevel(rapport);
                const hired = this.state.mercs[m.id] !== undefined;
                return item(`${this.mercInParty(m.id) ? '*' : ' '}${pad(m.name, 8)} ${getJob(m.job).name.substring(0, 9)} R${lvl}`, () => () => ({
                    title: m.name,
                    items: [
                        item('ABOUT', () => info(m.name, m.blurb, `Rapport ${rapport} (level ${lvl}); next at ${RAPPORT_LEVELS[lvl + 1] ?? 'max'}.`,
                            `Bond bonus: ${modsLine(RAPPORT_BONUS[lvl]) || 'none yet'}.`, 'Rapport grows with every fight together.')),
                        this.mercInParty(m.id) ? item('DISMISS', () => info(undefined, this.game.groups.kick(`merc:${m.id}`))) : item(hired ? 'CALL TO PARTY' : `HIRE ${m.cost}G`, () => {
                            if (!hired && !this.pay(m.cost)) {
                                return info(undefined, `Hiring costs ${m.cost} gold.`);
                            }
                            this.state.mercs[m.id] = rapport;
                            const level = Math.min(720, this.game.hero.level + lvl);
                            const member = { ...companionMember(`merc_${m.id}`, m.name, m.job, level, this.game.groups.heroItemLevel() + lvl * 5), id: `merc:${m.id}`, skill: 0.8 + lvl * 0.04 };
                            return info(undefined, this.game.groups.invite(member));
                        }),
                    ],
                }));
            }),
        });
    }

    missionMenu(): MenuNodeFactory {
        return () => {
            const s = this.state;
            const now = this.now();
            const day = this.day();
            if (s.missions.day !== day) {
                s.missions = { day, active: s.missions.active, done: [] };
            }
            const missions = dailyMissions(day);
            const free = s.followers.filter((f) => f.busyUntil <= now);
            return {
                title: `MISSIONS (${free.length} FREE)`,
                items: [
                    ...s.missions.active.map((a) => {
                        const m = missions.find((x) => x.id === a.id) ?? dailyMissions(parseInt(a.id, 10)).find((x) => x.id === a.id);
                        const left = Math.max(0, Math.ceil((a.ends - now) / 60_000));
                        return item(`${m?.name ?? 'MISSION'} ${left ? `${left}M` : 'DONE!'}`.substring(0, 28), () => {
                            if (left || !m) {
                                return info(undefined, `Back in ${left} minutes.`);
                            }
                            s.missions.active = s.missions.active.filter((x) => x !== a);
                            const team = s.followers.filter((f) => a.team.includes(f.id));
                            const ok = defaultRng() < missionChance(m, team);
                            team.forEach((f) => {
                                f.level = Math.min(20, f.level + (ok ? 1 : 0));
                            });
                            return ok ? info('SUCCESS', `${m.name}: ${this.gold(m.gold)}, ${this.game.endgame.giveGear(m.rarity)}.`, 'Thy followers grow stronger.')
                                : info('FAILURE', `${m.name} failed. Thy followers return empty-handed.`);
                        }, left ? undefined : 'yellow');
                    }),
                    ...missions.filter((m) => !s.missions.done.includes(m.id) && !s.missions.active.some((a) => a.id === m.id)).map((m) =>
                        item(`${pad(m.name, 18)} ${m.minutes}M L${m.level}`, () => {
                            if (!free.length) {
                                return info(undefined, 'No free followers. Recruit some below.');
                            }
                            const team = [ ...free ].sort((a, b) => Number(b.trait === m.counter) - Number(a.trait === m.counter) || b.level - a.level).slice(0, 3);
                            const chance = Math.round(missionChance(m, team) * 100);
                            return () => ({
                                title: `${chance}% SUCCESS`,
                                items: [
                                    item(`SEND ${team.map((f) => f.name).join(', ')}`.substring(0, 28), () => {
                                        team.forEach((f) => {
                                            f.busyUntil = now + m.minutes * 60_000;
                                        });
                                        s.missions.active.push({ id: m.id, team: team.map((f) => f.id), ends: now + m.minutes * 60_000 });
                                        s.missions.done.push(m.id);
                                        return info(undefined, `Sent for ${m.minutes} minutes (real time). Counter: ${m.counter}.`);
                                    }),
                                ],
                            });
                        })),
                    item(`RECRUIT FOLLOWER ${FOLLOWER_COST}G`, () => {
                        if (s.followers.length >= MAX_FOLLOWERS) {
                            return info(undefined, `At most ${MAX_FOLLOWERS} followers.`);
                        }
                        if (!this.pay(FOLLOWER_COST)) {
                            return info(undefined, `Recruiting costs ${FOLLOWER_COST} gold.`);
                        }
                        const f = recruitFollower(`${now}`);
                        s.followers.push(f);
                        return info(undefined, `${f.name} the ${f.trait} joins thy cause.`);
                    }),
                    item('FOLLOWERS', () => info('FOLLOWERS', ...s.followers.length ? s.followers.map((f) => `${f.name} L${f.level} ${f.trait}${f.busyUntil > now ? ' (away)' : ''}`) : [ 'None yet.' ])),
                ],
            };
        };
    }

    accountMenu(): MenuNodeFactory {
        return () => {
            const acc = this.account();
            const heroes = Object.values(acc.heroes).filter((h): h is { name: string; level: number; job: string } => !!h);
            return {
                title: 'ACCOUNT',
                items: [
                    item(`HEROES (${heroes.length})`, () => info('HEROES', ...heroes.map((h) => `${h.name} LV${h.level} ${getJob(h.job).name}`))),
                    item(`BONUS: ${modsLine(accountMods(acc)) || 'NONE'}`.substring(0, 28), () => info('ACCOUNT BONUS', '+2% XP and gold per hero of level 20+ (max +20%).',
                        '+1% XP per 10 titles across thy heroes.')),
                    item('CLAIM SHARED UNLOCKS', () => {
                        const save = this.game.ext.save;
                        const newTitles = acc.titles.filter((t) => !save.extraTitles.includes(t));
                        save.extraTitles.push(...newTitles);
                        const forms = acc.forms.filter((f) => !this.game.endgame.state.forms.includes(f));
                        this.game.endgame.state.forms.push(...forms);
                        const pets = this.game.heroSystems.state.pets;
                        const newPets = acc.pets.filter((p) => !pets.owned[p]);
                        newPets.forEach((p) => {
                            pets.owned[p] = { level: 1, xp: 0 };
                        });
                        return info('SHARED', `${newTitles.length} titles, ${forms.length} forms and ${newPets.length} pets from thy other heroes.`);
                    }),
                ],
            };
        };
    }
}
