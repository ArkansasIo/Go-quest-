/**
 * Runs the guild, housing, the mailbox and faction services in the game.
 * See aelmoor/guild.ts, housing.ts, mail.ts and factionServices.ts.
 */
import {
    GuildBankState, RankPermissions, createGuildBank, depositItem, hallMods, isOnline, recordGold, setPermission, simulateBankDay, syncTabs, upgradeHall,
    withdrawItem,
} from './aelmoor/guildBank';
import { VendorAccess, surchargedPrice, vendorAccess } from './systems/vendorRules';
import type { DwGame } from './DwGame';
import type { BattleOptions } from './BattleState';
import { playSfx } from './AudioDirector';
import { defaultRng, Rng } from './systems/rng';
import { StatMods, addMods } from './systems/stats';
import { weekKey } from './systems/seasons';
import { FACTIONS, FactionId, factionById, factionStanding, factionVendorDiscount } from './systems/factions';
import { MaterialFamily, contentLevel } from './systems/professions';
import { timeOfDay } from './aelmoor/features';
import { materialId, materialName, materialSlotForLevel } from './aelmoor/crafting';
import { OwnedGear, gearTable, GEAR_SLOTS, rollLoot } from './aelmoor/gearSystem';
import { packCapacity } from './aelmoor/bank';
import {
    GUILD_FOUND_COST, GuildGoalKind, GuildMember, GuildRank, GuildState, MAX_GUILD_MEMBERS, addGuildXp, dailyTick, demote, foundGuild, goalProgress, goalReward,
    guildMods, promote, randomMotd, recruitBoard, weeklyGoals,
} from './aelmoor/guild';
import { HOUSE_COST, HouseState, RoomId, buyHouse, dailyYield, housingMods, restAtHome, roomLevel, upgradeCost, upgradeRoom } from './aelmoor/housing';
import { Letter, Mailbox, claim, createMailbox, deliver } from './aelmoor/mail';
import {
    QUARTERMASTER, QuartermasterGood, championReputation, discounted, factionForRegion, factionTitle, killReputation, meetsStanding,
} from './aelmoor/factionServices';

export interface CommunityState {
    guild?: GuildState;
    house?: HouseState;
    mail: Mailbox;
    /** The faction whose tabard the hero wears. */
    champion?: FactionId;
    tabards: FactionId[];
}

export const createCommunityState = (): CommunityState => ({ mail: createMailbox(), tabards: [] });

export class Community {

    constructor(private readonly game: DwGame) {}

    private hasStory(): boolean {
        return !!(this.game.story as Partial<typeof this.game.story> | undefined)?.flags;
    }

    get state(): CommunityState {
        const story = this.game.story;
        story.community ??= createCommunityState();
        return story.community;
    }

    day(): number {
        return timeOfDay(this.game.story.clock).day;
    }

    private gold(): number {
        return this.game.party.gold;
    }

    private pay(amount: number): boolean {
        if (this.game.party.gold < amount) {
            return false;
        }
        this.game.party.gold -= amount;
        return true;
    }

    private giveMaterial(family: MaterialFamily, count: number): string {
        const slot = materialSlotForLevel(contentLevel(this.game.hero.level));
        const id = materialId(family, slot);
        const bag = this.game.ext.save.materials;
        bag[id] = (bag[id] ?? 0) + count;
        return `${materialName(id)} x${count}`;
    }

    /** Guild perks, the trophy hall and WELL RESTED, for the stat pipeline. */
    mods(): StatMods {
        if (!this.hasStory()) {
            return {};
        }
        return addMods(guildMods(this.state.guild), hallMods(this.state.guild), housingMods(this.state.house, this.trophies()));
    }

    /** Bosses slain, for the trophy hall. */
    trophies(): number {
        return this.game.story.flags.filter((f) => /^(boss|fieldboss|zoneboss|archboss|inst):/.test(f)).length;
    }

    // ------------------------------------------------------------------------------ guild

    get guild(): GuildState | undefined {
        return this.state.guild;
    }

    found(name: string): string {
        if (this.guild) {
            return 'Thou art already in a guild.';
        }
        if (!this.pay(GUILD_FOUND_COST)) {
            return `Founding a guild costs ${GUILD_FOUND_COST} gold.`;
        }
        this.state.guild = foundGuild(name, this.game.hero.name, this.day());
        this.state.guild.weekly = { week: weekKey(new Date()), goals: weeklyGoals(weekKey(new Date()), 0) };
        playSfx(this.game, 'achievement');
        return `${this.state.guild.name} <${this.state.guild.tag}> is founded!`;
    }

