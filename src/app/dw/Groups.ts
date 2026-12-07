/**
 * Runs group play in the game: the open-world party, the Group Finder, and 4/6/12-player
 * instance runs (dungeons, trials, towers and raids). See aelmoor/groups.ts.
 */
import type { DwGame } from './DwGame';
import { playSfx } from './AudioDirector';
import { getJob, Role } from './systems/jobs';
import { defaultRng, Rng, seededRng } from './systems/rng';
import { getInstance } from './systems/instances';
import { getZoneActivity } from './systems/zoneInstances';
import { getCompanion } from './systems/companions';
import { timeOfDay } from './aelmoor/features';
import { gearTable, GEAR_SLOTS, rollLoot } from './aelmoor/gearSystem';
import { rollRarity } from './aelmoor/rarity';
import {
    GROUP_FORMATS, GroupMember, GroupSize, GroupState, OPEN_WORLD_MAX, RoundResult, companionMember, createGroupState, findGroup, finderSeed,
    foeStrikesGroup, generateMember, groupItemLevel, groupRarityBonus, groupRound, groupValor, heroAggroShare, lootRoll, openRoles, readyCheck,
    reviveGroup,
} from './aelmoor/groups';

const MAX_FRIENDS = 20;

export class Groups {

    constructor(private readonly game: DwGame) {}

    get state(): GroupState {
        const story = this.game.story;
        story.groups ??= createGroupState();
        return story.groups;
    }

    private hasStory(): boolean {
        return !!(this.game.story as Partial<typeof this.game.story> | undefined)?.flags;
    }

    private day(): number {
        return timeOfDay(this.game.story.clock).day;
    }

    heroRole(): Role {
        return getJob(this.game.ext.save.job).role;
    }

    heroItemLevel(): number {
        return typeof this.game.workshop?.heroItemLevel === 'function' ? this.game.workshop.heroItemLevel() : this.game.hero.level;
    }

    // ------------------------------------------------------------------------------ open-world party

    get party(): GroupMember[] {
        return this.state.party;
    }

    /** Players on thy ignore list are never matched with thee. */
    private ignored(name: string): boolean {
        return typeof this.game.socialTools === 'object' && this.game.socialTools.isIgnored(name);
    }

    /** Today's Group Finder board: adventurers looking for a party, a few of each role. */
    finderBoard(): GroupMember[] {
        const rng = seededRng(finderSeed(this.day(), `board:${this.game.hero.name}`));
        const level = this.game.hero.level;
        const ilvl = this.heroItemLevel();
        const roles: Role[] = [ 'tank', 'tank', 'healer', 'healer', 'dps', 'dps', 'dps', 'dps' ];
        const taken = new Set(this.party.map((m) => m.id));
        return roles.map((r) => generateMember(rng, r, level, ilvl)).filter((m) => !taken.has(m.id) && !this.ignored(m.name));
    }

    /** Hired companions who can join the party. */
    companionsAvailable(): GroupMember[] {
        const ext = this.game.ext;
        return Object.keys(ext.save.companions).map((id) => {
            const def = getCompanion(id);
            return def ? companionMember(id, def.name, def.job, this.game.hero.level, this.heroItemLevel()) : undefined;
        }).filter((m): m is GroupMember => !!m && !this.party.some((p) => p.id === m.id));
    }

    invite(member: GroupMember): string {
        if (this.party.length >= OPEN_WORLD_MAX - 1) {
            return `Thy party is full (${OPEN_WORLD_MAX} with thee).`;
        }
        if (this.party.some((m) => m.id === member.id)) {
            return `${member.name} is already in thy party.`;
        }
        this.party.push({ ...member, hp: member.maxHp });
        playSfx(this.game, 'partyJoin');
        return `${member.name} the ${getJob(member.job).name} joins thy party!`;
    }

    kick(id: string): string {
        const m = this.party.find((p) => p.id === id);
        this.state.party = this.party.filter((p) => p.id !== id);
        return m ? `${m.name} leaves thy party.` : 'No such member.';
    }

    disband(): string {
        const n = this.party.length;
        this.state.party = [];
        return n ? 'Thy party disbands. Safe travels!' : 'Thou travelest alone.';
    }

