/**
 * Part 1 of the backlog in the game: skill bar, weapon swap, paragon board and glyphs,
 * legendary aspects, item traits, world tiers, talent loadouts, class mechanics, elixirs and
 * incense, damage numbers and the combat log, and hardcore mode. See aelmoor/combatPlus.ts.
 */
import type { DwGame } from './DwGame';
import { MenuInfo, MenuItem, MenuNodeFactory, MenuResult } from './ExtMenu';
import { playSfx } from './AudioDirector';
import { defaultRng, Rng } from './systems/rng';
import { StatMods, SUBSTATS, addMods } from './systems/stats';
import { getJob } from './systems/jobs';
import { WEAPON_FAMILY } from './aelmoor/mastery';
import { GEAR_SLOTS, GearSlot, OwnedGear, gearTable } from './aelmoor/gearSystem';
import { castableSpells, getSchool } from './aelmoor/spellSchools';
import { getArt } from './aelmoor/combatArts';
import {
    ASPECTS, AspectSlot, AspectState, ActiveConsumables, BAR_SLOTS, BarSlot, CLASS_MECHANICS, CONSUMABLES, ClassMechanic, GLYPHS, IMPRINT_COST,
    MAX_SKILL_RANK, MAX_TRAIT, PARAGON_BOARDS, ParagonState, RANK_USES, SLOT_TRAITS, WORLD_TIERS, allocateNode, aspectMods, consumableMods,
    createAspects, createParagon, extractAspect, imprint, mechanicFor, paragonMods, paragonPoints, paragonSpent, rankPower, skillRank, swapMods,
    tickConsumables, traitCost, traitMods, worldTier,
} from './aelmoor/combatPlus';

const info = (title: string | undefined, ...lines: string[]): MenuInfo => ({ title, lines });
const item = (label: string, run: () => MenuResult, color?: string): MenuItem => ({ label, run, color });
const pad = (text: string, width: number): string => text.length >= width ? text.substring(0, width) : text + ' '.repeat(width - text.length);

export interface TalentSpec {
    name: string;
    talents: Record<string, number | undefined>;
}

export interface CombatPlusState {
    bar: (BarSlot | undefined)[];
    skillUses: Record<string, number | undefined>;
    altWeapon?: { key: string; rarity: number };
    paragon: ParagonState;
    aspects: AspectState;
    traits: Record<string, number | undefined>;
    worldTier: number;
    specs: (TalentSpec | undefined)[];
    activeSpec: number;
    consumables: ActiveConsumables;
    hardcore: boolean;
    combatLog: string[];
}

export const createCombatPlusState = (): CombatPlusState => ({
    bar: [], skillUses: {}, paragon: createParagon(), aspects: createAspects(), traits: {}, worldTier: 1, specs: [], activeSpec: 0,
    consumables: {}, hardcore: false, combatLog: [],
});

const spentTotal = (t: Record<string, number | undefined>): number => Object.values(t).reduce<number>((n, v) => n + (v ?? 0), 0);

const barKey = (s: BarSlot) => `${s.kind}:${s.ref}`;

export class CombatPlus {

    constructor(private readonly game: DwGame) {}

    private hasStory(): boolean {
        return !!(this.game.story as Partial<typeof this.game.story> | undefined)?.flags;
    }

    get state(): CombatPlusState {
        const story = this.game.story;
        story.combatPlus ??= createCombatPlusState();
        return story.combatPlus;
    }

    private pay(n: number): boolean {
        if (this.game.party.gold < n) {
            return false;
        }
        this.game.party.gold -= n;
        return true;
    }

    private wornSlots(): string[] {
        return GEAR_SLOTS.filter((s) => !!this.game.getWorn(s));
    }

    private family(weaponKey: string | undefined): string | undefined {
        if (!weaponKey) {
            return undefined;
        }
        try {
            const w = this.game.getWeapon(weaponKey);
            return w.weaponClass ? WEAPON_FAMILY[w.weaponClass] ?? 'blade' : 'blade';
        } catch {
            return undefined;
        }
    }

