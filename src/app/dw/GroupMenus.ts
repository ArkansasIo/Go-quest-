/**
 * Menus for the open-world party, the Group Finder, friends, and entering instances
 * as a 4, 6 or 12-player group.
 */
import type { DwGame } from './DwGame';
import { MenuInfo, MenuItem, MenuNodeFactory, MenuResult } from './ExtMenu';
import { Groups } from './Groups';
import { getJob } from './systems/jobs';
import { InstanceDef, InstanceKind, availableInstances } from './systems/instances';
import { DIFFICULTIES, bestDifficulty, difficultyLock, getDifficulty, isLockedOutOn } from './systems/difficulty';
import { MAPPED_KINDS, instanceMapName } from './aelmoor/instanceMaps';
import { GROUP_FORMATS, GroupMember, GroupSize, OPEN_WORLD_MAX, SIZES_FOR, groupHpScale, partyXpBonus } from './aelmoor/groups';

const info = (title: string | undefined, ...lines: string[]): MenuInfo => ({ title, lines });
const item = (label: string, run: () => MenuResult, color?: string): MenuItem => ({ label, run, color });
const roleTag = (m: GroupMember) => m.role === 'tank' ? 'T' : m.role === 'healer' ? 'H' : 'D';
const memberLabel = (m: GroupMember) => `${roleTag(m)} ${m.name.padEnd(12).substring(0, 12)} ${getJob(m.job).name.substring(0, 6)} ${m.level}`;

export class GroupMenus {

    constructor(private readonly game: DwGame, private readonly startRunFight: () => MenuResult) {}

    private get g(): Groups {
        return this.game.groups;
    }

    root(): MenuNodeFactory {
        return () => ({
            title: 'PARTY & GROUPS',
            items: [
                item(`MY PARTY (${this.g.party.length + 1}/${OPEN_WORLD_MAX})`, () => this.partyMenu()),
                item('DUNGEON FINDER', () => this.dungeonFinderMenu()),
                item('GROUP FINDER', () => this.finderMenu()),
                item('QUICK PARTY', () => info('QUICK PARTY', ...this.g.quickParty().split('\n'))),
                item(`FRIENDS (${this.g.friends.length})`, () => this.friendsMenu()),
                item(`LOOT ROLLS${this.game.groupLoot.state.pending.length ? ` (${this.game.groupLoot.state.pending.length})` : ''}`, () => this.game.groupLoot.root(),
                    this.game.groupLoot.state.pending.length ? 'yellow' : undefined),
                item('DUNGEONS (4-6)', () => this.groupContent('dungeon')),
                item('TRIALS (4-12)', () => this.groupContent('trial')),
                item('TOWERS (4-12)', () => this.groupContent('tower')),
                item('RAIDS (6-12)', () => this.groupContent('raid')),
                item('GROUP RECORD', () => this.recordInfo()),
                item('ABOUT', () => info('PARTY & GROUPS',
                    'Travel with a party of up to 4. They fight beside thee in every battle and share a bonus to experience.',
                    'Dungeons are made for 4, trials and towers for 6, raids for 12. The Group Finder fills the empty seats.',
                    'Tanks hold the foe\'s attention, healers keep everyone standing, damage dealers bring it down.',
                    'Foes grow tougher with every ally. Allies knocked out stand back up after the fight.',
                    'The other adventurers are simulated: Aelmoor has no server.')),
            ],
        });
    }

    // ------------------------------------------------------------------------------ party

    private partyMenu(): MenuNodeFactory {
        return () => {
            const items: MenuItem[] = [ item(`* ${this.game.hero.name.toUpperCase()} (${this.g.heroRole().toUpperCase()})`, () => info(undefined, 'That is thee.')) ];
            this.g.party.forEach((m) => items.push(item(memberLabel(m), () => this.memberMenu(m, true))));
            if (this.g.party.length) {
                items.push(item(`XP BONUS +${Math.round(partyXpBonus(this.g.party.length) * 100)}%`, () => info(undefined,
                    `Foes have ${Math.round((groupHpScale(this.g.party.length, false) - 1) * 100)}% more health with thy party.`)));
                items.push(item('DISBAND PARTY', () => info(undefined, this.g.disband())));
            } else {
                items.push(item('INVITE SOMEONE', () => this.finderMenu()));
            }
            return { title: 'MY PARTY', items };
        };
    }

    private memberMenu(m: GroupMember, inParty: boolean): MenuNodeFactory {
        return () => {
            const items: MenuItem[] = [
                item('DETAILS', () => info(m.name,
                    `${getJob(m.job).name} - ${m.role.toUpperCase()}`,
                    `Level ${m.level}  Item level ${m.itemLevel}`,
                    `Health ${m.hp}/${m.maxHp}  Skill ${Math.round(m.skill * 100)}`,
                    m.source === 'companion' ? 'A hired companion.' : m.source === 'friend' ? 'A friend.' : 'Met through the Group Finder.')),
            ];
            if (inParty) {
                items.push(item('REMOVE FROM PARTY', () => info(undefined, this.g.kick(m.id))));
            } else {
                items.push(item('INVITE TO PARTY', () => info(undefined, this.g.invite(m))));
            }
            if (m.source !== 'companion' && !this.g.friends.some((f) => f.id === m.id)) {
                items.push(item('ADD FRIEND', () => info(undefined, this.g.addFriend(m))));
            }
            return { title: m.name, items };
        };
    }

