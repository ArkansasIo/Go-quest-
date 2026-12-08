/**
 * Menus for trading (market, vendors, exchange, trade codes), the PvP arena, and weapon
 * mastery trees.
 */
import type { DwGame } from './DwGame';
import { MenuInfo, MenuItem, MenuNodeFactory, MenuResult } from './ExtMenu';
import { Trading } from './Trading';
import {
    ARENA_RANKS, Currency, ExchangeId, MARKET_FEE, MAX_LISTINGS, TradeItem, arenaRank, exchangeRate, vendorGoods,
} from './aelmoor/trading';
import { WEAPON_CLASS_LIST , describeMods } from './aelmoor/gearSystem';
import { MASTERY_MAX, masteryLevel, masteryXpFor } from './aelmoor/features';
import {
    MASTERY_BRANCHES, MASTERY_NODES, SPEC_LEVELS, TIER_REQUIREMENT, WeaponTree, branchPoints, canRankUp, chooseSpec, createWeaponTree,
    describeNodeValue, masteryPoints, pointsSpent, rankUp, resetCost, resetTree, specsFor, WEAPON_FAMILY,
} from './aelmoor/mastery';

const info = (title: string | undefined, ...lines: string[]): MenuInfo => ({ title, lines });
const item = (label: string, run: () => MenuResult, color?: string): MenuItem => ({ label, run, color });
const pad = (text: string, width: number): string => text.length >= width ? text.substring(0, width) : text + ' '.repeat(width - text.length);

export class TradeMenus {

    constructor(private readonly game: DwGame) {}

    private get tr(): Trading {
        return this.game.trading;
    }

    private atGatehall(): boolean {
        return this.game.getMap().name === 'gatehall' || this.game.workshop.atSettlement();
    }

    // ------------------------------------------------------------------------------ trade root

    tradeRoot(): MenuNodeFactory {
        return () => {
            const s = this.tr.state;
            return {
                title: 'TRADE',
                items: [
                    item('MARKET', () => this.marketMenu()),
                    item(`VALOR VENDOR (${s.valor})`, () => this.vendorMenu('valor')),
                    item(`HONOR VENDOR (${s.honor})`, () => this.vendorMenu('honor')),
                    item('EXCHANGE', () => this.exchangeMenu()),
                    item('TRADE CODES', () => this.codesMenu()),
                    item('ABOUT', () => info('TRADING',
                        'PvE (rifts, bosses, instances, quests) pays Valor. The PvP arena pays Honor.',
                        'The market is stocked by other adventurers each day. List thy goods; they sell over time.',
                        'Trade codes let thee give an item or gold to another real player.')),
                ],
            };
        };
    }

    private marketMenu(): MenuNodeFactory {
        return () => {
            const s = this.tr.state;
            return {
                title: `MARKET  ${this.game.party.gold}G`,
                items: [
                    item('BUY', () => this.buyMenu()),
                    item(`SELL (${s.mine.length}/${MAX_LISTINGS})`, () => this.sellMenu()),
                    item('MY LISTINGS', () => this.listingsMenu()),
                    item(`MAILBOX ${s.mailboxGold}G`, () => info('MAILBOX', this.tr.collect(), ...s.mailbox.slice(-5)), s.mailboxGold ? 'statIncrease' : undefined),
                ],
            };
        };
    }

    private buyMenu(): MenuNodeFactory {
        return () => {
            const listings = this.tr.market();
            return {
                title: 'TODAY\'S LISTINGS',
                items: listings.length ? listings.map((l) => {
                    const value = this.tr.value(l);
                    const deal = l.price <= value * 0.95;
                    return item(`${pad(`${l.price}G`, 7)}${this.tr.itemName(l)}`.substring(0, 24), () => () => ({
                        title: this.tr.itemName(l).substring(0, 22),
                        items: [
                            item(`BUY FOR ${l.price}G`, () => info(undefined, this.tr.buy(l.id)), 'blue'),
                            item(`SELLER ${l.seller}`, () => undefined),
                            item(`MARKET VALUE ${value}G`, () => undefined, deal ? 'statIncrease' : undefined),
                        ],
                    }), deal ? 'statIncrease' : undefined);
                }) : [ item('Sold out. Come back tomorrow.', () => undefined) ],
            };
        };
    }

