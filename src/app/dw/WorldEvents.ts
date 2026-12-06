/**
 * Runs the living world in the game: scheduled regional events and the WANTED board.
 * See aelmoor/worldEvents.ts.
 */
import type { DwGame } from './DwGame';
import type { BattleOptions } from './BattleState';
import { defaultRng, Rng } from './systems/rng';
import { INSTANCE_ENEMIES } from './systems/instances';
import { getRegion } from './systems/world';
import { timeOfDay } from './aelmoor/features';
import { playSfx } from './AudioDirector';
import {
    ActiveEvent, BOUNTY_FIND_CHANCE, Bounty, WorldState, bountyFlag, contribute, createWorldState, currentEvent, dailyBounties, eventPayout,
    progressFor, upcomingEvents,
} from './aelmoor/worldEvents';
import {
    HuntState, RARE_FIND_CHANCE, RARE_SCALE, RareElite, WEEKLY_FIND_CHANCE, WEEKLY_SCALE, WORLD_BOSS_FIND_CHANCE, WORLD_BOSS_SCALE, WeeklyBounty,
    WorldBossSpawn, claimWorldBoss, createHuntState, enemyFor, rareElites, rareFlag, rareRespawnIn, rareReward, upcomingWorldBosses, weekOf, weeklyBounty,
    weeklyFlag, worldBossAt, worldBossFlag, worldBossReward,
} from './aelmoor/worldHunts';

export interface SpecialEncounter {
    enemy: string;
    options: BattleOptions;
    /** Status line when it appears. */
    message?: string;
}

export class WorldEvents {

    constructor(private readonly game: DwGame) {}

    private hasStory(): boolean {
        return !!(this.game.story as Partial<typeof this.game.story> | undefined)?.flags;
    }

    get state(): WorldState {
        const story = this.game.story;
        story.world ??= createWorldState();
        return story.world;
    }

    private clock(): number {
        return this.game.story.clock;
    }

    // ------------------------------------------------------------------------------ events

    active(): ActiveEvent | undefined {
        return this.hasStory() ? currentEvent(this.clock()) : undefined;
    }

    /** The running event if it is in this region. */
    eventIn(region: string | undefined): ActiveEvent | undefined {
        const e = this.active();
        return e && region && e.region === region ? e : undefined;
    }

    upcoming(): ActiveEvent[] {
        return upcomingEvents(this.clock());
    }

    regionName(id: string): string {
        return getRegion(id)?.name ?? id.toUpperCase();
    }

    /** A one-time status line when a new event starts. */
    announce(): string | undefined {
        const e = this.active();
        if (!e || this.state.announced === e.key) {
            return undefined;
        }
        this.state.announced = e.key;
        return `EVENT: ${e.def.name} in ${this.regionName(e.region)}!`;
    }

    describe(e: ActiveEvent): string[] {
        const p = progressFor(this.state, e);
        const left = Math.max(0, e.end - this.clock());
        return [
            `${e.def.name} in ${this.regionName(e.region)}`,
            e.def.blurb,
            `Goal: ${e.def.objective === 'kills' ? 'defeat' : 'gather'} ${e.def.goal} (${p.progress}/${e.def.goal}${p.done ? ' DONE' : ''})`,
            `Thy share: ${p.mine}. Ends in ${Math.floor(left / 60)}h ${left % 60}m.`,
            e.def.scale > 1 ? `Foes are ${Math.round((e.def.scale - 1) * 100)}% stronger there.` : '',
        ].filter(Boolean);
    }

    /** Stronger foes during an event in this region. */
    eventScale(region: string | undefined): number {
        const e = this.eventIn(region);
        return e?.def.objective === 'kills' ? e.def.scale : 1;
    }

    /** Encounter rate divisor: more fights during invasions. */
    encounterMult(region: string | undefined): number {
        return this.eventIn(region)?.def.encounters ?? 1;
    }

