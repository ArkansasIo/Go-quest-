/**
 * Runs trading in the game: Valor from PvE, Honor from the arena, the vendors and exchange,
 * the market of simulated players, trade codes between real players, and arena duels.
 */
import type { DwGame } from './DwGame';
import type { BattleOptions } from './BattleState';
import { defaultRng } from './systems/rng';
import { addToBag, socketableName } from './systems/sockets';
import { contentLevel } from './systems/professions';
import { timeOfDay } from './aelmoor/features';
import { gearTable, rollLoot, GEAR_SLOTS } from './aelmoor/gearSystem';
import { boonstoneName, rollBoonstone } from './aelmoor/boonstones';
import { materialName, materialSlotForLevel } from './aelmoor/crafting';
import { workshopOf } from './aelmoor/story';
import {
    Currency, ExchangeId, Listing, MAX_LISTINGS, Rival, TradeItem, TradeKind, TradeState, VendorGood, arenaRank, createTradeState, decodeTrade,
    encodeTrade, exchangeRate, generateMarket, generateRivals, honorFor, ratingChange, rivalStats, tickMarket, unitValue,
} from './aelmoor/trading';

export class Trading {

    private steps = 0;

    constructor(private readonly game: DwGame) {}

    get state(): TradeState {
        const story = this.game.story;
        story.trade ??= createTradeState();
        return story.trade;
    }

    private hasStory(): boolean {
        return !!(this.game.story as Partial<typeof this.game.story> | undefined)?.flags;
    }

    private day(): number {
        return timeOfDay(this.game.story.clock).day;
    }

    // ------------------------------------------------------------------------------ names & values

    itemName(item: TradeItem): string {
        const n = item.count > 1 ? ` x${item.count}` : '';
        switch (item.kind) {
            case 'material':
                return `${materialName(item.ref)}${n}`;
            case 'gear': {
                try {
                    for (const slot of GEAR_SLOTS) {
                        const piece = gearTable(this.game.getEquipment(), slot)[item.ref];
                        if (piece) {
                            return piece.displayName ?? item.ref;
                        }
                    }
                } catch {
                    // equipment not loaded
                }
                return item.ref;
            }
            case 'boonstone':
                return boonstoneName(item.ref);
            default:
                return `${socketableName(item.ref)}${n}`;
        }
    }

    /** Slot of a gear key. */
    slotOf(key: string) {
        return this.gearSlot(key);
    }

    private gearSlot(key: string) {
        for (const slot of GEAR_SLOTS) {
            if (gearTable(this.game.getEquipment(), slot)[key]) {
                return slot;
            }
        }
        return undefined;
    }

    value(item: TradeItem): number {
        let ilvl = 0;
        if (item.kind === 'gear') {
            const slot = this.gearSlot(item.ref);
            ilvl = slot ? this.game.workshop.itemLevelOf({ slot, key: item.ref }) : 0;
        }
        return unitValue(item, ilvl) * Math.max(1, item.count);
    }

    // ------------------------------------------------------------------------------ inventory

    /** How many of an item the hero has. */
    owned(kind: TradeKind, ref: string): number {
        const ext = this.game.ext.save;
        switch (kind) {
            case 'material':
                return ext.materials[ref] ?? 0;
            case 'gear':
                return this.game.armory.filter((g) => g.key === ref).length;
            case 'boonstone':
                return workshopOf(this.game.story).boonstones.filter((b) => b === ref).length;
            case 'gem':
                return ext.gems[ref] ?? 0;
            case 'rune':
                return ext.runes[ref] ?? 0;
        }
    }

    /** Everything the hero could sell or trade. */
    tradeables(): TradeItem[] {
        const ext = this.game.ext.save;
        const out: TradeItem[] = [];
        Object.entries(ext.materials).filter(([ , n ]) => n > 0).forEach(([ ref, n ]) => out.push({ kind: 'material', ref, count: n }));
        this.game.armory.forEach((g) => out.push({ kind: 'gear', ref: g.key, count: 1 }));
        [ ...new Set(workshopOf(this.game.story).boonstones) ].forEach((ref) => out.push({ kind: 'boonstone', ref, count: this.owned('boonstone', ref) }));
        Object.entries(ext.gems).filter(([ , n ]) => n > 0).forEach(([ ref, n ]) => out.push({ kind: 'gem', ref, count: n }));
        Object.entries(ext.runes).filter(([ , n ]) => n > 0).forEach(([ ref, n ]) => out.push({ kind: 'rune', ref, count: n }));
        return out;
    }

