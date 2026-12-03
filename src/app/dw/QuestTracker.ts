/**
 * Runs the campaign in the game: keeps the current main quests in the log, counts kills,
 * notices finished objectives, rolls D20 ability checks, starts story-boss fights and pays
 * out rewards.
 */
import type { DwGame } from './DwGame';
import { ActDef, QuestDef, QuestLog, QuestProgress, QuestWorld, MAX_SIDE_QUESTS, actDone, campaign, countKill, createQuestLog,
    currentMainQuests, getAct, getQuest, objectiveProgress, questComplete, startProgress } from './aelmoor/quests';
import { abilityCheck, abilityMod, describeCheck, proficiencyBonus } from './systems/d20';
import { defaultRng } from './systems/rng';
import { paragonGrowth } from './systems/progression';
import { bossBaseStats } from './aelmoor/worldBosses';
import { Ability } from './aelmoor/campaignData';
import { factionForBaseAct } from './systems/factions';

/** Game minutes before a failed check can be tried again. */
export const CHECK_RETRY_MINUTES = 60;

export class QuestTracker {

    private stepCount = 0;

    constructor(private readonly game: DwGame) {}

    /** The quest log, created on first use. */
    get log(): QuestLog {
        const story = this.game.story;
        story.quests ??= createQuestLog();
        return story.quests;
    }

    private hasStory(): boolean {
        return !!(this.game.story as Partial<typeof this.game.story> | undefined)?.flags;
    }

    world(): QuestWorld {
        const story = this.game.story;
        const ext = this.game.ext.save;
        const items = Object.values(story.workshop?.items ?? {});
        return {
            flags: story.flags, shrines: story.shrines, heroLevel: this.game.hero.level,
            counters: { gathered: ext.counters.gathered ?? 0, crafted: ext.counters.crafted ?? 0, rifts: story.workshop?.riftsCleared ?? 0 },
            greaterBest: story.workshop?.greaterBest ?? 0,
            maxMasterwork: items.reduce((m, i) => Math.max(m, i.masterwork), 0),
        };
    }

    progressOf(id: string): QuestProgress | undefined {
        return this.log.active.find((p) => p.id === id);
    }

    isDone(id: string): boolean {
        return this.log.done.includes(id);
    }

    activeSide(): number {
        return this.log.active.filter((p) => getQuest(p.id)?.kind === 'side').length;
    }

    /**
     * Puts the current main quests in the log and marks finished quests ready. Returns the
     * titles of quests that just became ready.
     */
    sync(): string[] {
        if (!this.hasStory()) {
            return [];
        }
        const w = this.world();
        const log = this.log;
        for (const q of currentMainQuests(log.done)) {
            if (!this.progressOf(q.id)) {
                log.active.unshift(startProgress(q, w));
            }
        }
        const ready: string[] = [];
        for (const p of log.active) {
            const q = getQuest(p.id);
            if (q && !p.ready && questComplete(q, p, w)) {
                p.ready = true;
                ready.push(q.title);
            }
        }
        if (ready.length) {
            this.game.setStatusMessage(`Quest complete: ${ready[0]}${ready.length > 1 ? ` (+${ready.length - 1})` : ''}. Claim it in QUESTS.`);
        }
        return ready;
    }

    /** Called every step: checks progress now and then. */
    onStep() {
        if (++this.stepCount % 8 === 0) {
            this.sync();
        }
    }

    onVictory(where: { zone?: number; region?: string; biome?: string }) {
        if (!this.hasStory()) {
            return;
        }
        for (const p of this.log.active) {
            const q = getQuest(p.id);
            if (q && !p.ready) {
                countKill(q, p, where);
            }
        }
        this.sync();
    }

    accept(id: string): string {
        const q = getQuest(id);
        if (!q) {
            return 'No such quest.';
        }
        if (this.isDone(id) || this.progressOf(id)) {
            return 'That quest is already in thy log.';
        }
        const act = getAct(q.act);
        if (act && !this.actOpen(act)) {
            return 'That chapter of the story is not open yet.';
        }
        if (q.kind === 'side' && this.activeSide() >= MAX_SIDE_QUESTS) {
            return `Thy log is full (${MAX_SIDE_QUESTS} side quests). Abandon one first.`;
        }
        this.log.active.push(startProgress(q, this.world()));
        this.sync();
        return `Quest accepted: ${q.title}.`;
    }

    abandon(id: string): string {
        const q = getQuest(id);
        if (q?.kind === 'main') {
            return 'The main story cannot be abandoned.';
        }
        this.log.active = this.log.active.filter((p) => p.id !== id);
        return 'Quest abandoned.';
    }

