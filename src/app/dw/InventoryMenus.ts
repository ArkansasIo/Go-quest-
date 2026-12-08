/**
 * Menus for the inventory (pack, materials, gems, runes, boonstones, items), the bank and
 * vault (every Banker), and the town vendors (weapons, armour, items).
 */
import {
    DAILY_SUPPLY_LIMIT, REFUSAL_LINE, SURCHARGE_PCT, VendorAccess, VendorLedger, ledgerFor, recordPurchase, remainingToday, restockLabel,
} from './systems/vendorRules';
import type { DwGame } from './DwGame';
import { Store, containerPrice } from './GridInventory';
import { BACKPACK_SLOTS, BAG_SLOTS, ContainerKind, totalSquares, usedSquares } from './aelmoor/gridInventory';
import { MenuInfo, MenuItem, MenuNodeFactory, MenuResult } from './ExtMenu';
import { Trading } from './Trading';
import { getItemByName } from './Item';
import { SUPPLIES, SupplyId } from './systems/professions';
import { socketableName } from './systems/sockets';
import { GEAR_SLOTS, GearSlot, OwnedGear, SLOT_LABEL, describeArmor, describeWeapon, gearTable } from './aelmoor/gearSystem';
import { RARITY_NAMES, rarityColor, rarityName } from './aelmoor/rarity';
import {
    BankState, MAX_VAULT_TABS, VAULT_TAB_SLOTS, VaultState, createBank, payInterest, stashAdd,
    stashUsed, vaultAdd, vaultTabCost, vaultTake,
} from './aelmoor/bank';
import { VendorGear, VendorKind, gearPrice, sellPrice, vendorStock } from './aelmoor/vendors';
import { timeOfDay } from './aelmoor/features';
import { TradeItem } from './aelmoor/trading';
import { AdventureLog, commitSharedStash, loadSharedStash } from './AdventureLog';

const info = (title: string | undefined, ...lines: string[]): MenuInfo => ({ title, lines });
const item = (label: string, run: () => MenuResult, color?: string): MenuItem => ({ label, run, color });
const pad = (text: string, width: number): string => text.length >= width ? text.substring(0, width) : text + ' '.repeat(width - text.length);

/** Supplies the item merchant sells, and their prices. */
const SUPPLY_PRICES: Partial<Record<SupplyId, number>> = { bandage: 30, elixir: 120, armorKit: 90, runeOil: 90 };
const VAULT_CATEGORIES = [ 'all', 'gear', 'material', 'gem', 'rune', 'boonstone' ] as const;
type VaultCategory = typeof VAULT_CATEGORIES[number];

export class InventoryMenus {

    /** Lowest rarity shown in the pack (1 = everything). */
    private minRarity = 1;
    private packSort: 'rarity' | 'name' | 'level' = 'rarity';
    private packSlot: GearSlot | 'all' = 'all';
    private vaultCategory: VaultCategory = 'all';
    private stashCategory: VaultCategory = 'all';
    private stashTab = 0;
    /** Pieces sold this session, for buyback. */
    private readonly buyback: (OwnedGear & { price: number })[] = [];

    constructor(private readonly game: DwGame) {}

    private get tr(): Trading {
        return this.game.trading;
    }

    get bank(): BankState {
        this.game.story.bank ??= createBank();
        return this.game.story.bank;
    }

    private day(): number {
        return timeOfDay(this.game.story.clock).day;
    }

    private piece(g: { slot: OwnedGear['slot']; key: string }) {
        try {
            return gearTable(this.game.getEquipment(), g.slot)[g.key];
        } catch {
            return undefined;
        }
    }

    private gearName(g: OwnedGear): string {
        return this.piece(g)?.displayName ?? g.key;
    }

    private gearLines(g: OwnedGear): string[] {
        const p = this.piece(g);
        const r = this.game.rarityOf(g);
        return [
            `${rarityName(r)} (${r}/9)  ITEM LEVEL ${this.game.workshop.itemLevelOf({ ...g, rarity: r })}`,
            `${SLOT_LABEL[g.slot]}  ${p ? g.slot === 'weapon' ? describeWeapon(p) : describeArmor(p, this.game.getEquipment().sets) : ''}`.substring(0, 60),
            `Sells for ${sellPrice(p, r)} gold.`,
        ];
    }

    // ------------------------------------------------------------------------------ inventory

