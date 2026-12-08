/**
 * Combat arts, job specializations, gear tiers (implicits, tier powers and guards) and rank-star
 * enhancement in the game. See aelmoor/combatArts.ts, aelmoor/specializations.ts and
 * aelmoor/gearTiers.ts.
 */
import { KitAbility, knownKitAbilities } from './aelmoor/classKits';
import { TreeAbility, treeAbilities } from './aelmoor/skillTree';
import type { DwGame } from './DwGame';
import { MenuInfo, MenuItem, MenuNodeFactory, MenuResult } from './ExtMenu';
import { playSfx } from './AudioDirector';
import { Rng, defaultRng } from './systems/rng';
import { StatMods, SUBSTATS, addMods } from './systems/stats';
import { getJob } from './systems/jobs';
import { GEAR_SLOTS, GearSlot } from './aelmoor/gearSystem';
import { CombatArt, MAX_ARTS, artGroupsFor, artsFor, getArt } from './aelmoor/combatArts';
import { SPEC_LEVEL, getSpec, specsForJob } from './aelmoor/specializations';
import {
    MAX_STARS, TIER_POWERS, gearLevel, guardChance, guardFor, powerChance, powerLevel, slotKind, starCost, starLabel, starMods, tierFor, tierImplicit,
} from './aelmoor/gearTiers';

const info = (title: string | undefined, ...lines: string[]): MenuInfo => ({ title, lines });
const item = (label: string, run: () => MenuResult, color?: string): MenuItem => ({ label, run, color });
const pad = (text: string, width: number): string => text.length >= width ? text.substring(0, width) : text + ' '.repeat(width - text.length);
const modsLine = (m: StatMods) => Object.entries(m).map(([ k, v ]) => `${SUBSTATS[k as keyof typeof SUBSTATS].name} +${v}`).join(', ');

export interface GearProgressState {
    stars: Record<string, number | undefined>;
    arts: string[];
    spec?: string;
}

export const createGearProgressState = (): GearProgressState => ({ stars: {}, arts: [] });

export class GearProgress {

    /** Turns left before each art is ready again (this battle). */
    private readonly cooldowns = new Map<string, number>();

    constructor(private readonly game: DwGame, private readonly rng: Rng = defaultRng) {}

    private hasStory(): boolean {
        return !!(this.game.story as Partial<typeof this.game.story> | undefined)?.flags;
    }

    get state(): GearProgressState {
        const story = this.game.story;
        story.gearProgress ??= createGearProgressState();
        return story.gearProgress;
    }

    private job(): string {
        return this.game.ext.save.job;
    }

    /** Item level of what is worn in a slot (0 if nothing). */
    wornLevel(slot: GearSlot): number {
        const key = this.game.getWorn(slot);
        if (!key) {
            return 0;
        }
        try {
            return this.game.workshop.itemLevelOf({ slot, key, rarity: this.game.wornRarityOf(slot) });
        } catch {
            return 0;
        }
    }

    weaponTier(): number {
        const l = this.wornLevel('weapon');
        return l ? tierFor(l).tier : 0;
    }

    armorTier(): number {
        const tiers = GEAR_SLOTS.filter((s) => slotKind(s) === 'armor').map((s) => this.wornLevel(s)).filter((l) => l > 0).map((l) => tierFor(l).tier);
        return tiers.length ? Math.max(...tiers) : 0;
    }

    mods(): StatMods {
        if (!this.hasStory()) {
            return {};
        }
        const parts: StatMods[] = [];
        for (const slot of GEAR_SLOTS) {
            const l = this.wornLevel(slot);
            if (l) {
                parts.push(tierImplicit(slotKind(slot), tierFor(l).tier), starMods(slotKind(slot), this.state.stars[slot] ?? 0));
            }
        }
        return addMods(...parts, getSpec(this.state.spec)?.mods ?? {});
    }

    /** Lines for gear details: tier, rank stars and the gear numbers. */
    detailLines(slot: GearSlot, itemLevel: number, rarity: number): string[] {
        const t = tierFor(itemLevel);
        const worn = this.game.getWorn(slot) !== undefined;
        const stars = worn ? this.state.stars[slot] ?? 0 : 0;
        return [ `TIER ${t.tier} ${t.name}  ${starLabel(itemLevel, stars)}`, `GEAR ${gearLevel(itemLevel, stars)}  POWER ${powerLevel(itemLevel, rarity, stars)}`,
            `Implicit: ${modsLine(tierImplicit(slotKind(slot), t.tier)) || 'none'}` ];
    }

