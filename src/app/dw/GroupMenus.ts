/**
 * Menus for the open-world party, the Group Finder, friends, and entering instances
 * as a 4, 6 or 12-player group.
 */
import type { DwGame } from './DwGame';
import { MenuInfo, MenuItem, MenuNodeFactory, MenuResult } from './ExtMenu';
import { Groups } from './Groups';
import { getJob } from './systems/jobs';
import { InstanceDef, InstanceKind, availableInstances } from './systems/instances';
import { isLockedOutOn } from './systems/difficulty';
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
