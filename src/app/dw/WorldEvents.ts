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

    bounties(): Bounty[] {
        const day = timeOfDay(this.clock()).day;
        if (this.state.bounties?.day !== day) {
            const enemies = INSTANCE_ENEMIES.filter((e) => {
                try {
                    return !!this.game.getEnemy(e);
                } catch {
                    return false;
                }
            });
            this.state.bounties = { day, list: dailyBounties(day, this.game.hero.level, enemies.length ? enemies : INSTANCE_ENEMIES) };
        }
        return this.state.bounties.list;
    }

    /** Maybe turn a fight in this region into a WANTED target. */
    bountyEncounter(region: string | undefined, rng: Rng = defaultRng): { enemy: string; options: BattleOptions } | undefined {
        if (!this.hasStory() || !region) {
            return undefined;
        }
        const b = this.bounties().find((x) => x.region === region && !x.claimed);
        if (!b || rng() >= BOUNTY_FIND_CHANCE) {
            return undefined;
        }
        b.found = true;
        return { enemy: b.enemy, options: { scale: b.scale, bossName: `${b.name} ${b.title}`.substring(0, 24), flag: bountyFlag(b) } };
    }

    // ------------------------------------------------------------------------------ hooks

    onVictory(options: BattleOptions, region: string | undefined): string[] {
        if (!this.hasStory()) {
            return [];
        }
        const lines: string[] = [];
        const flag = options.flag ?? '';
        if (flag.startsWith('wanted:')) {
            const b = this.bounties().find((x) => bountyFlag(x) === flag);
            if (b && !b.claimed) {
                b.claimed = true;
                this.state.bountiesClaimed++;
                this.game.ext.addGold(this.game.party, b.gold);
                lines.push(`BOUNTY COLLECTED: ${b.name}! ${b.gold} gold.`, ...this.game.ext.gainExperience(this.game.hero, b.xp));
                if (typeof this.game.trading?.addValor === 'function') {
                    lines.push(this.game.trading.addValor(8));
                }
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