    mods(): StatMods {
        if (!this.hasStory()) {
            return {};
        }
        const s = this.state;
        const worn = this.wornSlots();
        return addMods(
            swapMods(this.family(this.game.getWorn('weapon')), this.family(s.altWeapon?.key)),
            paragonMods(s.paragon), aspectMods(s.aspects, worn), traitMods(s.traits, worn), worldTier(s.worldTier).mods, consumableMods(s.consumables),
        );
    }

    tier() {
        return worldTier(this.hasStory() ? this.state.worldTier : 1);
    }

    // ------------------------------------------------------------------------------ battle hooks

    /** Power multiplier for a skill from its rank (used when it is cast from anywhere). */
    skillPower(kind: BarSlot['kind'], ref: string): number {
        return this.hasStory() ? rankPower(skillRank(this.state.skillUses[`${kind}:${ref}`] ?? 0)) : 1;
    }

    /** Counts a use of a skill; returns a line when it ranks up. */
    useSkill(kind: BarSlot['kind'], ref: string, name: string): string | undefined {
        if (!this.hasStory()) {
            return undefined;
        }
        const key = `${kind}:${ref}`;
        const before = skillRank(this.state.skillUses[key] ?? 0);
        this.state.skillUses[key] = (this.state.skillUses[key] ?? 0) + 1;
        const after = skillRank(this.state.skillUses[key] ?? 0);
        return after > before ? `${name} reaches rank ${after}!` : undefined;
    }

    mechanic(): ClassMechanic {
        return mechanicFor(this.game.ext.save.job);
    }

    log(line: string) {
        if (!this.hasStory()) {
            return;
        }
        const s = this.state;
        s.combatLog.unshift(line);
        s.combatLog.length = Math.min(s.combatLog.length, 60);
    }

    /** After a won fight: buffs tick down. */
    onVictory(): string[] {
        return this.hasStory() ? tickConsumables(this.state.consumables) : [];
    }

    /** Swaps the held weapon with the swap weapon. Returns a line, or undefined if there is none. */
    swapWeapons(): string | undefined {
        const s = this.state;
        const alt = s.altWeapon;
        if (!alt) {
            return undefined;
        }
        const current = this.game.getWorn('weapon');
        const owned: OwnedGear = { slot: 'weapon', key: alt.key, rarity: alt.rarity };
        // the swap weapon is kept aside, out of the armory
        this.game.armory.push(owned);
        this.game.equipGear(owned);
        const back = current ? this.game.armory.findIndex((g) => g.slot === 'weapon' && g.key === current) : -1;
        s.altWeapon = back >= 0 ? (() => {
            const g = this.game.armory.splice(back, 1)[0];
            return { key: g.key, rarity: g.rarity ?? 2 };
        })() : undefined;
        return `Thou swappest to thy ${this.gearName('weapon', alt.key)}.`;
    }

    /** Called when the hero dies: hardcore heroes are gone for good. Returns true if so. */
    hardcoreDeath(): boolean {
        if (!this.hasStory() || !this.state.hardcore) {
            return false;
        }
        this.game.deleteCurrentSave();
        return true;
    }

    /** Called when legendary-or-better gear is salvaged: may add an aspect to the codex. */
    onSalvage(slot: GearSlot, rarity: number, rng: Rng = defaultRng): string | undefined {
        if (!this.hasStory()) {
            return undefined;
        }
        const aSlot = slot as AspectSlot;
        if (!ASPECTS.some((a) => a.slot === aSlot)) {
            return undefined;
        }
        const id = extractAspect(this.state.aspects, aSlot, rarity, rng);
        const a = ASPECTS.find((x) => x.id === id);
        return a ? `Aspect extracted: ASPECT OF ${a.name} (${a.slot}).` : undefined;
    }

