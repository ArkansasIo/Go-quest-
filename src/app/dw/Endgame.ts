/**
 * Part 2 of the backlog in the game: keystone dungeons, raid difficulties, the weekly vault,
 * the Bloodtide, the Gauntlet, shrines, strongholds, battlegrounds, weather in combat,
 * holidays, world quests, flight paths and shapeshift forms. See aelmoor/endgame.ts.
 */
import type { DwGame } from './DwGame';
import type { BattleOptions } from './BattleState';
import { MenuInfo, MenuItem, MenuNodeFactory, MenuResult } from './ExtMenu';
import { playSfx } from './AudioDirector';
import { defaultRng, hashString, pick, seededRng } from './systems/rng';
import { StatMods, SUBSTATS, addMods } from './systems/stats';
import { getBiome, getRegion, SETTLEMENTS } from './systems/world';
import { bossBaseStats } from './aelmoor/worldBosses';
import { paragonGrowth } from './systems/progression';
import { rollLoot } from './aelmoor/gearSystem';
import { rollRarity } from './aelmoor/rarity';
import { WEATHER_LABEL, weatherFor } from './aelmoor/features';
import { exitPointFor } from './aelmoor/maps';
import { glyphReward } from './aelmoor/combatPlus';
import {
    BATTLEGROUNDS, FLIGHT_COST_PER_HOP, FORMS, GAUNTLET_FOES, HOLIDAY_DAILY, HOLIDAY_TITLE_COST, KEY_DUNGEONS, KEY_MAX, KEY_TRASH_FIGHTS, KeyRun,
    RAID_BOSSES, RAID_DIFFICULTIES, RAID_NAME, RIVAL_ART, RIVAL_NAMES, SHIFTER_JOBS, SHRINES, SHRINE_CHANCE, STRONGHOLDS, STRONGHOLD_STAGES,
    TIDE_CHESTS, VAULT_THRESHOLDS, VaultRow, VaultState, WEATHER_COMBAT, WorldQuest, activeHolidays, bgRewards, bgScore, bloodtideActive,
    bloodtideMinutesLeft, cindersFor, createVault, dailyWorldQuests, dayOf, gauntletGold, gauntletWave, keyScale, keyTimeLimit, keyUpgrade,
    lockoutKey, pvpRank, raidBossOpen, rollVault, vaultAdd, vaultSlots, weekOf, weeklyAffixes,
} from './aelmoor/endgame';

const info = (title: string | undefined, ...lines: string[]): MenuInfo => ({ title, lines });
const item = (label: string, run: () => MenuResult, color?: string): MenuItem => ({ label, run, color });
const pad = (text: string, width: number): string => text.length >= width ? text.substring(0, width) : text + ' '.repeat(width - text.length);
const modsLine = (m: StatMods) => Object.entries(m).map(([ k, v ]) => `${SUBSTATS[k as keyof typeof SUBSTATS].name} ${v > 0 ? '+' : ''}${v}`).join(', ');

export interface EndgameState {
    keyLevel: number;
    keyDungeon: string;
    bestKeys: Record<string, number | undefined>;
    keyRun?: KeyRun;
    lockouts: string[];
    vault: VaultState;
    cinders: number;
    gauntlet: { wave: number; best: number; active: boolean };
    shrine?: { id: string; fights: number };
    strongholds: Record<string, number | undefined>;
    bg: { honor: number; rating: number; wins: number; losses: number; match?: { id: string; round: number; wins: number } };
    holiday: { day: number; kills: number; tokens: number; titles: string[] };
    worldQuests: { day: number; progress: Record<string, number | undefined>; done: string[] };
    flights: string[];
    forms: string[];
    form?: string;
}

export const createEndgameState = (): EndgameState => ({
    keyLevel: 2, keyDungeon: KEY_DUNGEONS[0].id, bestKeys: {}, lockouts: [], vault: createVault(), cinders: 0,
    gauntlet: { wave: 0, best: 0, active: false }, strongholds: {}, bg: { honor: 0, rating: 1000, wins: 0, losses: 0 },
    holiday: { day: -1, kills: 0, tokens: 0, titles: [] }, worldQuests: { day: -1, progress: {}, done: [] }, flights: [], forms: [],
});

interface Next { enemy: string; options: BattleOptions }

export class Endgame {

    constructor(private readonly game: DwGame, private readonly now: () => number = () => Date.now()) {}

    private hasStory(): boolean {
        return !!(this.game.story as Partial<typeof this.game.story> | undefined)?.flags;
    }

