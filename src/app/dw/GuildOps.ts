/**
 * Guild operations in the game: declare war on a rival guild, the weekly calendar of guild
 * events, and upgrades bought from the guild bank. Everything is written to the guild log
 * (the audit history). See aelmoor/guildOps.ts.
 */
import type { DwGame } from './DwGame';
import type { BattleOptions } from './BattleState';
import { MenuInfo, MenuItem, MenuNodeFactory, MenuResult } from './ExtMenu';
import { playSfx } from './AudioDirector';
import { StatMods, SUBSTATS, addMods } from './systems/stats';
import { GuildState } from './aelmoor/guild';
import {
    GUILD_EVENTS, GUILD_UPGRADES, RIVAL_GUILDS, WAR_COST, WAR_DAYS, WAR_POINTS, activeGuildEvents, guildDailyWarScore, nextGuildEvent, rivalScore,
    upgradeMods, warOver, warSpoils,
} from './aelmoor/guildOps';

const info = (title: string | undefined, ...lines: string[]): MenuInfo => ({ title, lines });
const item = (label: string, run: () => MenuResult, color?: string): MenuItem => ({ label, run, color });
const modsLine = (m: StatMods) => Object.entries(m).map(([ k, v ]) => `${SUBSTATS[k as keyof typeof SUBSTATS].name} +${v}`).join(', ');
const WEEKDAYS = [ 'SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT' ];

export class GuildOps {

    constructor(private readonly game: DwGame, private readonly now: () => Date = () => new Date()) {}

    private get guild(): GuildState | undefined {
        const story = this.game.story as Partial<typeof this.game.story> | undefined;
        return story?.flags ? this.game.community.guild : undefined;
    }

    private day(): number {
        return this.game.community.day();
    }

    private log(g: GuildState, line: string) {
        g.log.unshift(`Day ${this.day()}: ${line}`);
        g.log.length = Math.min(g.log.length, 60);
    }

    mods(): StatMods {
        const g = this.guild;
        if (!g) {
            return {};
        }
        return addMods(upgradeMods(g.upgrades ?? {}), ...activeGuildEvents(this.now()).map((e) => e.mods));
    }

    /** War score for the hero's deeds; ends the war when its days are up. */
    onVictory(o: BattleOptions, boss: boolean): string[] {
        const g = this.guild;
        if (!g?.war) {
            return [];
        }
        const tag = o.endgame ?? '';
        const pts = tag.startsWith('siege') ? WAR_POINTS.siege : tag === 'bg' ? WAR_POINTS.battleground : tag.startsWith('key') ? WAR_POINTS.keystone :
            boss ? WAR_POINTS.boss : WAR_POINTS.kill;
        g.war.ours += pts;
        return this.resolveWar();
    }

    /** Settles a finished war (also when the guild menu opens). */
    resolveWar(): string[] {
        const g = this.guild;
        const w = g?.war;
        if (!g || !w || !warOver(w, this.day())) {
            return [];
        }
        const rival = RIVAL_GUILDS.find((r) => r.id === w.rival) ?? RIVAL_GUILDS[0];
        const ours = w.ours + guildDailyWarScore(g.members.length, g.level) * WAR_DAYS;
        const theirs = rivalScore(rival, WAR_DAYS, `${g.name}:${w.started}`);
        const won = ours > theirs;
        const spoils = warSpoils(won, rival);
        g.warRecord = { won: (g.warRecord?.won ?? 0) + (won ? 1 : 0), lost: (g.warRecord?.lost ?? 0) + (won ? 0 : 1) };
        g.bankGold += spoils.gold;
        g.war = undefined;
        this.log(g, `War with ${rival.name} ${won ? 'WON' : 'lost'} ${ours}-${theirs}.`);
        return [ `The war with ${rival.name} is over: ${won ? 'VICTORY' : 'defeat'} (${ours}-${theirs}).`,
            ...spoils.gold ? [ `${spoils.gold} gold to the guild bank.` ] : [], ...this.game.community.addGuildXp(spoils.guildXp, 'war') ];
    }