    actOpen(act: ActDef): boolean {
        const acts = campaign().acts;
        const idx = acts.indexOf(act);
        if (idx <= 0) {
            return true;
        }
        const done = this.log.done;
        // an act is open once its first main quest is current or done
        return act.main.some((id) => done.includes(id) || !!this.progressOf(id)) || currentMainQuests(done).some((q) => q.act === act.id);
    }

    /** Attempts an ability check objective: d20 + modifier + proficiency against the DC. */
    attemptCheck(q: QuestDef, index: number): string {
        const o = q.objectives[index];
        const p = this.progressOf(q.id);
        if (o?.type !== 'check' || !p) {
            return 'Nothing to attempt.';
        }
        if ((p.counts[index] ?? 0) >= 1) {
            return 'Already done.';
        }
        const last = this.log.lastCheck[q.id];
        const clock = this.game.story.clock;
        if (last !== undefined && clock - last < CHECK_RETRY_MINUTES) {
            return `Thou must rest a while before trying again (${CHECK_RETRY_MINUTES - Math.floor(clock - last)} minutes).`;
        }
        const scores = this.game.ext.attributes() as Record<Ability, number>;
        const mod = abilityMod(scores[o.ability] ?? 10);
        const bonus = mod + proficiencyBonus(this.game.hero.level);
        const result = abilityCheck(defaultRng, bonus, o.dc);
        const text = `${o.ability} CHECK ${describeCheck(result)}: `;
        if (result.success) {
            p.counts[index] = 1;
            this.sync();
            return `${text}SUCCESS! Thou dost ${o.label.split(': ').slice(1).join(': ') || 'it'}.`;
        }
        this.log.lastCheck[q.id] = clock;
        return `${text}failure. Try again in an hour.`;
    }

    /** Starts the fight with a quest's story boss. */
    confront(q: QuestDef, index: number): boolean {
        const o = q.objectives[index];
        if (o?.type !== 'confront' || this.game.story.flags.includes(o.flag)) {
            return false;
        }
        this.game.startEncounter(o.art, {
            bossName: o.villain, baseStats: bossBaseStats(o.level), scale: 2.4, paragon: paragonGrowth(o.level), flag: o.flag,
            loot: { level: 30, setBias: 0.6, count: 2 },
        });
        return true;
    }

    /** Claims a finished quest's rewards; finishing an act's last main quest adds an act reward. */
    claim(id: string): string[] {
        const p = this.progressOf(id);
        const q = getQuest(id);
        if (!p || !q) {
            return [ 'No such quest in thy log.' ];
        }
        if (!questComplete(q, p, this.world())) {
            return [ 'Not finished yet.' ];
        }
        const game = this.game;
        const lines = [ `${q.title} complete!` ];
        this.log.active = this.log.active.filter((x) => x.id !== id);
        this.log.done.push(id);
        game.ext.addGold(game.party, q.gold);
        lines.push(`Thou receivest ${q.gold} gold.`);
        lines.push(game.trading.addValor(q.kind === 'main' ? 5 : 2));
        lines.push(...game.ext.gainExperience(game.hero, q.xp).map((l) => l.replace('Courage and wit have served thee well. ', '')));
        lines.unshift(`+${q.xp} EXP`);
        const act = getAct(q.act);
        if (act?.campaign === 'base') {
            const factionId = factionForBaseAct(act.number);
            if (factionId) {
                const reputation = game.ext.changeFactionReputation(factionId, q.kind === 'main' ? 200 : 75);
                lines.push(`Reputation with ${reputation.faction}: +${reputation.current - reputation.previous} (${reputation.standing}).`);
            }
        }
        if (act && q.kind === 'main' && actDone(act, this.log.done)) {
            const bonus = Math.round(q.xp * 1.5);
            lines.push(`ACT ${act.number} COMPLETE: ${act.title.toUpperCase()}`, act.epilogue, `Act reward: ${bonus} EXP.`);
            lines.push(...game.ext.gainExperience(game.hero, bonus));
            const title = act.title;
            if (!game.ext.save.extraTitles.includes(title)) {
                game.ext.save.extraTitles.push(title);
                lines.push(`Title earned: ${title}.`);
            }
        }
        game.ext.applyDerived(game.hero);
        this.sync();
        return lines;
    }

    objectiveLine(q: QuestDef, i: number): string {
        const p = this.progressOf(q.id) ?? startProgress(q, this.world());
        const [ cur, need ] = objectiveProgress(q.objectives[i], p, i, this.world());
        return need > 1 ? `${q.objectives[i].label} ${cur}/${need}` : `${cur >= need ? '*' : '-'} ${q.objectives[i].label}`;
    }
}