    takeItem(item: TradeItem): boolean {
        return this.take(item);
    }

    giveItem(item: TradeItem): void {
        this.give(item);
    }

    private take(item: TradeItem): boolean {
        if (this.owned(item.kind, item.ref) < item.count) {
            return false;
        }
        const ext = this.game.ext.save;
        switch (item.kind) {
            case 'material':
                ext.materials[item.ref] -= item.count;
                break;
            case 'gear':
                this.game.armory.splice(this.game.armory.findIndex((g) => g.key === item.ref), 1);
                break;
            case 'boonstone': {
                const bag = workshopOf(this.game.story).boonstones;
                for (let i = 0; i < item.count; i++) {
                    bag.splice(bag.indexOf(item.ref), 1);
                }
                break;
            }
            case 'gem':
                ext.gems[item.ref] -= item.count;
                break;
            case 'rune':
                ext.runes[item.ref] -= item.count;
                break;
        }
        return true;
    }

    private give(item: TradeItem): void {
        const ext = this.game.ext.save;
        switch (item.kind) {
            case 'material':
                ext.materials[item.ref] = (ext.materials[item.ref] ?? 0) + item.count;
                break;
            case 'gear':
                this.game.grantGear(item.ref);
                break;
            case 'boonstone':
                for (let i = 0; i < item.count; i++) {
                    workshopOf(this.game.story).boonstones.push(item.ref);
                }
                break;
            case 'gem':
                addToBag(ext.gems, item.ref, item.count);
                break;
            case 'rune':
                addToBag(ext.runes, item.ref, item.count);
                break;
        }
    }

    // ------------------------------------------------------------------------------ PvE valor

    /** Valor for PvE victories; Honor and rating for arena duels. */
    onVictory(o: BattleOptions): string[] {
        if (!this.hasStory()) {
            return [];
        }
        if (o.arena) {
            return this.arenaResult(true, o.arena);
        }
        let valor = 0;
        if (o.riftGuardian) {
            valor = 10 + Math.floor((workshopOf(this.game.story).greaterTier || 0) / 2);
        } else if (o.archBoss) {
            valor = 25;
        } else if (o.zoneBoss) {
            valor = 5;
        } else if (o.flag && /^(inst|tower|boss|site|fieldboss|qboss):/.test(o.flag)) {
            valor = o.flag.startsWith('qboss') ? 20 : 4;
        }
        return valor ? [ this.addValor(valor) ] : [];
    }

    addValor(n: number): string {
        this.state.valor += n;
        return `+${n} Valor (${this.state.valor}).`;
    }

    // ------------------------------------------------------------------------------ vendors & exchange

    buyGood(good: VendorGood): string {
        const s = this.state;
        const have = good.currency === 'valor' ? s.valor : s.honor;
        if (have < good.cost) {
            return `Thou needest ${good.cost} ${good.currency === 'valor' ? 'Valor' : 'Honor'} (thou hast ${have}).`;
        }
        const r = good.reward;
        if (r.type === 'title' && r.minRating && s.arena.best < r.minRating) {
            return `Only those who have reached ${r.minRating} rating may buy this title.`;
        }
        let line: string;
        switch (r.type) {
            case 'material':
                this.give({ kind: 'material', ref: r.id, count: r.count });
                line = `Thou receivest ${materialName(r.id)}${r.count > 1 ? ` x${r.count}` : ''}.`;
                break;
            case 'keystone':
                workshopOf(this.game.story).keystones += r.count;
                workshopOf(this.game.story).greaterTier = Math.max(1, workshopOf(this.game.story).greaterTier);
                line = 'Thou receivest a keystone.';
                break;
            case 'boonstone': {
                const stone = rollBoonstone(defaultRng, r.quality);
                workshopOf(this.game.story).boonstones.push(stone);
                line = `Thou receivest a ${boonstoneName(stone)}.`;
                break;
            }
            case 'gear': {
                const gear = rollLoot(this.game.getEquipment(), defaultRng, Math.min(30, this.game.hero.level + 2), r.setBias);
                const name = gear ? this.game.grantGear(gear.key) : undefined;
                line = name ? `Thou receivest ${name}.` : 'The cache was empty.';
                break;
            }
            case 'title':
                if (!this.game.ext.save.extraTitles.includes(r.title)) {
                    this.game.ext.save.extraTitles.push(r.title);
                }
                line = `Title earned: ${r.title}.`;
                break;
        }
        if (good.currency === 'valor') {
            s.valor -= good.cost;
        } else {
            s.honor -= good.cost;
        }
        return line;
    }