    /** Fills the open-world party with one tank, one healer and one damage dealer. */
    quickParty(): string {
        const board = this.finderBoard();
        const want: Role[] = [ 'tank', 'healer', 'dps' ].filter((r) => r !== this.heroRole() || r === 'dps') as Role[];
        const lines: string[] = [];
        for (const role of want) {
            if (this.party.length >= OPEN_WORLD_MAX - 1) {
                break;
            }
            if (this.party.some((m) => m.role === role) && role !== 'dps') {
                continue;
            }
            const pickOne = board.find((m) => m.role === role && !this.party.some((p) => p.id === m.id));
            if (pickOne) {
                lines.push(this.invite(pickOne));
            }
        }
        return lines.length ? lines.join('\n') : 'No one else is looking for a party right now.';
    }

    // ------------------------------------------------------------------------------ friends

    get friends(): GroupMember[] {
        return this.state.friends;
    }

    addFriend(member: GroupMember): string {
        if (this.friends.some((f) => f.id === member.id)) {
            return `${member.name} is already thy friend.`;
        }
        if (this.friends.length >= MAX_FRIENDS) {
            this.friends.shift();
        }
        this.friends.push({ ...member, source: 'friend', hp: member.maxHp });
        return `${member.name} is now thy friend.`;
    }

    removeFriend(id: string) {
        this.state.friends = this.friends.filter((f) => f.id !== id);
    }

    // ------------------------------------------------------------------------------ instance groups

    /** Members fighting alongside the hero right now. */
    battleMembers(instance: boolean): GroupMember[] {
        if (!this.hasStory()) {
            return [];
        }
        if (instance && this.state.runGroup) {
            return this.state.runGroup;
        }
        return this.party;
    }

    /** Builds a Group Finder roster and starts a zone-owned dungeon or raid. */
    startZoneGroup(activityId: string, size: 4 | 12): { ok: boolean; message: string } {
        const activity = getZoneActivity(activityId);
        if (!activity) {
            return { ok: false, message: 'No such zone activity.' };
        }
        const premade = [ ...this.party, ...this.friends ];
        const seed = finderSeed(this.day(), `zone:${activityId}:${size}:${this.state.clears[size] ?? 0}`);
        const group = findGroup(size, this.heroRole(), this.game.hero.level, this.heroItemLevel(), premade, seed, (name) => this.ignored(name));
        try {
            this.game.startZoneInstance(activityId, size);
        } catch (error) {
            return { ok: false, message: error instanceof Error ? error.message : 'Could not form the group.' };
        }
        this.state.runGroup = group;
        this.state.runSize = size;
        playSfx(this.game, 'readyCheck');
        return { ok: true, message: `${activity.name}: ${size}-player group ready.` };
    }

    /** Builds a group for an instance and starts the run. */
    startGroupRun(instanceId: string, size: GroupSize): { ok: boolean; message: string } {
        if (this.game.ext.save.activeRun) {
            return { ok: false, message: 'Finish or abandon thy current run first.' };
        }
        const instance = getInstance(instanceId);
        if (!instance) {
            return { ok: false, message: 'No such place.' };
        }
        const premade = [ ...this.party, ...this.friends ];
        const seed = finderSeed(this.day(), `${instanceId}:${size}:${this.state.clears[size] ?? 0}`);
        const group = findGroup(size, this.heroRole(), this.game.hero.level, this.heroItemLevel(), premade, seed, (name) => this.ignored(name));
        const check = readyCheck(group, Math.round(this.heroItemLevel() * 0.8));
        const started = this.game.ext.startRun(instanceId, this.game.hero, this.game.ext.difficulty);
        if (!started.ok) {
            return started;
        }
        this.state.runGroup = group;
        playSfx(this.game, 'readyCheck');
        this.state.runSize = size;
        const format = GROUP_FORMATS[size];
        const lines = [
            `${format.name}: ${format.tanks} tank, ${format.healers} healer${format.healers > 1 ? 's' : ''}, ${format.dps} damage.`,
            `Group item level ${groupItemLevel(group, this.heroItemLevel())}. ${check.ready ? 'Ready check passed!' : `${check.notReady.length} under-geared.`}`,
            started.message,
        ];
        return { ok: true, message: lines.join('\n') };
    }

    /** Group roster lines for the menu. */
    rosterLines(members: GroupMember[]): string[] {
        return members.map((m) => `${m.role === 'tank' ? 'T' : m.role === 'healer' ? 'H' : 'D'} ${m.name.padEnd(12)} ${getJob(m.job).name.substring(0, 7)} ${m.itemLevel}`);
    }