    private sellMenu(): MenuNodeFactory {
        return () => ({
            title: 'SELL WHAT?',
            items: this.tr.tradeables().map((t) => item(this.tr.itemName(t).substring(0, 27), () => this.priceMenu(t))),
        });
    }

    private priceMenu(t: TradeItem): MenuNodeFactory {
        return () => {
            const stack: TradeItem = t.kind === 'gear' ? { ...t, count: 1 } : t;
            const value = this.tr.value(stack);
            return {
                title: `VALUE ${value}G`,
                items: [ 0.8, 1, 1.25, 1.5, 2 ].map((m) => {
                    const price = Math.max(1, Math.round(value * m));
                    return item(`ASK ${price}G (${Math.round(m * 100)}%)`, () => info(undefined, this.tr.list(stack, price),
                        `A ${MARKET_FEE * 100}% fee is taken when it sells.`), m <= 1 ? 'statIncrease' : m >= 1.5 ? 'statDecrease' : undefined);
                }),
            };
        };
    }

    private listingsMenu(): MenuNodeFactory {
        return () => {
            const mine = this.tr.state.mine;
            return {
                title: 'MY LISTINGS',
                items: mine.length ? mine.map((l) => item(`${pad(`${l.price}G`, 7)}${this.tr.itemName(l)}`.substring(0, 24), () => info(undefined, this.tr.cancel(l.id)))) :
                    [ item('Nothing listed.', () => undefined) ],
            };
        };
    }

    private vendorMenu(currency: Currency): MenuNodeFactory {
        return () => {
            const s = this.tr.state;
            return {
                title: `${currency === 'valor' ? 'VALOR' : 'HONOR'} ${currency === 'valor' ? s.valor : s.honor}`,
                items: vendorGoods(currency).map((g) => item(`${pad(String(g.cost), 4)}${g.name}`.substring(0, 24), () => {
                    if (!this.atGatehall()) {
                        return info(undefined, 'Vendors trade in towns and the Gatehall.');
                    }
                    return info(undefined, this.tr.buyGood(g));
                }, (currency === 'valor' ? s.valor : s.honor) >= g.cost ? 'blue' : undefined)),
            };
        };
    }

    private exchangeMenu(): MenuNodeFactory {
        return () => {
            const s = this.tr.state;
            const lvl = this.game.hero.level;
            const row = (id: ExchangeId, from: string, to: string) => {
                const r = exchangeRate(id, lvl);
                return item(`${r.pay} ${from} -> ${r.get} ${to}`, () => info(undefined, this.tr.exchange(id)));
            };
            return {
                title: `V${s.valor} H${s.honor}`,
                items: [ row('valorToGold', 'VALOR', 'G'), row('honorToGold', 'HONOR', 'G'), row('valorToHonor', 'VALOR', 'HONOR'), row('honorToValor', 'HONOR', 'VALOR') ],
            };
        };
    }

    private codesMenu(): MenuNodeFactory {
        return () => ({
            title: 'TRADE CODES',
            items: [
                item('GIVE AN ITEM', () => () => ({
                    title: 'GIVE WHAT?',
                    items: this.tr.tradeables().map((t) => item(this.tr.itemName(t).substring(0, 27), () => this.showCode(t))),
                })),
                item('GIVE 100 GOLD', () => this.showCode({ kind: 'material', ref: '', count: 0 }, 100)),
                item('GIVE 1000 GOLD', () => this.showCode({ kind: 'material', ref: '', count: 0 }, 1000)),
                item('REDEEM A CODE', () => {
                    const code = typeof window !== 'undefined' && typeof window.prompt === 'function' ? window.prompt('Paste a trade code from another player:') : null;
                    return info(undefined, code ? this.tr.redeemCode(code) : 'No code entered.');
                }, 'blue'),
                item('HOW IT WORKS', () => info('TRADE CODES', 'Giving packs the item (or gold) into a code and takes it from thee.',
                    'The code is copied to the clipboard and shown in the browser console.',
                    'The other player chooses REDEEM A CODE and pastes it. Each code works once.')),
            ],
        });
    }