    disband(): string {
        const g = this.guild;
        if (!g) {
            return 'Thou art in no guild.';
        }
        this.game.ext.addGold(this.game.party, g.bankGold);
        delete this.state.guild;
        return `${g.name} is disbanded. ${g.bankGold} gold from the bank returns to thee.`;
    }

    /** Daily activity and the weekly goals; call when the guild menu opens. */
    refreshGuild(): string[] {
        const g = this.guild;
        if (!g) {
            return [];
        }
        const lines: string[] = [];
        const tick = dailyTick(g, this.day());
        for (let d = this.day() - tick.days + 1; d <= this.day() && tick.days > 0; d++) {
            simulateBankDay(g, d);
        }
        if (tick.days > 0 && g.members.length) {
            lines.push(`Thy guildmates earned ${tick.xp} guild XP and ${tick.gold} gold while thou wert away.`);
            g.log.unshift(`Day ${this.day()}: members earned ${tick.xp} XP.`);
            g.motd = randomMotd(defaultRng);
        }
        const week = weekKey(new Date());
        if (g.weekly?.week !== week) {
            g.weekly = { week, goals: weeklyGoals(week, g.members.length) };
            lines.push('New weekly guild goals are posted.');
        }
        g.log.length = Math.min(g.log.length, 12);
        return lines;
    }

    recruits(): GuildMember[] {
        const g = this.guild;
        return recruitBoard(this.day(), this.game.hero.level).filter((r) => !g?.members.some((m) => m.id === r.id));
    }

    recruit(m: GuildMember): string {
        const g = this.guild;
        if (!g) {
            return 'Found a guild first.';
        }
        if (g.members.length >= MAX_GUILD_MEMBERS) {
            return `The guild is full (${MAX_GUILD_MEMBERS}).`;
        }
        if (g.members.some((x) => x.id === m.id)) {
            return `${m.name} is already a member.`;
        }
        g.members.push({ ...m });
        g.log.unshift(`Day ${this.day()}: ${m.name} joined.`);
        playSfx(this.game, 'partyJoin');
        return `${m.name} joins ${g.name}!`;
    }

    promote(m: GuildMember): string {
        return promote(m) ? `${m.name} is now ${m.rank}.` : `${m.name} cannot rise higher.`;
    }

    demote(m: GuildMember): string {
        return demote(m) ? `${m.name} is now ${m.rank}.` : `${m.name} cannot fall lower.`;
    }

    kick(m: GuildMember): string {
        const g = this.guild;
        if (g) {
            g.members = g.members.filter((x) => x.id !== m.id);
            g.log.unshift(`Day ${this.day()}: ${m.name} was removed.`);
        }
        return `${m.name} leaves the guild.`;
    }

    /** The guild bank, made on first use. */
    get bank(): GuildBankState | undefined {
        const g = this.guild;
        if (!g) {
            return undefined;
        }
        g.bank ??= createGuildBank();
        syncTabs(g.bank);
        return g.bank;
    }

    private gearName(gear: OwnedGear): string {
        try {
            return gearTable(this.game.getEquipment(), gear.slot)[gear.key]?.displayName ?? gear.key;
        } catch {
            return gear.key;
        }
    }

    /** Puts a piece from the pack into a bank tab. */
    depositGear(packIndex: number, tab: number): string {
        const b = this.bank;
        const gear = this.game.armory[packIndex] as OwnedGear | undefined;
        if (!b || !gear) {
            return 'Nothing to deposit.';
        }
        const r = depositItem(b, tab, gear, this.game.hero.name.toUpperCase(), 'GUILD MASTER', this.day(), this.gearName(gear));
        if (r.ok) {
            this.game.armory.splice(packIndex, 1);
        }
        return r.message;
    }

    /** Takes a piece from a bank tab into the pack. */
    withdrawGear(tab: number, index: number): string {
        const b = this.bank;
        const gear = b?.tabs[tab]?.[index];
        if (!b || !gear) {
            return 'Nothing there.';
        }
        if (this.game.armory.length >= packCapacity(this.game.story.bank)) {
            return 'Thy pack is full.';
        }
        const r = withdrawItem(b, tab, index, this.game.hero.name.toUpperCase(), 'GUILD MASTER', this.day(), this.gearName(gear));
        if (r.ok && r.item) {
            this.game.armory.push(r.item);
        }
        return r.message;
    }

