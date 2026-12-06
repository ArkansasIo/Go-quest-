/**
 * Menus for the guild, housing, the mailbox, faction services, world events and the WANTED
 * board.
 */
import type { DwGame } from './DwGame';
import { MenuInfo, MenuItem, MenuNodeFactory, MenuResult } from './ExtMenu';
import { Community } from './Community';
import { WorldEvents } from './WorldEvents';
import { FACTIONS, FactionId, factionStanding } from './systems/factions';
import { hashString, pick, seededRng } from './systems/rng';
import { GOAL_NAMES, GUILD_FOUND_COST, GUILD_PERKS, GuildMember, MAX_GUILD_LEVEL, guildXpFor } from './aelmoor/guild';
import { HOUSE_COST, MAX_ROOM_LEVEL, ROOMS, dailyYield, roomLevel, trophyBonus, upgradeCost } from './aelmoor/housing';
import { describeAttachment, unreadCount } from './aelmoor/mail';
import { factionForRegion } from './aelmoor/factionServices';
import { BossKind, MECHANICS, bossMechanics } from './aelmoor/encounters';
import { SIZES_FOR, groupRarityBonus } from './aelmoor/groups';
import { ARCH_BOSSES } from './aelmoor/worldBosses';
import { INSTANCE_COUNTS, InstanceDef, InstanceKind, availableInstances, instanceBoss, instanceClearGold, isLockedOut } from './systems/instances';

const info = (title: string | undefined, ...lines: string[]): MenuInfo => ({ title, lines });
const item = (label: string, run: () => MenuResult, color?: string): MenuItem => ({ label, run, color });
const pad = (text: string, width: number): string => text.length >= width ? text.substring(0, width) : text + ' '.repeat(width - text.length);

const GUILD_WORDS_A = [ 'LANTERN', 'EMBER', 'IRON', 'SILVER', 'DAWN', 'STORM', 'OAK', 'RAVEN', 'STAR', 'WOLF' ];
const GUILD_WORDS_B = [ 'BEARERS', 'GUARD', 'COMPANY', 'ORDER', 'WARDENS', 'BLADES', 'CIRCLE', 'LEGION', 'HAND', 'PACT' ];

export class CommunityMenus {

    constructor(private readonly game: DwGame, private readonly addHerbs: (n: number) => number) {}

    private get c(): Community {
        return this.game.community;
    }

    private get w(): WorldEvents {
        return this.game.worldEvents;
    }

    // ------------------------------------------------------------------------------ guild

    guildRoot(): MenuNodeFactory {
        return () => {
            const news = this.c.refreshGuild();
            const g = this.c.guild;
            if (!g) {
                const rng = seededRng(hashString(`guildnames:${this.game.hero.name}`));
                const names = Array.from({ length: 6 }, () => `${pick(rng, GUILD_WORDS_A)} ${pick(rng, GUILD_WORDS_B)}`);
                return {
                    title: 'GUILD',
                    items: [
                        ...[ ...new Set(names) ].map((n) => item(`FOUND: ${n}`, () => info(undefined, this.c.found(n)))),
                        item('ABOUT GUILDS', () => info('GUILDS', `Founding costs ${GUILD_FOUND_COST} gold.`,
                            'Recruit adventurers, level the guild to 25 for perks, keep a guild bank and finish weekly goals.',
                            'Thy guildmates are simulated and play while thou art away.')),
                    ],
                };
            }
            const lvlLine = g.level >= MAX_GUILD_LEVEL ? 'MAX' : `${g.xp}/${guildXpFor(g.level)}`;
            return {
                title: `<${g.tag}> ${g.name}`.substring(0, 24),
                items: [
                    item(`LEVEL ${g.level}  XP ${lvlLine}`, () => info(g.name, `Guild level ${g.level}. ${lvlLine} XP.`, `Message of the day: ${g.motd}`, ...news)),
                    item(`ROSTER (${g.members.length + 1})`, () => this.rosterMenu()),
                    item('RECRUIT', () => this.recruitMenu()),
                    item('OPERATIONS (WAR, EVENTS, UPGRADES)', () => this.game.guildOps.root()),
                    item('WEEKLY GOALS', () => this.goalsMenu()),
                    item(`GUILD BANK ${g.bankGold}G`, () => this.guildBankMenu()),
                    item('PERKS', () => info('GUILD PERKS', ...GUILD_PERKS.map((p) => `${p.level <= g.level ? '*' : ' '} L${p.level} ${p.name}`))),
                    item('GUILD LOG', () => info('GUILD LOG', ...g.log.slice(0, 8))),
                    item('DISBAND GUILD', () => () => ({
                        title: 'DISBAND?',
                        items: [ item('YES, DISBAND', () => info(undefined, this.c.disband())), item('NO', () => 'close') ],
                    }), 'blue'),
                ],
            };
        };
    }