    inventoryRoot(): MenuNodeFactory {
        return () => {
            const ext = this.game.ext.save;
            const mats = Object.values(ext.materials).reduce((a, b) => a + Math.max(0, b), 0);
            return {
                title: 'INVENTORY',
                items: [
                    item('CHARACTER INVENTORY', () => {
                        this.game.openInventory();
                        return 'close';
                    }, 'yellow'),
                    item(`PACK ${this.squares('pack')}`, () => this.packMenu(), this.game.bags.overflow('pack').length ? 'statDecrease' : undefined),
                    item('BAGS & BACKPACKS (GRID)', () => {
                        this.game.openBagsScreen('pack');
                        return 'close';
                    }, 'blue'),
                    item(`ITEMS ${this.game.party.getInventory().getSize()}`, () => this.itemsInfo()),
                    item(`MATERIALS ${mats}`, () => this.stackInfo('MATERIALS', this.tr.tradeables().filter((t) => t.kind === 'material'))),
                    item('GEMS & RUNES', () => this.stackInfo('GEMS & RUNES', this.tr.tradeables().filter((t) => t.kind === 'gem' || t.kind === 'rune'))),
                    item('BOONSTONES', () => this.stackInfo('BOONSTONES', this.tr.tradeables().filter((t) => t.kind === 'boonstone'))),
                    item('SUPPLIES', () => info('SUPPLIES', ...(Object.keys(SUPPLIES) as SupplyId[]).filter((id) => (ext.supplies[id] ?? 0) > 0)
                        .map((id) => `${SUPPLIES[id].name} x${ext.supplies[id]}`), 'Use them from CRAFTING > SUPPLIES.')),
                    item(`GOLD ${this.game.party.gold}  BANK ${this.bank.gold}`, () => undefined),
                    item('RARITY GUIDE', () => info('RARITY 1-9', ...RARITY_NAMES.map((n, i) => `${i + 1} ${n}`),
                        'Higher rarity: stronger stats, more item level, higher price.')),
                ],
            };
        };
    }

    private packMenu(): MenuNodeFactory {
        return () => {
            const list = this.game.armory.map((g) => ({ g, r: this.game.rarityOf(g) }))
                .filter((x) => x.r >= this.minRarity && (this.packSlot === 'all' || x.g.slot === this.packSlot))
                .sort((a, b) => this.packSort === 'name' ? this.gearName(a.g).localeCompare(this.gearName(b.g)) :
                    this.packSort === 'level' ? this.game.workshop.itemLevelOf(b.g) - this.game.workshop.itemLevelOf(a.g) || b.r - a.r :
                        b.r - a.r || this.game.workshop.itemLevelOf(b.g) - this.game.workshop.itemLevelOf(a.g));
            return {
                title: `PACK ${this.squares('pack')}`,
                items: [
                    item(`SHOW: ${this.minRarity === 1 ? 'ALL' : `${rarityName(this.minRarity)}+`}`, () => {
                        this.minRarity = this.minRarity % 9 + 1;
                        return undefined;
                    }, 'blue'),
                    item(`SORT: ${this.packSort.toUpperCase()}`, () => {
                        this.packSort = this.packSort === 'rarity' ? 'level' : this.packSort === 'level' ? 'name' : 'rarity';
                        return undefined;
                    }, 'blue'),
                    item(`SLOT: ${this.packSlot.toUpperCase()}`, () => {
                        const slots: (GearSlot | 'all')[] = [ 'all', ...GEAR_SLOTS ];
                        this.packSlot = slots[(slots.indexOf(this.packSlot) + 1) % slots.length];
                        return undefined;
                    }, 'blue'),
                    ...list.map(({ g, r }) => item(`${pad(SLOT_LABEL[g.slot].substring(0, 4), 5)}${this.gearName(g)}`.substring(0, 26), () => this.packItemMenu(g), rarityColor(r))),
                ],
            };
        };
    }

