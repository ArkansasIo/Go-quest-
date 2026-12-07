/**
 * Ties the Aelmoor crafting, forge, boonstone, rift and world-boss systems to the running
 * game: their effect on hero stats, the bosses standing in the overworld, the rift timer,
 * victory rewards, and every crafting/forge action the menus offer.
 */
import { playSfx } from './AudioDirector';
import type { DwGame } from './DwGame';
import type { BattleOptions } from './BattleState';
import { StatMods, addMods } from './systems/stats';
import { Rng, chance, defaultRng, rollInt } from './systems/rng';
import { MaterialBag, SUPPLIES, contentLevel } from './systems/professions';
import { GEM_FAMILIES, RUNE_FAMILIES, addToBag, socketableId, socketableName } from './systems/sockets';
import { TOWN_MAPS } from './systems/jobs';
import { FRONTIER_BIOMES, LEGACY_ZONE_COUNT, SETTLEMENTS, getBiome } from './systems/world';
import { paragonGrowth } from './systems/progression';
import { NpcTextGenerator } from './engine/systems/scripting/AbstractMapLogic';
import { WorkshopState, workshopOf } from './aelmoor/story';
import { gatePortals } from './aelmoor/atlas';
import { gateMapName, gateUnlockLevel } from './aelmoor/gates';
import { timeOfDay } from './aelmoor/features';
import { GEAR_SLOTS, GearSlot, OwnedGear, SLOT_LABEL, gearTable } from './aelmoor/gearSystem';
import { RARITY_STAT, clampRarity, rarityItemLevel, rollRarity } from './aelmoor/rarity';
import {
    MAX_ITEM_LEVEL, PowerBreakdown, PowerRating, averageItemLevel, combatPower, itemLevel, powerLine, powerRating, recommendedPower,
} from './aelmoor/power';
import {
    ALL_CRAFT_PROFESSIONS, CraftProfession, CraftRecipe, PRIMARY_PROFESSIONS, attemptCraft, canLearnPrimary, gearTierForSlot, materialId,
    materialName, materialSlotForLevel,
} from './aelmoor/crafting';
import {
    ENCHANTS, ItemForge, MAX_MASTERWORK, TEMPERS, createItemForge, disenchantYield, forgeCategory, itemForgeMods, masterwork, masterworkCost,
    rollAffix, salvageYield, temper, temperCost,
} from './aelmoor/forge';
import { boonstoneName, fuseBoonstones, rollBoonstone, slotBoonstone, slottedBoonMods, unslotBoonstone } from './aelmoor/boonstones';
import {
    MAX_GREATER_TIER, RiftRun, createRift, parseRiftMap, riftLabel, riftParagon, riftReward, riftStatus, addRiftProgress, rollRiftProgress,
    isSeasonalKeystoneRun,
} from './aelmoor/rifts';
import {
    ARCH_BOSSES, ArchBoss, ZoneBoss, archBossAwake, archBossDayFlag, archBossFirstFlag, archBossLevel, archBossZone, bossFightLevel,
    bossBaseStats, getArchBoss, riftOnlyBiomes, zoneBossDayFlag, zoneBossFirstFlag, zoneBosses,
} from './aelmoor/worldBosses';

interface Cost { materials: { id: string; count: number }[]; gold: number }

/** Where the hero returns after a rift. */
export const GATEHALL_ENTRY = { map: 'gatehall', row: 19 + 9, col: 14 + 9 };

export interface OverworldBossNpc {
    spec: { name: string; type: string; wanders: boolean };
    place: { kind: 'near'; row: number; col: number };
    talk: NpcTextGenerator;
    visible: (game: DwGame) => boolean;
}

/** Towns, settlements and the Gatehall: where trainers are, and where no player may be attacked. */
export const isSettlementMap = (name: string): boolean =>
    name === 'gatehall' || TOWN_MAPS.includes(name) || SETTLEMENTS.some((s) => s.map === name);

export class Workshop {

    private readonly rng: Rng = defaultRng;
    private riftStepCounter = 0;

    constructor(private readonly game: DwGame) {}

    get state(): WorkshopState {
        return workshopOf(this.game.story);
    }

    private get bag(): MaterialBag {
        return this.game.ext.save.materials;
    }

    private give(id: string, count: number): string {
        this.bag[id] = (this.bag[id] ?? 0) + count;
        return `${materialName(id)}${count > 1 ? ` x${count}` : ''}`;
    }