    /** Roles still open for a size, given the hero's role and pre-made members. */
    openRolesFor(size: GroupSize): Role[] {
        return openRoles(GROUP_FORMATS[size], this.heroRole(), []);
    }

    // ------------------------------------------------------------------------------ battle hooks

    /** The group's actions for a round of battle. */
    round(members: GroupMember[], heroHit: number, enemyStrength: number, boss: boolean, rng: Rng = defaultRng): RoundResult {
        const hero = this.game.hero;
        return groupRound(members, {
            heroHit, heroItemLevel: this.heroItemLevel(), heroHpRatio: hero.hp / Math.max(1, hero.maxHp), heroMaxHp: hero.maxHp,
            enemyStrength, boss,
        }, rng);
    }

    /** Whether the foe goes after the group (true) or the hero (false) this turn. */
    foeTargetsGroup(members: GroupMember[], rng: Rng = defaultRng): boolean {
        if (!members.some((m) => m.hp > 0)) {
            return false;
        }
        return rng() >= heroAggroShare(this.heroRole(), members);
    }

    strikeGroup(members: GroupMember[], strength: number, boss: boolean, rng: Rng = defaultRng) {
        return foeStrikesGroup(members, strength, boss, rng);
    }

    /** After a won fight: the group recovers; instance clears pay out Valor and loot rolls. */
    afterVictory(members: GroupMember[], runDone: boolean, rng: Rng = defaultRng): string[] {
        reviveGroup(members);
        if (!runDone || !this.state.runGroup || members !== this.state.runGroup) {
            return [];
        }
        const size = this.state.runSize ?? 4;
        const lines: string[] = [];
        this.state.clears[size] = (this.state.clears[size] ?? 0) + 1;
        if (typeof this.game.trading?.addValor === 'function') {
            lines.push(this.game.trading.addValor(groupValor(size, true)));
        }
        // need/greed on the boss's drop
        const roles: Role[] = [ 'tank', 'healer', 'dps' ];
        const dropRole = roles[Math.floor(rng() * roles.length)];
        const drop = this.pickGroupGear(size, rng);
        if (drop && typeof this.game.groupLoot === 'object') {
            // the hero chooses Need, Greed or Pass in PARTY & GROUPS > LOOT ROLLS
            lines.push(...this.game.groupLoot.addDrop(drop, members, dropRole, rng));
        } else {
            const roll = lootRoll(members, this.game.hero.name, dropRole, this.heroRole(), rng);
            const hero = roll.rolls[0];
            lines.push(`Loot roll (${dropRole}): thou rollest ${hero.roll}${hero.need ? ' NEED' : ' GREED'}.`);
            if (roll.winner === this.game.hero.name) {
                const gear = drop ? this.game.grantGear(drop.key, drop.rarity) : undefined;
                lines.push(gear ? `Thou winnest ${gear}!` : 'Thou winnest the roll, but the chest is empty.');
            } else {
                lines.push(`${roll.winner} wins the drop.`);
            }
        }
        // someone from the group may want to stay friends
        const friendly = members.filter((m) => m.source === 'finder' && rng() < 0.3).slice(0, 1);
        friendly.forEach((m) => lines.push(`${m.name}: "Good run! Let us group again."`, this.addFriend(m)));
        delete this.state.runGroup;
        delete this.state.runSize;
        return lines;
    }

    /** The boss's gear drop for a group run (not yet given to anyone). */
    private pickGroupGear(size: GroupSize, rng: Rng): { key: string; slot: string; name: string; rarity: number } | undefined {
        try {
            const eq = this.game.getEquipment();
            const gear = rollLoot(eq, rng, Math.min(30, this.game.hero.level + 2), 0.3);
            if (!gear) {
                return undefined;
            }
            const slot = GEAR_SLOTS.find((s) => gearTable(eq, s)[gear.key]);
            if (!slot) {
                return undefined;
            }
            const name = gearTable(eq, slot)[gear.key]?.displayName ?? gear.key;
            return { key: gear.key, slot, name, rarity: rollRarity(rng, 1 + groupRarityBonus(size)) };
        } catch {
            return undefined;
        }
    }

    /** The run ended without a clear (fled or fell). */
    runFailed(wiped: boolean) {
        if (wiped) {
            this.state.wipes++;
        }
        delete this.state.runGroup;
        delete this.state.runSize;
    }
}
