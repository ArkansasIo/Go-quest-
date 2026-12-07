/**
 * Menus for professions, the forge, the rune forge, boonstones, rifts and world bosses.
 * Opened from the ADVENTURER hub (H) and by the Riftkeeper and Forgemaster in the Gatehall.
 */
import type { DwGame } from './DwGame';
import { MenuInfo, MenuItem, MenuNodeFactory, MenuResult } from './ExtMenu';
import { Workshop } from './Workshop';
import { contentLevel } from './systems/professions';
import { FRONTIER_BIOMES, getBiome } from './systems/world';
import { OwnedGear, SLOT_LABEL, gearTable } from './aelmoor/gearSystem';
import {
    CraftProfession, GATHERING_PROFESSIONS, MAX_PRIMARY, PRIMARY_PROFESSIONS, craftRecipesFor, gatheringYield, hasCraftMaterials,
    materialName, materialSlotForLevel,
} from './aelmoor/crafting';
import { MAX_MASTERWORK, TEMPER_CHARGES, affixMax, describeRoll, masterworkCost, masterworkMultiplier, temperCost } from './aelmoor/forge';
import { BOON_SLOT_LEVELS, boonSlotsFor, boonstoneName, describeBoonstone } from './aelmoor/boonstones';
import { GREATER_RIFT_STEPS, MAX_GREATER_TIER, greaterRiftLevel } from './aelmoor/rifts';
import { ratingColor, recommendedPower } from './aelmoor/power';
import { ARCH_BOSSES, archBossAwake, archBossFirstFlag, archBossLevel, archBossZone, zoneBossFirstFlag, zoneBosses } from './aelmoor/worldBosses';

/** Steps the hero must walk between gathering attempts (shared with the old menu). */
const GATHER_STEPS = 12;

