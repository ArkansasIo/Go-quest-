/**
 * World items of Yggdrasil in the game: the hunt for each of the 78 (find its signs, defeat its
 * guardian, return to the archivist), the one-per-realm rule, attunement (3 at once), passives,
 * and the world power used in battle with E. See aelmoor/worldItems.ts.
 */
import type { DwGame } from './DwGame';
import type { BattleOptions } from './BattleState';
import { MenuInfo, MenuItem, MenuNodeFactory, MenuResult } from './ExtMenu';
import { playSfx } from './AudioDirector';
import { StatMods, SUBSTATS, addMods } from './systems/stats';
import { bossBaseStats } from './aelmoor/worldBosses';
import { paragonGrowth } from './systems/progression';
import { getAdventureLogSummaries } from './AdventureLog';
import { KeyStore, memoryStore } from './aelmoor/accounts';
import {
    HuntProgress, MAX_ATTUNED, SIGNS_NEEDED, WORLDS, WORLD_ITEMS, WorldItem, advanceHunt, claimItem, getWorldItem, guardianFor, guardianScale,
    heldCount, holderOf, releaseItems, worldItemMods, worldPower, worldUnlockLevel,
} from './aelmoor/worldItems';

const info = (title: string | undefined, ...lines: string[]): MenuInfo => ({ title, lines });
const item = (label: string, run: () => MenuResult, color?: string): MenuItem => ({ label, run, color });
const modsLine = (m: StatMods) => Object.entries(m).map(([ k, v ]) => `${SUBSTATS[k as keyof typeof SUBSTATS].name} +${v}`).join(', ');
const RARITY_COLOR: Record<WorldItem['rarity'], string> = { epic: 'purple', legendary: 'yellow', mythic: 'red' };
const DAY_MS = 86_400_000;

export interface WorldItemsState {
    hunts: Record<string, HuntProgress | undefined>;
    owned: string[];
    attuned: string[];
    active?: string;
    lastTransmute: Record<string, number | undefined>;
}

export const createWorldItemsState = (): WorldItemsState => ({ hunts: {}, owned: [], attuned: [], lastTransmute: {} });

const store = (): KeyStore => {
    try {
        if (typeof localStorage !== 'undefined') {
            return localStorage;
        }
    } catch {
        // blocked
    }
    return memoryStore();
};

export class WorldItems {

    /** Whether the world power was used this battle. */
    private usedThisBattle = false;

    constructor(private readonly game: DwGame, private readonly now: () => number = () => Date.now()) {}

    private hasStory(): boolean {
        return !!(this.game.story as Partial<typeof this.game.story> | undefined)?.flags;
    }

    get state(): WorldItemsState {
        const story = this.game.story;
        story.worldItems ??= createWorldItemsState();
        return story.worldItems;
    }

    private realm(): string {
        return typeof this.game.realms === 'object' ? this.game.realms.current() : 'emberfall';
    }

    private saveId(): string {
        try {
            return this.game.currentSaveId();
        } catch {
            return 'local';
        }
    }

    private readonly saveExists = (id: string): boolean => {
        try {
            return id === this.saveId() || getAdventureLogSummaries().some((s) => s.id === id);
        } catch {
            return true;
        }
    };

    mods(): StatMods {
        if (!this.hasStory()) {
            return {};
        }
        return addMods(...this.state.attuned.map((id) => getWorldItem(id)).filter((i): i is WorldItem => !!i).map(worldItemMods));
    }

    // ------------------------------------------------------------------------------ battle

    onBattleStart() {
        this.usedThisBattle = false;
    }

    /** The world power to use with E, if one is set and unused this battle. */
    activePower(): { item: WorldItem; power: ReturnType<typeof worldPower> } | undefined {
        if (!this.hasStory() || this.usedThisBattle) {
            return undefined;
        }
        const i = getWorldItem(this.state.active ?? '');
        if (!i || !this.state.owned.includes(i.id)) {
            return undefined;
        }
        const power = worldPower(i);
        return power.kind === 'transmute' ? undefined : { item: i, power };
    }

    /** Marks the power used; a consumable world item is spent and returns to the world. */
    spendPower(i: WorldItem): string | undefined {
        this.usedThisBattle = true;
        if (!worldPower(i).consumed) {
            return undefined;
        }
        const s = this.state;
        s.owned = s.owned.filter((x) => x !== i.id);
        s.attuned = s.attuned.filter((x) => x !== i.id);
        s.active = undefined;
        s.hunts[i.id] = undefined;
        releaseItems(store(), this.realm(), this.saveId(), [ i.id ]);
        return `The ${i.name} is spent, and returns to Yggdrasil.`;
    }

