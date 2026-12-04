/**
 * Talents, pets, the wardrobe, gear loadouts, the daily login calendar and leaderboards in the
 * game, with their menus. See aelmoor/talents.ts, pets.ts, wardrobe.ts, loginRewards.ts and
 * leaderboards.ts.
 */
import type { DwGame } from './DwGame';
import { MenuInfo, MenuItem, MenuNodeFactory, MenuResult } from './ExtMenu';
import { playSfx } from './AudioDirector';
import { HERB } from './Item';
import { HERO_LOOKS } from './aelmoor/creation';
import { defaultRng, Rng } from './systems/rng';
import { StatMods, SUBSTATS, addMods } from './systems/stats';
import { contentLevel } from './systems/professions';
import { GEAR_SLOTS, GearSlot, gearTable } from './aelmoor/gearSystem';
import { materialId, materialName, materialSlotForLevel } from './aelmoor/crafting';
import { highestSkyFloor } from './aelmoor/skyreach';
import { worldTowerFlag, worldTowers } from './aelmoor/worldTowers';
import {
    MAX_RANK, POINTS_PER_TIER, TALENTS, TREES, TalentRanks, TreeId, learn, respecCost, spentIn, spentTotal, talentMods, talentPoints, tierOpen,
} from './aelmoor/talents';
import {
    EGG_PRICE, MAX_PET_LEVEL, PETS, PET_RARITY_NAMES, PetState, addPet, createPetState, feedPetXp, getPet, hatchEgg, petBonus, petMods, petXpFor,
    rollPetDrop,
} from './aelmoor/pets';
import { DYES, LOOK_CHANGE_PRICE, TRANSMOG_WEAPONS, WardrobeState, createWardrobe, dyeColor, getDye } from './aelmoor/wardrobe';
import { CALENDAR_DAYS, LoginState, canClaim, claimLogin, createLoginState, dateKey, loginReward, streakBonus } from './aelmoor/loginRewards';
import { BOARDS, BoardDef, boardWeek, standings } from './aelmoor/leaderboards';

const info = (title: string | undefined, ...lines: string[]): MenuInfo => ({ title, lines });
const item = (label: string, run: () => MenuResult, color?: string): MenuItem => ({ label, run, color });
const pad = (text: string, width: number): string => text.length >= width ? text.substring(0, width) : text + ' '.repeat(width - text.length);

export interface Loadout {
    name: string;
    pieces: Partial<Record<GearSlot, { key: string; rarity: number }>>;
}

export interface HeroSystemsState {
    talents: TalentRanks;
    pets: PetState;
    wardrobe: WardrobeState;
    loadouts: (Loadout | undefined)[];
    login: LoginState;
}

export const createHeroSystemsState = (): HeroSystemsState => ({
    talents: {}, pets: createPetState(), wardrobe: createWardrobe(), loadouts: [], login: createLoginState(),
});

export const MAX_LOADOUTS = 4;

export class HeroSystems {

    constructor(private readonly game: DwGame) {}

    private hasStory(): boolean {
        return !!(this.game.story as Partial<typeof this.game.story> | undefined)?.flags;
    }

    get state(): HeroSystemsState {
        const story = this.game.story;
        story.heroSystems ??= createHeroSystemsState();
        return story.heroSystems;
    }

    mods(): StatMods {
        return this.hasStory() ? addMods(talentMods(this.state.talents), petMods(this.state.pets)) : {};
    }

    private pay(n: number): boolean {
        if (this.game.party.gold < n) {
            return false;
        }
        this.game.party.gold -= n;
        return true;
    }

    // ------------------------------------------------------------------------------ talents

    talentsRoot(): MenuNodeFactory {
        return () => {
            const level = this.game.hero.level;
            const free = talentPoints(level) - spentTotal(this.state.talents);
            return {
                title: `TALENTS (${free} FREE)`,
                items: [
                    ...TREES.map((t) => item(`${pad(t.name, 8)} ${spentIn(this.state.talents, t.id)} PTS`, () => this.treeMenu(t.id))),
                    item(`RESPEC ${respecCost(level)}G`, () => {
                        if (!spentTotal(this.state.talents)) {
                            return info(undefined, 'Thou hast no talents to unlearn.');
                        }
                        if (!this.game.workshop.atSettlement()) {
                            return info(undefined, 'Respec at a trainer in any town.');
                        }
                        if (!this.pay(respecCost(level))) {
                            return info(undefined, `Respec costs ${respecCost(level)} gold.`);
                        }
                        this.state.talents = {};
                        return info(undefined, 'Thy talents are reset. All points are free again.');
                    }),
                    item('ABOUT', () => info('TALENTS', `One point per level to 30, then one per 12 levels (${talentPoints(720)} at 720).`,
                        `Each tree has 5 tiers; a tier opens after ${POINTS_PER_TIER} points per tier in that tree. Talents have ${MAX_RANK} ranks.`,
                        'Respec in any town for gold.')),
                ],
            };
        };
    }