    private payEvent(e: ActiveEvent): string[] {
        const p = progressFor(this.state, e);
        if (!p.done || p.paid) {
            return [];
        }
        p.paid = true;
        this.state.eventsCompleted++;
        const pay = eventPayout(e, p.mine, this.game.hero.level);
        const lines = [ `${e.def.name} COMPLETE! Thy contribution: ${pay.tier}.` ];
        this.game.ext.addGold(this.game.party, pay.gold);
        lines.push(`Event reward: ${pay.gold} gold.`, ...this.game.ext.gainExperience(this.game.hero, pay.xp));
        if (typeof this.game.trading?.addValor === 'function') {
            lines.push(this.game.trading.addValor(pay.valor));
        }
        if (typeof this.game.community?.addGuildXp === 'function') {
            this.game.community.goal('events');
            lines.push(...this.game.community.addGuildXp(40, 'event'));
            this.game.community.mail('EVENT HERALD', `${e.def.name} thanks`, 'For thy part in the event, a token of thanks.', { valor: Math.round(pay.valor / 2) });
        }
        playSfx(this.game, 'questComplete');
        return lines;
    }

    // ------------------------------------------------------------------------------ bounties

    /** Monsters strong enough to dress up as elites, weakest first. */
    private eliteBases(): string[] {
        const enemies = INSTANCE_ENEMIES.filter((e) => {
            try {
                return !!this.game.getEnemy(e);
            } catch {
                return false;
            }
        });
        return enemies.length ? enemies : INSTANCE_ENEMIES;
    }

    get hunts(): HuntState {
        this.state.hunts ??= createHuntState();
        return this.state.hunts;
    }

    worldBoss(): WorldBossSpawn | undefined {
        return this.hasStory() ? worldBossAt(this.clock()) : undefined;
    }

    upcomingBosses(): WorldBossSpawn[] {
        return upcomingWorldBosses(this.clock());
    }

    weekly(): WeeklyBounty {
        const week = weekOf(this.clock());
        if (this.hunts.weekly?.week !== week) {
            this.hunts.weekly = weeklyBounty(week, this.game.hero.level, this.eliteBases());
        }
        return this.hunts.weekly;
    }

    rares(): RareElite[] {
        return rareElites(this.eliteBases());
    }

    /** Minutes until a region's rare is back (0 when it is up). */
    rareRespawn(region: string): number {
        return rareRespawnIn(this.hunts.rareKills[region], this.clock());
    }

    bounties(): Bounty[] {
        const day = timeOfDay(this.clock()).day;
        if (this.state.bounties?.day !== day) {
            this.state.bounties = { day, list: dailyBounties(day, this.game.hero.level, this.eliteBases()) };
        }
        return this.state.bounties.list;
    }

    /**
     * Maybe turn a fight in this region into something special: the world boss, the weekly
     * target, the region's rare or a daily WANTED target, in that order.
     */
    bountyEncounter(region: string | undefined, rng: Rng = defaultRng): SpecialEncounter | undefined {
        if (!this.hasStory() || !region) {
            return undefined;
        }
        const name = (s: string) => s.substring(0, 24);
        const boss = this.worldBoss();
        if (boss?.region === region && !this.hunts.bossesClaimed.includes(boss.key) && rng() < WORLD_BOSS_FIND_CHANCE) {
            const where = getRegion(region);
            const bases = this.eliteBases();
            return {
                enemy: where ? enemyFor(where, bases, 3) : bases[0],
                options: { scale: WORLD_BOSS_SCALE, bossName: name(boss.name), flag: worldBossFlag(boss) },
                message: `WORLD BOSS: ${boss.name}!`,
            };
        }
        const w = this.weekly();
        if (w.region === region && !w.claimed && rng() < WEEKLY_FIND_CHANCE) {
            w.found = true;
            return { enemy: w.enemy, options: { scale: WEEKLY_SCALE, bossName: name(w.name), flag: weeklyFlag(w) }, message: 'The WEEKLY target appears!' };
        }
        const rare = this.rares().find((r) => r.region === region);
        if (rare && this.rareRespawn(region) === 0 && rng() < RARE_FIND_CHANCE) {
            return { enemy: rare.enemy, options: { scale: RARE_SCALE, bossName: name(rare.name), flag: rareFlag(region) }, message: `A rare foe: ${rare.name}!` };
        }
        const b = this.bounties().find((x) => x.region === region && !x.claimed);
        if (!b || rng() >= BOUNTY_FIND_CHANCE) {
            return undefined;
        }
        b.found = true;
        return { enemy: b.enemy, options: { scale: b.scale, bossName: name(`${b.name} ${b.title}`), flag: bountyFlag(b) }, message: 'A WANTED foe appears!' };
    }