    private packItemMenu(g: OwnedGear): MenuNodeFactory {
        return () => ({
            title: this.gearName(g).substring(0, 22),
            items: [
                item('DETAILS', () => info(this.gearName(g), ...this.gearLines(g),
                    ...this.game.gearProgress.detailLines(g.slot, this.game.workshop.itemLevelOf({ ...g, rarity: this.game.rarityOf(g) }), this.game.rarityOf(g)),
                    ...this.game.ui.compareLines(g))),
                item('EQUIP', () => {
                    if (!this.game.armory.includes(g)) {
                        return info(undefined, 'That piece is gone.');
                    }
                    this.game.equipGear(g);
                    this.game.ext.applyDerived(this.game.hero);
                    return info(undefined, `Equipped ${this.gearName(g)}.`);
                }, 'blue'),
                item('STORE IN VAULT', () => this.storeGear(g)),
                item('DISCARD', () => {
                    const idx = this.game.armory.indexOf(g);
                    if (idx >= 0) {
                        this.game.armory.splice(idx, 1);
                    }
                    return info(undefined, `${this.gearName(g)} discarded.`);
                }, 'statDecrease'),
            ],
        });
    }

    private itemsInfo(): MenuInfo {
        const items = this.game.party.getInventory().getItems();
        return info('ITEMS', ...items.length ? items.map((i) => i.displayName) : [ 'No items.' ], 'Use items from the ITEM command.');
    }

    private stackInfo(title: string, list: TradeItem[]): MenuInfo {
        return info(title, ...list.length ? list.map((t) => t.kind === 'gem' || t.kind === 'rune' ? `${socketableName(t.ref)} x${t.count}` : this.tr.itemName(t)) : [ 'Nothing.' ]);
    }

    // ------------------------------------------------------------------------------ bank & vault

    private atBank(): MenuInfo | undefined {
        return this.game.workshop.atSettlement() ? undefined : info(undefined, 'Find a Banker in any town or village.');
    }

    bankRoot(): MenuNodeFactory {
        return () => {
            const b = this.bank;
            const interest = payInterest(b, this.day());
            if (interest > 0) {
                this.game.setStatusMessage(`The bank paid ${interest} gold in interest.`);
            }
            return {
                title: `BANK ${b.gold}G`,
                items: [
                    item('DEPOSIT GOLD', () => this.goldMenu(true)),
                    item('WITHDRAW GOLD', () => this.goldMenu(false)),
                    item(`VAULT ${this.squares('vault')}`, () => this.vaultMenu()),
                    item('VAULT GRID', () => {
                        this.game.openBagsScreen('vault');
                        return 'close';
                    }, 'blue'),
                    item('SHARED STASH', () => this.sharedStashMenu()),
                    item('STORE IN VAULT', () => this.storeMenu()),
                    ...this.containerOffers('vault'),
                    item('ABOUT', () => info('LANTERN BANK', 'Gold in the bank earns 1% each day (up to 5000).',
                        'The personal vault is available at every Banker.', 'The shared stash is for heroes on this account and realm.',
                        'Gear keeps its rarity in storage.')),
                ],
            };
        };
    }

    private goldMenu(deposit: boolean): MenuNodeFactory {
        return () => {
            const b = this.bank;
            const have = deposit ? this.game.party.gold : b.gold;
            const amounts = [ 100, 1000, 10000 ].filter((a) => a < have);
            return {
                title: deposit ? `DEPOSIT (${have})` : `WITHDRAW (${have})`,
                items: [ ...amounts, have ].filter((a, i, arr) => a > 0 && arr.indexOf(a) === i).map((a) => item(a === have ? `ALL (${a})` : String(a), () => {
                    const block = this.atBank();
                    if (block) {
                        return block;
                    }
                    if (deposit) {
                        this.game.party.gold -= a;
                        b.gold += a;
                    } else {
                        b.gold -= a;
                        this.game.ext.addGold(this.game.party, a);
                    }
                    return info(undefined, `${deposit ? 'Deposited' : 'Withdrew'} ${a} gold. Bank: ${b.gold}.`);
                })),
            };
        };
    }

    /** "52/120 SQ": squares used out of all equipped bags and backpacks. */
    private squares(store: Store): string {
        const l = this.game.bags.layout(store);
        return `${usedSquares(l)}/${totalSquares(l)} SQ`;
    }

    /** Buy-another-bag and buy-another-backpack offers for the pack (merchant) or the vault (banker). */
    private containerOffers(store: Store): MenuItem[] {
        const l = this.game.bags.layout(store);
        const offer = (kind: ContainerKind, owned: number, max: number, label: string): MenuItem => owned < max ?
            item(`${pad(`${containerPrice(kind, owned)}G`, 7)}${label} ${owned + 1}/${max}`, () => info(undefined, this.game.bags.buyContainer(store, kind)), 'blue') :
            item(`${label}S: ALL ${max}`, () => undefined);
        return [
            offer('bag', l.bags, BAG_SLOTS, store === 'vault' ? 'VAULT BAG 5X8' : 'BAG 5X8'),
            offer('backpack', l.backpacks, BACKPACK_SLOTS, store === 'vault' ? 'VAULT PACK 10X8' : 'BACKPACK 10X8'),
        ];
    }