    private memberLabel(m: GuildMember): string {
        return `${pad(m.name, 12)} ${pad(m.rank, 8)} L${m.level}`;
    }

    private rosterMenu(): MenuNodeFactory {
        return () => {
            const g = this.c.guild;
            return {
                title: 'ROSTER',
                items: [
                    item(`${pad(this.game.hero.name.toUpperCase(), 12)} GUILD MASTER`, () => info(undefined, 'That is thee.')),
                    ...(g?.members ?? []).map((m) => item(this.memberLabel(m), () => () => ({
                        title: m.name,
                        items: [
                            item('DETAILS', () => info(m.name, `${m.rank}, level ${m.level}`, `Adds ${m.activity} guild XP a day.`, `Joined on day ${m.joinedDay}.`)),
                            item('PROMOTE', () => info(undefined, this.c.promote(m))),
                            item('DEMOTE', () => info(undefined, this.c.demote(m))),
                            item('REMOVE', () => info(undefined, this.c.kick(m))),
                        ],
                    }))),
                ],
            };
        };
    }

    private recruitMenu(): MenuNodeFactory {
        return () => ({
            title: 'RECRUITS TODAY',
            items: this.c.recruits().map((m) => item(this.memberLabel(m), () => info(undefined, this.c.recruit(m)))),
        });
    }

    private goalsMenu(): MenuNodeFactory {
        return () => {
            const goals = this.c.guild?.weekly?.goals ?? [];
            return {
                title: 'WEEKLY GUILD GOALS',
                items: goals.map((goal, i) => item(`${goal.claimed ? '*' : goal.progress >= goal.goal ? '!' : ' '}${pad(GOAL_NAMES[goal.kind], 20)} ${goal.progress}/${goal.goal}`,
                    () => info(undefined, ...this.c.claimGoal(i)))),
            };
        };
    }

    private guildBankMenu(): MenuNodeFactory {
        return () => ({
            title: `GUILD BANK ${this.c.guild?.bankGold ?? 0}G`,
            items: [ 100, 500, 1000 ].flatMap((n) => [
                item(`DEPOSIT ${n}`, () => info(undefined, this.c.deposit(n))),
                item(`WITHDRAW ${n}`, () => info(undefined, this.c.withdraw(n))),
            ]),
        });
    }

    // ------------------------------------------------------------------------------ housing