    private treeMenu(tree: TreeId): MenuNodeFactory {
        return () => ({
            title: `${tree.toUpperCase()} ${spentIn(this.state.talents, tree)} PTS`,
            items: TALENTS.filter((t) => t.tree === tree).map((t) => {
                const r = this.state.talents[t.id] ?? 0;
                const open = tierOpen(this.state.talents, tree, t.tier);
                const unit = SUBSTATS[t.key].unit === '%' ? '%' : '';
                return item(`T${t.tier} ${pad(t.name, 13)} ${r}/${MAX_RANK} +${t.perRank}${unit}`, () => {
                    const res = learn(this.state.talents, t.id, this.game.hero.level);
                    if (res.ok) {
                        playSfx(this.game, 'buff');
                    }
                    return info(undefined, res.message, `${SUBSTATS[t.key].name} +${t.perRank * (this.state.talents[t.id] ?? 0)}${unit} now.`);
                }, open ? undefined : 'blue');
            }),
        });
    }

    // ------------------------------------------------------------------------------ pets

    get pets(): PetState {
        return this.state.pets;
    }

    /** After a won fight: pet XP and a chance of a new pet. */
    onVictory(boss: boolean, xp: number, rng: Rng = defaultRng): string[] {
        if (!this.hasStory()) {
            return [];
        }
        const lines: string[] = [];
        const active = this.pets.active ? getPet(this.pets.active) : undefined;
        if (active && feedPetXp(this.pets, Math.max(1, Math.round(xp / 10)))) {
            lines.push(`${active.name} grows to level ${this.pets.owned[active.id]?.level ?? 1}!`);
        }
        const drop = rollPetDrop(this.pets, rng, boss);
        if (drop && addPet(this.pets, drop)) {
            const def = getPet(drop)!;
            playSfx(this.game, 'achievement');
            lines.push(`A wild ${def.name} follows thee home! (${PET_RARITY_NAMES[def.rarity]} pet)`);
        }
        return lines;
    }

    activePetSprite(): string | undefined {
        const id = this.hasStory() ? this.pets.active : undefined;
        return id ? getPet(id)?.sprite : undefined;
    }

    petsRoot(): MenuNodeFactory {
        return () => {
            const owned = PETS.filter((p) => this.pets.owned[p.id]);
            const active = this.pets.active ? getPet(this.pets.active) : undefined;
            return {
                title: `PETS ${owned.length}/${PETS.length}`,
                items: [
                    item(`ACTIVE: ${active?.name ?? 'NONE'}`, () => active ? this.petInfo(active.id) : info(undefined, 'Pick a pet below.')),
                    item(`BUY EGG ${EGG_PRICE}G`, () => {
                        if (!this.game.workshop.atSettlement()) {
                            return info(undefined, 'Pet eggs are sold in towns.');
                        }
                        if (!this.pay(EGG_PRICE)) {
                            return info(undefined, `An egg costs ${EGG_PRICE} gold.`);
                        }
                        return info(undefined, this.hatch());
                    }),
                    ...owned.map((p) => item(`${p.id === this.pets.active ? '*' : ' '}${pad(p.name, 10)} L${this.pets.owned[p.id]?.level ?? 1} ${PET_RARITY_NAMES[p.rarity].substring(0, 4)}`,
                        () => () => ({
                            title: p.name,
                            items: [
                                item('DETAILS', () => this.petInfo(p.id)),
                                item(p.id === this.pets.active ? 'DISMISS' : 'SUMMON', () => {
                                    this.pets.active = p.id === this.pets.active ? undefined : p.id;
                                    return info(undefined, this.pets.active ? `${p.name} is at thy side.` : `${p.name} goes home.`);
                                }),
                            ],
                        }))),
                    item('ALL PETS', () => info('PET COLLECTION', ...PETS.map((p) => `${this.pets.owned[p.id] ? '*' : '-'} ${pad(p.name, 10)} ${pad(PET_RARITY_NAMES[p.rarity], 9)} ${SUBSTATS[p.key].name}`))),
                ],
            };
        };
    }