    bankGearName(gear: OwnedGear): string {
        return this.gearName(gear);
    }

    upgradeHall(): string {
        const g = this.guild;
        return g ? upgradeHall(g, this.game.hero.name.toUpperCase(), this.day()).message : 'Thou art in no guild.';
    }

    setPermission<K extends keyof RankPermissions>(rank: GuildRank, key: K, value: RankPermissions[K]): string {
        const b = this.bank;
        return b ? setPermission(b, rank, key, value, this.game.hero.name.toUpperCase(), this.day()).message : 'Thou art in no guild.';
    }

    /** Guildmates online at this hour of the in-game day. */
    online(): GuildMember[] {
        const hour = timeOfDay(this.game.story.clock).hour;
        return (this.guild?.members ?? []).filter((m) => isOnline(m, hour));
    }

    deposit(amount: number): string {
        const g = this.guild;
        if (!g || amount <= 0) {
            return 'Nothing to deposit.';
        }
        const n = Math.min(amount, this.gold());
        this.game.party.gold -= n;
        g.bankGold += n;
        recordGold(g.bank ??= createGuildBank(), 'hero', this.game.hero.name.toUpperCase(), n, this.day());
        return `Deposited ${n} gold in the guild bank.`;
    }

    withdraw(amount: number): string {
        const g = this.guild;
        if (!g || amount <= 0) {
            return 'Nothing to withdraw.';
        }
        const n = Math.min(amount, g.bankGold, 9999 - this.gold());
        if (n <= 0) {
            return 'Nothing to withdraw.';
        }
        g.bankGold -= n;
        this.game.ext.addGold(this.game.party, n);
        recordGold(g.bank ??= createGuildBank(), 'hero', this.game.hero.name.toUpperCase(), -n, this.day());
        return `Withdrew ${n} gold from the guild bank.`;
    }

    /** Guild XP from the hero's deeds. */
    addGuildXp(amount: number, source: string): string[] {
        const g = this.guild;
        if (!g) {
            return [];
        }
        const up = addGuildXp(g, amount);
        if (up > 0) {
            g.log.unshift(`Day ${this.day()}: reached level ${g.level} (${source}).`);
            playSfx(this.game, 'levelUp');
            return [ `${g.name} reaches guild level ${g.level}!` ];
        }
        return [];
    }

    goal(kind: GuildGoalKind, amount = 1, rng: Rng = defaultRng) {
        if (this.guild) {
            goalProgress(this.guild, kind, amount, rng);
        }
    }

    claimGoal(index: number): string[] {
        const g = this.guild;
        const goal = g?.weekly?.goals[index];
        if (!g || !goal) {
            return [ 'No such goal.' ];
        }
        if (goal.claimed) {
            return [ 'Already claimed.' ];
        }
        if (goal.progress < goal.goal) {
            return [ `Not done yet: ${goal.progress}/${goal.goal}.` ];
        }
        goal.claimed = true;
        const r = goalReward(g);
        g.bankGold += r.gold;
        const lines = [ `Guild goal complete! ${r.gold} gold to the guild bank.`, ...this.addGuildXp(r.guildXp, 'weekly goal') ];
        this.mail('GUILD HALL', 'Weekly goal reward', 'Well done! Thy share of the weekly goal.', { gold: Math.round(r.gold / 2) });
        return lines;
    }

    // ------------------------------------------------------------------------------ housing

    get house(): HouseState | undefined {
        return this.state.house;
    }

    /** Buys a house in the current town. */
    buyHouseHere(): string {
        if (this.house) {
            return `Thou already ownest a house in ${this.house.townName}.`;
        }
        if (!this.game.workshop.atSettlement() || this.game.getMap().name === 'gatehall') {
            return 'Houses are sold in towns and villages.';
        }
        if (!this.pay(HOUSE_COST)) {
            return `A house costs ${HOUSE_COST} gold.`;
        }
        const map = this.game.getMap();
        const townName = map.getProperty<string>('displayName', '') || map.name.toUpperCase();
        this.state.house = buyHouse(map.name, townName.toUpperCase(), this.day());
        playSfx(this.game, 'achievement');
        return `Thou art now the owner of a house in ${townName}!`;
    }