    private finderMenu(): MenuNodeFactory {
        return () => {
            const board = this.g.finderBoard().filter((m) => !this.g.party.some((p) => p.id === m.id));
            const companions = this.g.companionsAvailable();
            return {
                title: 'LOOKING FOR GROUP',
                items: [
                    ...board.map((m) => item(memberLabel(m), () => this.memberMenu(m, false))),
                    ...companions.map((m) => item(memberLabel(m), () => this.memberMenu(m, false), 'blue')),
                ],
            };
        };
    }

    private friendsMenu(): MenuNodeFactory {
        return () => {
            const friends = this.g.friends;
            if (!friends.length) {
                return { title: 'FRIENDS', items: [ item('NO FRIENDS YET', () => info(undefined, 'Clear group content: some adventurers will want to group again.')) ] };
            }
            return {
                title: 'FRIENDS',
                items: friends.map((f) => item(memberLabel(f), () => () => ({
                    title: f.name,
                    items: [
                        item('INVITE TO PARTY', () => info(undefined, this.g.invite(f))),
                        item('REMOVE FRIEND', () => {
                            this.g.removeFriend(f.id);
                            return info(undefined, `${f.name} is no longer thy friend.`);
                        }),
                    ],
                }))),
            };
        };
    }

    private recordInfo(): MenuInfo {
        const s = this.g.state;
        return info('GROUP RECORD',
            `Clears as 4: ${s.clears[4] ?? 0}`,
            `Clears as 6: ${s.clears[6] ?? 0}`,
            `Clears as 12: ${s.clears[12] ?? 0}`,
            `Group wipes: ${s.wipes}`,
            `Friends: ${this.g.friends.length}`);
    }

    // ------------------------------------------------------------------------------ Diablo-style dungeon finder

    /** Quick match, specific-dungeon browsing, and per-dungeon difficulty selection. */
    private dungeonFinderMenu(): MenuNodeFactory {
        return () => {
            const dungeons = availableInstances('dungeon', this.game.hero.level);
            const eligible = dungeons.filter((inst) =>
                !difficultyLock(inst, this.game.ext.save.instances[inst.id], this.game.ext.difficulty) &&
                !isLockedOutOn(this.game.ext.save.lockouts, inst, this.game.ext.difficulty));
            const random = eligible.length ? eligible[Math.floor(Math.random() * eligible.length)] : undefined;
            return {
                title: 'DUNGEON FINDER',
                items: [
                    item('QUICK MATCH - RANDOM DUNGEON', () => random
                        ? this.dungeonDifficultyMenu(random)
                        : info('NO DUNGEONS AVAILABLE', 'No dungeon is currently eligible at this level and difficulty. Try a lower difficulty or gain more levels.')),
                    item(`BROWSE DUNGEONS (${dungeons.length})`, () => this.dungeonListMenu(dungeons)),
                    item(`DIFFICULTY: ${getDifficulty(this.game.ext.difficulty).name}`, () => this.finderDifficultyMenu()),
                    item('MATCHMAKING & ROLES', () => info('DUNGEON MATCHMAKING',
                        'Choose a dungeon and difficulty, then enter alone or form a simulated party.',
                        'Party of 4: 1 tank, 1 healer and 2 damage dealers.',
                        'Party of 6: 1 tank, 2 healers and 3 damage dealers.',
                        'Your current party and eligible friends are seated before the finder fills open roles.',
                        'This browser build simulates unconnected party members; live matchmaking uses the separate Multiplayer Group Finder.')),
                ],
            };
        };
    }

    private finderDifficultyMenu(): MenuNodeFactory {
        return () => ({
            title: 'DUNGEON DIFFICULTY',
            items: DIFFICULTIES.map((difficulty) => item(
                `${difficulty.level}. ${difficulty.name}`,
                () => info('DIFFICULTY UPDATED', this.game.ext.setDifficulty(difficulty.level), 'This is the default difficulty for the next dungeon finder run.'),
                this.game.ext.difficulty === difficulty.level ? 'yellow' : undefined,
            )),
        });
    }

    private dungeonListMenu(dungeons: InstanceDef[]): MenuNodeFactory {
        return () => ({
            title: 'SELECT DUNGEON',
            items: dungeons.map((inst) => {
                const record = this.game.ext.save.instances[inst.id];
                const best = bestDifficulty(record);
                return item(`${record?.clears ? '*' : ' '}${inst.name.substring(0, 20).padEnd(20)} LV${inst.level}`,
                    () => this.dungeonDifficultyMenu(inst), best ? 'blue' : undefined);
            }),
        });
    }