    hatch(): string {
        const id = hatchEgg(this.pets, this.game.hero.name);
        if (!id) {
            this.game.ext.addGold(this.game.party, EGG_PRICE);
            return 'Thou hast every pet already! Gold refunded.';
        }
        addPet(this.pets, id);
        playSfx(this.game, 'achievement');
        const def = getPet(id)!;
        return `The egg hatches: ${def.name}! (${PET_RARITY_NAMES[def.rarity]})`;
    }

    private petInfo(id: string): MenuInfo {
        const p = getPet(id)!;
        const rec = this.pets.owned[id] ?? { level: 1, xp: 0 };
        const unit = SUBSTATS[p.key].unit === '%' ? '%' : '';
        return info(p.name, `${PET_RARITY_NAMES[p.rarity]} pet. Level ${rec.level}/${MAX_PET_LEVEL}${rec.level < MAX_PET_LEVEL ? ` (${rec.xp}/${petXpFor(rec.level)} XP)` : ''}.`,
            `While summoned: ${SUBSTATS[p.key].name} +${petBonus(p, rec.level)}${unit} (+${p.max}${unit} at ${MAX_PET_LEVEL}).`,
            'Pets gain XP from thy battles and follow thee on the map.');
    }

    // ------------------------------------------------------------------------------ wardrobe

    get wardrobe(): WardrobeState {
        return this.state.wardrobe;
    }

    plateColor(): string | undefined {
        return this.hasStory() ? dyeColor(this.wardrobe.armorDye) : undefined;
    }

    glowColor(): string | undefined {
        return this.hasStory() ? dyeColor(this.wardrobe.weaponDye) : undefined;
    }

    wardrobeRoot(): MenuNodeFactory {
        return () => ({
            title: 'WARDROBE',
            items: [
                item(`HERO LOOK ${this.game.heroLook + 1}/${HERO_LOOKS.length}`, () => () => ({
                    title: `LOOK (${LOOK_CHANGE_PRICE}G)`,
                    items: HERO_LOOKS.map((name, i) => item(`${i === this.game.heroLook ? '*' : ' '}${String(i + 1)} ${name.toUpperCase()}`.substring(0, 24), () => {
                        if (i === this.game.heroLook) {
                            return info(undefined, 'That is thy look already.');
                        }
                        if (!this.pay(LOOK_CHANGE_PRICE)) {
                            return info(undefined, `A new look costs ${LOOK_CHANGE_PRICE} gold.`);
                        }
                        this.game.heroLook = i;
                        return info(undefined, 'Thou lookest splendid.');
                    })),
                })),
                item(`ARMOUR DYE: ${getDye(this.wardrobe.armorDye)?.name ?? 'NONE'}`, () => this.dyeMenu('armorDye')),
                item(`WEAPON DYE: ${getDye(this.wardrobe.weaponDye)?.name ?? 'NONE'}`, () => this.dyeMenu('weaponDye')),
                item(`WEAPON LOOK: ${(this.wardrobe.weaponLook ?? 'REAL').toUpperCase()}`.substring(0, 28), () => () => ({
                    title: 'WEAPON LOOK',
                    items: [ item('SHOW REAL WEAPON', () => {
                        delete this.wardrobe.weaponLook;
                        return info(undefined, 'Thy real weapon shows again.');
                    }), ...TRANSMOG_WEAPONS.map((w) => item(w.toUpperCase(), () => {
                        this.wardrobe.weaponLook = w;
                        return info(undefined, `Thy weapon now looks like a ${w.toLowerCase()}.`);
                    })) ],
                })),
                item(this.wardrobe.hideShield ? 'SHOW SHIELD' : 'HIDE SHIELD', () => {
                    this.wardrobe.hideShield = !this.wardrobe.hideShield;
                    return undefined;
                }),
            ],
        });
    }

