/**
 * Quest menus: the campaign (acts and main quests), the nine expansions, side quests by
 * act, the quest log with progress and rewards, and the combat rules option.
 */
import type { DwGame } from './DwGame';
import { MenuInfo, MenuItem, MenuNodeFactory, MenuResult } from './ExtMenu';
import { QuestTracker } from './QuestTracker';
import { ActDef, MAX_SIDE_QUESTS, QuestDef, actDone, campaign, campaignTotals, getAct, getQuest } from './aelmoor/quests';
import { EXPANSIONS } from './aelmoor/campaignData';
import { powerRating, ratingColor, recommendedPower } from './aelmoor/power';
import { proficiencyBonus } from './systems/d20';
import { BATTLE_MODE_LABEL, BATTLE_MODE_TEXT, STANCE_TEXT, Stance, createCombatSettings, nextBattleMode, normalizeBattleMode } from './systems/combat';

const info = (title: string | undefined, ...lines: string[]): MenuInfo => ({ title, lines });
const item = (label: string, run: () => MenuResult, color?: string): MenuItem => ({ label, run, color });

export class QuestMenus {

    constructor(private readonly game: DwGame) {}

    private get qt(): QuestTracker {
        return this.game.quests;
    }

    root(): MenuNodeFactory {
        return () => {
            this.qt.sync();
            const ready = this.qt.log.active.filter((p) => p.ready).length;
            const t = campaignTotals();
            return {
                title: 'QUESTS',
                items: [
                    item(`QUEST LOG ${this.qt.log.active.length}${ready ? ` (${ready} READY)` : ''}`, () => this.logMenu(), ready ? 'statIncrease' : undefined),
                    item('CAMPAIGN: 12 ACTS', () => this.actsMenu('base')),
                    item('EXPANSIONS: 9', () => this.expansionsMenu()),
                    item('SIDE QUESTS', () => this.sideActsMenu()),
                    item('COMBAT SETTINGS', () => this.rulesMenu()),
                    item('ABOUT', () => info('THE CAMPAIGN', `${t.acts} acts, ${t.main} main quests, ${t.side} side quests.`,
                        'Base game: 12 acts, one per region. 9 expansions of 6 acts carry the story from level 31 to 720.',
                        `Main quests join thy log by themselves. Take up to ${MAX_SIDE_QUESTS} side quests at once.`,
                        `Quests done so far: ${this.qt.log.done.length}.`)),
                ],
            };
        };
    }

    private questColor(q: QuestDef): string | undefined {
        const p = this.qt.progressOf(q.id);
        if (this.qt.isDone(q.id)) {
            return 'statIncrease';
        }
        if (p?.ready) {
            return 'blue';
        }
        return p ? undefined : ratingColor(powerRating(this.game.workshop.power().total, recommendedPower(q.level))) === 'statDecrease' ? 'statDecrease' : undefined;
    }

    private mark(q: QuestDef): string {
        const p = this.qt.progressOf(q.id);
        return this.qt.isDone(q.id) ? '*' : p?.ready ? '!' : p ? '>' : ' ';
    }

    private logMenu(): MenuNodeFactory {
        return () => {
            const active = [ ...this.qt.log.active ].sort((a, b) => Number(b.ready) - Number(a.ready));
            return {
                title: 'QUEST LOG',
                items: active.length ? active.map((p) => {
                    const q = getQuest(p.id)!;
                    return item(`${p.ready ? '!' : q.kind === 'main' ? 'M' : ' '} ${q.title}`.substring(0, 27), () => this.questMenu(q), this.questColor(q));
                }) : [ item('No quests. See SIDE QUESTS.', () => undefined) ],
            };
        };
    }

    private actsMenu(track: string): MenuNodeFactory {
        return () => {
            const acts = campaign().acts.filter((a) => a.campaign === track);
            const done = this.qt.log.done;
            return {
                title: track === 'base' ? 'CAMPAIGN' : acts[0]?.campaignName.substring(0, 22) ?? 'ACTS',
                items: acts.map((a) => {
                    const open = this.qt.actOpen(a);
                    const finished = actDone(a, done);
                    return item(`${finished ? '*' : open ? '>' : '-'}${a.number} ${a.title}`.substring(0, 27), () => this.actMenu(a),
                        finished ? 'statIncrease' : open ? 'blue' : 'statDecrease');
                }),
            };
        };
    }