    private day(): number {
        return timeOfDay(this.game.story.clock).day;
    }

    // ------------------------------------------------------------------------------ stats

    /** Stats from forged gear and slotted boonstones. */
    mods(): StatMods {
        let eq;
        try {
            eq = this.game.getEquipment();
        } catch {
            return {}; // equipment not loaded (tests)
        }
        const story = this.game.story as Partial<typeof this.game.story> | undefined;
        if (!story?.flags) {
            return {};
        }
        const worn = this.game.equippedGear();
        const forged = worn.map((g) => itemForgeMods(story.workshop?.items[g.key], gearTable(eq, g.slot)[g.key], g.slot));
        return addMods(...forged, ...worn.map((g) => this.rarityMods(g)), slottedBoonMods(story.workshop?.boonSlots ?? [], this.game.hero.level));
    }

    // ------------------------------------------------------------------------------ rarity, item level & power

    /** What a worn piece's rarity adds: a share of its power/defense and of its bonuses. */
    rarityMods(g: OwnedGear): StatMods {
        let piece;
        try {
            piece = gearTable(this.game.getEquipment(), g.slot)[g.key];
        } catch {
            return {};
        }
        if (!piece) {
            return {};
        }
        const extra = RARITY_STAT[clampRarity(this.game.wornRarityOf(g.slot)) - 1] - 1;
        const base: StatMods = g.slot === 'weapon' ? { hit: Math.round((piece.power ?? 0) * extra) } : { acb: Math.round((piece.defense ?? 0) * extra) };
        const bonus: StatMods = {};
        for (const [ k, v ] of Object.entries(piece.mods ?? {}) as [keyof StatMods, number][]) {
            bonus[k] = Math.round(v * extra * 100) / 100;
        }
        return addMods(base, bonus);
    }

    /** Rarity of a piece: its own, the worn one's, or its default. */
    rarityFor(g: OwnedGear): number {
        if (g.rarity) {
            return g.rarity;
        }
        return this.game.getWorn(g.slot) === g.key ? this.game.wornRarityOf(g.slot) : this.game.rarityOf(g);
    }

    /** Item level of a gear piece, forge work included. */
    itemLevelOf(g: OwnedGear): number {
        try {
            const piece = gearTable(this.game.getEquipment(), g.slot)[g.key];
            const base = itemLevel(piece, (this.game.story as Partial<typeof this.game.story> | undefined)?.workshop?.items[g.key]);
            return piece ? Math.max(1, Math.min(MAX_ITEM_LEVEL, base + rarityItemLevel(this.rarityFor(g)))) : 0;
        } catch {
            return 0;
        }
    }

    /** Item levels of the 12 equipment slots (0 when empty). */
    slotItemLevels(): { slot: string; level: number }[] {
        const worn = this.game.equippedGear();
        const gear = GEAR_SLOTS.map((slot) => {
            const g = worn.find((w) => w.slot === slot);
            return { slot: SLOT_LABEL[slot], level: g ? this.itemLevelOf(g) : 0 };
        });
        const extra = ([ 'relic', 'artifact' ] as const).map((slot) => ({
            slot: SLOT_LABEL[slot], level: Math.min(MAX_ITEM_LEVEL, this.game.ext.save[slot]?.itemLevel ?? 0),
        }));
        return [ ...gear, ...extra ];
    }

    heroItemLevel(): number {
        const gearLevels = this.slotItemLevels().map((s) => s.level);
        const talismanLevels = Object.values(this.game.ext.save.talismans.equipped)
            .map((id) => this.game.ext.save.talismans.inventory.find((item) => item.id === id)?.itemLevel ?? 0)
            .filter((level) => level > 0);
        return averageItemLevel([ ...gearLevels, ...talismanLevels ]);
    }

    power(): PowerBreakdown {
        const hero = this.game.hero;
        return combatPower({
            attack: hero.getStrength(), defense: hero.getDefense(), maxHp: hero.maxHp, maxMp: hero.maxMp,
            mods: this.game.getExtMods(), itemLevel: this.heroItemLevel(),
        });
    }

    /** "REC POWER 1234 (HARD)" for content of a level. */
    powerCheck(level: number): string {
        return powerLine(this.power().total, level);
    }

    rating(level: number): PowerRating {
        return powerRating(this.power().total, recommendedPower(level));
    }

    // ------------------------------------------------------------------------------ places