    /** After a won battle: hunts in their investigation stage find signs; guardians fall. */
    onVictory(o: BattleOptions): string[] {
        if (!this.hasStory()) {
            return [];
        }
        const lines: string[] = [];
        const s = this.state;
        for (const [ id, p ] of Object.entries(s.hunts)) {
            const i = getWorldItem(id);
            if (!p || !i) {
                continue;
            }
            const next = advanceHunt(p, o.endgame === `wi:${id}` ? 'guardian' : 'victory');
            if (next.stage !== p.stage) {
                lines.push(next.stage === 'challenge' ? `The signs point to the ${i.name}. Its guardian awaits (WORLD ITEMS).` :
                    next.stage === 'return' ? `The guardian falls! Return to ${i.quest.giver} to claim the ${i.name}.` : '');
            }
            s.hunts[id] = next;
        }
        return lines.filter(Boolean);
    }

    /** A hardcore hero fell: every world item returns to the world. */
    onHardcoreDeath() {
        releaseItems(store(), this.realm(), this.saveId());
    }

    // ------------------------------------------------------------------------------ actions

    private startHunt(i: WorldItem): MenuResult {
        if (this.game.hero.level < worldUnlockLevel(i.world)) {
            return info(undefined, `${i.world} opens at level ${worldUnlockLevel(i.world)}.`);
        }
        const holder = holderOf(store(), this.realm(), i.id, this.saveExists);
        if (holder && holder.save !== this.saveId()) {
            return info(i.name, `Already held on this realm by ${holder.hero}.`, 'Each world item has only one master per realm. It returns to the world if they fall for good.');
        }
        this.state.hunts[i.id] = { stage: 'investigate', signs: 0 };
        return info(i.quest.title.toUpperCase().substring(0, 26), i.quest.summary, `First, find its signs: win ${SIGNS_NEEDED} battles.`);
    }

    private fightGuardian(i: WorldItem): MenuResult {
        const g = guardianFor(i);
        const level = this.game.hero.level;
        this.game.startEncounter(g.enemy, { baseStats: bossBaseStats(Math.min(30, level)), paragon: paragonGrowth(level), scale: guardianScale(i), endgame: `wi:${i.id}`, bossName: g.name });
        return 'close';
    }

    private claim(i: WorldItem): MenuResult {
        const r = claimItem(store(), this.realm(), i.id, this.saveId(), this.game.hero.name, this.saveExists);
        if (!r.ok) {
            return info(i.name, `${r.holder.hero} claimed it first. It belongs to them on this realm.`);
        }
        const s = this.state;
        s.hunts[i.id] = { stage: 'done', signs: SIGNS_NEEDED };
        if (!s.owned.includes(i.id)) {
            s.owned.push(i.id);
        }
        if (s.attuned.length < MAX_ATTUNED) {
            s.attuned.push(i.id);
        }
        s.active ??= i.id;
        playSfx(this.game, 'questComplete');
        const mp = this.game.multiplayer;
        if (typeof mp === 'object' && mp.connected) {
            mp.broadcast({ t: 'chat', text: `[WORLD] ${this.game.hero.name} has claimed the world item ${i.name}!`.substring(0, 80) });
        }
        return info(`WORLD ITEM: ${i.name}`.substring(0, 28), `${i.quest.giver} hands thee the ${i.name}. Thy realm will know thy name.`,
            `Passive: ${modsLine(worldItemMods(i))}.`, `Power (${worldPower(i).name}): ${worldPower(i).blurb}`, 'No one else on this realm may hold it while thou livest.');
    }

    private transmute(i: WorldItem): MenuResult {
        const day = Math.floor(this.now() / DAY_MS);
        if (this.state.lastTransmute[i.id] === day) {
            return info(undefined, 'The transmutation has been used today.');
        }
        this.state.lastTransmute[i.id] = day;
        return info('WORLD TRANSMUTATION', this.game.endgame.giveGear(worldPower(i).amount));
    }

    // ------------------------------------------------------------------------------ menus

    root(): MenuNodeFactory {
        return () => {
            const s = this.state;
            const held = heldCount(store(), this.realm(), this.saveExists);
            return {
                title: 'YGGDRASIL WORLD ITEMS',
                items: [
                    item(`MY WORLD ITEMS (${s.owned.length})`, () => this.ownedMenu()),
                    ...WORLDS.map((w) => {
                        const items = WORLD_ITEMS.filter((i) => i.world === w);
                        const mine = items.filter((i) => s.owned.includes(i.id)).length;
                        const open = this.game.hero.level >= worldUnlockLevel(w);
                        return item(`${w.toUpperCase().substring(0, 20)} ${mine}/6`, () => open ? this.worldMenu(w) :
                            info(w.toUpperCase(), `This branch of Yggdrasil opens at level ${worldUnlockLevel(w)}.`), open ? undefined : 'blue');
                    }),
                    item(`ABOUT (${held}/78 HELD ON REALM)`, () => info('YGGDRASIL', 'The world tree cradles thirteen worlds on its branches; each hides six world items.',
                        'Each is unique on a realm: one master only. Hunt: find its signs (win battles), defeat its guardian, then return to its keeper.',
                        `Attune up to ${MAX_ATTUNED} for their passives; set one as thy power and press E in battle (once per fight).`,
                        'A spent consumable, or the items of a fallen hardcore hero, return to the world.')),
                ],
            };
        };
    }