    root(): MenuNodeFactory {
        return () => {
            const g = this.guild;
            if (!g) {
                return { title: 'GUILD OPERATIONS', items: [ item('JOIN OR FOUND A GUILD FIRST', () => info(undefined, 'GUILD, HOME & MAIL > GUILD.')) ] };
            }
            const resolved = this.resolveWar();
            return {
                title: 'GUILD OPERATIONS',
                items: [
                    ...resolved.length ? [ item('WAR RESULT', () => info('WAR', ...resolved), 'yellow') ] : [],
                    item(g.war ? `WAR: ${RIVAL_GUILDS.find((r) => r.id === g.war?.rival)?.tag ?? '?'} ${g.war.ours}` : 'DECLARE WAR', () => this.warMenu(g)),
                    item('GUILD CALENDAR', () => this.calendar()),
                    item(`UPGRADES (BANK ${g.bankGold}G)`, () => this.upgradesMenu(g)),
                    item('AUDIT LOG', () => info('GUILD LOG', ...g.log.slice(0, 12))),
                ],
            };
        };
    }

    private warMenu(g: GuildState): MenuNodeFactory {
        return () => {
            const w = g.war;
            if (w) {
                const rival = RIVAL_GUILDS.find((r) => r.id === w.rival) ?? RIVAL_GUILDS[0];
                return {
                    title: `WAR: ${rival.name}`.substring(0, 28),
                    items: [ item('STATUS', () => info(`WAR: ${rival.name}`, `Thy score: ${w.ours} (thy guildmates add ${guildDailyWarScore(g.members.length, g.level)} a day).`,
                        `Ends on day ${w.started + WAR_DAYS} (today is ${this.day()}).`, 'Score: 1 a kill, 15 a boss, 20 a keystone, 25 a battleground, 60 a siege.')) ],
                };
            }
            return {
                title: `DECLARE WAR (${WAR_COST}G BANK)`,
                items: RIVAL_GUILDS.map((r) => item(`<${r.tag}> ${r.name}`.substring(0, 28), () => {
                    if (g.bankGold < WAR_COST) {
                        return info(undefined, `Declaring war costs ${WAR_COST} gold from the guild bank.`);
                    }
                    g.bankGold -= WAR_COST;
                    g.war = { rival: r.id, started: this.day(), ours: 0, theirs: 0 };
                    this.log(g, `${this.game.hero.name} declared war on ${r.name}.`);
                    playSfx(this.game, 'debuff');
                    return info('WAR!', `${g.name} is at war with ${r.name} for ${WAR_DAYS} days.`, 'Every fight thou winnest scores for thy guild.');
                })),
            };
        };
    }

    private calendar(): MenuResult {
        const now = this.now();
        const active = activeGuildEvents(now);
        const next = nextGuildEvent(now);
        return info('GUILD CALENDAR',
            ...active.length ? active.map((e) => `NOW: ${e.name} (${modsLine(e.mods)})`) : [ `Next: ${next.event.name} in ${next.inHours} hours.` ],
            ...GUILD_EVENTS.map((e) => `${WEEKDAYS[e.weekday]} ${e.from}:00-${e.to}:00 ${e.name}`));
    }

    private upgradesMenu(g: GuildState): MenuNodeFactory {
        return () => {
            g.upgrades ??= {};
            const ups = g.upgrades;
            return {
                title: `UPGRADES (BANK ${g.bankGold}G)`,
                items: GUILD_UPGRADES.map((u) => {
                    const rank = ups[u.id] ?? 0;
                    return item(`${u.name} ${rank}/${u.max}${rank < u.max ? ` ${u.cost(rank)}G` : ''}`.substring(0, 28), () => {
                        if (rank >= u.max) {
                            return info(u.name, `Fully built: ${modsLine(upgradeMods({ [u.id]: rank }))}.`);
                        }
                        const cost = u.cost(rank);
                        if (g.bankGold < cost) {
                            return info(u.name, `Rank ${rank + 1} costs ${cost} gold from the guild bank (it has ${g.bankGold}).`, `Each rank: ${modsLine(u.perRank)}.`);
                        }
                        g.bankGold -= cost;
                        ups[u.id] = rank + 1;
                        this.log(g, `${this.game.hero.name} built ${u.name} rank ${rank + 1} (${cost}g).`);
                        playSfx(this.game, 'forge');
                        return info(u.name, `Rank ${rank + 1}: ${modsLine(upgradeMods({ [u.id]: rank + 1 }))} for every member.`);
                    });
                }),
            };
        };
    }
}