    private storeGear(g: OwnedGear): MenuInfo {
        const block = this.atBank();
        if (block) {
            return block;
        }
        const idx = this.game.armory.indexOf(g);
        if (idx < 0) {
            return info(undefined, 'That piece is gone.');
        }
        if (!vaultAdd(this.bank, { kind: 'gear', ref: g.key, count: 1, rarity: this.game.rarityOf(g) }, (e) => this.game.bags.vaultHasRoomFor(e))) {
            return info(undefined, 'The vault is full. Buy another vault bag or backpack.');
        }
        this.game.armory.splice(idx, 1);
        return info(undefined, `${this.gearName(g)} stored in the vault.`);
    }

    private storeMenu(): MenuNodeFactory {
        return () => ({
            title: 'STORE WHAT?',
            items: [
                ...this.game.armory.map((g) => item(this.gearName(g).substring(0, 26), () => this.storeGear(g), rarityColor(this.game.rarityOf(g)))),
                ...this.tr.tradeables().filter((t) => t.kind !== 'gear').map((t) => item(this.tr.itemName(t).substring(0, 26), () => {
                    const block = this.atBank();
                    if (block) {
                        return block;
                    }
                    if (!this.tr.takeItem(t)) {
                        return info(undefined, 'Thou dost not have that.');
                    }
                    if (!vaultAdd(this.bank, t, (e) => this.game.bags.vaultHasRoomFor(e))) {
                        this.tr.giveItem(t);
                        return info(undefined, 'The vault is full.');
                    }
                    return info(undefined, `${this.tr.itemName(t)} stored.`);
                })),
            ],
        });
    }

    private vaultMenu(): MenuNodeFactory {
        return () => {
            const b = this.bank;
            const entries = b.vault.map((v, i) => ({ v, i }))
                .filter(({ v }) => this.vaultCategory === 'all' || v.kind === this.vaultCategory)
                .sort((a, b) => this.tr.itemName(a.v).localeCompare(this.tr.itemName(b.v)));
            return {
                title: `VAULT ${this.squares('vault')}`,
                items: [
                    item(`CATEGORY: ${this.vaultCategory.toUpperCase()}`, () => {
                        this.vaultCategory = VAULT_CATEGORIES[(VAULT_CATEGORIES.indexOf(this.vaultCategory) + 1) % VAULT_CATEGORIES.length];
                        return undefined;
                    }, 'blue'),
                    ...entries.map(({ v, i }) => {
                        const name = v.kind === 'gear' ? (() => {
                            const slot = this.tr.slotOf(v.ref);
                            return slot ? this.gearName({ slot, key: v.ref }) : v.ref;
                        })() : this.tr.itemName(v);
                        return item(name.substring(0, 26), () => {
                            const block = this.atBank();
                            if (block) {
                                return block;
                            }
                            const slot = v.kind === 'gear' ? this.tr.slotOf(v.ref) : undefined;
                            if (v.kind === 'gear' && slot && !this.game.bags.packHasRoomFor({ slot })) {
                                return info(undefined, 'Thy bags are full.');
                            }
                            if (v.kind === 'gear' && !slot) {
                                return info(undefined, 'Unknown gear. It remains in the vault.');
                            }
                            const taken = vaultTake(b, i, v.count);
                            if (!taken) {
                                return info(undefined, 'Nothing there.');
                            }
                            if (taken.kind === 'gear') {
                                if (slot) {
                                    this.game.armory.push({ slot, key: taken.ref, rarity: taken.rarity });
                                }
                            } else {
                                this.tr.giveItem(taken);
                            }
                            return info(undefined, `${name} taken from the vault.`);
                        }, v.kind === 'gear' ? rarityColor(v.rarity) : undefined);
                    }),
                    ...entries.length ? [] : [ item('Nothing in this category.', () => undefined) ],
                ],
            };
        };
    }