    /** The forge, rune forge and trainers are found in settlements and the Gatehall. */
    atSettlement(): boolean {
        return isSettlementMap(this.game.getMap().name);
    }

    // ------------------------------------------------------------------------------ costs

    canPay(cost: Cost): boolean {
        return this.game.party.gold >= cost.gold && cost.materials.every((m) => (this.bag[m.id] ?? 0) >= m.count);
    }

    private pay(cost: Cost) {
        this.game.party.gold -= cost.gold;
        for (const m of cost.materials) {
            this.bag[m.id] -= m.count;
        }
    }

    costLines(cost: Cost): string[] {
        return [ ...cost.materials.map((m) => `${materialName(m.id)} ${this.bag[m.id] ?? 0}/${m.count}`),
            ...cost.gold ? [ `GOLD ${this.game.party.gold}/${cost.gold}` ] : [] ];
    }

    // ------------------------------------------------------------------------------ professions

    knows(prof: CraftProfession): boolean {
        return prof.kind === 'gathering' || this.state.primaries.includes(prof.id);
    }

    skill(prof: CraftProfession): number {
        return this.game.ext.profession(prof.stateId).skill;
    }

    learn(id: string): string {
        if (!this.atSettlement()) {
            return 'Profession trainers are found in towns and the Gatehall.';
        }
        const check = canLearnPrimary(this.state.primaries, id);
        if (check.ok) {
            this.state.primaries.push(id);
            const st = this.game.ext.profession(PRIMARY_PROFESSIONS.find((p) => p.id === id)!.stateId);
            st.skill = Math.max(1, st.skill);
        }
        return check.reason;
    }

    unlearn(id: string): string {
        if (!this.atSettlement()) {
            return 'Profession trainers are found in towns and the Gatehall.';
        }
        const prof = PRIMARY_PROFESSIONS.find((p) => p.id === id);
        if (!prof || !this.state.primaries.includes(id)) {
            return 'Thou dost not know that profession.';
        }
        this.state.primaries = this.state.primaries.filter((p) => p !== id);
        const st = this.game.ext.profession(prof.stateId);
        st.skill = 0;
        st.perks = [];
        return `Thou hast forgotten ${prof.name}. Its skill is lost.`;
    }

    /** Gathering: the shared engine, plus the profession's bonus material family. */
    gather(prof: CraftProfession): string[] {
        const lines = this.game.ext.gatherHere(prof.stateId, this.game.hero).lines;
        playSfx(this.game, 'gather');
        if (typeof this.game.materials?.onGather === 'function') {
            lines.push(...this.game.materials.onGather(prof.id));
        }
        if (typeof this.game.worldEvents?.onGather === 'function') {
            lines.push(...this.game.worldEvents.onGather(this.game.currentRegion()));
        }
        if (prof.bonusFamily && chance(this.rng, 0.35)) {
            const slot = materialSlotForLevel(Math.min(contentLevel(this.game.hero.level), Math.max(1, this.skill(prof)) + 40));
            lines.push(`Also: ${this.give(materialId(prof.bonusFamily, slot), 1)}.`);
        }
        return lines;
    }

    craft(recipe: CraftRecipe): string[] {
        const prof = ALL_CRAFT_PROFESSIONS.find((p) => p.id === recipe.profession)!;
        if (!this.knows(prof)) {
            return [ `Thou must learn ${prof.name} first.` ];
        }
        const st = this.game.ext.profession(prof.stateId);
        if (recipe.output.type === 'enchant') {
            const target = this.enchantTarget(recipe.output.category);
            if (!target) {
                return [ `Wear a ${recipe.output.category} piece to enchant it.` ];
            }
        }
        const attempt = attemptCraft(this.rng, recipe, st, this.bag);
        if (!attempt.ok) {
            return [ attempt.reason ?? 'Thou canst not craft that.' ];
        }
        const lines: string[] = [];
        for (let i = 0; i < attempt.count; i++) {
            lines.push(this.makeOutput(recipe));
        }
        if (attempt.saved) {
            lines.push('Thy thrift saved the materials!');
        }
        if (attempt.skillUp) {
            lines.push(`${prof.name} skill is now ${st.skill}.`);
        }
        this.game.ext.save.counters.crafted = (this.game.ext.save.counters.crafted ?? 0) + attempt.count;
        if (typeof this.game.community?.goal === 'function') {
            this.game.community.goal('crafts', attempt.count);
        }
        return lines;
    }