    private expansionsMenu(): MenuNodeFactory {
        return () => ({
            title: 'EXPANSIONS',
            items: EXPANSIONS.map((e, i) => {
                const acts = campaign().acts.filter((a) => a.campaign === e.id);
                const open = acts.some((a) => this.qt.actOpen(a));
                const finished = acts.every((a) => actDone(a, this.qt.log.done));
                return item(`${finished ? '*' : open ? '>' : '-'}${i + 1} ${e.name}`.substring(0, 27), () => () => ({
                    title: e.name.substring(0, 22),
                    items: [
                        item('STORY', () => info(e.name, e.synopsis, `Levels ${acts[0].minLevel}-${acts[5].maxLevel}.`,
                            open ? '' : i === 0 ? 'Opens when the base campaign is finished.' : `Opens after ${EXPANSIONS[i - 1].name}.`)),
                        item('ACTS', () => this.actsMenu(e.id)),
                    ],
                }), finished ? 'statIncrease' : open ? 'blue' : 'statDecrease');
            }),
        });
    }

    private actMenu(a: ActDef): MenuNodeFactory {
        return () => ({
            title: `ACT ${a.number}`,
            items: [
                item('STORY', () => info(a.title, a.synopsis, `Levels ${a.minLevel}-${a.maxLevel}.`, actDone(a, this.qt.log.done) ? a.epilogue : '')),
                ...a.main.map((id) => {
                    const q = getQuest(id)!;
                    return item(`${this.mark(q)}${q.title}`.substring(0, 27), () => this.questMenu(q), this.questColor(q));
                }),
                item(`SIDE QUESTS (${a.side.length})`, () => this.sideList(a)),
            ],
        });
    }

    private sideActsMenu(): MenuNodeFactory {
        return () => {
            const open = campaign().acts.filter((a) => this.qt.actOpen(a));
            return {
                title: `SIDE QUESTS ${this.qt.activeSide()}/${MAX_SIDE_QUESTS}`,
                items: open.map((a) => {
                    const left = a.side.filter((id) => !this.qt.isDone(id)).length;
                    return item(`${a.campaign === 'base' ? `A${a.number}` : `${a.campaign.toUpperCase()}.${a.number}`} ${a.title}`.substring(0, 22) + ` ${left}`,
                        () => this.sideList(a), left ? undefined : 'statIncrease');
                }),
            };
        };
    }

    private sideList(a: ActDef): MenuNodeFactory {
        return () => ({
            title: a.title.substring(0, 22),
            items: a.side.map((id) => {
                const q = getQuest(id)!;
                return item(`${this.mark(q)}L${q.level} ${q.title}`.substring(0, 27), () => this.questMenu(q), this.questColor(q));
            }),
        });
    }

    private questMenu(q: QuestDef): MenuNodeFactory {
        return () => {
            const p = this.qt.progressOf(q.id);
            const done = this.qt.isDone(q.id);
            const items: MenuItem[] = [
                item('STORY', () => info(q.title, `${q.giver}:`, q.text, `Level ${q.level}  ${recommendedPower(q.level)} power recommended.`,
                    `Reward: ${q.xp} EXP, ${q.gold} gold.`)),
            ];
            const ui = this.game.ui as Partial<DwGame['ui']> | undefined;
            if (!done && typeof ui?.followWithCompass === 'function') {
                const following = ui.state?.compassQuest === q.id;
                items.push(item(following ? 'STOP FOLLOWING' : 'FOLLOW WITH COMPASS', () => {
                    ui.followWithCompass!(following ? undefined : q.id);
                    return info(undefined, following ? 'The compass follows thy tracked quests again.' :
                        ui.questTarget?.(q) ? `The compass now points to: ${q.title}.` :
                            `The compass follows ${q.title}. Its next step has no place on the map yet.`);
                }, following ? undefined : 'blue'));
            }
            q.objectives.forEach((o, i) => {
                const line = this.qt.objectiveLine(q, i);
                if (p && !done && o.type === 'check' && !line.startsWith('*')) {
                    items.push(item(`ATTEMPT ${o.ability} DC ${o.dc}`, () => info(undefined, this.qt.attemptCheck(q, i)), 'blue'));
                } else if (p && !done && o.type === 'confront' && !line.startsWith('*')) {
                    items.push(item(`CONFRONT ${o.villain}`.substring(0, 27), () => {
                        return this.qt.confront(q, i) ? 'close' : info(undefined, 'There is no one to confront.');
                    }, 'statDecrease'));
                } else {
                    items.push(item(line.substring(0, 27), () => info(undefined, line)));
                }
            });
            if (done) {
                items.push(item('COMPLETED', () => undefined, 'statIncrease'));
            } else if (p?.ready) {
                items.push(item('CLAIM REWARD', () => info('QUEST COMPLETE', ...this.qt.claim(q.id)), 'statIncrease'));
            } else if (p) {
                if (q.kind === 'side') {
                    items.push(item('ABANDON', () => info(undefined, this.qt.abandon(q.id)), 'statDecrease'));
                }
            } else {
                items.push(item('ACCEPT', () => info(undefined, this.qt.accept(q.id)), 'blue'));
            }
            const act = getAct(q.act);
            return { title: `${q.kind === 'main' ? 'MAIN' : 'SIDE'}${act ? ` - ACT ${act.number}` : ''}`, items };
        };
    }

