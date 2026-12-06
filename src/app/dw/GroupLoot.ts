/**
 * Need/Greed/Pass loot rolls on group bosses' drops (PARTY & GROUPS > LOOT ROLLS).
 * See aelmoor/lootRolls.ts for the rules.
 */
import type { DwGame } from './DwGame';
import { MenuInfo, MenuItem, MenuNodeFactory, MenuResult } from './ExtMenu';
import { playSfx } from './AudioDirector';
import { Rng, defaultRng } from './systems/rng';
import type { Role } from './systems/jobs';
import type { GroupMember } from './aelmoor/groups';
import { rarityName } from './aelmoor/rarity';
import {
    GroupLootState, MAX_PENDING, PendingDrop, RollChoice, canNeed, createGroupLootState, memberChoice, recordHistory, resolveDrop, rollD100,
} from './aelmoor/lootRolls';

const info = (title: string | undefined, ...lines: string[]): MenuInfo => ({ title, lines });
const item = (label: string, run: () => MenuResult, color?: string): MenuItem => ({ label, run, color });
const ROLE_SINGULAR: Record<Role, string> = { tank: 'tank', healer: 'healer', dps: 'damage dealer' };
const ROLE_PLURAL: Record<Role, string> = { tank: 'tanks', healer: 'healers', dps: 'damage dealers' };

export class GroupLoot {

    constructor(private readonly game: DwGame, private readonly rng: Rng = defaultRng) {}

    get state(): GroupLootState {
        const story = this.game.story;
        story.groupLoot ??= createGroupLootState();
        return story.groupLoot;
    }

    private heroRole(): Role {
        return this.game.groups.heroRole();
    }

    /** A boss dropped gear: the group chooses now, the hero later. */
    addDrop(drop: { key: string; slot: string; name: string; rarity: number }, members: GroupMember[], dropRole: Role, rng: Rng = this.rng): string[] {
        const s = this.state;
        const lines: string[] = [];
        if (s.pending.length >= MAX_PENDING) {
            const oldest = s.pending[0];
            lines.push(`Thou waitest too long on ${oldest.name}: thou greedest it.`, ...this.roll(oldest, 'greed'));
        }
        const pending: PendingDrop = {
            id: `drop${s.nextId++}`,
            ...drop,
            dropRole,
            rolls: members.map((m) => {
                const choice = memberChoice(m.role, dropRole, rng);
                return { name: m.name, role: m.role, choice, roll: choice === 'pass' ? 0 : rollD100(rng) };
            }),
        };
        s.pending.push(pending);
        playSfx(this.game, 'lootRoll');
        lines.push(`The boss drops ${rarityName(drop.rarity)} ${drop.name} (${dropRole.toUpperCase()})!`,
            'Roll NEED, GREED or PASS: PARTY & GROUPS > LOOT ROLLS.');
        return lines;
    }

    /** The hero rolls on a pending drop. */
    roll(drop: PendingDrop, choice: RollChoice): string[] {
        const s = this.state;
        if (!s.pending.includes(drop)) {
            return [ 'That roll is over.' ];
        }
        if (choice === 'need' && !canNeed(this.heroRole(), drop)) {
            return [ `Only a ${ROLE_SINGULAR[drop.dropRole]} may NEED this. Roll GREED or PASS.` ];
        }
        s.pending = s.pending.filter((d) => d !== drop);
        s.rolled++;
        const r = resolveDrop(drop, this.game.hero.name, this.heroRole(), choice, this.rng);
        if (r.heroWins) {
            s.won++;
            const got = this.game.grantGear(drop.key, drop.rarity);
            r.lines.push(got ? `${got} is thine!` : 'But it slipped through thy fingers.');
            playSfx(this.game, 'coin');
        }
        recordHistory(s, { name: drop.name, winner: r.winner ?? 'NOBODY', choice: r.winnerChoice ?? 'pass' });
        return r.lines;
    }

    root(): MenuNodeFactory {
        return () => {
            const s = this.state;
            return {
                title: 'LOOT ROLLS',
                items: [
                    ...s.pending.map((d) => item(`${d.name.substring(0, 18).padEnd(18)} ${d.dropRole.toUpperCase()}`, () => this.dropMenu(d), 'yellow')),
                    ...s.pending.length ? [] : [ item('No drops waiting.', () => info(undefined, 'Clear a dungeon, trial, tower or raid with a group.')) ],
                    item(`HISTORY (${s.history.length})`, () => info('LOOT HISTORY', ...s.history.length ?
                        s.history.map((h) => `${h.name.substring(0, 16)}: ${h.winner}${h.choice === 'pass' ? '' : ` (${h.choice.toUpperCase()})`}`) : [ 'No rolls yet.' ])),
                    item(`WON ${s.won} OF ${s.rolled}`, () => info(undefined, `Thou hast won ${s.won} of ${s.rolled} rolls.`)),
                    item('ABOUT', () => info('LOOT ROLLS',
                        'A group boss drops one piece for the whole group. Everyone rolls 1-100.',
                        'NEED is only for the role the piece suits; any NEED beats every GREED. PASS gives thy chance away.',
                        `Up to ${MAX_PENDING} drops wait for thee; past that the oldest is greeded for thee.`)),
                ],
            };
        };
    }

    private dropMenu(d: PendingDrop): MenuNodeFactory {
        return () => {
            const need = canNeed(this.heroRole(), d);
            return {
                title: d.name.substring(0, 24),
                items: [
                    item('NEED', () => info('NEED', ...this.roll(d, 'need')), need ? 'yellow' : 'blue'),
                    item('GREED', () => info('GREED', ...this.roll(d, 'greed'))),
                    item('PASS', () => info('PASS', ...this.roll(d, 'pass'))),
                    item('WHO WANTS IT?', () => info(d.name.substring(0, 24),
                        `${rarityName(d.rarity)} ${d.slot}, for ${ROLE_PLURAL[d.dropRole]}. Thou art a ${ROLE_SINGULAR[this.heroRole()]}.`,
                        ...d.rolls.map((r) => `${r.name} (${r.role}): ${r.choice === 'pass' ? 'passed' : `chose ${r.choice.toUpperCase()}`}`))),
                ],
            };
        };
    }
}