const info = (title: string | undefined, ...lines: string[]): MenuInfo => ({ title, lines });
const item = (label: string, run: () => MenuResult, color?: string): MenuItem => ({ label, run, color });
const pad = (text: string, width: number): string => text.length >= width ? text.substring(0, width) : text + ' '.repeat(width - text.length);
const ROMAN = [ 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X' ];

export class WorkshopMenus {

    constructor(private readonly game: DwGame, private readonly links: { perks?: (stateId: string) => MenuNodeFactory; gems?: () => MenuNodeFactory } = {}) {}

    private get ws(): Workshop {
        return this.game.workshop;
    }

    private pieceName(g: OwnedGear): string {
        return gearTable(this.game.getEquipment(), g.slot)[g.key]?.displayName ?? g.key;
    }

    private needForge(): MenuInfo | undefined {
        return this.ws.atSettlement() ? undefined : info(undefined, 'Find a forge in a town, a village or the Gatehall.');
    }

    /** The Forgemaster's full menu. */
    forgeRoot(): MenuNodeFactory {
        return () => ({
            title: 'FORGEMASTER',
            items: [
                item('TEMPER', () => this.temperMenu()),
                item('MASTERWORK', () => this.masterworkMenu()),
                item('SALVAGE', () => this.salvageMenu(false)),
                ...this.ws.state.primaries.includes('enchanting') ? [ item('DISENCHANT', () => this.salvageMenu(true)) ] : [],
                item('RUNE FORGE', () => this.runeForgeMenu()),
                item('PROFESSIONS', () => this.professionsMenu()),
                item('MATERIALS', () => this.materialsInfo()),
                item('ABOUT THE FORGE', () => info('THE FORGE',
                    `Temper: add an affix (weapons 2 slots, others 1; ${TEMPER_CHARGES} tries per piece). Ore tier sets strength.`,
                    `Masterwork: ranks 1-${MAX_MASTERWORK}. +5% base power/defense and affixes per rank, +25% at 4, 8, 12.`,
                    'Ranks 1-4 cost rift shards; 5-8 add starsteel; 9-12 add an arch ember.')),
            ],
        });
    }

    /** Hub CRAFTING menu. */
    craftingRoot(): MenuNodeFactory {
        return () => ({
            title: 'CRAFTING',
            items: [
                item('PROFESSIONS', () => this.professionsMenu()),
                item('FORGE', () => this.forgeRoot()),
                item('RUNE FORGE', () => this.runeForgeMenu()),
                item('BOONSTONES', () => this.boonstoneMenu()),
                item('MATERIALS', () => this.materialsInfo()),
            ],
        });
    }

    // ------------------------------------------------------------------------------ power

    /** Combat power, its parts, item level per slot, and how the hero measures up here. */
    powerInfo(): MenuInfo {
        const p = this.ws.power();
        const level = Math.max(this.game.hero.level, 1);
        const zoneLevel = this.game.currentZoneLevel();
        const slots = this.ws.slotItemLevels();
        return info(`COMBAT POWER ${p.total}`,
            `OFFENSE ${p.offense}  SURVIVAL ${p.survival}`,
            `SUPPORT ${p.support}  ITEM LEVEL ${this.ws.heroItemLevel()}`,
            `HERE LV${zoneLevel}: NEED ${recommendedPower(zoneLevel)} ${this.ws.rating(zoneLevel)}`,
            `THY LV${level}: NEED ${recommendedPower(level)} ${this.ws.rating(level)}`,
            ...[ 0, 3, 6, 9 ].map((i) => slots.slice(i, i + 3).map((s) => `${s.slot.substring(0, 4)} ${s.level}`).join('  ')),
            'Masterwork, tempers and enchants raise item level.');
    }

    // ------------------------------------------------------------------------------ professions

    professionsMenu(): MenuNodeFactory {
        return () => {
            const known = this.ws.state.primaries.length;
            const row = (p: CraftProfession) => {
                const has = this.ws.knows(p);
                return item(`${has ? '*' : ' '}${pad(p.name, 15)}${has ? this.ws.skill(p) : '-'}`, () => this.professionMenu(p),
                    p.kind === 'gathering' ? 'statIncrease' : has ? 'blue' : undefined);
            };
            return {
                title: `PROFESSIONS ${known}/${MAX_PRIMARY}`,
                items: [ ...PRIMARY_PROFESSIONS.map(row), ...GATHERING_PROFESSIONS.map(row),
                    item('HOW IT WORKS', () => info('PROFESSIONS',
                        `Eight primary crafts; thou mayest know ${MAX_PRIMARY} at once (learn at a town or the Gatehall).`,
                        'Mining, Herbalism and Skinning are open to all.',
                        'Cloth, wood and relic dust drop in battle, and from salvage.',
                        'Skill 1-720. Lessons and crafting raise it.')) ],
            };
        };
    }

    private professionMenu(prof: CraftProfession): MenuNodeFactory {
        return () => {
            const has = this.ws.knows(prof);
            const items: MenuItem[] = [];
            if (!has) {
                items.push(item('LEARN', () => info(undefined, this.ws.learn(prof.id))));
            } else if (prof.kind === 'gathering') {
                items.push(item('GATHER HERE', () => this.gather(prof)));
            } else {
                items.push(item('CRAFT', () => this.recipeMenu(prof)));
            }
            if (has) {
                items.push(item('LESSON', () => {
                    if (!this.ws.atSettlement()) {
                        return info(undefined, 'Trainers teach in towns and the Gatehall.');
                    }
                    return info(undefined, this.game.ext.buyLesson(prof.stateId, this.game.hero, this.game.party).message);
                }));
                if (this.links.perks) {
                    items.push(item('PERKS', this.links.perks.bind(undefined, prof.stateId)));
                }
            }
            items.push(item('ABOUT', () => info(prof.name, prof.text,
                prof.kind === 'gathering' ? `Yields: ${gatheringYield(prof)}.` : `${craftRecipesFor(prof.id).length} recipes.`)));
            if (has && prof.kind === 'primary') {
                items.push(item('UNLEARN', () => info(undefined, this.ws.unlearn(prof.id)), 'statDecrease'));
            }
            return { title: `${prof.name}${has ? ` ${this.ws.skill(prof)}` : ''}`, items };
        };
    }

    private gather(prof: CraftProfession): MenuInfo {
        if (this.ws.atSettlement()) {
            return info(undefined, 'There is nothing to gather here. Try the wilds.');
        }
        const save = this.game.ext.save;
        if (save.stepsSinceGather < GATHER_STEPS) {
            return info(undefined, `Thou hast picked this area clean. Walk ${GATHER_STEPS - save.stepsSinceGather} more steps.`);
        }
        save.stepsSinceGather = 0;
        return info(undefined, ...this.ws.gather(prof));
    }

    private recipeMenu(prof: CraftProfession): MenuNodeFactory {
        return () => {
            const skill = this.ws.skill(prof);
            const bag = this.game.ext.save.materials;
            return {
                title: `${prof.name} ${skill}`,
                items: craftRecipesFor(prof.id).filter((r) => r.skill <= Math.max(1, skill) + 60).map((r) => {
                    const ok = hasCraftMaterials(bag, r) && (skill >= r.skill || r.skill <= 1);
                    return item(`${pad(r.name, 15)} ${ok ? 'OK' : '--'}`, () => {
                        if (!ok) {
                            return info(r.name, `Skill ${r.skill} (thine: ${skill})`, ...r.materials.map((m) => `${materialName(m.id)} ${bag[m.id] ?? 0}/${m.count}`));
                        }
                        return info(undefined, ...this.ws.craft(r));
                    }, ok ? 'blue' : undefined);
                }),
            };
        };
    }

    private materialsInfo(): MenuInfo {
        const mats = this.game.ext.save.materials;
        const lines = Object.keys(mats).filter((id) => mats[id] > 0).sort().map((id) => `${materialName(id)} x${mats[id]}`);
        return info('MATERIALS', ...lines.length ? lines : [ 'Thou hast no materials.' ]);
    }

    // ------------------------------------------------------------------------------ forge

    private wornPieces(): OwnedGear[] {
        return this.game.equippedGear();
    }

    private temperMenu(): MenuNodeFactory {
        return () => ({
            title: 'TEMPER',
            items: this.wornPieces().map((g) => {
                const st = this.ws.state.items[g.key];
                return item(`${pad(SLOT_LABEL[g.slot], 9)} ${this.pieceName(g)}`.substring(0, 26), () => this.temperPiece(g),
                    st?.tempers.some(Boolean) ? 'blue' : undefined);
            }),
        });
    }

    private temperPiece(g: OwnedGear): MenuNodeFactory {
        return () => {
            const st = this.ws.itemState(g);
            return {
                title: this.pieceName(g).substring(0, 20),
                items: [
                    ...st.tempers.map((t, i) => item(`${i + 1}: ${describeRoll(t)}`, () => this.temperTypes(g, i))),
                    item(`TRIES LEFT ${st.charges}/${TEMPER_CHARGES}`, () => info(undefined, 'Each temper, new or reroll, uses a try.')),
                ],
            };
        };
    }

    private temperTypes(g: OwnedGear, slotIndex: number): MenuNodeFactory {
        return () => ({
            title: 'TEMPER WITH',
            items: this.ws.temperChoices(g.slot).map((t) => item(`${pad(t.name, 12)}${t.stat.toUpperCase()}`, () => this.temperTiers(g, slotIndex, t.id))),
        });
    }

    private temperTiers(g: OwnedGear, slotIndex: number, temperId: string): MenuNodeFactory {
        return () => {
            const affix = this.ws.temperChoices(g.slot).find((t) => t.id === temperId)!;
            const maxTier = Math.min(10, materialSlotForLevel(contentLevel(this.game.hero.level)) + 2);
            return {
                title: `${affix.name} TIER`,
                items: Array.from({ length: maxTier }, (u, i) => i + 1).map((tier) => {
                    const cost = temperCost(tier);
                    const ok = this.ws.canPay(cost);
                    return item(`${pad(ROMAN[tier - 1], 5)}+${affixMax(affix, tier)}${affix.flat ? '' : '%'} ${ok ? 'OK' : '--'}`, () => {
                        const block = this.needForge();
                        if (block) {
                            return block;
                        }
                        if (!ok) {
                            return info(`TIER ${ROMAN[tier - 1]}`, ...this.ws.costLines(cost));
                        }
                        return info(undefined, this.ws.temperItem(g, slotIndex, temperId, tier));
                    }, ok ? 'blue' : undefined);
                }),
            };
        };
    }

    private masterworkMenu(): MenuNodeFactory {
        return () => ({
            title: 'MASTERWORK',
            items: this.wornPieces().map((g) => {
                const rank = this.ws.state.items[g.key]?.masterwork ?? 0;
                return item(`${pad(SLOT_LABEL[g.slot], 9)} R${String(rank).padStart(2)} ${this.pieceName(g)}`.substring(0, 26), () => {
                    if (rank >= MAX_MASTERWORK) {
                        return info(undefined, 'Fully masterworked.');
                    }
                    const cost = masterworkCost(rank);
                    return () => ({
                        title: `RANK ${rank} TO ${rank + 1}`,
                        items: [
                            item(this.ws.canPay(cost) ? 'MASTERWORK IT' : 'NOT ENOUGH', () => this.needForge() ?? info(undefined, this.ws.masterworkItem(g)),
                                this.ws.canPay(cost) ? 'blue' : 'statDecrease'),
                            item('COST', () => info('COST', ...this.ws.costLines(cost),
                                `Affixes x${masterworkMultiplier(rank).toFixed(2)} -> x${masterworkMultiplier(rank + 1).toFixed(2)}`)),
                        ],
                    });
                }, rank > 0 ? 'blue' : undefined);
            }),
        });
    }

    private salvageMenu(disenchant: boolean): MenuNodeFactory {
        return () => {
            const armory = this.game.armory;
            return {
                title: disenchant ? 'DISENCHANT' : 'SALVAGE',
                items: armory.length ? armory.map((g, i) => item(`${pad(SLOT_LABEL[g.slot].substring(0, 5), 6)}${this.pieceName(g)}`.substring(0, 26),
                    () => this.needForge() ?? info(undefined, this.ws.salvage(i, disenchant)))) :
                    [ item('The armory is empty.', () => undefined) ],
            };
        };
    }

    // ------------------------------------------------------------------------------ rune forge & boonstones

    runeForgeMenu(): MenuNodeFactory {
        return () => ({
            title: 'RUNE FORGE',
            items: [
                item('CARVE RUNES', () => this.ws.state.primaries.includes('runecarving') ?
                    this.recipeMenu(PRIMARY_PROFESSIONS.find((p) => p.id === 'runecarving')!) :
                    info(undefined, 'Only runecarvers can carve runes. Learn RUNECARVING from a trainer.')),
                ...this.links.gems ? [ item('GEMS & RUNES', this.links.gems) ] : [],
                item('BOONSTONES', () => this.boonstoneMenu()),
            ],
        });
    }

    boonstoneMenu(): MenuNodeFactory {
        return () => {
            const s = this.ws.state;
            const level = this.game.hero.level;
            const open = boonSlotsFor(level);
            const counts = new Map<string, number>();
            s.boonstones.forEach((b) => counts.set(b, (counts.get(b) ?? 0) + 1));
            return {
                title: `BOONSTONES ${s.boonstones.length}`,
                items: [
                    ...BOON_SLOT_LEVELS.map((lv, i) => {
                        const stone = s.boonSlots[i];
                        if (i >= open) {
                            return item(`SLOT ${i + 1} LOCKED LV${lv}`, () => undefined, 'statDecrease');
                        }
                        return item(`SLOT ${i + 1}: ${stone ? boonstoneName(stone) : '- empty -'}`, () => this.boonSlotMenu(i), stone ? 'blue' : undefined);
                    }),
                    ...[ ...counts.entries() ].sort().map(([ id, n ]) => item(`${boonstoneName(id)} x${n}`.substring(0, 26), () => () => ({
                        title: boonstoneName(id).substring(0, 22),
                        items: [
                            item(describeBoonstone(id), () => undefined),
                            item(n >= 3 ? 'FUSE 3 INTO NEXT RANK' : `FUSE (NEED 3, HAVE ${n})`, () => this.needForge() ?? info(undefined, this.ws.fuseBoon(id))),
                            ...Array.from({ length: open }, (u, i) => item(`SET IN SLOT ${i + 1}`, () => info(undefined, this.ws.slotBoon(i, id)))),
                        ],
                    }))),
                ],
            };
        };
    }

    private boonSlotMenu(slot: number): MenuNodeFactory {
        return () => {
            const stone = this.ws.state.boonSlots[slot];
            return {
                title: `SLOT ${slot + 1}`,
                items: [
                    ...stone ? [ item(describeBoonstone(stone), () => undefined), item('REMOVE', () => info(undefined, this.ws.unslotBoon(slot))) ] : [],
                    ...[ ...new Set(this.ws.state.boonstones) ].map((id) => item(`SET ${boonstoneName(id)}`.substring(0, 26), () => info(undefined, this.ws.slotBoon(slot, id)))),
                ],
            };
        };
    }

    // ------------------------------------------------------------------------------ rifts

    riftRoot(): MenuNodeFactory {
        return () => {
            const s = this.ws.state;
            const items: MenuItem[] = [];
            const atKeeper = this.game.getMap().name === 'gatehall';
            if (!s.rift) {
                items.push(item(this.ws.powerCheck(this.game.hero.level).substring(0, 28), () => this.powerInfo()));
            }
            if (s.rift) {
                items.push(item(`STATUS: ${this.ws.riftLine() ?? ''}`.substring(0, 28), () => undefined, 'blue'));
                if (atKeeper) {
                    items.push(item('RETURN TO THE RIFT', () => {
                        this.game.loadMapAtEntry('rift1');
                        return 'close';
                    }));
                }
                items.push(item('SEAL THE RIFT', () => info(undefined, this.ws.closeRift()), 'statDecrease'));
            } else if (atKeeper) {
                items.push(item(`OPEN RIFT LV${this.game.hero.level}`, () => {
                    const msg = this.ws.openRift('normal');
                    return this.ws.state.rift ? 'close' : info(undefined, msg);
                }));
                items.push(item(`GREATER (KEYS ${s.keystones})`, () => this.greaterRiftMenu(), s.keystones ? 'blue' : 'statDecrease'));
                items.push(item('FRONTIER RIFTS', () => this.frontierRiftMenu()));
            } else {
                items.push(item('Speak to the Riftkeeper in the Gatehall.', () => undefined));
            }
            items.push(item('RECORD', () => info('RIFTS', `Rifts cleared: ${s.riftsCleared}`, `Keystones: ${s.keystones}`,
                `Greater rift tiers open: 1-${Math.max(1, s.greaterTier)}`, `Best greater rift: ${s.greaterBest || '-'}`)));
            items.push(item('HOW IT WORKS', () => info('RIFTS',
                'Each monster fills the rift. At 100% its guardian comes: the biome\'s arch-boss or its echo.',
                'Choose FRONTIER RIFTS to explore Lanternwood, Siltsong Fen or Mirrorglass.',
                'Guardians pay rift shards, gear, keystones, and sometimes boonstones and arch embers.',
                `Greater rifts cost a keystone and give thee ${GREATER_RIFT_STEPS} steps. Finish fast to open higher tiers (+1 to +3).`,
                `Tier 1 is level 15; each tier adds 5, reaching 720 at tier 142. Highest tier: ${MAX_GREATER_TIER}.`)));
            return { title: 'RIFTS', items };
        };
    }

    private frontierRiftMenu(): MenuNodeFactory {
        return () => ({
            title: 'FRONTIER RIFTS',
            items: FRONTIER_BIOMES.map((biome) => item(biome.name, () => () => ({
                title: biome.name,
                items: [
                    item(`NORMAL RIFT LV${this.game.hero.level}`, () => {
                        const msg = this.ws.openRift('normal', 1, biome.id);
                        return this.ws.state.rift ? 'close' : info(undefined, msg);
                    }),
                    item(`GREATER (KEYS ${this.ws.state.keystones})`, () => this.greaterRiftMenu(biome.id),
                        this.ws.state.keystones ? 'blue' : 'statDecrease'),
                ],
            }))),
        });
    }

    private greaterRiftMenu(biome?: string): MenuNodeFactory {
        return () => {
            const s = this.ws.state;
            const top = Math.max(1, s.greaterTier);
            const tiers = Array.from({ length: top }, (u, i) => top - i);
            return {
                title: `GREATER RIFT 1-${top}`,
                items: tiers.map((t) => item(`TIER ${String(t).padStart(3)}  LV ${greaterRiftLevel(t)}`, () => {
                    const msg = this.ws.openRift('greater', t, biome);
                    return this.ws.state.rift ? 'close' : info(undefined, msg);
                }, ratingColor(this.ws.rating(greaterRiftLevel(t))))),
            };
        };
    }

    // ------------------------------------------------------------------------------ world bosses

    bossesRoot(): MenuNodeFactory {
        return () => {
            const p = this.ws.bossProgress();
            return {
                title: 'WORLD BOSSES',
                items: [
                    item(`ZONE BOSSES ${p.zone}/${p.zoneTotal}`, () => this.zoneBossList()),
                    item(`ARCH-BOSSES ${p.arch}/${p.archTotal}`, () => this.archBossList()),
                    item('ABOUT', () => info('WORLD BOSSES', 'Every zone has a boss. It returns each day and, once beaten, grows with thee.',
                        'Beat the original zone bosses of a biome to wake its arch-boss; frontier bosses wake their own.',
                        'Badlands, coast and crystal arch-bosses guard the rifts of their biome.',
                        'Arch-bosses drop arch embers and boonstones.')),
                ],
            };
        };
    }

    private zoneBossList(): MenuNodeFactory {
        return () => {
            const flags = this.game.story.flags;
            return {
                title: 'ZONE BOSSES',
                items: zoneBosses().sort((a, b) => a.level - b.level || a.zone.index - b.zone.index).map((b) => {
                    const done = flags.includes(zoneBossFirstFlag(b.id));
                    return item(`${done ? '*' : ' '}L${String(b.level).padStart(2)} ${b.name}`.substring(0, 26),
                        () => info(b.name, `${b.zone.name} (${b.zone.biome})`, `Level ${b.level}${done ? ', now matches thy level' : ''}`,
                            done ? 'Beaten. Returns each day.' : 'Not yet beaten.'), done ? 'statIncrease' : undefined);
                }),
            };
        };
    }

    private archBossList(): MenuNodeFactory {
        return () => {
            const flags = this.game.story.flags;
            return {
                title: 'ARCH-BOSSES',
                items: ARCH_BOSSES.map((a) => {
                    const done = flags.includes(archBossFirstFlag(a.biome));
                    const zone = archBossZone(a.biome);
                    const awake = zone ? archBossAwake(flags, a.biome) : true;
                    return item(`${done ? '*' : awake ? '!' : ' '}${a.name}`.substring(0, 26), () => info(a.name, a.title,
                        zone ? `Lair: ${zone.name}, level ${archBossLevel(a.biome)}` : `Guards ${a.biome} rifts`,
                        zone ? awake ? 'Awake.' : getBiome(a.biome)?.areaDefined
                            ? 'Sleeps until its frontier zone boss falls.' : 'Sleeps until every original zone boss of its biome falls.' : 'Found in rifts.',
                        done ? 'Slain.' : ''), done ? 'statIncrease' : awake ? 'blue' : undefined);
                }),
            };
        };
    }
}