    private dyeMenu(slot: 'armorDye' | 'weaponDye'): MenuNodeFactory {
        return () => ({
            title: slot === 'armorDye' ? 'ARMOUR DYE' : 'WEAPON DYE',
            items: DYES.map((d) => {
                const owned = this.wardrobe.dyes.includes(d.id);
                return item(`${this.wardrobe[slot] === d.id ? '*' : ' '}${pad(d.name, 12)} ${owned ? 'OWNED' : `${d.price}G`}`, () => {
                    if (!owned) {
                        if (!this.pay(d.price)) {
                            return info(undefined, `${d.name} dye costs ${d.price} gold.`);
                        }
                        this.wardrobe.dyes.push(d.id);
                    }
                    this.wardrobe[slot] = d.id === 'none' ? undefined : d.id;
                    playSfx(this.game, 'equip');
                    return info(undefined, d.id === 'none' ? 'Dye washed out.' : `Dyed ${d.name.toLowerCase()}.`);
                });
            }),
        });
    }

    // ------------------------------------------------------------------------------ loadouts

    loadoutsRoot(): MenuNodeFactory {
        return () => ({
            title: 'GEAR LOADOUTS',
            items: Array.from({ length: MAX_LOADOUTS }, (u, i) => {
                const l = this.state.loadouts[i];
                return item(l ? `${i + 1} ${l.name} (${Object.keys(l.pieces).length})` : `${i + 1} EMPTY`, () => () => ({
                    title: l ? l.name : `LOADOUT ${i + 1}`,
                    items: [
                        ...l ? [ item('EQUIP THIS SET', () => info(undefined, ...this.applyLoadout(l))) ] : [],
                        item(l ? 'SAVE CURRENT GEAR HERE' : 'SAVE CURRENT GEAR', () => info(undefined, this.saveLoadout(i))),
                        ...l ? [ item('DETAILS', () => info(l.name, ...Object.entries(l.pieces).map(([ slot, p ]) => `${pad(slot.toUpperCase(), 9)} ${this.gearName(slot as GearSlot, p.key)}`))),
                            item('DELETE', () => {
                                this.state.loadouts[i] = undefined;
                                return info(undefined, 'Loadout deleted.');
                            }) ] : [],
                    ],
                }));
            }),
        });
    }

    private gearName(slot: GearSlot, key: string): string {
        try {
            return gearTable(this.game.getEquipment(), slot)[key]?.displayName ?? key;
        } catch {
            return key;
        }
    }

    saveLoadout(index: number): string {
        const pieces: Loadout['pieces'] = {};
        for (const slot of GEAR_SLOTS) {
            const key = this.game.getWorn(slot);
            if (key) {
                pieces[slot] = { key, rarity: this.game.wornRarityOf(slot) };
            }
        }
        const names = [ 'BATTLE', 'DEFENSE', 'TREASURE', 'TRAVEL' ];
        this.state.loadouts[index] = { name: names[index] ?? `SET ${index + 1}`, pieces };
        return `Saved ${Object.keys(pieces).length} pieces as ${names[index] ?? `SET ${index + 1}`}.`;
    }

    /** Equips every piece of a loadout that is in the pack; reports what is missing. */
    applyLoadout(l: Loadout): string[] {
        let changed = 0;
        const missing: string[] = [];
        for (const [ slotKey, p ] of Object.entries(l.pieces)) {
            const slot = slotKey as GearSlot;
            if (this.game.getWorn(slot) === p.key) {
                continue;
            }
            const owned = this.game.armory.find((g) => g.slot === slot && g.key === p.key && g.rarity === p.rarity) ??
                this.game.armory.find((g) => g.slot === slot && g.key === p.key);
            if (owned) {
                this.game.equipGear(owned);
                changed++;
            } else {
                missing.push(this.gearName(slot, p.key));
            }
        }
        return [ changed ? `Equipped ${changed} piece${changed > 1 ? 's' : ''} from ${l.name}.` : `${l.name} is already on.`,
            ...missing.length ? [ `Not in thy pack: ${missing.slice(0, 4).join(', ')}.` ] : [] ];
    }

    // ------------------------------------------------------------------------------ login calendar