    private makeOutput(recipe: CraftRecipe): string {
        const out = recipe.output;
        const ext = this.game.ext.save;
        switch (out.type) {
            case 'gear': {
                const key = this.pickCraftedGear(out.slots, gearTierForSlot(recipe.slot), out.armorClass);
                // skill well above the recipe makes finer work
                const prof = ALL_CRAFT_PROFESSIONS.find((p) => p.id === recipe.profession)!;
                const bonus = Math.max(0, (this.skill(prof) - recipe.skill) / 60);
                const name = key ? this.game.grantGear(key, rollRarity(this.rng, bonus, 2)) : undefined;
                return name ? `Thou hast crafted ${name}! (See EQUIP.)` : 'The work came to nothing.';
            }
            case 'supply':
                ext.supplies[out.supply] = (ext.supplies[out.supply] ?? 0) + 1;
                return `Thou hast made ${SUPPLIES[out.supply].name}.`;
            case 'gem': {
                const gem = socketableId(GEM_FAMILIES[Math.floor(this.rng() * GEM_FAMILIES.length)].id, Math.min(9, 1 + recipe.slot));
                addToBag(ext.gems, gem);
                return `Thou hast cut a ${socketableName(gem)}.`;
            }
            case 'rune': {
                const rune = socketableId(RUNE_FAMILIES[Math.floor(this.rng() * RUNE_FAMILIES.length)].id, Math.min(9, 1 + recipe.slot));
                addToBag(ext.runes, rune);
                return `Thou hast carved a ${socketableName(rune)}.`;
            }
            case 'material':
                return `Thou hast made ${this.give(out.id, out.count)}.`;
            case 'boonstone': {
                const stone = rollBoonstone(this.rng, 0.2);
                this.state.boonstones.push(stone);
                return `Thou hast inscribed a ${boonstoneName(stone)}!`;
            }
            case 'enchant': {
                const target = this.enchantTarget(out.category)!;
                const options = ENCHANTS.filter((e) => e.category === out.category);
                const affix = options[Math.floor(this.rng() * options.length)];
                const item = this.itemState(target);
                item.enchant = { id: affix.id, value: rollAffix(this.rng, affix, recipe.slot + 1), tier: recipe.slot + 1 };
                const piece = gearTable(this.game.getEquipment(), target.slot)[target.key];
                return `${piece?.displayName ?? target.key} is enchanted: ${affix.name} +${item.enchant.value}${affix.flat ? '' : '%'}.`;
            }
        }
    }

    /** The piece an enchant goes on: the worn weapon, body armour, or ring/amulet. */
    enchantTarget(category: 'weapon' | 'armor' | 'jewelry'): OwnedGear | undefined {
        const worn = this.game.equippedGear();
        const order: GearSlot[] = category === 'weapon' ? [ 'weapon' ] : category === 'armor' ?
            [ 'armor', 'helm', 'gauntlets', 'greaves', 'shield' ] : [ 'ring', 'amulet', 'cloak', 'belt' ];
        for (const slot of order) {
            const g = worn.find((w) => w.slot === slot);
            if (g) {
                return g;
            }
        }
        return undefined;
    }

    private pickCraftedGear(slots: GearSlot[], tier: number, armorClass?: string[]): string | undefined {
        const eq = this.game.getEquipment();
        for (let t = tier; t >= 0; t--) {
            const keys: string[] = [];
            for (const slot of slots) {
                for (const [ key, g ] of Object.entries(gearTable(eq, slot))) {
                    if (!g.legendary && (g.tier ?? 0) === t && (!armorClass || armorClass.includes(g.armorClass ?? ''))) {
                        keys.push(key);
                    }
                }
            }
            if (keys.length) {
                return keys[Math.floor(this.rng() * keys.length)];
            }
        }
        return undefined;
    }

    // ------------------------------------------------------------------------------ forge

    itemState(g: OwnedGear): ItemForge {
        const items = this.state.items;
        items[g.key] ??= createItemForge(g.slot);
        return items[g.key];
    }

    temperItem(g: OwnedGear, slotIndex: number, temperId: string, tier: number): string {
        const cost = temperCost(tier);
        if (!this.canPay(cost)) {
            return `Thou needest: ${this.costLines(cost).join(', ')}.`;
        }
        const item = this.itemState(g);
        const result = temper(this.rng, item, slotIndex, temperId, tier, g.slot);
        if (result.ok) {
            this.pay(cost);
            this.game.ext.applyDerived(this.game.hero);
        }
        return result.message;
    }