    private gearName(slot: GearSlot, key: string): string {
        try {
            return gearTable(this.game.getEquipment(), slot)[key]?.displayName ?? key;
        } catch {
            return key;
        }
    }

    // ------------------------------------------------------------------------------ menus

    root(): MenuNodeFactory {
        return () => {
            const s = this.state;
            const level = this.game.hero.level;
            return {
                title: 'COMBAT & PROGRESS',
                items: [
                    item('SKILL BAR', () => this.barMenu()),
                    item(`COMBAT ARTS ${this.game.gearProgress.state.arts.length}/4`, () => this.game.gearProgress.artsMenu()),
                    item('SPECIALIZATION', () => this.game.gearProgress.specMenu()),
                    item('GEAR TIERS & STARS', () => this.game.gearProgress.tiersMenu()),
                    item(`SWAP WEAPON: ${s.altWeapon ? this.gearName('weapon', s.altWeapon.key).substring(0, 12) : 'NONE'}`, () => this.swapMenu()),
                    item(`PARAGON ${paragonSpent(s.paragon)}/${paragonPoints(level)}`, () => this.paragonMenu()),
                    item(`ASPECTS ${s.aspects.codex.length}/${ASPECTS.length}`, () => this.aspectsMenu()),
                    item('ITEM TRAITS', () => this.traitsMenu()),
                    item(`DIFFICULTY: ${this.tier().name}`, () => this.tierMenu()),
                    item('TALENT LOADOUTS', () => this.specsMenu()),
                    item(`CLASS: ${this.mechanic().name}`, () => info(this.mechanic().name, this.mechanic().blurb,
                        `Thy class (${getJob(this.game.ext.save.job).name}) builds ${this.mechanic().max} charges, then it fires.`, 'Charges show on the battle screen.')),
                    item('ELIXIRS & INCENSE', () => this.consumablesMenu()),
                    item('COMBAT LOG', () => info('COMBAT LOG', ...s.combatLog.length ? s.combatLog.slice(0, 12) : [ 'No fights yet.' ])),
                    item(`HARDCORE: ${s.hardcore ? 'ON' : 'OFF'}`, () => this.hardcoreMenu()),
                ],
            };
        };
    }

    /** Everything that can go on the bar right now. */
    private barChoices(): { slot: BarSlot; label: string }[] {
        const out: { slot: BarSlot; label: string }[] = [];
        const save = this.game.ext.save;
        for (const a of getJob(save.job).abilities.filter((x) => x.level <= this.game.ext.jobLevel(save.job))) {
            out.push({ slot: { kind: 'ability', ref: a.name }, label: `${a.name} (SKILL)` });
        }
        for (const id of this.game.gearProgress.state.arts) {
            const art = getArt(id);
            if (art) {
                out.push({ slot: { kind: 'ability', ref: art.name }, label: `${art.name} (ART)` });
            }
        }
        for (const sp of castableSpells(this.game.spellSchools.book)) {
            out.push({ slot: { kind: 'school', ref: sp.id }, label: `${sp.name} ${sp.cost}MP` });
        }
        for (const sp of this.game.hero.spells.filter((x) => x.battle !== false)) {
            out.push({ slot: { kind: 'classic', ref: sp.name }, label: `${sp.name} ${sp.cost}MP` });
        }
        return out;
    }

    slotLabel(s: BarSlot | undefined): string {
        if (!s) {
            return 'EMPTY';
        }
        if (s.kind === 'school') {
            const [ school, rank ] = s.ref.split(':');
            const sp = getSchool(school);
            return sp ? `${sp.word} ${[ 'I', 'II', 'III' ][Number(rank)] ?? ''}` : s.ref;
        }
        return s.ref;
    }