    private addValor(n: number): string[] {
        return typeof this.game.trading?.addValor === 'function' ? [ this.game.trading.addValor(n) ] : [];
    }

    private payHunt(flag: string): string[] {
        const lvl = this.game.hero.level;
        const pay = (gold: number, xp: number) => {
            this.game.ext.addGold(this.game.party, gold);
            return this.game.ext.gainExperience(this.game.hero, xp);
        };
        if (flag.startsWith('worldboss:')) {
            const boss = this.worldBoss();
            if (!boss || worldBossFlag(boss) !== flag || !claimWorldBoss(this.hunts, boss)) {
                return [];
            }
            const r = worldBossReward(lvl);
            playSfx(this.game, 'questComplete');
            return [ `WORLD BOSS SLAIN: ${boss.name}! ${r.gold} gold.`, ...pay(r.gold, r.xp), ...this.addValor(r.valor) ];
        }
        if (flag.startsWith('weekly:')) {
            const w = this.weekly();
            if (weeklyFlag(w) !== flag || w.claimed) {
                return [];
            }
            w.claimed = true;
            this.hunts.weekliesClaimed++;
            return [ `WEEKLY BOUNTY: ${w.name}! ${w.gold} gold.`, ...pay(w.gold, w.xp), ...this.addValor(20) ];
        }
        if (flag.startsWith('rare:')) {
            const region = flag.substring(5);
            const rare = this.rares().find((r) => r.region === region);
            if (!rare) {
                return [];
            }
            const first = this.hunts.rareKills[region] === undefined;
            this.hunts.rareKills[region] = this.clock();
            const r = rareReward(lvl, first);
            return [ `RARE SLAIN: ${rare.name}${first ? ' (first time!)' : ''}. ${r.gold} gold.`, ...pay(r.gold, r.xp) ];
        }
        return [];
    }

    // ------------------------------------------------------------------------------ hooks

    onVictory(options: BattleOptions, region: string | undefined): string[] {
        if (!this.hasStory()) {
            return [];
        }
        const lines: string[] = [];
        const flag = options.flag ?? '';
        lines.push(...this.payHunt(flag));
        if (flag.startsWith('wanted:')) {
            const b = this.bounties().find((x) => bountyFlag(x) === flag);
            if (b && !b.claimed) {
                b.claimed = true;
                this.state.bountiesClaimed++;
                this.game.ext.addGold(this.game.party, b.gold);
                lines.push(`BOUNTY COLLECTED: ${b.name}! ${b.gold} gold.`, ...this.game.ext.gainExperience(this.game.hero, b.xp));
                lines.push(...this.addValor(8));
            }
        }
        const e = this.eventIn(region);
        if (e?.def.objective === 'kills' && !options.arena) {
            const help = defaultRng() < 0.5 ? 1 : 0; // other adventurers fight too
            if (contribute(this.state, e, 1, help)) {
                lines.push(...this.payEvent(e));
            } else {
                const p = progressFor(this.state, e);
                lines.push(`${e.def.name}: ${p.progress}/${e.def.goal}.`);
            }
        }
        return lines;
    }

    onGather(region: string | undefined): string[] {
        const e = this.eventIn(region);
        if (e?.def.objective !== 'gather') {
            return [];
        }
        return contribute(this.state, e, 1, defaultRng() < 0.4 ? 1 : 0) ? this.payEvent(e) : [ `${e.def.name}: ${progressFor(this.state, e).progress}/${e.def.goal}.` ];
    }
}