    masterworkItem(g: OwnedGear): string {
        const item = this.itemState(g);
        if (item.masterwork >= MAX_MASTERWORK) {
            return 'This piece is fully masterworked.';
        }
        const cost = masterworkCost(item.masterwork);
        if (!this.canPay(cost)) {
            return `Thou needest: ${this.costLines(cost).join(', ')}.`;
        }
        this.pay(cost);
        const result = masterwork(item);
        this.game.ext.applyDerived(this.game.hero);
        return result.message;
    }

    /** Breaks a spare piece from the armory into materials. Enchanters disenchant instead. */
    salvage(index: number, disenchant: boolean): string {
        const g = this.game.armory[index];
        if (!g) {
            return 'Nothing there.';
        }
        const piece = gearTable(this.game.getEquipment(), g.slot)[g.key];
        if (!piece) {
            return 'Nothing there.';
        }
        if (disenchant && !this.state.primaries.includes('enchanting')) {
            return 'Only enchanters can disenchant.';
        }
        this.game.armory.splice(index, 1);
        const yields = disenchant ? disenchantYield(piece, this.rng) : salvageYield(piece, g.slot, this.rng);
        const aspect = typeof this.game.combatPlus === 'object' ? this.game.combatPlus.onSalvage(g.slot, g.rarity ?? 2, this.rng) : undefined;
        return `${disenchant ? 'Disenchanted' : 'Salvaged'} ${piece.displayName ?? g.key}: ${yields.map((y) => this.give(y.id, y.count)).join(', ')}.${aspect ? ` ${aspect}` : ''}`;
    }

    temperChoices(slot: GearSlot) {
        return TEMPERS.filter((t) => t.category === forgeCategory(slot));
    }

    // ------------------------------------------------------------------------------ boonstones

    fuseBoon(id: string): string {
        return fuseBoonstones(this.state.boonstones, id).message;
    }

    slotBoon(slot: number, id: string): string {
        const msg = slotBoonstone(this.state.boonstones, this.state.boonSlots, slot, id, this.game.hero.level).message;
        this.game.ext.applyDerived(this.game.hero);
        return msg;
    }

    unslotBoon(slot: number): string {
        const msg = unslotBoonstone(this.state.boonstones, this.state.boonSlots, slot);
        this.game.ext.applyDerived(this.game.hero);
        return msg;
    }

    // ------------------------------------------------------------------------------ rifts

    inRift(): boolean {
        return parseRiftMap(this.game.getMap().name) !== undefined;
    }

    openRift(kind: 'normal' | 'greater', tier = 1, biome?: string): string {
        const s = this.state;
        if (s.rift) {
            return 'A rift is already open. Seal it before opening another.';
        }
        if (biome !== undefined && !FRONTIER_BIOMES.some((candidate) => candidate.id === biome)) {
            return 'That frontier rift does not exist.';
        }
        if (kind === 'greater') {
            if (s.keystones <= 0) {
                return 'A greater rift needs a keystone. Clear a normal rift to earn one.';
            }
            if (tier > Math.max(1, s.greaterTier)) {
                return `Thou canst open tiers up to ${Math.max(1, s.greaterTier)}.`;
            }
        }
        const run = createRift(kind, this.game.hero.level, tier, Date.now() ^ this.game.story.clock, biome);
        if (kind === 'greater') {
            s.keystones--;
        }
        playSfx(this.game, 'riftOpen');
        s.rift = run;
        this.riftStepCounter = 0;
        this.game.forgetGeneratedMaps((name) => parseRiftMap(name) !== undefined);
        this.game.loadMapAtEntry('rift1');
        return `${riftLabel(s.rift)} opens: a rift of ${s.rift.biome.toUpperCase()}.`;
    }

    closeRift(): string {
        if (!this.state.rift) {
            return 'No rift is open.';
        }
        this.state.rift = undefined;
        return 'The rift seals behind thee.';
    }

    riftLine(): string | undefined {
        return this.state.rift ? riftStatus(this.state.rift) : undefined;
    }