    private barMenu(): MenuNodeFactory {
        return () => ({
            title: 'SKILL BAR (KEYS 1-8)',
            items: Array.from({ length: BAR_SLOTS }, (u, i) => {
                const slot = this.state.bar[i];
                const rank = slot ? skillRank(this.state.skillUses[barKey(slot)] ?? 0) : 0;
                return item(`${i + 1} ${pad(this.slotLabel(slot), 16)}${slot ? ` R${rank}` : ''}`, () => () => ({
                    title: `SLOT ${i + 1}`,
                    items: [ ...this.barChoices().map((c) => item(c.label.substring(0, 26), () => {
                        this.state.bar[i] = c.slot;
                        return info(undefined, `${c.label} is on key ${i + 1}.`);
                    })), item('CLEAR SLOT', () => {
                        this.state.bar[i] = undefined;
                        return info(undefined, 'Slot cleared.');
                    }), item('ABOUT RANKS', () => info('SKILL RANKS', `Skills rank up with use, to rank ${MAX_SKILL_RANK} (+8% power a rank).`,
                        `Uses: ${RANK_USES.slice(2).join(', ')}.`, 'In battle press 1-8 when asked for a command.')) ],
                }));
            }),
        });
    }

    private swapMenu(): MenuNodeFactory {
        return () => {
            const weapons = this.game.armory.filter((g) => g.slot === 'weapon');
            return {
                title: 'SWAP WEAPON',
                items: [
                    ...weapons.map((g) => item(`SET: ${this.gearName('weapon', g.key)}`.substring(0, 28), () => {
                        const i = this.game.armory.indexOf(g);
                        if (this.state.altWeapon) {
                            this.game.armory.push({ slot: 'weapon', key: this.state.altWeapon.key, rarity: this.state.altWeapon.rarity });
                        }
                        this.game.armory.splice(i, 1);
                        this.state.altWeapon = { key: g.key, rarity: g.rarity ?? 2 };
                        return info(undefined, `${this.gearName('weapon', g.key)} is thy swap weapon.`, 'Press Q in battle to swap (a free action).');
                    })),
                    ...this.state.altWeapon ? [ item('SWAP NOW', () => info(undefined, this.swapWeapons() ?? 'No swap weapon.')) ] : [],
                    item('ABOUT', () => info('WEAPON SWAP', 'Carry a second weapon. Its family adds half its bonus while carried.',
                        'In battle press Q to swap: it costs no turn and thy next hit deals 30% more.')),
                ],
            };
        };
    }

    private paragonMenu(): MenuNodeFactory {
        return () => {
            const p = this.state.paragon;
            const free = paragonPoints(this.game.hero.level) - paragonSpent(p);
            return {
                title: `PARAGON (${free} FREE)`,
                items: [
                    ...PARAGON_BOARDS.map((b) => {
                        const n = p.allocated[b.id] ?? 0;
                        return item(`${pad(b.name, 14)} ${n}/${b.nodes.length}`, () => () => ({
                            title: b.name,
                            items: [
                                item(n < b.nodes.length ? `NEXT: ${b.nodes[n].kind.toUpperCase()} +${b.nodes[n].amount} ${SUBSTATS[b.nodes[n].key].name}`.substring(0, 28) : 'BOARD COMPLETE', () => {
                                    if (!allocateNode(p, b.id, this.game.hero.level)) {
                                        return info(undefined, b.id !== 'start' && (p.allocated.start ?? 0) < 10 ? 'Fill 10 nodes of the starting board first.' :
                                            'No paragon points free (one per 4 levels past 60).');
                                    }
                                    playSfx(this.game, 'buff');
                                    return undefined;
                                }),
                                item(`GLYPH: ${GLYPHS.find((g) => g.id === p.glyphs[b.id])?.name ?? 'NONE'}`, () => () => ({
                                    title: 'SOCKET A GLYPH',
                                    items: GLYPHS.filter((g) => p.glyphLevels[g.id]).map((g) => item(`${pad(g.name, 10)} L${p.glyphLevels[g.id] ?? 1} ${SUBSTATS[g.key].name}`, () => {
                                        p.glyphs[b.id] = g.id;
                                        return info(undefined, `${g.name} socketed. It works once ${b.socketAt + 1} nodes are filled here.`);
                                    })).concat(GLYPHS.some((g) => p.glyphLevels[g.id]) ? [] : [ item('NO GLYPHS YET', () => info(undefined, 'Glyphs come from timed dungeons.')) ]),
                                })),
                            ],
                        }));
                    }),
                    item('ABOUT', () => info('PARAGON', 'One point per 4 levels past 60. Five boards of 20 nodes: normal, magic, rare and a legendary node.',
                        'Each board has a glyph socket; a glyph grows with its level and how full its board is. Glyphs drop in timed dungeons.')),
                ],
            };
        };
    }