    // ------------------------------------------------------------------------------ battle

    onBattleStart() {
        this.cooldowns.clear();
    }

    /** Equipped arts that are ready, as SKILL choices. */
    readyArts(): CombatArt[] {
        if (!this.hasStory()) {
            return [];
        }
        return this.state.arts.map(getArt).filter((a): a is CombatArt => !!a && (this.cooldowns.get(a.id) ?? 0) <= 0);
    }

    /** The class's abilities (classKits.ts) known at the hero's level, ready or not. */
    kitAbilities(): KitAbility[] {
        if (!this.hasStory()) {
            return [];
        }
        return knownKitAbilities(this.game.ext.save.job, this.game.hero.level);
    }

    /** Known class abilities that are recharged, as SKILL choices. */
    readyKitAbilities(): KitAbility[] {
        return this.kitAbilities().filter((k) => (this.cooldowns.get(k.id) ?? 0) <= 0);
    }

    /** Using a class ability starts its recharge. */
    useKitAbility(ability: KitAbility) {
        this.cooldowns.set(ability.id, ability.cooldown);
    }

    /** Learned skill tree actives (skillTree.ts) of the current class, every one, ready or not. */
    treeSkills(): TreeAbility[] {
        if (!this.hasStory() || typeof this.game.heroSystems !== 'object') {
            return [];
        }
        const save = this.game.ext.save;
        return treeAbilities(this.game.heroSystems.tree(), this.game.heroSystems.state.talents, save.subclasses[save.job]);
    }

    /** Learned skill tree actives that are recharged, as SKILL choices. */
    readyTreeSkills(): TreeAbility[] {
        return this.treeSkills().filter((t) => (this.cooldowns.get(`tree:${t.id}`) ?? 0) <= 0);
    }

    /** Using a skill tree active starts its recharge. */
    useTreeSkill(skill: TreeAbility) {
        this.cooldowns.set(`tree:${skill.id}`, skill.cooldown);
    }

    /** Using an art starts its cooldown. Returns the damage bonus from the specialization's signature. */
    useArt(art: CombatArt): number {
        this.cooldowns.set(art.id, art.cooldown);
        const spec = getSpec(this.state.spec);
        return spec?.signature.group === art.group ? 1 + spec.signature.pct / 100 : 1;
    }

    /** One hero turn passes: arts recharge. */
    tickCooldowns() {
        for (const [ id, n ] of this.cooldowns) {
            this.cooldowns.set(id, n - 1);
        }
    }

    /** When the hero deals damage: the weapon's tier power may trigger. */
    tierPower(): { name: string; effect: string; turns: number } | undefined {
        const tier = this.weaponTier();
        return tier && this.rng() < powerChance(tier) ? TIER_POWERS[tier - 1] : undefined;
    }

    /** When the hero is struck: the armour's tier guard may trigger. */
    tierGuard(): string | undefined {
        const tier = this.armorTier();
        return tier && this.rng() < guardChance(tier) ? guardFor(tier) : undefined;
    }

    // ------------------------------------------------------------------------------ menus

    artsMenu(): MenuNodeFactory {
        return () => {
            const s = this.state;
            const known = artsFor(this.job(), this.game.hero.level);
            return {
                title: `COMBAT ARTS ${s.arts.length}/${MAX_ARTS}`,
                items: [
                    ...known.map((a) => item(`${s.arts.includes(a.id) ? '*' : ' '}${pad(a.name, 14)}${a.kind === 'casting' ? 'CAST' : 'PHYS'} CD${a.cooldown}`, () => {
                        if (s.arts.includes(a.id)) {
                            s.arts = s.arts.filter((x) => x !== a.id);
                            return info(undefined, `${a.name} removed.`);
                        }
                        if (s.arts.length >= MAX_ARTS) {
                            return info(a.name, a.blurb, `Only ${MAX_ARTS} arts at once. Remove one first.`);
                        }
                        s.arts.push(a.id);
                        return info(a.name, a.blurb, `Recharges in ${a.cooldown} turns. In battle: SKILL, or put it on the skill bar.`);
                    })),
                    item('ABOUT', () => info('COMBAT ARTS', `Thy job reaches the ${artGroupsFor(this.job()).join(' and ').toUpperCase()} arts.`,
                        'Equip up to 4. They appear under SKILL in battle and recharge over a few turns.', 'New arts unlock as thou levelest, up to level 100.')),
                ],
            };
        };
    }