    private sharedChange(change: (log: AdventureLog, stash: VaultState) => string): MenuInfo {
        const block = this.atBank();
        if (block) return block;
        if (!this.game.saveAdventureLog()) return info(undefined, 'Save failed. The stash was not changed.');
        try {
            const current = loadSharedStash(this.game.getAdventureLog());
            const snapshot = this.game.getCurrentAdventureLogSnapshot();
            const message = change(snapshot, current.stash);
            const result = commitSharedStash(snapshot, current.stash, current.revision);
            this.game.story.bank = snapshot.story?.bank;
            this.game.party.gold = snapshot.party.gold;
            return info(undefined, message, ...result === 'pending' ?
                [ 'Transfer recorded, but save recovery is pending. Check browser storage.' ] : []);
        } catch (error) {
            return info(undefined, error instanceof Error ? error.message : 'The stash could not be changed.');
        }
    }

    private sharedStashMenu(): MenuNodeFactory {
        return () => {
            try {
                const stash = loadSharedStash(this.game.getAdventureLog()).stash;
                this.stashTab = Math.min(this.stashTab, stash.tabs - 1);
                const entries = stash.vault.map((v, i) => ({ v, i }))
                    .filter(({ v }) => (v.tab ?? 0) === this.stashTab && (this.stashCategory === 'all' || v.kind === this.stashCategory))
                    .sort((a, b) => this.tr.itemName(a.v).localeCompare(this.tr.itemName(b.v)));
                return {
                    title: `STASH ${stashUsed(stash, this.stashTab)}/${VAULT_TAB_SLOTS}`,
                    items: [
                        item(`TAB: ${this.stashTab + 1}/${stash.tabs}`, () => {
                            this.stashTab = (this.stashTab + 1) % stash.tabs;
                            return undefined;
                        }, 'blue'),
                        item(`CATEGORY: ${this.stashCategory.toUpperCase()}`, () => {
                            this.stashCategory = VAULT_CATEGORIES[(VAULT_CATEGORIES.indexOf(this.stashCategory) + 1) % VAULT_CATEGORIES.length];
                            return undefined;
                        }, 'blue'),
                        item('STORE FROM VAULT', () => this.sharedDepositMenu()),
                        ...stash.tabs < MAX_VAULT_TABS ? [ item(`BUY TAB ${vaultTabCost(stash)}G`, () => this.sharedChange((log, target) => {
                            if (target.tabs !== stash.tabs) throw new Error('The stash changed. Reopen it and try again.');
                            const cost = vaultTabCost(target);
                            if (log.party.gold < cost) throw new Error(`A new stash tab costs ${cost} gold.`);
                            log.party.gold -= cost;
                            target.tabs++;
                            return `Stash tab ${target.tabs} opened.`;
                        })) ] : [],
                        ...entries.map(({ v, i }) => item(this.tr.itemName(v).substring(0, 26), () => this.sharedChange((log, target) => {
                            const bank = log.story?.bank;
                            const entry = target.vault[i];
                            if (!bank || !entry) throw new Error('That item has changed. Reopen the stash.');
                            if (entry.kind !== v.kind || entry.ref !== v.ref || entry.count !== v.count ||
                                entry.rarity !== v.rarity || entry.tab !== v.tab) {
                                throw new Error('That item has changed. Reopen the stash.');
                            }
                            const name = this.tr.itemName(entry);
                            if (!vaultAdd(bank, { kind: entry.kind, ref: entry.ref, count: entry.count, rarity: entry.rarity }, (e) => this.game.bags.vaultHasRoomFor(e))) {
                                throw new Error('Thy personal vault is full.');
                            }
                            vaultTake(target, i, entry.count);
                            return `${name} moved to thy vault.`;
                        }), v.kind === 'gear' ? rarityColor(v.rarity) : undefined)),
                        ...entries.length ? [] : [ item('Nothing in this category.', () => undefined) ],
                    ],
                };
            } catch (error) {
                return { title: 'SHARED STASH', items: [ item('STASH UNAVAILABLE', () =>
                    info(undefined, error instanceof Error ? error.message : 'The stash could not be read.')) ] };
            }
        };
    }

    private sharedDepositMenu(): MenuNodeFactory {
        return () => ({
            title: 'STORE FROM VAULT',
            items: this.bank.vault.map((v, i) => item(this.tr.itemName(v).substring(0, 26), () => this.sharedChange((log, stash) => {
                const bank = log.story?.bank;
                const entry = bank?.vault[i];
                if (!bank || !entry) throw new Error('That item has changed. Reopen the vault.');
                if (entry.kind !== v.kind || entry.ref !== v.ref || entry.count !== v.count || entry.rarity !== v.rarity) {
                    throw new Error('That item has changed. Reopen the vault.');
                }
                const name = this.tr.itemName(entry);
                if (!stashAdd(stash, entry, this.stashTab)) throw new Error('This stash tab is full.');
                vaultTake(bank, i, entry.count);
                return `${name} moved to the shared stash.`;
            }), v.kind === 'gear' ? rarityColor(v.rarity) : undefined)),
        });
    }