    exchange(id: ExchangeId): string {
        const s = this.state;
        const rate = exchangeRate(id, this.game.hero.level);
        const from: Currency = id.startsWith('valor') ? 'valor' : 'honor';
        if ((from === 'valor' ? s.valor : s.honor) < rate.pay) {
            return `Thou needest ${rate.pay} ${from === 'valor' ? 'Valor' : 'Honor'}.`;
        }
        if (from === 'valor') {
            s.valor -= rate.pay;
        } else {
            s.honor -= rate.pay;
        }
        if (id.endsWith('Gold')) {
            this.game.ext.addGold(this.game.party, rate.get);
            return `Exchanged for ${rate.get} gold.`;
        }
        if (id === 'valorToHonor') {
            s.honor += rate.get;
            return `Exchanged for ${rate.get} Honor.`;
        }
        s.valor += rate.get;
        return `Exchanged for ${rate.get} Valor.`;
    }

    // ------------------------------------------------------------------------------ market

    /** Today's market, refreshed each in-game day. */
    market(): Listing[] {
        const s = this.state;
        const day = this.day();
        if (s.marketDay !== day) {
            const slot = materialSlotForLevel(contentLevel(this.game.hero.level));
            const tier = Math.max(1, Math.min(12, Math.round(Math.min(30, this.game.hero.level) / 2.5)));
            const keys: { key: string; itemLevel: number }[] = [];
            try {
                for (const slotName of GEAR_SLOTS) {
                    for (const [ key, g ] of Object.entries(gearTable(this.game.getEquipment(), slotName))) {
                        if (!g.legendary && Math.abs((g.tier ?? 0) - tier) <= 1) {
                            keys.push({ key, itemLevel: this.game.workshop.itemLevelOf({ slot: slotName, key }) });
                        }
                    }
                }
            } catch {
                // equipment not loaded
            }
            s.market = generateMarket(day, slot, keys);
            s.marketDay = day;
        }
        return s.market;
    }

    buy(id: string): string {
        const s = this.state;
        const l = this.market().find((x) => x.id === id);
        if (!l) {
            return 'That listing is gone.';
        }
        if (this.game.party.gold < l.price) {
            return `Thou needest ${l.price} gold.`;
        }
        this.game.party.gold -= l.price;
        this.give(l);
        s.market = s.market.filter((x) => x !== l);
        return `Bought ${this.itemName(l)} from ${l.seller} for ${l.price} gold.`;
    }

    list(item: TradeItem, price: number): string {
        const s = this.state;
        if (s.mine.length >= MAX_LISTINGS) {
            return `Thou mayest have only ${MAX_LISTINGS} listings.`;
        }
        if (!this.take(item)) {
            return 'Thou dost not have that.';
        }
        s.lastTick = Math.max(s.lastTick, this.game.story.clock);
        s.mine.push({ ...item, id: `l${Date.now()}_${s.mine.length}`, price: Math.max(1, Math.round(price)), seller: this.game.hero.name });
        return `Listed ${this.itemName(item)} for ${Math.round(price)} gold.`;
    }

    cancel(id: string): string {
        const s = this.state;
        const l = s.mine.find((x) => x.id === id);
        if (!l) {
            return 'No such listing.';
        }
        s.mine = s.mine.filter((x) => x !== l);
        this.give(l);
        return `${this.itemName(l)} returned to thee.`;
    }