    housingRoot(): MenuNodeFactory {
        return () => {
            const h = this.c.house;
            if (!h) {
                return {
                    title: 'HOUSING',
                    items: [
                        item(`BUY A HOUSE HERE ${HOUSE_COST}G`, () => info(undefined, this.c.buyHouseHere())),
                        item('ABOUT HOUSING', () => info('HOUSING', 'Buy a house in any town or village, then build rooms:',
                            ...ROOMS.map((r) => `${r.name}: ${r.blurb}`))),
                    ],
                };
            }
            const y = dailyYield(h, this.c.day());
            return {
                title: `HOUSE IN ${h.townName}`.substring(0, 24),
                items: [
                    item(this.c.atHome() ? 'REST IN THY BED' : `REST (AT ${h.townName})`.substring(0, 26), () => info(undefined, ...this.c.rest())),
                    item(`COLLECT (${y.herbs + y.gardenMaterials + y.workshopMaterials})`, () => info(undefined, ...this.c.harvest(this.addHerbs))),
                    ...ROOMS.map((r) => {
                        const lvl = roomLevel(h, r.id);
                        const cost = upgradeCost(h, r.id);
                        return item(`${pad(r.name, 12)} ${lvl}/${MAX_ROOM_LEVEL} ${cost ? `${cost}G` : 'MAX'}`, () => () => ({
                            title: r.name,
                            items: [
                                item('ABOUT', () => info(r.name, r.blurb, `Level ${lvl}/${MAX_ROOM_LEVEL}.`,
                                    r.id === 'trophy' ? `Trophies: ${this.c.trophies()}. Bonus: +${trophyBonus(h, this.c.trophies())}% damage.` : '')),
                                cost ? item(lvl ? `UPGRADE ${cost}G` : `BUILD ${cost}G`, () => info(undefined, this.c.upgrade(r.id)), 'blue') :
                                    item('FULLY UPGRADED', () => undefined),
                            ],
                        }));
                    }),
                    item(h.wellRested ? `WELL RESTED (${h.wellRested})` : 'NOT RESTED', () => info(undefined, 'WELL RESTED gives +10% XP per fight.')),
                ],
            };
        };
    }

    // ------------------------------------------------------------------------------ mail

    mailRoot(): MenuNodeFactory {
        return () => {
            const box = this.c.mailbox;
            if (!box.letters.length) {
                return { title: 'MAILBOX', items: [ item('NO MAIL', () => info(undefined, 'Rewards from thy guild, factions and events arrive here.')) ] };
            }
            return {
                title: `MAILBOX (${unreadCount(box)} NEW)`,
                items: box.letters.map((l) => item(`${l.read ? ' ' : '*'}${pad(l.from, 12)} ${l.subject}`.substring(0, 28), () => {
                    l.read = true;
                    return () => ({
                        title: l.subject.substring(0, 22),
                        items: [
                            item('READ', () => info(l.subject, `From: ${l.from} (day ${l.day})`, l.body, `Attached: ${describeAttachment(l.attach)}`)),
                            l.attach && !l.claimed ? item('COLLECT', () => info(undefined, this.c.claimLetter(l)), 'blue') : item('NOTHING TO COLLECT', () => undefined),
                        ],
                    });
                })),
            };
        };
    }

    // ------------------------------------------------------------------------------ factions

    factionServices(): MenuNodeFactory {
        return () => {
            const local = factionForRegion(this.game.currentRegion());
            return {
                title: 'FACTION SERVICES',
                items: [
                    item(`CHAMPION: ${this.c.state.champion ? FACTIONS.find((f) => f.id === this.c.state.champion)?.name.toUpperCase() ?? '' : 'NONE'}`.substring(0, 28),
                        () => this.championMenu()),
                    item(`LOCAL DISCOUNT ${this.c.vendorDiscount()}%`, () => info(undefined,
                        local ? `Vendors here belong to the ${FACTIONS.find((f) => f.id === local)?.name ?? local}.` : 'No faction holds this place.',
                        'Friendly 5%, Honored 10%, Revered 15%, Exalted 20%.')),
                    ...FACTIONS.map((f) => item(`${pad(f.name.toUpperCase(), 18)} QM`, () => this.quartermasterMenu(f.id))),
                ],
            };
        };
    }

    private championMenu(): MenuNodeFactory {
        return () => ({
            title: 'CHAMPION A FACTION',
            items: [
                ...this.c.state.tabards.map((id) => item(FACTIONS.find((f) => f.id === id)?.name.toUpperCase() ?? id, () => info(undefined, this.c.champion(id)))),
                item('TAKE OFF TABARD', () => info(undefined, this.c.champion(undefined))),
                item('ABOUT', () => info('CHAMPIONING', 'Buy a tabard from a quartermaster (Friendly).',
                    'While worn, every victory anywhere earns that faction reputation (bosses more).')),
            ],
        });
    }