    // ------------------------------------------------------------------------------ vendors

    /** Today's purchases, saved so a reload does not restock the shops. */
    private ledger(): VendorLedger {
        const story = this.game.story;
        story.vendorLedger = ledgerFor(story.vendorLedger, this.day());
        return story.vendorLedger;
    }

    private access(): VendorAccess {
        return typeof this.game.community?.vendorAccess === 'function' ? this.game.community.vendorAccess() : 'normal';
    }

    vendorRoot(kind: VendorKind, tier: number, shopId: string, items: string[]): MenuNodeFactory {
        return () => ({
            title: kind === 'weapons' ? 'WEAPONSMITH' : kind === 'armor' ? 'ARMOURER' : 'ITEM MERCHANT',
            items: [
                item('BUY', () => {
                    if (this.access() === 'refused') {
                        return info(undefined, REFUSAL_LINE);
                    }
                    return kind === 'items' ? this.itemShop(items, shopId, tier) : this.gearShop(kind, tier, shopId);
                }),
                item(`RESTOCKS IN ${restockLabel(this.game.story.clock)}`, () => info('RESTOCKING', 'Shops roll new gear and refill supplies each dawn of a new day.',
                    `Supplies: ${DAILY_SUPPLY_LIMIT} of each a day per shop.`, this.access() === 'surcharge' ? `Thy poor standing here costs ${SURCHARGE_PCT}% more.` : 'Better faction standing here means lower prices.')),
                item('SELL GEAR', () => this.sellMenu()),
                item('SELL ALL POOR', () => {
                    const junk = this.game.armory.filter((g) => this.game.rarityOf(g) === 1);
                    let gold = 0;
                    for (const g of junk) {
                        gold += sellPrice(this.piece(g), 1);
                        this.game.armory.splice(this.game.armory.indexOf(g), 1);
                    }
                    this.game.ext.addGold(this.game.party, gold);
                    return info(undefined, junk.length ? `Sold ${junk.length} Poor piece${junk.length > 1 ? 's' : ''} for ${gold} gold.` : 'Thou hast no Poor gear.');
                }),
                item(`BUYBACK (${this.buyback.length})`, () => this.buybackMenu()),
            ],
        });
    }

    /** A vendor price after the local faction discount. */
    private cost(price: number): number {
        return typeof this.game.community?.discountedPrice === 'function' ? this.game.community.discountedPrice(price) : price;
    }

    private gearShop(kind: 'weapons' | 'armor', tier: number, shopId: string): MenuNodeFactory {
        return () => {
            const sold = this.ledger().sold;
            const stock = vendorStock(this.game.getEquipment(), kind, tier, shopId, this.day()).filter((s) => !sold.includes(s.id));
            return {
                title: `BUY  ${this.game.party.gold}G`,
                items: stock.length ? stock.map((s) => item(`${pad(`${this.cost(s.price)}G`, 7)}${this.gearName(s)}`.substring(0, 26), () => this.stockMenu(s), rarityColor(s.rarity))) :
                    [ item('Sold out until tomorrow.', () => undefined) ],
            };
        };
    }

    private stockMenu(s: VendorGear): MenuNodeFactory {
        return () => ({
            title: this.gearName(s).substring(0, 22),
            items: [
                item('DETAILS', () => info(this.gearName(s), ...this.gearLines(s).slice(0, 2), `Price ${this.cost(s.price)} gold.`)),
                item(`BUY FOR ${this.cost(s.price)}G`, () => {
                    if (this.access() === 'refused') {
                        return info(undefined, REFUSAL_LINE);
                    }
                    if (this.ledger().sold.includes(s.id)) {
                        return info(undefined, 'Already sold. New stock comes tomorrow.');
                    }
                    if (this.game.party.gold < this.cost(s.price)) {
                        return info(undefined, `Thou needest ${this.cost(s.price)} gold.`);
                    }
                    if (!this.game.bags.packHasRoomFor({ slot: s.slot })) {
                        return info(undefined, 'Thy bags are full. Sell or store something first.');
                    }
                    this.game.party.gold -= this.cost(s.price);
                    this.ledger().sold.push(s.id);
                    this.game.armory.push({ slot: s.slot, key: s.key, rarity: s.rarity });
                    return info(undefined, `Bought ${rarityName(s.rarity)} ${this.gearName(s)}. It is in thy pack.`);
                }, 'blue'),
            ],
        });
    }

