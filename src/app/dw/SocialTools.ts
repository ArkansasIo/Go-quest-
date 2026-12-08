/**
 * The ignore list, inspect cards, emote wheel and friends' activity feed in the game
 * (SOCIAL & COMPANIONS > SOCIAL TOOLS). See aelmoor/socialTools.ts for the rules.
 */
import type { DwGame } from './DwGame';
import { MenuInfo, MenuItem, MenuNodeFactory, MenuResult } from './ExtMenu';
import { playSfx } from './AudioDirector';
import { timeOfDay } from './aelmoor/features';
import type { GroupMember } from './aelmoor/groups';
import type { Message } from './multiplayer/protocol';
import {
    EMOTE_WHEEL, EmoteDef, InspectSubject, MAX_IGNORED, SocialToolsState, blockedFromIgnored, createSocialToolsState, friendsFeed, ignore, inspectCard,
    isIgnored, npcReaction, unignore,
} from './aelmoor/socialTools';

const info = (title: string | undefined, ...lines: string[]): MenuInfo => ({ title, lines });
const item = (label: string, run: () => MenuResult, color?: string): MenuItem => ({ label, run, color });

export class SocialTools {

    constructor(private readonly game: DwGame) {}

    private hasStory(): boolean {
        return !!(this.game.story as Partial<typeof this.game.story> | undefined)?.flags;
    }

    get state(): SocialToolsState {
        const story = this.game.story;
        story.socialTools ??= createSocialToolsState();
        return story.socialTools;
    }

    isIgnored(name: string): boolean {
        return this.hasStory() && isIgnored(this.state, name);
    }

    /** Whether a message from another player should be dropped. */
    blocks(fromName: string, msg: Message): boolean {
        return this.isIgnored(fromName) && blockedFromIgnored(msg);
    }

    private today(): number {
        return timeOfDay(this.game.story.clock).day;
    }

    private log(line: string) {
        if (typeof this.game.chatBox === 'object') {
            this.game.chatBox.pushSystem(line);
        }
    }

    // ------------------------------------------------------------------------------ people

    /** Everyone thou couldst ignore or inspect right now. */
    private others(): InspectSubject[] {
        const seen = new Map<string, InspectSubject>();
        const add = (s: InspectSubject) => {
            if (!seen.has(s.name.toUpperCase())) {
                seen.set(s.name.toUpperCase(), s);
            }
        };
        const fromMember = (m: GroupMember): InspectSubject => ({ id: m.id, name: m.name, job: m.job, role: m.role, level: m.level, itemLevel: m.itemLevel });
        const g = this.game.groups;
        g.party.forEach((m) => {
            add(fromMember(m));
        });
        g.friends.forEach((m) => {
            add(fromMember(m));
        });
        (g.state.runGroup ?? []).forEach((m) => {
            add(fromMember(m));
        });
        if (typeof this.game.multiplayer === 'object') {
            this.game.multiplayer.peerList().forEach((p) => {
                add({
                    id: p.profile.id, name: p.profile.name, job: p.profile.job, role: p.profile.role, level: p.profile.level, itemLevel: p.profile.itemLevel,
                });
            });
        }
        g.finderBoard().forEach((m) => {
            add(fromMember(m));
        });
        return [ ...seen.values() ];
    }

    private selfCard(): string[] {
        const h = this.game.hero;
        const title = this.game.ext.save.title;
        return [
            `${h.name}${title ? ` ${title}` : ''}`,
            `Level ${h.level} ${this.game.ext.save.job} (${this.game.groups.heroRole().toUpperCase()}).`,
            ...typeof this.game.appearance === 'object' ? this.game.appearance.looksSummary().slice(0, 6) : [],
        ];
    }

    // ------------------------------------------------------------------------------ emotes