    private dungeonDifficultyMenu(inst: InstanceDef): MenuNodeFactory {
        return () => ({
            title: inst.name.substring(0, 22),
            items: [
                ...DIFFICULTIES.map((difficulty) => {
                    const record = this.game.ext.save.instances[inst.id];
                    const locked = difficultyLock(inst, record, difficulty.level);
                    return item(`${difficulty.name}  x${difficulty.scale.toFixed(2)}`,
                        () => locked
                            ? info(difficulty.name, locked)
                            : (() => {
                                this.game.ext.setDifficulty(difficulty.level);
                                return this.dungeonQueueMenu(inst);
                            })(),
                        locked ? 'blue' : this.game.ext.difficulty === difficulty.level ? 'yellow' : undefined);
                }),
                item('DUNGEON DETAILS', () => info(inst.name,
                    `Level ${inst.level} · ${inst.country.toUpperCase()}`,
                    `${inst.stages} encounters before the final boss.`,
                    `Cleared ${this.game.ext.save.instances[inst.id]?.clears ?? 0} times.`,
                    `Best difficulty: ${getDifficulty(bestDifficulty(this.game.ext.save.instances[inst.id]) || 1).name}`)),
            ],
        });
    }

    private dungeonQueueMenu(inst: InstanceDef): MenuNodeFactory {
        return () => ({
            title: 'FIND A DUNGEON GROUP',
            items: [
                item('ENTER SOLO', () => {
                    if (this.game.ext.save.activeRun) {
                        return info(undefined, 'Finish or abandon thy current run first.');
                    }
                    const result = this.game.ext.startRun(inst.id, this.game.hero, this.game.ext.difficulty);
                    return result.ok ? this.startRunFight() : info(inst.name, result.message);
                }, 'yellow'),
                item('FIND GROUP (4 OR 6)', () => this.sizeMenu(inst)),
                item('FIND PARTY OF 6', () => {
                    const f = GROUP_FORMATS[6];
                    if (this.game.ext.save.activeRun) {
                        return info(undefined, 'Finish or abandon thy current run first.');
                    }
                    const result = this.g.startGroupRun(inst.id, 6);
                    if (!result.ok) {
                        return info(inst.name, result.message);
                    }
                    const group = this.g.state.runGroup ?? [];
                    return () => ({
                        title: `${f.name} READY`,
                        items: [
                            ...MAPPED_KINDS.includes(inst.kind) ? [ item('WALK IN', () => {
                                this.game.loadMapAtEntry(instanceMapName(inst.id));
                                return 'close';
                            }, 'yellow') ] : [],
                            item('BEGIN', () => this.startRunFight()),
                            item('READY CHECK', () => info(f.name, ...result.message.split('\\n'))),
                            ...group.map((member) => item(memberLabel(member), () => this.memberMenu(member, false))),
                        ],
                    });
                }),
                item('BACK TO DUNGEONS', () => this.dungeonListMenu(availableInstances('dungeon', this.game.hero.level))),
            ],
        });
    }

    // ------------------------------------------------------------------------------ group content

    groupContent(kind: InstanceKind): MenuNodeFactory {
        return () => ({
            title: `GROUP ${kind.toUpperCase()}S`,
            items: availableInstances(kind, this.game.hero.level).map((inst) => {
                const locked = isLockedOutOn(this.game.ext.save.lockouts, inst, this.game.ext.difficulty);
                return item(`${inst.name.substring(0, 20).padEnd(20)} ${inst.level}`, () =>
                    locked ? info(inst.name, 'Locked until next week.') : this.sizeMenu(inst), locked ? 'blue' : undefined);
            }),
        });
    }

    /** Pick a group size for an instance, then enter. */
    sizeMenu(inst: InstanceDef): MenuNodeFactory {
        return () => ({
            title: inst.name.substring(0, 22),
            items: SIZES_FOR[inst.kind].map((size: GroupSize) => {
                const f = GROUP_FORMATS[size];
                return item(`ENTER AS ${size}  ${f.tanks}T ${f.healers}H ${f.dps}D`, () => {
                    if (this.game.ext.save.activeRun) {
                        return info(undefined, 'Finish or abandon thy current run first.');
                    }
                    const r = this.g.startGroupRun(inst.id, size);
                    if (!r.ok) {
                        return info(undefined, r.message);
                    }
                    const group = this.g.state.runGroup ?? [];
                    return () => ({
                        title: `${f.name} READY`,
                        items: [
                            ...MAPPED_KINDS.includes(inst.kind) ? [ item('WALK IN', () => {
                                this.game.loadMapAtEntry(instanceMapName(inst.id));
                                return 'close';
                            }, 'yellow') ] : [],
                            item('BEGIN', () => this.startRunFight()),
                            item('READY CHECK', () => info(f.name, ...r.message.split('\n'))),
                            ...group.map((m) => item(memberLabel(m), () => this.memberMenu(m, false))),
                        ],
                    });
                });
            }),
        });
    }
}