    loginRoot(): MenuNodeFactory {
        return () => {
            const s = this.state.login;
            const today = dateKey(new Date());
            const next = loginReward(s.claimed + 1);
            return {
                title: `DAILY REWARDS DAY ${s.claimed % CALENDAR_DAYS + (canClaim(s, today) ? 1 : 0)}`,
                items: [
                    item(canClaim(s, today) ? `CLAIM: ${next.label}` : 'CLAIMED TODAY', () => info(undefined, ...this.claim())),
                    item(`STREAK ${s.streak} (BEST ${s.bestStreak})`, () => info(undefined, `Play on consecutive days for up to +${streakBonus(31)} bonus gold a day.`,
                        `Thy streak bonus: +${streakBonus(s.streak)} gold.`)),
                    item('CALENDAR', () => info('28-DAY CALENDAR', ...Array.from({ length: 7 }, (u, w) =>
                        [ 1, 2, 3, 4 ].map((k) => {
                            const d = w * 4 + k;
                            return d <= CALENDAR_DAYS ? `${String(d).padStart(2)}${s.claimed % CALENDAR_DAYS >= d ? '*' : ' '}${loginReward(d).label.substring(0, 4)}` : '';
                        }).join(' ')))),
                ],
            };
        };
    }

    /** Claims today's login reward (also shown once a day when the game starts). */
    claim(): string[] {
        const s = this.state.login;
        const r = claimLogin(s, dateKey(new Date()));
        if (!r) {
            return [ 'Thou hast claimed today\'s reward. Come back tomorrow!' ];
        }
        const lines = [ `Daily reward, day ${r.day}: ${r.label}!` ];
        const level = contentLevel(this.game.hero.level);
        switch (r.kind) {
            case 'gold':
                this.game.ext.addGold(this.game.party, r.amount);
                break;
            case 'valor':
                if (typeof this.game.trading?.addValor === 'function') {
                    this.game.trading.addValor(r.amount);
                }
                break;
            case 'herbs': {
                let added = 0;
                for (let i = 0; i < r.amount; i++) {
                    added += this.game.party.addInventoryItem(HERB) ? 1 : 0;
                }
                lines.push(`${added} herbs added.`);
                break;
            }
            case 'materials': {
                const id = materialId('ORE', materialSlotForLevel(level));
                const bag = this.game.ext.save.materials;
                bag[id] = (bag[id] ?? 0) + r.amount;
                lines.push(`${materialName(id)} x${r.amount}.`);
                break;
            }
            case 'egg':
                lines.push(this.hatch());
                break;
            case 'title':
                if (!this.game.ext.save.extraTitles.includes('Faithful')) {
                    this.game.ext.save.extraTitles.push('Faithful');
                }
                break;
        }
        const bonus = streakBonus(s.streak);
        if (bonus) {
            this.game.ext.addGold(this.game.party, bonus);
            lines.push(`Streak of ${s.streak} days: +${bonus} gold.`);
        }
        playSfx(this.game, 'questComplete');
        return lines;
    }

    // ------------------------------------------------------------------------------ leaderboards

    private score(board: BoardDef): number {
        const flags = this.game.story.flags;
        switch (board.id) {
            case 'level': return this.game.hero.level;
            case 'power': return typeof this.game.workshop?.power === 'function' ? this.game.workshop.power().total : 0;
            case 'sky': return highestSkyFloor(flags);
            case 'towers': return worldTowers().filter((t) => flags.includes(worldTowerFlag(t))).length;
            case 'arena': return this.game.story.trade?.arena.rating ?? 1000;
            case 'achievements': return this.game.ext.save.achievements.length;
        }
    }

    leaderboardsRoot(): MenuNodeFactory {
        return () => ({
            title: 'LEADERBOARDS',
            items: BOARDS.map((b) => {
                const s = standings(b, boardWeek(new Date()), this.game.hero.name, this.score(b));
                return item(`${pad(b.name, 15)} #${s.rank}`, () => {
                    const rank = s.rank;
                    const top = s.entries.slice(0, 5).map((e, i) => `${String(i + 1).padStart(3)} ${pad(e.name, 12)} ${e.score}${e.hero ? ' <' : ''}`);
                    const near = rank > 5 ? s.entries.slice(Math.max(5, rank - 2), rank + 1).map((e, i) => `${String(Math.max(5, rank - 2) + i + 1).padStart(3)} ${pad(e.name, 12)} ${e.score}${e.hero ? ' <' : ''}`) : [];
                    return info(b.name, ...top, ...near.length ? [ '...', ...near ] : [], `Thou art #${rank} of ${s.entries.length}.`);
                });
            }),
        });
    }
}