    private showCode(t: TradeItem, gold = 0): MenuInfo {
        const result = this.tr.createCode(t, gold);
        if (!result.ok || !result.code) {
            return info(undefined, result.message);
        }
        try {
            void navigator.clipboard?.writeText(result.code);
        } catch {
            // clipboard unavailable
        }

        console.info(`Aelmoor trade code: ${result.code}`);
        return info('TRADE CODE', 'Copied to the clipboard (and in the console):', result.code.substring(0, 60) + (result.code.length > 60 ? '...' : ''));
    }

    // ------------------------------------------------------------------------------ arena

    arenaRoot(): MenuNodeFactory {
        return () => {
            const a = this.tr.state.arena;
            return {
                title: `ARENA ${arenaRank(a.rating)} ${a.rating}`,
                items: [
                    item('DUEL A RIVAL', () => this.rivalsMenu(), 'blue'),
                    item(`HONOR VENDOR (${this.tr.state.honor})`, () => this.vendorMenu('honor')),
                    item('RECORD', () => info('ARENA RECORD', `Rating ${a.rating} (${arenaRank(a.rating)}), best ${a.best}`,
                        `Wins ${a.wins}  Losses ${a.losses}`, `Honor ${this.tr.state.honor}`,
                        `Ranks: ${ARENA_RANKS.map(([ r, n ]) => `${n} ${r}`).join(', ')}`)),
                    item('ABOUT', () => info('THE ARENA', 'Rivals are other adventurers whose strength matches thine.',
                        'Win for Honor and rating; lose and thou only yieldest (no death).',
                        'Eight new rivals each day. Each can be beaten once a day.')),
                ],
            };
        };
    }

    private rivalsMenu(): MenuNodeFactory {
        return () => {
            const a = this.tr.state.arena;
            return {
                title: 'RIVALS',
                items: this.tr.rivals().map((r) => {
                    const beaten = a.beaten.includes(r.id);
                    return item(`${beaten ? '*' : ' '}${pad(r.name, 13)}${r.rating}`, () => () => ({
                        title: r.name.substring(0, 22),
                        items: [
                            item(`${r.weapon.toUpperCase()} LV ${r.level}`, () => undefined),
                            item(`RATING ${r.rating} ${arenaRank(r.rating)}`, () => undefined),
                            beaten ? item('Beaten today.', () => undefined, 'statIncrease') :
                                item('FIGHT', () => {
                                    if (this.game.getMap().name !== 'gatehall') {
                                        return info(undefined, 'Duels are fought at the Gatehall arena.');
                                    }
                                    return this.tr.fight(r) ? 'close' : info(undefined, 'Not today.');
                                }, 'statDecrease'),
                        ],
                    }), beaten ? 'statIncrease' : r.rating > a.rating + 100 ? 'statDecrease' : undefined);
                }),
            };
        };
    }

    // ------------------------------------------------------------------------------ weapon mastery

    private tree(cls: string): WeaponTree {
        const story = this.game.story;
        story.weaponTrees ??= {};
        story.weaponTrees[cls] ??= createWeaponTree();
        return story.weaponTrees[cls];
    }

    masteryRoot(): MenuNodeFactory {
        return () => {
            const story = this.game.story;
            const current = this.game.weaponClass();
            return {
                title: `MASTERY 1-${MASTERY_MAX}`,
                items: WEAPON_CLASS_LIST.map((cls) => {
                    const level = masteryLevel(story.mastery[cls] ?? 0);
                    const t = story.weaponTrees?.[cls];
                    const free = masteryPoints(level) - (t ? pointsSpent(t) : 0);
                    return item(`${cls === current ? '>' : ' '}${pad(cls, 14)}${String(level).padStart(3)}${free > 0 ? ' +' : ''}`, () => this.classMenu(cls),
                        level >= MASTERY_MAX ? 'statIncrease' : free > 0 ? 'blue' : undefined);
                }),
            };
        };
    }