    private worldMenu(world: string): MenuNodeFactory {
        return () => ({
            title: world.toUpperCase().substring(0, 24),
            items: WORLD_ITEMS.filter((i) => i.world === world).map((i) => {
                const p = this.state.hunts[i.id];
                const owned = this.state.owned.includes(i.id);
                const holder = owned ? undefined : holderOf(store(), this.realm(), i.id, this.saveExists);
                const tag = owned ? '*' : holder && holder.save !== this.saveId() ? 'X' : p ? { investigate: `${p.signs}/${SIGNS_NEEDED}`, challenge: '!', return: '>', done: '*' }[p.stage] : ' ';
                return item(`${tag} ${i.name}`.substring(0, 28), () => () => this.itemNode(i), RARITY_COLOR[i.rarity]);
            }),
        });
    }

    private itemNode(i: WorldItem) {
        const p = this.state.hunts[i.id];
        const owned = this.state.owned.includes(i.id);
        const power = worldPower(i);
        const items: MenuItem[] = [
            item('ABOUT', () => info(i.name.toUpperCase().substring(0, 28), `${i.rarity.toUpperCase()} ${i.category.toUpperCase()} - item level ${i.itemLevel}, power ${i.power}.`,
                i.description, `Passive: ${modsLine(worldItemMods(i))}.`, `${power.name}: ${power.blurb}`)),
        ];
        if (owned) {
            items.push(...this.ownedItems(i));
        } else if (!p) {
            items.push(item('BEGIN THE HUNT', () => this.startHunt(i)));
        } else if (p.stage === 'investigate') {
            items.push(item(`SIGNS ${p.signs}/${SIGNS_NEEDED}`, () => info(i.quest.title, i.quest.objectives[0].text, `Win ${SIGNS_NEEDED - p.signs} more battles.`)));
        } else if (p.stage === 'challenge') {
            items.push(item('FIGHT THE GUARDIAN', () => this.fightGuardian(i), 'red'));
        } else if (p.stage === 'return') {
            items.push(item(`RETURN TO ${i.quest.giver.toUpperCase()}`.substring(0, 28), () => this.claim(i), 'yellow'));
        }
        return { title: i.name.toUpperCase().substring(0, 24), items };
    }

    private ownedItems(i: WorldItem): MenuItem[] {
        const s = this.state;
        const attuned = s.attuned.includes(i.id);
        const power = worldPower(i);
        return [
            item(attuned ? 'UNATTUNE' : `ATTUNE (${s.attuned.length}/${MAX_ATTUNED})`, () => {
                if (attuned) {
                    s.attuned = s.attuned.filter((x) => x !== i.id);
                    return info(undefined, `${i.name} rests.`);
                }
                if (s.attuned.length >= MAX_ATTUNED) {
                    return info(undefined, `Only ${MAX_ATTUNED} world items can be attuned at once.`);
                }
                s.attuned.push(i.id);
                return info(undefined, `${i.name} is attuned: ${modsLine(worldItemMods(i))}.`);
            }),
            power.kind === 'transmute' ? item('TRANSMUTE (DAILY)', () => this.transmute(i), 'yellow') :
                item(s.active === i.id ? 'POWER: ACTIVE (E)' : 'SET AS BATTLE POWER', () => {
                    s.active = i.id;
                    return info(undefined, `${power.name} is ready. Press E in battle (once per fight).`);
                }),
        ];
    }

    private ownedMenu(): MenuNodeFactory {
        return () => ({
            title: 'MY WORLD ITEMS',
            items: this.state.owned.length ? this.state.owned.map((id) => getWorldItem(id)).filter((i): i is WorldItem => !!i).map((i) =>
                item(`${this.state.attuned.includes(i.id) ? '+' : ' '}${this.state.active === i.id ? 'E' : ' '}${i.name}`.substring(0, 28), () => () => this.itemNode(i), RARITY_COLOR[i.rarity]))
                : [ item('NONE YET', () => info(undefined, 'Begin a hunt from any world (level 10+).')) ],
        });
    }
}