    private quartermasterMenu(faction: FactionId): MenuNodeFactory {
        return () => {
            const rep = this.game.ext.factionReputation(faction);
            return {
                title: `QM ${factionStanding(rep)}`,
                items: this.c.quartermasterGoods(faction).map((e) => item(`${pad(`${e.price}G`, 6)}${e.good.name}`.substring(0, 28),
                    () => e.unlocked ? info(undefined, this.c.buyFromQuartermaster(faction, e.good.id)) : info(undefined, `Requires ${e.good.standing}.`),
                    e.unlocked ? undefined : 'blue')),
            };
        };
    }

    // ------------------------------------------------------------------------------ journal

    journalRoot(): MenuNodeFactory {
        return () => ({
            title: 'ADVENTURE JOURNAL',
            items: [
                ...(Object.keys(INSTANCE_COUNTS) as InstanceKind[]).map((kind) => item(`${kind.toUpperCase()}S`, () => this.journalList(kind))),
                item('ARCH-BOSSES', () => () => ({
                    title: 'ARCH-BOSSES',
                    items: ARCH_BOSSES.map((b) => item(b.name.toUpperCase().substring(0, 26), () => this.mechanicsInfo(b.name, 'arch', [ b.title ]))),
                })),
                item('ABOUT MECHANICS', () => info('BOSS MECHANICS', ...Object.values(MECHANICS).map((m) => `${m.name}: ${m.hint}`))),
            ],
        });
    }

    private journalList(kind: InstanceKind): MenuNodeFactory {
        return () => ({
            title: `${kind.toUpperCase()} JOURNAL`,
            items: availableInstances(kind, this.game.hero.level).map((inst) => {
                const rec = this.game.ext.save.instances[inst.id];
                return item(`${rec?.clears ? '*' : ' '}${pad(inst.name, 20)} ${inst.level}`, () => this.journalEntry(inst));
            }),
        });
    }

    private journalEntry(inst: InstanceDef): MenuInfo {
        const boss = instanceBoss(inst);
        const rec = this.game.ext.save.instances[inst.id];
        const locked = isLockedOut(this.game.ext.save.lockouts, inst);
        const sizes = SIZES_FOR[inst.kind];
        const extra = [
            `${inst.kind.toUpperCase()} level ${inst.level}. ${inst.stages} fights, then the boss.`,
            `Group sizes: ${sizes.join(', ')}. Loot rarity +${groupRarityBonus(12)} in raids of 12, +${groupRarityBonus(6)} with 6.`,
            `First clear chest: ${instanceClearGold(inst)} gold. Cleared ${rec?.clears ?? 0} times.`,
            inst.kind === 'raid' ? locked ? 'LOCKED until next week.' : 'Raid lockout: one clear per week.' : '',
        ];
        return this.mechanicsInfo(boss.name, inst.kind === 'raid' ? 'raid' : 'boss', extra);
    }

    private mechanicsInfo(name: string, kind: BossKind, extra: string[]): MenuInfo {
        const mechanics = bossMechanics(name, kind).map((id) => MECHANICS[id]);
        return info(name.toUpperCase().substring(0, 24),
            ...extra.filter(Boolean),
            ...mechanics.map((m) => `${m.name}: ${m.hint} ${m.role}`),
            'Tanks hold its attention; healers keep the group up; damage dealers race the enrage.');
    }

    // ------------------------------------------------------------------------------ world events