    private aspectsMenu(): MenuNodeFactory {
        return () => {
            const a = this.state.aspects;
            return {
                title: 'ASPECT CODEX',
                items: [
                    ...ASPECTS.filter((x) => a.codex.includes(x.id)).map((x) => item(`${a.imprints[x.slot] === x.id ? '*' : ' '}${pad(x.name, 15)} ${x.slot.toUpperCase()}`, () => {
                        if (!this.pay(IMPRINT_COST)) {
                            return info(undefined, `Imprinting costs ${IMPRINT_COST} gold.`);
                        }
                        imprint(a, x.id);
                        playSfx(this.game, 'forge');
                        return info(undefined, `ASPECT OF ${x.name} imprinted on thy ${x.slot}.`, ...Object.entries(x.mods).map(([ k, v ]) => `${SUBSTATS[k as keyof typeof SUBSTATS].name} +${v}`));
                    })),
                    item('ABOUT', () => info('ASPECTS', `${a.codex.length}/${ASPECTS.length} known. Salvage Legendary (6) or better gear at the forge to extract the aspect of its slot.`,
                        `Imprint a known aspect on a slot for ${IMPRINT_COST} gold; it works while that slot holds gear.`)),
                ],
            };
        };
    }

    private traitsMenu(): MenuNodeFactory {
        return () => ({
            title: 'ITEM TRAITS',
            items: GEAR_SLOTS.filter((s) => SLOT_TRAITS[s] as typeof SLOT_TRAITS[string] | undefined).map((slot) => {
                const t = SLOT_TRAITS[slot];
                const lvl = this.state.traits[slot] ?? 0;
                const worn = this.game.getWorn(slot);
                const dupes = worn ? this.game.armory.filter((g) => g.slot === slot && g.key === worn).length : 0;
                return item(`${pad(slot.toUpperCase(), 9)} ${t.name} ${lvl}/${MAX_TRAIT} (${dupes})`, () => {
                    if (!worn) {
                        return info(undefined, 'Wear something in that slot first.');
                    }
                    if (lvl >= MAX_TRAIT) {
                        return info(undefined, 'That trait is maxed.');
                    }
                    const need = traitCost(lvl);
                    if (dupes < need) {
                        return info(undefined, `Feed ${need} copies of ${this.gearName(slot, worn)} (thou hast ${dupes}).`);
                    }
                    for (let i = 0; i < need; i++) {
                        this.game.armory.splice(this.game.armory.findIndex((g) => g.slot === slot && g.key === worn), 1);
                    }
                    this.state.traits[slot] = lvl + 1;
                    playSfx(this.game, 'forge');
                    return info(undefined, `${t.name} rises to ${lvl + 1}: ${SUBSTATS[t.key].name} +${t.per * (lvl + 1)}.`);
                });
            }),
        });
    }

    private tierMenu(): MenuNodeFactory {
        return () => ({
            title: 'DIFFICULTY',
            items: WORLD_TIERS.map((t) => item(`${t.id === this.state.worldTier ? '*' : ' '}${pad(t.name, 12)} LV${t.unlockLevel}`, () => {
                if (this.game.hero.level < t.unlockLevel) {
                    return info(undefined, `${t.name} opens at level ${t.unlockLevel}.`);
                }
                this.state.worldTier = t.id;
                return info(t.name, `Every foe has x${t.scale} health (strength grows too).`, `XP +${t.mods.xp ?? 0}%, gold +${t.mods.gf ?? 0}%, magic find +${t.mods.mf ?? 0}%.`);
            }, this.game.hero.level < t.unlockLevel ? 'blue' : undefined)),
        });
    }