    get state(): EndgameState {
        const story = this.game.story;
        story.endgame ??= createEndgameState();
        return story.endgame;
    }

    private outside(): boolean {
        try {
            return this.game.getMap().name === 'overworld';
        } catch {
            return false;
        }
    }

    private week() {
        return weekOf(this.now());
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

    /** Scaled options for a foe of this content: boss stats at the hero's level, times `scale`. */
    private foe(scale: number, tag: string, bossName?: string): BattleOptions {
        const level = this.game.hero.level;
        return { baseStats: bossBaseStats(Math.min(30, level)), paragon: paragonGrowth(level), scale, endgame: tag, bossName };
    }

    /** Rolls and grants a piece of gear of at least a rarity. */
    giveGear(minRarity: number, slot?: string): string {
        const rng = defaultRng;
        const eq = this.game.getEquipment();
        let piece = rollLoot(eq, rng, Math.min(30, this.game.hero.level));
        for (let i = 0; slot && piece && piece.slot !== slot && i < 12; i++) {
            piece = rollLoot(eq, rng, Math.min(30, this.game.hero.level));
        }
        if (!piece) {
            return this.gold(100 * minRarity);
        }
        const rarity = Math.max(minRarity, rollRarity(rng, 0, minRarity));
        return this.game.grantGear(piece.key, rarity) ?? piece.key;
    }

    private vaultAdd(row: VaultRow, n = 1) {
        vaultAdd(this.state.vault, this.week(), row, n);
    }

    // ------------------------------------------------------------------------------ passive

    weather() {
        const region = this.game.currentRegion();
        const local = this.game.currentOverworldBiome();
        const biome = local && getBiome(local)?.areaDefined ? local : region ? getRegion(region)?.biome : undefined;
        return weatherFor(biome ?? 'grassland', this.game.story.clock);
    }

    mods(): StatMods {
        if (!this.hasStory()) {
            return {};
        }
        const s = this.state;
        const shrine = s.shrine && s.shrine.fights > 0 ? SHRINES.find((x) => x.id === s.shrine?.id)?.mods ?? {} : {};
        const form = FORMS.find((f) => f.id === s.form)?.mods ?? {};
        const holds = STRONGHOLDS.filter((h) => (s.strongholds[h.id] ?? 0) >= STRONGHOLD_STAGES).map((h) => h.reward);
        const holidays = activeHolidays(new Date(this.now())).map((h) => h.mods);
        const outside = this.outside();
        return addMods(shrine, form, outside ? WEATHER_COMBAT[this.weather()].mods : {}, ...holds, ...holidays);
    }

    /** Short status for the battle screen. */
    battleStatus(): string {
        if (!this.hasStory()) {
            return '';
        }
        const parts: string[] = [];
        if (this.outside() && this.weather() !== 'clear') {
            parts.push(WEATHER_LABEL[this.weather()]);
        }
        const form = FORMS.find((f) => f.id === this.state.form);
        if (form) {
            parts.push(form.name);
        }
        if (bloodtideActive(this.now()) && this.outside()) {
            parts.push('BLOODTIDE');
        }
        return parts.join('  ');
    }

    /** Cycles shapeshift forms (battle key F). */
    cycleForm(): string | undefined {
        const s = this.state;
        const owned = this.ownedForms();
        if (!owned.length) {
            return undefined;
        }
        const i = s.form ? owned.indexOf(s.form) : -1;
        s.form = i + 1 < owned.length ? owned[i + 1] : undefined;
        return s.form ? `Thou shiftest into ${FORMS.find((f) => f.id === s.form)?.name ?? 'a beast'}!` : 'Thou returnest to thy own shape.';
    }

    ownedForms(): string[] {
        return SHIFTER_JOBS.includes(this.game.ext.save.job) ? FORMS.map((f) => f.id) : this.state.forms;
    }

    // ------------------------------------------------------------------------------ battle hook

    onVictory(o: BattleOptions, enemyName: string, boss: boolean): { lines: string[]; next?: Next } {
        if (!this.hasStory()) {
            return { lines: [] };
        }
        const s = this.state;
        const lines: string[] = [];
        let next: Next | undefined;
        const tag = o.endgame ?? '';
        const outside = this.outside();

        // shrines tick, and one may appear after an overworld fight
        if (s.shrine) {
            s.shrine.fights--;
            if (s.shrine.fights <= 0) {
                lines.push('The shrine\'s blessing fades.');
                s.shrine = undefined;
            }
        }
        if (outside && !tag && !s.shrine && defaultRng() < SHRINE_CHANCE) {
            const sh = pick(defaultRng, SHRINES);
            s.shrine = { id: sh.id, fights: sh.fights };
            lines.push(`A ${sh.name} glows nearby! ${modsLine(sh.mods)} for ${sh.fights} fights.`);
        }
        // the Bloodtide
        if (outside && bloodtideActive(this.now())) {
            const c = cindersFor(boss, defaultRng);
            s.cinders += c;
            lines.push(`+${c} Bloodtide cinders (${s.cinders}).`);
        }
        // holidays
        for (const h of activeHolidays(new Date(this.now()))) {
            const day = dayOf(this.now());
            if (s.holiday.day !== day) {
                s.holiday.day = day;
                s.holiday.kills = 0;
            }
            if (enemyName === h.foe || boss) {
                s.holiday.kills++;
                if (s.holiday.kills === HOLIDAY_DAILY) {
                    s.holiday.tokens += 5;
                    lines.push(`${h.name} daily done! +5 ${h.token}s.`);
                }
            }
        }
        // world quests
        this.refreshWorldQuests();
        for (const q of this.worldQuests()) {
            if (s.worldQuests.done.includes(q.id) || (q.kind === 'elite' ? tag !== `wq:${q.id}` : enemyName !== q.enemy)) {
                continue;
            }
            const n = (s.worldQuests.progress[q.id] ?? 0) + 1;
            s.worldQuests.progress[q.id] = n;
            if (n >= q.count) {
                s.worldQuests.done.push(q.id);
                this.vaultAdd('world');
                lines.push(`World quest done: ${q.name}! ${this.gold(q.gold)}, ${this.giveGear(q.rarity)}.`);
            }
        }

        const [ kind, a, b ] = tag.split(':');
        if (kind === 'key') {
            next = this.keyStep(lines);
        } else if (kind === 'raid') {
            this.raidKill(a, b, lines);
        } else if (kind === 'gaunt') {
            next = this.gauntletStep(lines);
        } else if (kind === 'hold') {
            next = this.strongholdStep(a, parseInt(b, 10), lines);
        } else if (kind === 'bg') {
            next = this.bgStep(true, lines);
        }
        return { lines, next };
    }

    /** A loss ends gauntlet runs and battleground rounds count as lost. */
    onDefeat(o: BattleOptions) {
        if (!this.hasStory()) {
            return;
        }
        const tag = o.endgame ?? '';
        if (tag.startsWith('gaunt')) {
            this.state.gauntlet.active = false;
        } else if (tag.startsWith('bg')) {
            this.bgStep(false, []);
        }
    }

    // ------------------------------------------------------------------------------ keystones

    private keyFight(run: KeyRun): Next {
        const d = KEY_DUNGEONS.find((x) => x.id === run.dungeon) ?? KEY_DUNGEONS[0];
        const affixes = weeklyAffixes(this.week(), run.level);
        const isBoss = run.fight >= KEY_TRASH_FIGHTS;
        const mult = affixes.reduce((n, x) => n * (isBoss ? x.boss : x.trash), 1) * keyScale(run.level) * (isBoss ? 1.6 : 0.7);
        const enemy = isBoss ? d.boss : d.trash[run.fight % d.trash.length];
        return { enemy, options: this.foe(mult, `key:${run.fight}`, isBoss ? d.bossName : undefined) };
    }

    startKey(): MenuResult {
        const s = this.state;
        const d = KEY_DUNGEONS.find((x) => x.id === s.keyDungeon) ?? KEY_DUNGEONS[0];
        s.keyRun = { dungeon: d.id, level: s.keyLevel, started: this.now(), fight: 0, affixes: weeklyAffixes(this.week(), s.keyLevel).map((x) => x.id) };
        const f = this.keyFight(s.keyRun);
        this.game.startEncounter(f.enemy, f.options);
        return 'close';
    }

    private keyStep(lines: string[]): Next | undefined {
        const s = this.state;
        const run = s.keyRun;
        if (!run) {
            return undefined;
        }
        run.fight++;
        const limit = keyTimeLimit(run.level, weeklyAffixes(this.week(), run.level));
        const secs = Math.round((this.now() - run.started) / 1000);
        if (run.fight <= KEY_TRASH_FIGHTS) {
            lines.push(`KEY +${run.level}: ${run.fight}/${KEY_TRASH_FIGHTS + 1}  ${secs}s of ${limit}s.`);
            return this.keyFight(run);
        }
        const up = keyUpgrade(secs, limit);
        s.keyRun = undefined;
        s.keyLevel = Math.max(2, Math.min(KEY_MAX, run.level + up));
        s.bestKeys[run.dungeon] = Math.max(s.bestKeys[run.dungeon] ?? 0, up > 0 ? run.level : 0);
        this.vaultAdd('dungeons');
        s.vault.bestKey = Math.max(s.vault.bestKey, run.level);
        lines.push(up > 0 ? `TIMED in ${secs}s! Key upgraded +${up} to ${s.keyLevel}.` : `Over time (${secs}s of ${limit}s). Key drops to ${s.keyLevel}.`);
        lines.push(`Spoils: ${this.giveGear(Math.min(7, 3 + Math.floor(run.level / 5)))}.`);
        const g = glyphReward(this.game.combatPlus.state.paragon, up > 0 ? run.level : 0, `${this.now()}`);
        lines.push(g.isNew ? `New glyph: ${g.glyph.toUpperCase()}!` : `Glyph ${g.glyph.toUpperCase()} +${g.levels} levels.`);
        return undefined;
    }

    // ------------------------------------------------------------------------------ raid

    private raidKill(diff: string, bossId: string, lines: string[]) {
        const s = this.state;
        const d = RAID_DIFFICULTIES.find((x) => x.id === diff);
        const boss = RAID_BOSSES.find((x) => x.id === bossId);
        if (!d || !boss) {
            return;
        }
        s.lockouts.push(lockoutKey(this.week(), diff, bossId));
        s.lockouts = s.lockouts.filter((k) => parseInt(k, 10) >= this.week() - 1);
        this.vaultAdd('raid');
        lines.push(`${boss.name} (${d.name}) is slain! Locked until the weekly reset.`, `Loot: ${this.giveGear(d.rarity)}.`);
        if (bossId === RAID_BOSSES[RAID_BOSSES.length - 1].id) {
            const title = `${d.name === 'MYTHIC' ? 'Cutting Edge' : 'Citadel'} Breaker`;
            if (!this.game.ext.save.extraTitles.includes(title)) {
                this.game.ext.save.extraTitles.push(title);
                lines.push(`New title: ${title}.`);
            }
        }
    }

    // ------------------------------------------------------------------------------ gauntlet

    private gauntletFight(wave: number): Next {
        const w = gauntletWave(wave);
        return { enemy: w.enemy, options: this.foe(w.scale, `gaunt:${wave}`, w.champion ? `Champion of Wave ${wave}` : undefined) };
    }

    private gauntletStep(lines: string[]): Next | undefined {
        const g = this.state.gauntlet;
        if (!g.active) {
            return undefined;
        }
        g.wave++;
        g.best = Math.max(g.best, g.wave);
        lines.push(`Wave ${g.wave} survived! ${this.gold(gauntletGold(g.wave))}.`);
        if (g.wave % 5 === 0) {
            this.vaultAdd('world');
            lines.push(`Champion's chest: ${this.giveGear(Math.min(7, 3 + g.wave / 5))}.`);
        }
        this.game.hero.incHp(Math.round(this.game.hero.maxHp * 0.25));
        return this.gauntletFight(g.wave + 1);
    }

    // ------------------------------------------------------------------------------ strongholds

    private holdFight(id: string, stage: number): Next | undefined {
        const h = STRONGHOLDS.find((x) => x.id === id);
        if (!h) {
            return undefined;
        }
        const boss = stage === STRONGHOLD_STAGES - 1;
        return { enemy: boss ? h.boss : h.foes[stage], options: this.foe(boss ? 1.5 : 0.8, `hold:${id}:${stage}`, boss ? h.bossName : undefined) };
    }

    private strongholdStep(id: string, stage: number, lines: string[]): Next | undefined {
        const s = this.state;
        const h = STRONGHOLDS.find((x) => x.id === id);
        if (!h) {
            return undefined;
        }
        s.strongholds[id] = Math.max(s.strongholds[id] ?? 0, stage + 1);
        if (stage + 1 < STRONGHOLD_STAGES) {
            lines.push(`${h.name}: the defenders fall (${stage + 1}/${STRONGHOLD_STAGES}).`);
            return this.holdFight(id, stage + 1);
        }
        this.vaultAdd('world');
        lines.push(`${h.name} is LIBERATED! Its people return.`, `Lasting boon: ${modsLine(h.reward)}.`, `Spoils: ${this.giveGear(5)}.`);
        return undefined;
    }

    // ------------------------------------------------------------------------------ battlegrounds

    private bgFight(): Next {
        const rng = seededRng(hashString(`${this.now()}`));
        return { enemy: pick(rng, RIVAL_ART), options: this.foe(1.1, 'bg', `${pick(rng, RIVAL_NAMES)} the Rival`) };
    }

    private bgStep(won: boolean, lines: string[]): Next | undefined {
        const s = this.state.bg;
        const m = s.match;
        const bg = BATTLEGROUNDS.find((x) => x.id === m?.id);
        if (!m || !bg) {
            return undefined;
        }
        m.round++;
        m.wins += won ? 1 : 0;
        if (m.round < bg.rounds) {
            lines.push(`${bg.name}: round ${m.round}/${bg.rounds} ${won ? 'won' : 'lost'}.`);
            return won ? this.bgFight() : undefined;
        }
        const score = bgScore(bg, m.wins, `${this.now()}`);
        const r = bgRewards(score.won, s.rating);
        s.honor += r.honor;
        s.rating = Math.max(0, s.rating + r.rating);
        s[score.won ? 'wins' : 'losses']++;
        s.match = undefined;
        this.vaultAdd('world');
        lines.push(`${bg.name}: ${score.won ? 'VICTORY' : 'DEFEAT'} ${score.ours}-${score.theirs}.`, `+${r.honor} honor, rating ${r.rating > 0 ? '+' : ''}${r.rating} (${s.rating} ${pvpRank(s.rating)}).`);
        return undefined;
    }

    // ------------------------------------------------------------------------------ world quests

    private refreshWorldQuests() {
        const day = dayOf(this.now());
        if (this.state.worldQuests.day !== day) {
            this.state.worldQuests = { day, progress: {}, done: [] };
        }
    }

    worldQuests(): WorldQuest[] {
        return dailyWorldQuests(dayOf(this.now()), this.game.hero.level);
    }

    // ------------------------------------------------------------------------------ menus

    root(): MenuNodeFactory {
        return () => {
            const s = this.state;
            rollVault(s.vault, this.week());
            const tide = bloodtideActive(this.now());
            return {
                title: 'ENDGAME & WORLD',
                items: [
                    item(`KEYSTONE DUNGEONS +${s.keyLevel}`, () => this.keysMenu()),
                    item(`RAID: ${RAID_NAME.substring(4)}`.substring(0, 28), () => this.raidMenu()),
                    item(`WEEKLY VAULT ${vaultSlots(s.vault)}/9${s.vault.pending ? ' !' : ''}`, () => this.vaultMenu()),
                    item(tide ? `BLOODTIDE ${bloodtideMinutesLeft(this.now())}M (${s.cinders})` : `BLOODTIDE CHESTS (${s.cinders})`, () => this.tideMenu(), tide ? 'red' : undefined),
                    item(`THE GAUNTLET (BEST ${s.gauntlet.best})`, () => this.gauntletMenu()),
                    item(`STRONGHOLDS ${STRONGHOLDS.filter((h) => (s.strongholds[h.id] ?? 0) >= STRONGHOLD_STAGES).length}/${STRONGHOLDS.length}`, () => this.strongholdMenu()),
                    item(`BATTLEGROUNDS ${s.bg.rating}`, () => this.bgMenu()),
                    item(`WORLD QUESTS ${this.worldQuestsLeft()}`, () => this.worldQuestMenu()),
                    item('HOLIDAYS', () => this.holidayMenu()),
                    item('FLIGHT MASTER', () => this.flightMenu()),
                    item(`SHAPESHIFT: ${FORMS.find((f) => f.id === s.form)?.name ?? 'NONE'}`, () => this.formsMenu()),
                    item(`WEATHER: ${WEATHER_LABEL[this.weather()]}`, () => info(WEATHER_LABEL[this.weather()], WEATHER_COMBAT[this.weather()].blurb,
                        'Weather affects fights in the open overworld.', ...Object.entries(WEATHER_COMBAT).map(([ w, x ]) => `${pad(w.toUpperCase(), 10)}${x.blurb}`))),
                    ...s.shrine ? [ item(`SHRINE: ${s.shrine.fights} FIGHTS`, () => info(SHRINES.find((x) => x.id === s.shrine?.id)?.name ?? 'SHRINE', 'Shrines appear after overworld fights.')) ] : [],
                ],
            };
        };
    }

    private worldQuestsLeft(): number {
        this.refreshWorldQuests();
        return this.worldQuests().filter((q) => !this.state.worldQuests.done.includes(q.id)).length;
    }

    keysMenu(): MenuNodeFactory {
        return () => {
            const s = this.state;
            const affixes = weeklyAffixes(this.week(), s.keyLevel);
            const d = KEY_DUNGEONS.find((x) => x.id === s.keyDungeon) ?? KEY_DUNGEONS[0];
            return {
                title: `KEYSTONE +${s.keyLevel}`,
                items: [
                    s.keyRun ? item('ABANDON THE RUN', () => {
                        s.keyRun = undefined;
                        s.keyLevel = Math.max(2, s.keyLevel - 1);
                        return info(undefined, `Key depleted to +${s.keyLevel}.`);
                    }, 'red') : item(`START: ${d.name}`.substring(0, 28), () => this.startKey()),
                    ...KEY_DUNGEONS.map((x) => item(`${x.id === s.keyDungeon ? '*' : ' '}${pad(x.name, 21)}+${s.bestKeys[x.id] ?? 0}`, () => {
                        s.keyDungeon = x.id;
                        return undefined;
                    })),
                    item('THIS WEEK', () => info('AFFIXES', ...affixes.map((a) => `${a.name}: ${a.blurb}`),
                        `Time: ${keyTimeLimit(s.keyLevel, affixes)}s for ${KEY_TRASH_FIGHTS} packs and the boss.`,
                        'In time: key +1 (+2 within 80%). Over: key -1. Glyphs drop at the end.')),
                ],
            };
        };
    }

    raidMenu(): MenuNodeFactory {
        return () => ({
            title: RAID_NAME.substring(4),
            items: RAID_DIFFICULTIES.map((d) => item(`${pad(d.name, 8)} LV${d.unlockLevel} ${RAID_BOSSES.filter((b) => this.state.lockouts.includes(lockoutKey(this.week(), d.id, b.id))).length}/${RAID_BOSSES.length}`, () => {
                if (this.game.hero.level < d.unlockLevel) {
                    return info(undefined, `${d.name} opens at level ${d.unlockLevel}.`);
                }
                return () => ({
                    title: d.name,
                    items: RAID_BOSSES.map((b, i) => {
                        const done = this.state.lockouts.includes(lockoutKey(this.week(), d.id, b.id));
                        const open = raidBossOpen(this.state.lockouts, this.week(), d.id, i);
                        return item(`${done ? '*' : ' '}${b.name}`.substring(0, 28), () => {
                            if (done) {
                                return info(undefined, `${b.name} is locked until the weekly reset.`);
                            }
                            if (!open) {
                                return info(undefined, `Defeat ${RAID_BOSSES[i - 1].name} first.`);
                            }
                            this.game.startEncounter(b.art, this.foe(d.scale * 2, `raid:${d.id}:${b.id}`, b.name));
                            return 'close';
                        }, open ? undefined : 'blue');
                    }),
                });
            })),
        });
    }

    vaultMenu(): MenuNodeFactory {
        return () => {
            const v = this.state.vault;
            rollVault(v, this.week());
            return {
                title: 'WEEKLY VAULT',
                items: [
                    ...(Object.keys(VAULT_THRESHOLDS) as VaultRow[]).map((row) => item(`${pad(row.toUpperCase(), 9)} ${v.progress[row]}  (${VAULT_THRESHOLDS[row].join('/')})`,
                        () => info(row.toUpperCase(), `Slots open at ${VAULT_THRESHOLDS[row].join(', ')} this week.`, 'Next week, open the vault to pick thy reward.'))),
                    item(v.pending ? `OPEN THE VAULT (${v.pending} SLOTS)` : 'NOTHING TO CLAIM', () => {
                        if (!v.pending) {
                            return info(undefined, 'Fill slots this week; claim them after the Tuesday reset.');
                        }
                        const rarity = Math.min(8, 4 + Math.floor(v.pending / 3));
                        const picks = Array.from({ length: v.pending }, () => this.giveGear(rarity));
                        v.pending = 0;
                        v.claimedWeek = this.week();
                        playSfx(this.game, 'openChest');
                        return info('THE VAULT OPENS', ...picks);
                    }, v.pending ? 'yellow' : undefined),
                ],
            };
        };
    }

    tideMenu(): MenuNodeFactory {
        return () => ({
            title: `CINDERS ${this.state.cinders}`,
            items: [
                ...TIDE_CHESTS.map((c) => item(`${pad(c.name, 16)} ${c.cost}`, () => {
                    if (this.state.cinders < c.cost) {
                        return info(undefined, `${c.name} needs ${c.cost} cinders.`);
                    }
                    this.state.cinders -= c.cost;
                    this.vaultAdd('world');
                    return info(c.name, this.giveGear(4 + c.rarityBonus, c.slot));
                })),
                item('ABOUT', () => info('THE BLOODTIDE', 'On even hours the Bloodtide rises for 45 minutes (real time).',
                    'Overworld victories then give cinders (bosses 25). Spend them on chests.')),
            ],
        });
    }

    gauntletMenu(): MenuNodeFactory {
        return () => ({
            title: 'THE GAUNTLET',
            items: [
                item('BEGIN AT WAVE 1', () => {
                    this.state.gauntlet = { ...this.state.gauntlet, wave: 0, active: true };
                    const f = this.gauntletFight(1);
                    this.game.startEncounter(f.enemy, f.options);
                    return 'close';
                }),
                item('ABOUT', () => info('THE GAUNTLET', 'Endless waves, each 12% stronger. Every 5th wave is a champion with a chest.',
                    'Thou healest 25% between waves. Fall, and the run ends.', `Foes: ${GAUNTLET_FOES.length} kinds. Best wave: ${this.state.gauntlet.best}.`)),
            ],
        });
    }

    strongholdMenu(): MenuNodeFactory {
        return () => ({
            title: 'STRONGHOLDS',
            items: STRONGHOLDS.map((h) => {
                const st = this.state.strongholds[h.id] ?? 0;
                const free = st >= STRONGHOLD_STAGES;
                return item(`${free ? '*' : ' '}${pad(h.name, 16)} LV${h.level}`, () => {
                    if (free) {
                        return info(h.name, 'Liberated.', `Boon: ${modsLine(h.reward)}.`);
                    }
                    if (this.game.hero.level < h.level) {
                        return info(undefined, `${h.name} is too strong for thee before level ${h.level}.`);
                    }
                    const f = this.holdFight(h.id, Math.min(st, STRONGHOLD_STAGES - 1));
                    if (f) {
                        this.game.startEncounter(f.enemy, f.options);
                    }
                    return 'close';
                });
            }),
        });
    }

    bgMenu(): MenuNodeFactory {
        return () => {
            const s = this.state.bg;
            return {
                title: `PVP ${s.rating} ${pvpRank(s.rating)}`,
                items: [
                    ...BATTLEGROUNDS.map((bg) => item(bg.name, () => {
                        s.match = { id: bg.id, round: 0, wins: 0 };
                        const f = this.bgFight();
                        this.game.startEncounter(f.enemy, f.options);
                        return 'close';
                    })),
                    item(`RECORD ${s.wins}-${s.losses}  HONOR ${s.honor}`, () => info('BATTLEGROUNDS', ...BATTLEGROUNDS.map((b) => `${b.name}: ${b.blurb}`),
                        'Ten heroes a side; thou fightest the rival champions, thy allies fight the rest.', 'Honor buys at the honor vendor below.')),
                    item('HONOR VENDOR', () => () => ({
                        title: `HONOR ${s.honor}`,
                        items: [ [ 'GLADIATOR WEAPON', 'weapon', 600 ], [ 'GLADIATOR ARMOR', 'armor', 600 ], [ 'GLADIATOR RING', 'ring', 400 ] ].map(([ n, slot, cost ]) =>
                            item(`${pad(n as string, 18)} ${cost}`, () => {
                                if (s.honor < (cost as number)) {
                                    return info(undefined, `Needs ${cost} honor.`);
                                }
                                s.honor -= cost as number;
                                return info(n as string, this.giveGear(5, slot as string));
                            })),
                    })),
                ],
            };
        };
    }

    worldQuestMenu(): MenuNodeFactory {
        return () => {
            this.refreshWorldQuests();
            const s = this.state.worldQuests;
            return {
                title: 'WORLD QUESTS (DAILY)',
                items: this.worldQuests().map((q) => {
                    const done = s.done.includes(q.id);
                    return item(`${done ? '*' : ' '}${q.name} ${q.kind === 'slay' ? `${s.progress[q.id] ?? 0}/${q.count}` : ''}`.substring(0, 28), () => {
                        if (done) {
                            return info(undefined, 'Done for today.');
                        }
                        if (q.kind === 'elite') {
                            this.game.startEncounter(q.enemy, this.foe(1.4, `wq:${q.id}`, `${q.enemy} Alpha`));
                            return 'close';
                        }
                        return info(q.name, `Defeat ${q.count} ${q.enemy} anywhere.`, `Reward: ${q.gold} gold and gear.`);
                    });
                }),
            };
        };
    }

    holidayMenu(): MenuNodeFactory {
        return () => {
            const active = activeHolidays(new Date(this.now()));
            const s = this.state.holiday;
            return {
                title: `HOLIDAYS (${s.tokens} TOKENS)`,
                items: [
                    ...active.map((h) => item(`${h.name} (ON)`, () => () => ({
                        title: h.name,
                        items: [
                            item('ABOUT', () => info(h.name, h.blurb, `Bonus: ${modsLine(h.mods)}.`, `Daily: defeat ${HOLIDAY_DAILY} ${h.foe}s or bosses (${s.day === dayOf(this.now()) ? s.kills : 0}/${HOLIDAY_DAILY}).`)),
                            item(`TITLE "${h.title}" ${HOLIDAY_TITLE_COST}`, () => {
                                if (s.titles.includes(h.id)) {
                                    return info(undefined, 'Thou hast that title.');
                                }
                                if (s.tokens < HOLIDAY_TITLE_COST) {
                                    return info(undefined, `Needs ${HOLIDAY_TITLE_COST} ${h.token}s.`);
                                }
                                s.tokens -= HOLIDAY_TITLE_COST;
                                s.titles.push(h.id);
                                this.game.ext.save.extraTitles.push(h.title);
                                return info(undefined, `New title: ${h.title}.`);
                            }),
                            item('TREAT 10', () => {
                                if (s.tokens < 10) {
                                    return info(undefined, 'Needs 10 tokens.');
                                }
                                s.tokens -= 10;
                                return info(undefined, this.giveGear(4));
                            }),
                        ],
                    }), 'yellow')),
                    item('CALENDAR', () => info('CALENDAR', ...[ 'LANTERN FESTIVAL Jan 20-Feb 10', 'HEARTSWAY Feb 7-20', 'NOBLEBLOOM Mar 25-Apr 10', 'MIDSUMMER FIRES Jun 21-Jul 5',
                        'BREWFEAST Sep 20-Oct 6', 'HALLOWS\' EVE Oct 18-Nov 1', 'WINTERVEIL Dec 1-Jan 2' ])),
                ],
            };
        };
    }

    flightMenu(): MenuNodeFactory {
        return () => {
            const visited = this.game.ext.save.zonesVisited;
            const known = SETTLEMENTS.filter((t) => visited.includes(t.id) || this.state.flights.includes(t.id));
            return {
                title: 'FLIGHT MASTER',
                items: known.length ? known.map((t, i) => item(`${pad(t.name, 18)} ${FLIGHT_COST_PER_HOP * (i + 1)}G`, () => {
                    if (!this.game.workshop.atSettlement()) {
                        return info(undefined, 'Find a flight master in any town.');
                    }
                    const cost = FLIGHT_COST_PER_HOP * (i + 1);
                    if (!this.pay(cost)) {
                        return info(undefined, `The flight costs ${cost} gold.`);
                    }
                    const spot = exitPointFor(this.game, t.map);
                    this.game.loadMap(spot.map, spot.row, spot.col);
                    this.game.setStatusMessage(`Thou fliest to ${t.name}.`);
                    return 'close';
                })) : [ item('NO ROUTES YET', () => info(undefined, 'Visit towns to learn their flight paths.')) ],
            };
        };
    }

    formsMenu(): MenuNodeFactory {
        return () => {
            const owned = this.ownedForms();
            return {
                title: 'SHAPESHIFT',
                items: [
                    ...FORMS.map((f) => item(`${f.id === this.state.form ? '*' : ' '}${pad(f.name, 13)}${owned.includes(f.id) ? '' : ` ${f.tome}G`}`, () => {
                        if (!owned.includes(f.id)) {
                            if (!this.pay(f.tome)) {
                                return info(undefined, `The tome of ${f.name} costs ${f.tome} gold.`);
                            }
                            this.state.forms.push(f.id);
                        }
                        this.state.form = f.id;
                        return info(f.name, f.blurb, modsLine(f.mods), 'Press F in battle to shift (a free action).');
                    })),
                    item('HUMAN FORM', () => {
                        this.state.form = undefined;
                        return info(undefined, 'Thou art thyself again.');
                    }),
                ],
            };
        };
    }
}