    worldRoot(): MenuNodeFactory {
        return () => {
            const e = this.w.active();
            return {
                title: 'WORLD EVENTS',
                items: [
                    item(e ? `NOW: ${e.def.name} ${this.w.regionName(e.region)}`.substring(0, 28) : 'NO EVENT RIGHT NOW', () => e ? info(e.def.name, ...this.w.describe(e)) :
                        info(undefined, 'Check the schedule for the next one.')),
                    item('SCHEDULE', () => info('COMING UP', ...this.w.upcoming().map((x) => {
                        const t = x.start % 1440;
                        return `Day ${Math.floor(x.start / 1440) + 1} ${String(Math.floor(t / 60)).padStart(2, '0')}:00 ${x.def.name} - ${this.w.regionName(x.region)}`;
                    }))),
                    item('WORLD BOSSES', () => this.worldBossInfo()),
                    item('WANTED BOARD', () => this.wantedMenu()),
                    item('WEEKLY TARGET', () => this.weeklyInfo()),
                    item('RARE HUNTS', () => this.raresMenu()),
                    item('RECORD', () => {
                        const h = this.w.hunts;
                        return info('WORLD RECORD', `Events completed: ${this.w.state.eventsCompleted}`, `Bounties collected: ${this.w.state.bountiesClaimed}`,
                            `Weekly targets: ${h.weekliesClaimed}`, `World bosses slain: ${h.worldBossKills}`,
                            `Rares felled: ${Object.keys(h.rareKills).length}/${this.w.rares().length}`);
                    }),
                ],
            };
        };
    }

    private clockText(minute: number): string {
        const t = minute % 1440;
        return `Day ${Math.floor(minute / 1440) + 1} ${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
    }

    private worldBossInfo(): MenuInfo {
        const now = this.w.worldBoss();
        const claimed = this.w.hunts.bossesClaimed;
        return info('WORLD BOSSES',
            now ? `UP NOW: ${now.name} in ${this.w.regionName(now.region)}${claimed.includes(now.key) ? ' (SLAIN)' : ''}` : 'No world boss is up right now.',
            ...this.w.upcomingBosses().filter((b) => b.key !== now?.key).map((b) => `${this.clockText(b.start)} ${b.name} - ${this.w.regionName(b.region)}`),
            'Bosses rise at 12:00 and 20:00 for two hours.',
            'Fight in that region to meet one (about 1 fight in 4).');
    }

    private weeklyInfo(): MenuInfo {
        const b = this.w.weekly();
        return info(b.name, b.title,
            `Prowls: ${this.w.regionName(b.region)}.`,
            `Reward: ${b.gold} gold, ${b.xp} XP, 20 Valor.`,
            b.claimed ? 'COLLECTED. A new target comes next week.' : b.found ? 'Spotted! Keep fighting there.' : 'Rare to find: about 1 fight in 16 there.');
    }

    private raresMenu(): MenuNodeFactory {
        return () => ({
            title: 'RARE HUNTS',
            items: this.w.rares().map((r) => {
                const wait = this.w.rareRespawn(r.region);
                const felled = this.w.hunts.rareKills[r.region] !== undefined;
                return item(`${felled ? '*' : ' '}${pad(r.name, 10)} ${wait ? 'GONE' : 'UP'}`, () => info(r.name,
                    `Haunts: ${this.w.regionName(r.region)}.`,
                    wait ? `Slain. Back in ${Math.floor(wait / 60)}h ${wait % 60}m.` : 'Out there now (about 1 fight in 25).',
                    felled ? 'In thy hunt log.' : 'First kill pays double.'));
            }),
        });
    }

    private wantedMenu(): MenuNodeFactory {
        return () => ({
            title: 'WANTED',
            items: this.w.bounties().map((b) => item(`${b.claimed ? '*' : ' '}${pad(b.name, 11)} ${this.w.regionName(b.region)}`.substring(0, 28), () => info(`${b.name} ${b.title}`,
                `Last seen: ${this.w.regionName(b.region)}.`,
                `Reward: ${b.gold} gold, ${b.xp} XP, 8 Valor.`,
                b.claimed ? 'COLLECTED.' : b.found ? 'Spotted! Keep fighting in that region.' : 'Fight in that region to find it (about 1 fight in 10).'))),
        });
    }
}