    atHome(): boolean {
        return !!this.house && this.game.getMap().name === this.house.town;
    }

    upgrade(id: RoomId): string {
        const h = this.house;
        if (!h) {
            return 'Buy a house first.';
        }
        const cost = upgradeCost(h, id);
        if (cost === undefined) {
            return 'That room is fully upgraded.';
        }
        if (!this.pay(cost)) {
            return `Thou needest ${cost} gold.`;
        }
        upgradeRoom(h, id);
        playSfx(this.game, 'forge');
        return `Room upgraded to level ${roomLevel(h, id)}.`;
    }

    rest(): string[] {
        const h = this.house;
        if (!h || roomLevel(h, 'bedroom') === 0) {
            return [ 'Build a bedroom first.' ];
        }
        if (!this.atHome()) {
            return [ `Thy bed is in ${h.townName}.` ];
        }
        const hero = this.game.hero;
        hero.hp = hero.maxHp;
        hero.mp = hero.maxMp;
        const fights = restAtHome(h);
        playSfx(this.game, 'heal');
        return [ 'Thou sleepest soundly in thine own bed.', `WELL RESTED: +10% XP for ${fights} fights.` ];
    }

    harvest(addHerbs: (n: number) => number): string[] {
        const h = this.house;
        if (!h) {
            return [ 'Buy a house first.' ];
        }
        const y = dailyYield(h, this.day());
        if (y.days === 0 || y.herbs + y.gardenMaterials + y.workshopMaterials === 0) {
            return [ 'Nothing to collect yet. Come back tomorrow.' ];
        }
        h.harvestedDay = this.day();
        const lines: string[] = [];
        if (y.herbs) {
            lines.push(`Garden: ${addHerbs(y.herbs)} herbs.`);
        }
        if (y.gardenMaterials) {
            lines.push(`Garden: ${this.giveMaterial('HERB', y.gardenMaterials)}.`);
        }
        if (y.workshopMaterials) {
            const families: MaterialFamily[] = [ 'ORE', 'WOOD', 'HIDE', 'FIBER' ];
            lines.push(`Workshop: ${this.giveMaterial(families[this.day() % families.length], y.workshopMaterials)}.`);
        }
        playSfx(this.game, 'gather');
        return lines;
    }

    // ------------------------------------------------------------------------------ mail

    get mailbox(): Mailbox {
        return this.state.mail;
    }

    mail(from: string, subject: string, body: string, attach?: Letter['attach']) {
        if (this.hasStory()) {
            deliver(this.state.mail, from, subject, body, this.day(), attach);
        }
    }

    claimLetter(letter: Letter): string {
        const a = claim(letter);
        if (!a) {
            return letter.claimed ? 'Already collected.' : 'Nothing attached.';
        }
        const parts: string[] = [];
        if (a.gold) {
            this.game.ext.addGold(this.game.party, a.gold);
            parts.push(`${a.gold} gold`);
        }
        if (a.valor && typeof this.game.trading?.addValor === 'function') {
            this.game.trading.addValor(a.valor);
            parts.push(`${a.valor} Valor`);
        }
        if (a.material) {
            const bag = this.game.ext.save.materials;
            bag[a.material.id] = (bag[a.material.id] ?? 0) + a.material.count;
            parts.push(`${materialName(a.material.id)} x${a.material.count}`);
        }
        playSfx(this.game, 'coin');
        return `Collected: ${parts.join(', ')}.`;
    }

    // ------------------------------------------------------------------------------ factions

    /** The vendor discount where the hero stands (from the region's faction standing). */
    vendorDiscount(): number {
        if (!this.hasStory()) {
            return 0;
        }
        const f = factionForRegion(this.game.currentRegion());
        return f ? factionVendorDiscount(this.game.ext.factionReputation(f)) : 0;
    }

    discountedPrice(price: number): number {
        return surchargedPrice(discounted(price, this.vendorDiscount()), this.vendorAccess());
    }

    /** Whether local vendors serve the hero (by the region faction's standing). */
    vendorAccess(): VendorAccess {
        if (!this.hasStory()) {
            return 'normal';
        }
        const f = factionForRegion(this.game.currentRegion());
        return f ? vendorAccess(factionStanding(this.game.ext.factionReputation(f))) : 'normal';
    }