    emote(e: EmoteDef): string {
        const s = this.state;
        s.emotes[e.id] = (s.emotes[e.id] ?? 0) + 1;
        const mp = this.game.multiplayer;
        if (e.wire && typeof mp === 'object' && mp.connected) {
            mp.emote(e.wire);
        } else {
            this.log(`${this.game.hero.name.toUpperCase()} ${e.self}.`);
            this.game.setStatusMessage(`* ${e.label} *`);
        }
        playSfx(this.game, 'talk');
        const npc = this.game.getNpcHeroIsFacing();
        if (npc) {
            const who = npc.name.replace(/_/g, ' ');
            const reaction = `The ${who} ${npcReaction(e, npc.name, this.today())}`;
            this.log(reaction);
            return `${e.label} at the ${who}: ${reaction}`;
        }
        return `${this.game.hero.name} ${e.self}.`;
    }

    // ------------------------------------------------------------------------------ menus

    root(): MenuNodeFactory {
        return () => {
            const s = this.state;
            return {
                title: 'SOCIAL TOOLS',
                items: [
                    item('EMOTE WHEEL', () => this.emoteMenu(), 'yellow'),
                    item('INSPECT', () => this.inspectMenu()),
                    item('FRIENDS ACTIVITY', () => this.feedInfo()),
                    item(`IGNORE LIST (${s.ignored.length}/${MAX_IGNORED})`, () => this.ignoreListMenu()),
                    item('IGNORE SOMEONE', () => this.ignorePickMenu()),
                    item('ABOUT', () => info('SOCIAL TOOLS',
                        'Ignored players\' chat, emotes, whispers and invites never reach thee, and the Group Finder never matches thee with them.',
                        'Emotes the other players know are sent to them; the rest show only on thy screen. Emote at a townsperson to see how they take it.',
                        'Inspect anyone in thy party, friends list, group or the Group Finder, or another player online.',
                        'Friends activity shows what thy friends have been up to these last days.')),
                ],
            };
        };
    }

    private emoteMenu(): MenuNodeFactory {
        return () => ({
            title: 'EMOTE WHEEL',
            items: EMOTE_WHEEL.map((e) => item(`${e.label}${e.wire ? '' : ' (LOCAL)'}`, () => info(undefined, this.emote(e)))),
        });
    }

    private inspectMenu(): MenuNodeFactory {
        return () => ({
            title: 'INSPECT',
            items: [
                item(`* ${this.game.hero.name.toUpperCase()} (THEE)`, () => info('INSPECT', ...this.selfCard())),
                ...this.others().slice(0, 14).map((o) => item(`${o.name.substring(0, 14).padEnd(14)} ${o.level} ${o.role.substring(0, 1).toUpperCase()}${this.isIgnored(o.name) ? ' X' : ''}`,
                    () => info('INSPECT', ...inspectCard(o)))),
            ],
        });
    }

    private feedInfo(): MenuInfo {
        const friends = this.game.groups.friends;
        if (!friends.length) {
            return info('FRIENDS ACTIVITY', 'Thou hast no friends listed yet. Group with others and they may ask to stay friends.');
        }
        const today = this.today();
        this.state.feedReadDay = today;
        const feed = friendsFeed(friends.filter((f) => !this.isIgnored(f.name)), today);
        return info('FRIENDS ACTIVITY', ...feed.length ? feed.slice(0, 10).map((e) => `${e.day === today ? 'Today' : `Day ${e.day}`}: ${e.text}`) :
            [ 'All quiet among thy friends.' ]);
    }

    private ignoreListMenu(): MenuNodeFactory {
        return () => {
            const s = this.state;
            return {
                title: 'IGNORE LIST',
                items: s.ignored.length ? s.ignored.map((n) => item(n.substring(0, 24), () => () => ({
                    title: n.substring(0, 24),
                    items: [ item('STOP IGNORING', () => info(undefined, unignore(s, n))) ],
                }))) : [ item('Nobody is ignored.', () => undefined) ],
            };
        };
    }

    private ignorePickMenu(): MenuNodeFactory {
        return () => {
            const people = this.others().filter((o) => !this.isIgnored(o.name)).slice(0, 14);
            return {
                title: 'IGNORE WHOM?',
                items: people.length ? people.map((o) => item(o.name.substring(0, 24), () =>
                    info(undefined, ignore(this.state, o.name, this.game.hero.name)), 'red')) : [ item('Nobody around.', () => undefined) ],
            };
        };
    }
}