    /** Called after every step. */
    onStep() {
        const run = (this.game.story as Partial<typeof this.game.story> | undefined)?.workshop?.rift;
        if (!run || !this.inRift() || run.guardianDefeated) {
            return;
        }
        if (run.stepsLeft !== undefined) {
            run.stepsLeft--;
            if (run.stepsLeft % 100 === 0 && run.stepsLeft > 0) {
                this.game.setStatusMessage(`${run.stepsLeft} steps before the rift collapses.`);
            }
            if (run.stepsLeft <= 0) {
                this.state.rift = undefined;
                this.game.setStatusMessage('Time is up. The rift collapses and casts thee out!');
                this.game.loadMap(GATEHALL_ENTRY.map, GATEHALL_ENTRY.row, GATEHALL_ENTRY.col);
                return;
            }
        }
        // a guardian left waiting (the hero fled) returns after a few steps
        if (run.progress >= 100 && ++this.riftStepCounter % 10 === 0) {
            this.startGuardian();
        }
    }

    /** The rift's guardian: the biome's arch-boss, or an echo of it. */
    riftGuardian(run: RiftRun): { arch: ArchBoss; name: string; echo: boolean } {
        const arch = getArchBoss(run.biome) ?? ARCH_BOSSES[0];
        const echo = !riftOnlyBiomes().includes(run.biome);
        return { arch, name: echo ? `Echo of ${arch.name}` : arch.name, echo };
    }

    startGuardian() {
        const run = this.state.rift;
        if (!run) {
            return;
        }
        const g = this.riftGuardian(run);
        this.game.startEncounter(g.arch.base, this.guardianOptions(run));
    }

    private guardianOptions(run: RiftRun): BattleOptions {
        const g = this.riftGuardian(run);
        return {
            bossName: g.name, riftGuardian: true, returnTo: GATEHALL_ENTRY,
            baseStats: bossBaseStats(run.level), scale: g.echo ? 2.0 : 2.6, paragon: riftParagon(run),
            loot: { level: Math.min(30, run.level), setBias: 0.5, count: riftReward(run).gearCount },
        };
    }

    // ------------------------------------------------------------------------------ world bosses

    /** Zone bosses, arch-bosses and instance gate wardens standing in the overworld. */
    overworldNpcs(): OverworldBossNpc[] {
        return [ ...this.overworldBossNpcs(), ...this.gateWardenNpcs() ];
    }

    /** One instance gate per zone: a warden who sends the hero into the dungeon, raid or trial. */
    private gateWardenNpcs(): OverworldBossNpc[] {
        return gatePortals().map(({ gate, row, col }) => ({
            spec: { name: `gate_${gate.id}`, type: gate.kind === 'raid' ? 'soldier_red' : gate.kind === 'trial' ? 'stonekin' : 'gatekeeper', wanders: false },
            place: { kind: 'near' as const, row, col },
            talk: (game: DwGame) => {
                const need = gateUnlockLevel(gate);
                const done = game.story.flags.includes(`inst:${gate.id}`);
                if (game.hero.level < need) {
                    return [ { text: `Behind me lies ${gate.name}, a ${gate.kind} of level ${gate.level}. Return at level ${need}.` } ];
                }
                return [
                    { text: `${gate.name}: a ${gate.kind} of level ${gate.level}${gate.kind === 'trial' ? '' : `, ${gate.floors} floors`}.${done ? ' Thou hast cleared it before.' : ''}` },
                    { text: `${this.powerCheck(gate.level)}. Thy power: ${this.power().total}.` },
                    { text: 'The gate is open. In thou goest!', action: () => {
                        game.queueAfterTalk(() => {
                            game.loadMapAtEntry(gateMapName(gate, 1));
                        });
                    } },
                ];
            },
            visible: () => true,
        }));
    }