    quartermasterGoods(faction: FactionId): { good: QuartermasterGood; unlocked: boolean; price: number }[] {
        const rep = this.game.ext.factionReputation(faction);
        const standing = factionStanding(rep);
        const discount = factionVendorDiscount(rep);
        return QUARTERMASTER.map((good) => ({ good, unlocked: meetsStanding(standing, good.standing), price: discounted(good.price, discount) }));
    }

    buyFromQuartermaster(faction: FactionId, goodId: string): string {
        const entry = this.quartermasterGoods(faction).find((e) => e.good.id === goodId);
        const def = factionById(faction);
        if (!entry || !def) {
            return 'No such item.';
        }
        if (!entry.unlocked) {
            return `Thou must be ${entry.good.standing} with the ${def.name}.`;
        }
        if (entry.good.kind === 'tabard' && this.state.tabards.includes(faction)) {
            return 'Thou already hast this tabard. Champion them from the faction menu.';
        }
        if (entry.good.kind === 'title' && this.game.ext.save.extraTitles.includes(factionTitle(def.name))) {
            return 'Thou already bearest this title.';
        }
        if (!this.pay(entry.price)) {
            return `Thou needest ${entry.price} gold.`;
        }
        playSfx(this.game, 'purchase');
        switch (entry.good.kind) {
            case 'tabard':
                this.state.tabards.push(faction);
                this.state.champion = faction;
                return `Thou wearest the ${def.name} tabard. Every victory now earns them reputation.`;
            case 'materials':
                return `Faction supplies: ${this.giveMaterial('ORE', 3)}, ${this.giveMaterial('HERB', 3)}.`;
            case 'title':
                this.game.ext.save.extraTitles.push(factionTitle(def.name));
                return `New title: ${factionTitle(def.name)}.`;
            case 'gear': {
                try {
                    const eq = this.game.getEquipment();
                    const gear = rollLoot(eq, defaultRng, Math.min(30, this.game.hero.level + 3), 0.4);
                    const known = gear && GEAR_SLOTS.some((slot) => gearTable(eq, slot)[gear.key]);
                    const name = gear && known ? this.game.grantGear(gear.key, entry.good.rarity) : undefined;
                    if (name) {
                        return `The quartermaster hands thee ${name}.`;
                    }
                } catch {
                    // equipment not loaded
                }
                this.game.ext.addGold(this.game.party, entry.price);
                return 'The quartermaster has nothing for thee right now. Gold refunded.';
            }
        }
    }

    champion(faction: FactionId | undefined): string {
        if (faction && !this.state.tabards.includes(faction)) {
            return 'Buy that faction\'s tabard from its quartermaster first.';
        }
        this.state.champion = faction;
        return faction ? `Thou championest the ${factionById(faction)?.name ?? faction}.` : 'Thou takest off thy tabard.';
    }

    // ------------------------------------------------------------------------------ battle hook

    /** Reputation, guild progress and WELL RESTED after a won fight. */
    onVictory(options: BattleOptions, region: string | undefined, boss: boolean): string[] {
        if (!this.hasStory() || options.arena) {
            return [];
        }
        const lines: string[] = [];
        const local = factionForRegion(region);
        if (local) {
            const amount = killReputation(boss, this.game.ext.factionReputation(local));
            if (amount > 0) {
                const r = this.game.ext.changeFactionReputation(local, amount);
                if (r.standingChanged) {
                    lines.push(`Thou art now ${r.standing} with the ${r.faction}!`);
                }
            }
        }
        const champ = this.state.champion;
        if (champ && champ !== local) {
            const r = this.game.ext.changeFactionReputation(champ, championReputation(boss));
            if (r.standingChanged) {
                lines.push(`Thou art now ${r.standing} with the ${r.faction}!`);
            }
        }
        this.goal('kills');
        if (options.flag?.startsWith('wanted:')) {
            this.goal('bounties');
        }
        lines.push(...this.addGuildXp(boss ? 25 : 3, 'battle'));
        const h = this.house;
        if (h && h.wellRested > 0) {
            h.wellRested--;
        }
        return lines;
    }

    /** The factions list, for menus. */
    factions() {
        return FACTIONS;
    }
}