    private itemShop(items: string[], shopId = 'items', tier?: number): MenuNodeFactory {
        return () => {
            const ext = this.game.ext.save;
            return {
                title: `BUY  ${this.game.party.gold}G`,
                items: [
                    ...items.map((name) => getItemByName(name)).filter((i): i is NonNullable<typeof i> => !!i).map((it) => item(`${pad(`${this.cost(it.priceAt(tier))}G`, 7)}${it.displayName}`, () => {
                        if (this.game.party.gold < this.cost(it.priceAt(tier))) {
                            return info(undefined, `Thou needest ${this.cost(it.priceAt(tier))} gold.`);
                        }
                        if (this.game.party.isInventoryFull()) {
                            return info(undefined, 'Thine item bag is full.');
                        }
                        this.game.party.gold -= this.cost(it.priceAt(tier));
                        this.game.party.addInventoryItem(it);
                        return info(undefined, `Bought ${it.displayName}.`);
                    })),
                    ...(Object.entries(SUPPLY_PRICES) as [SupplyId, number][]).map(([ id, basePrice ]) => [ id, this.cost(basePrice) ] as const).map(([ id, price ]) => item(`${pad(`${price}G`, 7)}${SUPPLIES[id].name} (${remainingToday(this.ledger(), shopId, id)})`.substring(0, 28), () => {
                        if (remainingToday(this.ledger(), shopId, id) <= 0) {
                            return info(undefined, `Sold out of ${SUPPLIES[id].name} until tomorrow (${restockLabel(this.game.story.clock)}).`);
                        }
                        if (this.game.party.gold < price) {
                            return info(undefined, `Thou needest ${price} gold.`);
                        }
                        this.game.party.gold -= price;
                        recordPurchase(this.ledger(), shopId, id);
                        ext.supplies[id] = (ext.supplies[id] ?? 0) + 1;
                        return info(undefined, `Bought ${SUPPLIES[id].name}. ${SUPPLIES[id].description}`);
                    })),
                    ...this.containerOffers('pack'),
                ],
            };
        };
    }

    private sellMenu(): MenuNodeFactory {
        return () => ({
            title: `SELL  ${this.game.party.gold}G`,
            items: this.game.armory.length ? this.game.armory.map((g) => {
                const r = this.game.rarityOf(g);
                const price = sellPrice(this.piece(g), r);
                return item(`${pad(`${price}G`, 7)}${this.gearName(g)}`.substring(0, 26), () => {
                    const idx = this.game.armory.indexOf(g);
                    if (idx < 0) {
                        return info(undefined, 'That piece is gone.');
                    }
                    this.game.armory.splice(idx, 1);
                    this.game.ext.addGold(this.game.party, price);
                    this.buyback.unshift({ ...g, rarity: r, price });
                    this.buyback.splice(10);
                    return info(undefined, `Sold ${rarityName(r)} ${this.gearName(g)} for ${price} gold.`);
                }, rarityColor(r));
            }) : [ item('Thy pack is empty.', () => undefined) ],
        });
    }

    private buybackMenu(): MenuNodeFactory {
        return () => ({
            title: 'BUYBACK',
            items: this.buyback.length ? this.buyback.map((g, i) => item(`${pad(`${g.price}G`, 7)}${this.gearName(g)}`.substring(0, 26), () => {
                if (this.game.party.gold < g.price) {
                    return info(undefined, `Thou needest ${g.price} gold.`);
                }
                this.game.party.gold -= g.price;
                this.buyback.splice(i, 1);
                this.game.armory.push({ slot: g.slot, key: g.key, rarity: g.rarity });
                return info(undefined, `${this.gearName(g)} bought back.`);
            }, rarityColor(g.rarity))) : [ item('Nothing to buy back.', () => undefined) ],
        });
    }

    /** Shown in vendor and shop lists. */
    priceOf(g: OwnedGear): number {
        return gearPrice(this.piece(g), this.game.rarityOf(g));
    }
}