    private classMenu(cls: string): MenuNodeFactory {
        return () => {
            const xp = this.game.story.mastery[cls] ?? 0;
            const level = masteryLevel(xp);
            const t = this.tree(cls);
            const free = masteryPoints(level) - pointsSpent(t);
            return {
                title: `${cls.toUpperCase()} ${level}`.substring(0, 22),
                items: [
                    item('PROGRESS', () => info(cls.toUpperCase(), `Mastery ${level}/${MASTERY_MAX}  (${WEAPON_FAMILY[cls] ?? ''} family)`,
                        level < MASTERY_MAX ? `XP ${xp}/${masteryXpFor(level + 1)}` : 'Mastered.',
                        `Points: ${pointsSpent(t)} spent, ${free} free`,
                        'Earn mastery XP by winning battles with this weapon.')),
                    ...MASTERY_BRANCHES.map((b) => item(`${b} (${branchPoints(t, b)})`, () => this.branchMenu(cls, b), free > 0 ? 'blue' : undefined)),
                    item('SPECIALIZATIONS', () => this.specMenu(cls)),
                    item(`RESET (${resetCost(t)}G)`, () => {
                        const cost = resetCost(t);
                        if (this.game.party.gold < cost) {
                            return info(undefined, `A reset costs ${cost} gold.`);
                        }
                        this.game.party.gold -= cost;
                        resetTree(t);
                        this.game.ext.applyDerived(this.game.hero);
                        return info(undefined, 'Mastery points refunded.');
                    }, 'statDecrease'),
                ],
            };
        };
    }

    private branchMenu(cls: string, branch: typeof MASTERY_BRANCHES[number]): MenuNodeFactory {
        return () => {
            const t = this.tree(cls);
            const level = masteryLevel(this.game.story.mastery[cls] ?? 0);
            return {
                title: `${branch} ${masteryPoints(level) - pointsSpent(t)} FREE`,
                items: MASTERY_NODES.filter((n) => n.branch === branch).map((n) => {
                    const rank = t.nodes[n.id] ?? 0;
                    const ok = canRankUp(t, n.id, level).ok;
                    const locked = branchPoints(t, branch) < TIER_REQUIREMENT[n.tier];
                    return item(`${pad(n.name, 13)}${String(rank).padStart(2)}/${n.maxRank} ${describeNodeValue(n, rank)}`, () => {
                        const msg = rankUp(t, n.id, level);
                        this.game.ext.applyDerived(this.game.hero);
                        return info(undefined, msg, `Next rank: ${describeNodeValue(n, Math.min(n.maxRank, rank + 1))}`);
                    }, locked ? 'statDecrease' : ok ? 'blue' : undefined);
                }),
            };
        };
    }

    private specMenu(cls: string): MenuNodeFactory {
        return () => {
            const t = this.tree(cls);
            const level = masteryLevel(this.game.story.mastery[cls] ?? 0);
            const specs = specsFor(cls);
            return {
                title: 'SPECIALIZATIONS',
                items: SPEC_LEVELS.flatMap((lv, i) => specs[i].map((spec, c) => {
                    const chosen = t.specs[i] === c;
                    return item(`${chosen ? '*' : ' '}${lv} ${spec.name}`.substring(0, 27), () => () => ({
                        title: spec.name.substring(0, 22),
                        items: [
                            item(spec.text, () => undefined),
                            item(describeMods(spec.mods).substring(0, 27) || '-', () => undefined),
                            item(chosen ? 'CHOSEN' : 'CHOOSE', () => {
                                const msg = chooseSpec(t, i, c, level);
                                this.game.ext.applyDerived(this.game.hero);
                                return info(undefined, msg);
                            }, level >= lv ? 'blue' : 'statDecrease'),
                        ],
                    }), chosen ? 'statIncrease' : level < lv ? 'statDecrease' : undefined);
                })),
            };
        };
    }
}