    rulesMenu(): MenuNodeFactory {
        return () => {
            const story = this.game.story;
            const d20 = story.rules === 'd20';
            story.combat ??= createCombatSettings();
            const c = story.combat;
            c.mode = normalizeBattleMode(c.mode);
            const SPEEDS = [ '', 'SLOW', 'NORMAL', 'FAST' ];
            const items: MenuItem[] = [
                item(`MODE: ${BATTLE_MODE_LABEL[c.mode] ?? 'ACTION'}`, () => {
                    c.mode = nextBattleMode(c.mode);
                    return info(undefined, BATTLE_MODE_TEXT[c.mode]);
                }, 'blue'),
                ...(c.mode === 'realtime' ? [
                    item(`SPEED: ${SPEEDS[c.speed]}`, () => {
                        c.speed = c.speed % 3 + 1;
                        return undefined;
                    }),
                    item(`AUTO-BATTLE: ${c.auto ? 'ON' : 'OFF'}`, () => {
                        c.auto = !c.auto;
                        return info(undefined, 'Auto-battle attacks when thy real-time gauge fills.');
                    }),
                ] : [
                    item('CONTROLS & COMBAT', () => info('ACTION COMBAT',
                        'Move: arrows or WASD. Light attack: Z, J or SPACE. Heavy attack: C. Guard: hold V. Dodge: X, K or SHIFT.',
                        'Combat arts: keys 1-4. Healing item: H. Move out of red telegraph circles before attacks land.',
                        'Bosses use timed phases, enrage, barriers, life drain and charged attacks.')),
                ]),
                item(`STANCE: ${c.stance.toUpperCase()}`, () => () => ({
                    title: 'STANCE',
                    items: (Object.keys(STANCE_TEXT) as Stance[]).map((st) => item(st.toUpperCase(), () => {
                        c.stance = st;
                        return info(undefined, `${st.toUpperCase()}: ${STANCE_TEXT[st]}`);
                    }, st === c.stance ? 'blue' : undefined)),
                })),
                item(`RULES: ${d20 ? 'D20' : 'CLASSIC'}`, () => {
                    story.rules = d20 ? 'classic' : 'd20';
                    return info(undefined, `Battles now use the ${story.rules === 'd20' ? 'D20' : 'classic'} damage rules.`);
                }),
                item('ABOUT COMBAT', () => info('COMBAT',
                    'All standard monster encounters use real-time action combat. Move, aim, attack, dodge and use skills without waiting for turns.',
                    'FURY fills as thou dealest and takest damage. When full, EMBER BURST becomes available.',
                    'Monsters may inflict burning, venom, frostbite, bleeding, weakness or shock.')),
                item('ABOUT D20 MODE', () => info('D20 RULES',
                    'Attacks: d20 + proficiency + STR (DEX with light weapons) against AC. Nat 20 crits, nat 1 misses.',
                    'Foes roll against thy AC: 10 + DEX + armour (cloth 1, leather 2, chain 4, plate 6) + shield 2.',
                    'Spells and breath: a WIS or DEX save halves the damage.',
                    `Advantage against sleeping or stunned foes. One death save per battle. Proficiency now +${proficiencyBonus(this.game.hero.level)}.`)),
            ];
            return { title: 'COMBAT SETTINGS', items };;
        };
    }
}