    /** Zone bosses and arch-bosses standing in the overworld. */
    private overworldBossNpcs(): OverworldBossNpc[] {
        const npcs: OverworldBossNpc[] = zoneBosses().map((boss) => ({
            spec: { name: boss.id, type: 'boss_beast', wanders: false },
            place: { kind: 'near', row: boss.row, col: boss.col },
            talk: (game: DwGame) => [
                { text: `${boss.name}, master of ${boss.zone.name}, bars thy way! ${this.powerCheck(bossFightLevel(boss.level, game.hero.level, game.story.flags.includes(zoneBossFirstFlag(boss.id))))}.` },
                { text: 'Fight it?', action: () => {
                    game.queueAfterTalk(() => {
                        this.fightZoneBoss(boss);
                    });
                } },
            ],
            visible: (game: DwGame) => !game.story.flags.includes(zoneBossDayFlag(boss.id, timeOfDay(game.story.clock).day)),
        }));
        for (const arch of ARCH_BOSSES) {
            const zone = archBossZone(arch.biome);
            const spot = zone?.subZones[0] ?? zone;
            if (!zone || spot?.row === undefined || spot.col === undefined) {
                continue;
            }
            npcs.push({
                spec: { name: `arch_${arch.biome}`, type: 'boss_royal', wanders: false },
                place: { kind: 'near', row: spot.row, col: spot.col },
                talk: (game: DwGame) => [
                    { text: `${arch.name.toUpperCase()}, ARCH-BOSS OF THE ${arch.biome.toUpperCase()}! ${this.powerCheck(archBossLevel(arch.biome))}.` },
                    { text: arch.title, action: () => {
                        game.queueAfterTalk(() => {
                            this.fightArchBoss(arch);
                        });
                    } },
                ],
                visible: (game: DwGame) => archBossAwake(game.story.flags, arch.biome) &&
                    !game.story.flags.includes(archBossDayFlag(arch.biome, timeOfDay(game.story.clock).day)),
            });
        }
        return npcs;
    }

    fightZoneBoss(boss: ZoneBoss) {
        const beaten = this.game.story.flags.includes(zoneBossFirstFlag(boss.id));
        const level = bossFightLevel(boss.level, this.game.hero.level, beaten);
        this.game.startEncounter(boss.base, {
            bossName: boss.name, zoneBoss: boss.id, baseStats: bossBaseStats(level), scale: 1.5, paragon: paragonGrowth(level),
            loot: { level: Math.min(30, level), setBias: 0.3, count: 1 },
        });
    }

    fightArchBoss(arch: ArchBoss) {
        const beaten = this.game.story.flags.includes(archBossFirstFlag(arch.biome));
        const level = bossFightLevel(archBossLevel(arch.biome), this.game.hero.level, beaten);
        this.game.startEncounter(arch.base, {
            bossName: arch.name, archBoss: arch.biome, baseStats: bossBaseStats(level), scale: 2.6, paragon: paragonGrowth(level),
            loot: { level: Math.min(30, level + 2), setBias: 0.6, count: 2 },
        });
    }

    // ------------------------------------------------------------------------------ victory

    /** Rewards after any victory. May chain straight into a rift guardian. */
    onVictory(o: BattleOptions): { lines: string[]; next?: { enemy: string; options: BattleOptions } } {
        const lines: string[] = [];
        const story = this.game.story as Partial<typeof this.game.story> | undefined;
        if (!story?.flags) {
            return { lines }; // partial game in tests
        }
        const level = Math.round(contentLevel(this.game.hero.level));
        const slot = materialSlotForLevel(level);
        let next: { enemy: string; options: BattleOptions } | undefined;

        if (o.riftGuardian) {
            lines.push(...this.riftGuardianRewards());
        } else if (o.zoneBoss) {
            const boss = zoneBosses().find((b) => b.id === o.zoneBoss);
            this.flag(zoneBossDayFlag(o.zoneBoss, this.day()));
            const first = this.flag(zoneBossFirstFlag(o.zoneBoss));
            lines.push(first ? `${boss?.name ?? 'The zone boss'} is beaten! It will return, and grow with thee.` : 'The zone boss falls. It will return tomorrow.');
            lines.push(`Spoils: ${[ this.give(materialId('ORE', slot), rollInt(this.rng, 2, 4)), this.give(materialId('HIDE', slot), 2),
                this.give('riftshard', rollInt(this.rng, 1, 2)) ].join(', ')}.`);
            lines.push(...this.maybeBoonstone(0.12, 0.1));
            const frontier = boss && getBiome(boss.zone.biome)?.areaDefined;
            if (boss && (boss.zone.index < LEGACY_ZONE_COUNT || frontier) && first && archBossAwake(this.game.story.flags, boss.zone.biome)) {
                const arch = getArchBoss(boss.zone.biome);
                lines.push(`${frontier ? 'The frontier master' : 'Every original master'} of the ${boss.zone.biome} has fallen. ${arch?.name ?? 'Its arch-boss'} awakens in ${archBossZone(boss.zone.biome)?.name ?? 'the wilds'}!`);
            }
        } else if (o.archBoss) {
            this.flag(archBossDayFlag(o.archBoss, this.day()));
            const first = this.flag(archBossFirstFlag(o.archBoss));
            lines.push(first ? 'An arch-boss is slain! Its heart-fire is thine.' : 'The arch-boss falls again.');
            lines.push(`Spoils: ${[ this.give('archember', rollInt(this.rng, 1, 2)), this.give('riftshard', 5) ].join(', ')}.`);
            lines.push(...this.maybeBoonstone(1, 0.5));
        } else if (this.inRift() && this.state.rift && !this.state.rift.guardianDefeated) {
            const run = this.state.rift;
            const ready = addRiftProgress(run, rollRiftProgress(this.rng));
            lines.push(`Rift progress: ${run.progress}%.`);
            if (ready) {
                const g = this.riftGuardian(run);
                lines.push(`The rift tears wide open. ${g.name.toUpperCase()} steps through!`);
                next = { enemy: g.arch.base, options: this.guardianOptions(run) };
            }
        }

        // ordinary battles also turn up cloth, wood and relic dust for the professions
        if (!o.riftGuardian && !o.zoneBoss && !o.archBoss) {
            if (chance(this.rng, 0.15)) {
                lines.push(`Thou hast found ${this.give(materialId('FIBER', slot), 1)}.`);
            }
            if (chance(this.rng, 0.08)) {
                lines.push(`Thou hast found ${this.give(materialId('WOOD', slot), 1)}.`);
            }
            if (chance(this.rng, this.inRift() ? 0.3 : 0.04)) {
                lines.push(`Thou hast found ${this.give(this.inRift() ? 'riftshard' : materialId('RELIC', slot), 1)}.`);
            }
        }
        return { lines, next };
    }