    collect(): string {
        const s = this.state;
        if (!s.mailboxGold) {
            return 'The mailbox is empty.';
        }
        const gold = s.mailboxGold;
        s.mailboxGold = 0;
        this.game.ext.addGold(this.game.party, gold);
        return `Collected ${gold} gold from the mailbox.`;
    }

    /** Called every step: listings sell as in-game hours pass. */
    onStep() {
        if (++this.steps % 10 !== 0 || !this.hasStory() || !this.game.story.trade?.mine.length) {
            return;
        }
        const sold = tickMarket(this.state, this.game.story.clock, defaultRng, (l) => this.value(l));
        if (sold.length) {
            this.game.setStatusMessage(`Market: ${sold.length} sale${sold.length > 1 ? 's' : ''}! Collect in the mailbox.`);
        }
    }

    // ------------------------------------------------------------------------------ trade codes

    createCode(item: TradeItem, gold = 0): { ok: boolean; message: string; code?: string } {
        if (gold > this.game.party.gold) {
            return { ok: false, message: 'Not enough gold.' };
        }
        if (item.count > 0 && !this.take(item)) {
            return { ok: false, message: 'Thou dost not have that.' };
        }
        this.game.party.gold -= gold;
        const code = encodeTrade({ ...item, id: `${Date.now().toString(36)}${Math.floor(defaultRng() * 1e9).toString(36)}`, from: this.game.hero.name, gold });
        return { ok: true, message: `Trade code made. Give it to the other player: ${code}`, code };
    }

    redeemCode(code: string): string {
        const pkg = decodeTrade(code);
        if (typeof pkg === 'string') {
            return pkg;
        }
        const s = this.state;
        if (s.redeemed.includes(pkg.id)) {
            return 'That trade code has already been redeemed.';
        }
        s.redeemed.push(pkg.id);
        if (pkg.count > 0) {
            this.give(pkg);
        }
        if (pkg.gold > 0) {
            this.game.ext.addGold(this.game.party, pkg.gold);
        }
        return `From ${pkg.from}: ${pkg.count > 0 ? this.itemName(pkg) : ''}${pkg.count > 0 && pkg.gold ? ' and ' : ''}${pkg.gold ? `${pkg.gold} gold` : ''}.`;
    }

    // ------------------------------------------------------------------------------ arena

    rivals(): Rival[] {
        const a = this.state.arena;
        const day = this.day();
        if (a.day !== day) {
            a.rivals = generateRivals(day, this.game.hero.level, a.rating);
            a.day = day;
            a.beaten = [];
        }
        return a.rivals;
    }

    fight(rival: Rival): boolean {
        if (this.state.arena.beaten.includes(rival.id)) {
            return false;
        }
        const hero = this.game.hero;
        // the arena's healers send every duellist in fresh
        hero.hp = hero.maxHp;
        hero.mp = hero.maxMp;
        this.game.startEncounter(rival.art, {
            bossName: rival.name, arena: rival.id,
            baseStats: rivalStats(rival, { attack: hero.getStrength(), defense: hero.getDefense(), maxHp: hero.maxHp, agility: hero.agility }),
        });
        return true;
    }

    /** Records a duel. A loss is a yield: the hero keeps 1 HP. */
    arenaResult(won: boolean, rivalId: string): string[] {
        const a = this.state.arena;
        const rival = a.rivals.find((r) => r.id === rivalId);
        const before = a.rating;
        const change = ratingChange(a.rating, rival?.rating ?? a.rating, won);
        a.rating = Math.max(0, a.rating + change);
        a.best = Math.max(a.best, a.rating);
        const honor = honorFor(won, a.rating);
        this.state.honor += honor;
        if (won) {
            a.wins++;
            if (rival) {
                a.beaten.push(rival.id);
            }
        } else {
            a.losses++;
        }
        const lines = [ `${won ? 'Victory' : 'Defeat'} in the arena! Rating ${before} -> ${a.rating} (${arenaRank(a.rating)}).`, `+${honor} Honor (${this.state.honor}).` ];
        if (arenaRank(a.rating) !== arenaRank(before)) {
            lines.push(`Thou art now ranked ${arenaRank(a.rating)}!`);
        }
        return lines;
    }
}