    private specsMenu(): MenuNodeFactory {
        return () => {
            const s = this.state;
            const talents = this.game.heroSystems.state.talents;
            return {
                title: 'TALENT LOADOUTS',
                items: [ 0, 1, 2 ].map((i) => {
                    const spec = s.specs[i];
                    return item(`${i === s.activeSpec ? '*' : ' '}${i + 1} ${spec ? spec.name : 'EMPTY'} (${spec ? spentTotal(spec.talents) : 0})`, () => () => ({
                        title: `LOADOUT ${i + 1}`,
                        items: [
                            item('SAVE CURRENT TALENTS', () => {
                                s.specs[i] = { name: [ 'DAMAGE', 'DEFENSE', 'SUPPORT' ][i], talents: { ...talents } };
                                s.activeSpec = i;
                                return info(undefined, `Saved ${spentTotal(talents)} points to loadout ${i + 1}.`);
                            }),
                            ...spec ? [ item('SWITCH TO THIS', () => {
                                if (!this.game.workshop.atSettlement()) {
                                    return info(undefined, 'Switch loadouts in a town.');
                                }
                                this.game.heroSystems.state.talents = { ...spec.talents };
                                s.activeSpec = i;
                                return info(undefined, `Loadout ${spec.name} is active.`);
                            }) ] : [],
                        ],
                    }));
                }),
            };
        };
    }

    private consumablesMenu(): MenuNodeFactory {
        return () => {
            const c = this.state.consumables;
            const active = [ c.elixir, c.incense ].filter((x): x is { id: string; fights: number } => !!x)
                .map((x) => `${CONSUMABLES.find((d) => d.id === x.id)?.name ?? x.id} (${x.fights})`);
            return {
                title: 'ELIXIRS & INCENSE',
                items: [
                    item(active.length ? `ACTIVE: ${active.length}` : 'NONE ACTIVE', () => info(undefined, ...active.length ? active : [ 'One elixir and one incense at a time.' ])),
                    ...CONSUMABLES.map((d) => item(`${pad(d.name, 20)} ${d.price}G`, () => {
                        if (!this.pay(d.price)) {
                            return info(undefined, `${d.name} costs ${d.price} gold.`);
                        }
                        c[d.kind] = { id: d.id, fights: d.fights };
                        playSfx(this.game, 'buff');
                        return info(undefined, `${d.name}: ${Object.entries(d.mods).map(([ k, v ]) => `${SUBSTATS[k as keyof typeof SUBSTATS].name} +${v}`).join(', ')} for ${d.fights} fights.`);
                    })),
                ],
            };
        };
    }

    private hardcoreMenu(): MenuNodeFactory {
        return () => ({
            title: 'HARDCORE',
            items: [
                this.state.hardcore ? item('HARDCORE IS ON', () => info(undefined, 'It cannot be turned off. One death ends this hero.')) :
                    item('TURN ON (LEVEL 1 ONLY)', () => {
                        if (this.game.hero.level > 1) {
                            return info(undefined, 'Hardcore can only be chosen at level 1.');
                        }
                        this.state.hardcore = true;
                        return info(undefined, 'HARDCORE. If thou fallest, this save is gone forever.');
                    }, 'blue'),
                item('ABOUT', () => info('HARDCORE', 'Permadeath: dying deletes the save. Arena duels are still yields.', 'The leaderboards honour the brave.')),
            ],
        });
    }

    /** For the class-mechanic HUD. */
    mechanicList() {
        return CLASS_MECHANICS;
    }
}