    private flag(f: string): boolean {
        const flags = this.game.story.flags;
        if (flags.includes(f)) {
            return false;
        }
        flags.push(f);
        return true;
    }

    private maybeBoonstone(probability: number, quality: number): string[] {
        if (!chance(this.rng, probability)) {
            return [];
        }
        const stone = rollBoonstone(this.rng, quality);
        this.state.boonstones.push(stone);
        return [ `Thou hast found a ${boonstoneName(stone)}!` ];
    }

    private riftGuardianRewards(): string[] {
        const s = this.state;
        const run = s.rift;
        if (!run) {
            return [];
        }
        run.guardianDefeated = true;
        if (isSeasonalKeystoneRun(run)) {
            this.game.ext.record('keystones', undefined);
        }
        const reward = riftReward(run);
        const lines = [ `${riftLabel(run)} cleared!` ];
        lines.push(`Spoils: ${this.give('riftshard', reward.shards)}.`);
        if (reward.keystones) {
            s.keystones += reward.keystones;
            lines.push(`Thou hast earned a keystone (${s.keystones}). The Riftkeeper can open a greater rift.`);
            s.greaterTier = Math.max(1, s.greaterTier);
        }
        if (run.kind === 'greater') {
            if (reward.tierGain > 0) {
                const before = s.greaterTier;
                s.greaterTier = Math.min(MAX_GREATER_TIER, Math.max(s.greaterTier, run.tier + reward.tierGain));
                s.greaterBest = Math.max(s.greaterBest, run.tier);
                if (s.greaterTier > before) {
                    lines.push(`Greater rift tier ${s.greaterTier} is now open to thee.`);
                }
            }
            s.keystones++;
            lines.push('The guardian drops a keystone.');
        }
        if (chance(this.rng, reward.emberChance)) {
            lines.push(`Spoils: ${this.give('archember', 1)}.`);
        }
        lines.push(...this.maybeBoonstone(reward.boonstoneChance, run.kind === 'greater' ? Math.min(1, run.tier / 100) : 0.1));
        if (riftOnlyBiomes().includes(run.biome)) {
            this.flag(archBossFirstFlag(run.biome));
        }
        s.riftsCleared++;
        s.rift = undefined;
        return lines;
    }

    // ------------------------------------------------------------------------------ journal

    bossProgress(): { zone: number; zoneTotal: number; arch: number; archTotal: number } {
        const flags = this.game.story.flags;
        const zb = zoneBosses();
        return {
            zone: zb.filter((b) => flags.includes(zoneBossFirstFlag(b.id))).length, zoneTotal: zb.length,
            arch: ARCH_BOSSES.filter((a) => flags.includes(archBossFirstFlag(a.biome))).length, archTotal: ARCH_BOSSES.length,
        };
    }
}