    specMenu(): MenuNodeFactory {
        return () => {
            const specs = specsForJob(this.job());
            const current = getSpec(this.state.spec);
            return {
                title: `SPECIALIZATION: ${current?.name ?? 'NONE'}`.substring(0, 28),
                items: [
                    ...specs.map((sp) => item(`${sp.id === current?.id ? '*' : ' '}${sp.name}`, () => () => ({
                        title: sp.name,
                        items: [
                            item('ABOUT', () => info(sp.name, sp.blurb, `Passive: ${modsLine(sp.mods)}.`, `Signature: ${sp.signature.group.toUpperCase()} arts deal +${sp.signature.pct}%.`)),
                            item(sp.id === current?.id ? 'CHOSEN' : 'CHOOSE', () => {
                                if (this.game.hero.level < SPEC_LEVEL) {
                                    return info(undefined, `Specializations open at level ${SPEC_LEVEL}.`);
                                }
                                if (current && !this.game.workshop.atSettlement()) {
                                    return info(undefined, 'Change thy specialization in a town.');
                                }
                                this.state.spec = sp.id;
                                playSfx(this.game, 'buff');
                                return info(undefined, `Thou art now a ${sp.name} ${getJob(this.job()).name}.`);
                            }),
                        ],
                    }))),
                    ...specs.length ? [] : [ item('NO SPECS FOR THIS JOB', () => undefined) ],
                ],
            };
        };
    }

    tiersMenu(): MenuNodeFactory {
        return () => ({
            title: 'GEAR TIERS & STARS',
            items: [
                ...GEAR_SLOTS.filter((s) => this.game.getWorn(s)).map((slot) => {
                    const l = this.wornLevel(slot);
                    const stars = this.state.stars[slot] ?? 0;
                    return item(`${pad(slot.toUpperCase(), 9)} T${tierFor(l).tier} ${starLabel(l, stars)}`.substring(0, 28), () => () => this.slotNode(slot));
                }),
                item('ABOUT', () => info('GEAR TIERS', '23 tiers from CRUDE to DAWNFORGED, set by item level.',
                    'Tiers add implicit stats. Weapons may inflict a tier power when thou dealest damage; armour may grant a guard when thou art hit.',
                    'Enhance each worn slot with up to 12 rank stars (ranks F to SSS follow item level). Past 5 stars an enhancement can fail and cost a star.')),
            ],
        });
    }

    private slotNode(slot: GearSlot) {
        const l = this.wornLevel(slot);
        const stars = this.state.stars[slot] ?? 0;
        const cost = starCost(stars, l);
        return {
            title: `${slot.toUpperCase()} ${starLabel(l, stars)}`,
            items: [
                item('DETAILS', () => info(slot.toUpperCase(), ...this.detailLines(slot, l, this.game.wornRarityOf(slot)), `Stars give: ${modsLine(starMods(slotKind(slot), stars)) || 'nothing yet'}.`,
                    ...slotKind(slot) === 'weapon' ? [ `Tier power: ${TIER_POWERS[tierFor(l).tier - 1].name} (${Math.round(powerChance(tierFor(l).tier) * 100)}%)` ] :
                        slotKind(slot) === 'armor' ? [ `Tier guard: ${guardFor(tierFor(l).tier).toUpperCase()} (${Math.round(guardChance(tierFor(l).tier) * 100)}%)` ] : [])),
                stars >= MAX_STARS ? item('MAX STARS', () => undefined) : item(`ENHANCE ${cost.gold}G ${Math.round(cost.chance * 100)}%`, () => {
                    if (this.game.party.gold < cost.gold) {
                        return info(undefined, `Enhancing costs ${cost.gold} gold.`);
                    }
                    this.game.party.gold -= cost.gold;
                    if (this.rng() < cost.chance) {
                        this.state.stars[slot] = stars + 1;
                        playSfx(this.game, 'forge');
                        return info('SUCCESS', `${slot.toUpperCase()} is now ${starLabel(l, stars + 1)}.`);
                    }
                    if (cost.risky) {
                        this.state.stars[slot] = stars - 1;
                    }
                    return info('FAILED', cost.risky ? `The enhancement fails, and a star is lost (${starLabel(l, stars - 1)}).` : 'The enhancement fails.');
                }, cost.risky ? 'red' : undefined),
            ],
        };
    }
}
