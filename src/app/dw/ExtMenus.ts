/**
 * Menu trees for the extended systems: GEAR (equipment, gem/rune forges, bag, repairs)
 * and MORE (journals, jobs, professions, supplies, companions, mounts, season).
 */
import { REALMS } from './aelmoor/accounts';
import { SUBSTATS, describeMods } from './systems/stats';
import { BLESSING_CHAPTERS, blessingFor, blessingMods, seasonDaysLeft, seasonLabel } from './aelmoor/seasonRealms';
import { CAPSTONES, CAPSTONE_AFFIXES, capstoneChestGold, capstoneLock, capstoneScale, tierUnlocked } from './systems/capstones';
import { RUNE_PITY, jewelerStock } from './systems/socketSources';
import { ledgerFor, restockLabel } from './systems/vendorRules';
import { timeOfDay } from './aelmoor/features';
import { DwGame } from './DwGame';
import { Cheats } from './Cheats';
import { HERB } from './Item';
import { WorkshopMenus } from './WorkshopMenus';
import { aboutLines } from './version';
import { QuestMenus } from './QuestMenus';
import { TradeMenus } from './TradeMenus';
import { InventoryMenus } from './InventoryMenus';
import { GroupMenus } from './GroupMenus';
import { AudioMenus } from './AudioMenus';
import { CommunityMenus } from './CommunityMenus';
import { unreadCount } from './aelmoor/mail';
import { playSfx } from './AudioDirector';
import { guideBook } from './GuideMenus';
import { MenuInfo, MenuItem, MenuNodeFactory, MenuResult } from './ExtMenu';
import { ACHIEVEMENTS } from './systems/achievements';
import { BOSSES, BOSS_CATEGORIES, bossCompletion, bossRank } from './systems/bosses';
import {
    COMPANIONS, MOUNTS, STANCES, bondTier, companionAssist, getCompanion, getMount, stableStock, mountPrice,
    talkToCompanion,
} from './systems/companions';
import { WORLD_DISCOVERIES, eggArchive } from './systems/discoveries';
import { Extended } from './systems/Extended';
import {
    EquipSlot, GearEnhancement, QUALITY_COLOR, SocketSlot, gearDisplayName, gearMods, gearScore,
    quoteVendorPrice, setBonuses,
    AFFIX_COUNT, QUALITIES } from './systems/gear';
import { JOBS, RACES, availableAbilities, getJob, getRace, isTown, supportLevel, SUPPORT_UNLOCK_LEVEL } from './systems/jobs';
import {
    PROFESSIONS, SUPPLIES, SupplyId, canBuyPerk, perkPointsForSkill, perkTree,
    pointsSpent, resetPerks, buyPerk,
} from './systems/professions';
import {
    LEVEL_TIERS, MAX_LEVEL, MasteryStat, levelProgress, masteryPointsForLevel, paragonGrowth, paragonRank, statsForLevel, tierForLevel, xpForLevel,
    xpToNextLevel,
} from './systems/progression';
import {
    JOURNEY, PASS_TIERS, RANKING_CATEGORIES, RANKING_LABEL, RankingCategory, chapterComplete, claimChapter, claimEventCache, claimWeekly,
    eventKey, monthlyEvent, passTier, passTierReward, refreshSeason, seasonFor, seasonRank, seasonReport, seasonScores, weeklyProgress, weeklyQuests,
} from './systems/seasons';
import { SeasonClaimKind, realmRefused } from './net/realmClient';
import { openPanel } from './multiplayer/overlay';
import { SocketKind, addToBag, parseSocketable, socketableName, socketCapacity } from './systems/sockets';
import { TALISMAN_SLOTS, describeTalisman, talismanDisplay, talismanMods } from './systems/talismans';
import {
    ARMOR_CLASSES, ATTRIBUTES, ATTRIBUTE_INFO, CLASSES, CORE_RACES, GEAR_TIERS, ITEM_CATEGORIES, SKILL_CORES, WEAPON_TYPES,
    attributeModifier, coreSlotsFor, getClass, getCore,
} from './systems/characters';
import { BIOMES, CONTINENTS, COUNTRIES, SETTLEMENTS, UNDERGROUND, ZONES, getBiome, getCountry } from './systems/world';
import {
    InstanceDef, heroContentLevel,
    INSTANCE_COUNTS, InstanceKind, WORLD_TIER_NAMES, availableInstances, instanceBoss, instanceClearGold,
    worldTierScaling, worldTierUnlockLevel,
} from './systems/instances';
import { DIFFICULTIES, bestDifficulty, difficultyLock, getDifficulty, isLockedOutOn } from './systems/difficulty';
import { MAPPED_KINDS, instanceMapName, instancesInZone } from './aelmoor/instanceMaps';
import { EFFECTS } from './systems/effects';
import { FACTIONS, factionStanding, factionVendorDiscount } from './systems/factions';
import { ZoneActivityDef, zoneActivityMapName } from './systems/zoneInstances';

/** Steps the hero must walk between gathering attempts. */
export const GATHER_STEP_COOLDOWN = 12;

const info = (title: string | undefined, ...lines: string[]): MenuInfo => ({ title, lines });

/** A 16-cell text bar for 0-1 progress. */
const progressBar = (fraction: number): string => {
    const filled = Math.round(Math.max(0, Math.min(1, fraction)) * 16);
    return `[${'#'.repeat(filled)}${'.'.repeat(16 - filled)}] ${Math.floor(fraction * 100)}%`;
};

const item = (label: string, run: () => MenuResult, color?: string): MenuItem => ({ label, run, color });

const pad = (text: string, width: number): string => text.length >= width ? text.substring(0, width) : text + ' '.repeat(width - text.length);

export class ExtMenus {

    /** Professions, forge, rune forge, boonstones, rifts and world bosses. */
    readonly workshopMenus: WorkshopMenus;
    /** The campaign and quests. */
    readonly questMenus: QuestMenus;
    /** Trading, the arena and weapon mastery. */
    readonly tradeMenus: TradeMenus;
    /** Inventory, bank and vault, and town vendors. */
    readonly inventoryMenus: InventoryMenus;
    /** The open-world party, Group Finder and 4/6/12-player content. */
    readonly groupMenus: GroupMenus;
    /** Volumes, the Music Room and the sound test. */
    readonly audioMenus: AudioMenus;
    /** Guild, housing, mail, factions, world events and the journal. */
    readonly communityMenus: CommunityMenus;

    constructor(private readonly game: DwGame, private readonly openCharacterSheet?: () => void, private readonly openWardrobe?: () => void) {
        this.workshopMenus = new WorkshopMenus(game, { perks: (id) => this.perkMenu(id), gems: () => this.gearRoot() });
        this.questMenus = new QuestMenus(game);
        this.tradeMenus = new TradeMenus(game);
        this.inventoryMenus = new InventoryMenus(game);
        this.groupMenus = new GroupMenus(game, () => this.startRunFight());
        this.audioMenus = new AudioMenus(game);
        this.communityMenus = new CommunityMenus(game, (n) => this.addHerbs(n));
    }

    private get ext(): Extended {
        return this.game.ext;
    }

    private mapName(): string {
        return this.game.getMap().name;
    }

    private refresh() {
        this.game.ext.applyDerived(this.game.hero);
    }

    // =====================================================================
    // ADVENTURER HUB

    /** One MMORPG-style hub that exposes the existing systems from a single entry point. */
    hubRoot(): MenuNodeFactory {
        return () => ({
            title: 'ADVENTURER HUB',
            icon: 'person',
            pageSize: 40,
            items: [
                // the classic MMO main menu first, then every system by area
                item('CHARACTER', () => this.characterMenu()),
                item('INVENTORY', () => this.inventoryMenus.inventoryRoot()),
                item('GEAR & EQUIPMENT', () => this.gearRoot()),
                item('TALENTS', () => this.game.heroSystems.talentsRoot()),
                item('QUESTS', () => this.journalMenu()),
                item('MAP', () => this.atlasMenu()),
                item('DUNGEON FINDER', () => this.groupMenus.dungeonFinderMenu()),
                item('GUILD', () => this.communityMenus.guildRoot()),
                item('ACHIEVEMENTS', () => this.achievementsInfo()),
                item('COLLECTIONS', () => () => ({
                    title: 'COLLECTIONS',
                    icon: 'chest',
                    items: [
                        item('MOUNTS', () => this.mountsMenu()),
                        item('PETS', () => this.game.heroSystems.petsRoot()),
                        item('WARDROBE', () => this.game.heroSystems.wardrobeRoot()),
                        item('TALISMANS', () => this.talismansRoot()),
                    ],
                })),
                item('CHARACTER & GEAR', () => () => ({
                    title: 'CHARACTER & GEAR',
                    items: [
                        item('CHARACTER', () => this.characterMenu()),
                        item('GEAR & INVENTORY', () => this.gearRoot()),
                        item('CRAFTING & PROFESSIONS', () => () => ({
                            title: 'CRAFTING',
                            items: [
                                item('MATERIAL CODEX', () => this.game.materials.root()),
                                ...this.workshopMenus.craftingRoot()().items,
                                item('FISHING & COOKING', () => this.game.angling.root()),
                                item('SUPPLIES', () => this.suppliesMenu()),
                            ],
                        })),
                        item('AUDIO & MUSIC', () => this.audioMenus.root()),
                    ],
                })),
                item('WORLD & ADVENTURE', () => () => ({
                    title: 'WORLD & ADVENTURE',
                    items: [
                        item('WORLD ATLAS & TRAVEL', () => () => ({
                            title: 'WORLD & TRAVEL',
                            items: [
                                item('WORLD ATLAS', () => this.atlasMenu()),
                                item(`WORLD TIER ${this.ext.save.worldTier}`, () => this.worldTierMenu()),
                                item('MOUNTS', () => this.mountsMenu()),
                                item('WORLD EVENTS & WANTED', () => this.communityMenus.worldRoot()),
                            ],
                        })),
                        item('QUESTS & JOURNAL', () => this.journalMenu()),
                        item('DUNGEONS, RAIDS & BOSSES', () => this.adventureMenu()),
                        item('ENDGAME SYSTEMS', () => this.game.endgame.root()),
                        item('SEASON & EVENTS', () => this.seasonMenu()),
                        item('FACTION REPUTATION', () => this.factionMenu()),
                        item('YGGDRASIL WORLD ITEMS', () => this.game.worldItems.root()),
                    ],
                })),
                item('SOCIAL & MULTIPLAYER', () => () => ({
                    title: 'SOCIAL & MULTIPLAYER',
                    items: [
                        item('SOCIAL & ECONOMY', () => this.game.social.root()),
                        item(`MULTIPLAYER${this.game.multiplayer.connected ? ` (${this.game.multiplayer.peerList().length})` : ''}`, () => this.game.multiplayer.root()),
                        item('PARTY & GROUP FINDER', () => this.groupMenus.root()),
                        item(`GUILD, HOUSING & MAIL${unreadCount(this.game.community.mailbox) ? ` (${unreadCount(this.game.community.mailbox)} NEW)` : ''}`, () => () => ({
                            title: 'GUILD, HOME & MAIL',
                            items: [
                                item('GUILD', () => this.communityMenus.guildRoot()),
                                item('HOUSING', () => this.communityMenus.housingRoot()),
                                item(`MAILBOX (${unreadCount(this.game.community.mailbox)} NEW)`, () => this.communityMenus.mailRoot()),
                                item('FACTION SERVICES', () => this.communityMenus.factionServices()),
                            ],
                        })),
                        item('SOCIAL & COMPANIONS', () => this.companionMenu()),
                        item('TRADE & PVP ARENA', () => () => ({
                            title: 'TRADE & ARENA',
                            items: [ ...this.tradeMenus.tradeRoot()().items.slice(0, 5), item('PVP ARENA', () => this.tradeMenus.arenaRoot()) ],
                        })),
                    ],
                })),
                item('SETTINGS & SYSTEM', () => () => ({
                    title: 'SETTINGS & SYSTEM',
                    items: [
                        item('INTERFACE, HUD & ACCESSIBILITY', () => this.game.ui.root()),
                        item('CONTROLS & CONTROLLER GUIDE', () => this.game.ui.controlsMenu()),
                        item('DAILY REWARDS & LEADERBOARDS', () => () => ({
                            title: 'DAILY & RANKINGS',
                            items: [
                                item('DAILY REWARDS', () => this.game.heroSystems.loginRoot()),
                                item('LEADERBOARDS', () => this.game.heroSystems.leaderboardsRoot()),
                            ],
                        })),
                        item('MORE SYSTEMS', () => this.moreRoot()),
                        item('GAME GUIDE', () => guideBook(), 'blue'),
                        item('ABOUT & VERSION', () => info('ABOUT', ...aboutLines())),
                    ],
                })),
                item('GAME GUIDE', () => guideBook(), 'blue'),
                ...this.game.getCheatsEnabled() && [
                    item('DEVELOPER TOOLS', () => this.developerRoot()),
                ] || [],
            ],
        });
    }

    /** Hidden, session-only tools unlocked by the developer button sequence. */
    developerRoot(): MenuNodeFactory {
        return () => ({
            title: 'DEVELOPER TOOLS',
            items: [
                item('WARP DESTINATIONS', () => Cheats.warpMenu(this.game)),
                item('PLAYER & PROGRESSION', () => () => ({
                    title: 'PLAYER & PROGRESSION',
                    items: [
                        item('LEVEL UP', () => {
                            const hero = this.game.hero;
                            if (hero.level >= MAX_LEVEL) {
                                return info('LEVEL UP', 'Maximum level reached.');
                            }
                            const lines = this.ext.gainExperience(hero, xpToNextLevel(hero.level, hero.exp));
                            return info('LEVEL UP', lines[0] ?? `Level increased to ${hero.level}.`);
                        }),
                        item('MAX HP / MP', () => {
                            this.game.setHeroStats(255, 255, 255, 255);
                            return info('PLAYER STATS', 'HP and MP restored to maximum.');
                        }),
                        item('MIN HP / MP', () => {
                            this.game.setHeroStats(1, 1, 1, 1);
                            return info('PLAYER STATS', 'HP and MP reduced to one.');
                        }),
                    ],
                })),
                item('GOLD & ECONOMY', () => () => ({
                    title: 'GOLD & ECONOMY',
                    items: [ 9999, 1000, 1, 0 ].map((amount) => item(`${amount.toLocaleString()} GOLD`, () => {
                        this.game.party.gold = amount;
                        return info('GOLD UPDATED', `Gold set to ${amount.toLocaleString()}.`);
                    })),
                })),
                item('ENCOUNTER TESTING', () => () => ({
                    title: 'ENCOUNTER TESTING',
                    items: [
                        item('START RANDOM ENCOUNTER', () => {
                            this.game.startRandomEncounter();
                            return 'close';
                        }),
                    ],
                })),
            ],
        });
    }

    // =====================================================================
    // GEAR

    gearRoot(): MenuNodeFactory {
        return () => {
            this.ext.syncEnhancements(this.game.hero);
            return {
                title: 'GEAR',
                items: [
                    item('INVENTORY', () => this.inventoryMenus.inventoryRoot()),
                    item('BANK & VAULT', () => this.inventoryMenus.bankRoot()),
                    item('EQUIPMENT', () => this.equipmentInfo()),
                    item('GEM FORGE', () => this.forgeSlots('gem')),
                    item('RUNE FORGE', () => this.forgeSlots('rune')),
                    item('JEWELER (GEMS & RUNES)', () => this.jewelerMenu()),
                    item(`BAG (${this.ext.save.bag.length})`, () => this.bagMenu()),
                    item('ARTIFACT & RELIC', () => this.wondrousMenu()),
                    item(`TALISMANS (${this.ext.talismanPower().toLocaleString()} CP)`, () => this.talismansRoot()),
                    item('REPAIR', () => this.repair()),
                    item('REFORGE', () => this.game.reforging.root()),
                    ...this.game.casket.owned ? [ item(`AETHER CASKET (${this.game.casket.contents.length})`, () => this.game.casket.root()) ] : [],
                    item('ALL BONUSES', () => this.bonusInfo()),
                ],
            };
        };
    }

    /** The jeweler: a daily stock of gems and runes for gold, in towns. */
    private jewelerMenu(): MenuNodeFactory {
        return () => {
            const story = this.game.story;
            const day = timeOfDay(story.clock).day;
            story.vendorLedger = ledgerFor(story.vendorLedger, day);
            const ledger = story.vendorLedger;
            const stock = jewelerStock(this.game.hero.level, day).filter((s) => !ledger.sold.includes(s.id));
            return {
                title: `JEWELER  ${this.game.party.gold}G`,
                items: [
                    ...stock.map((s) => item(`${pad(`${s.price}G`, 7)}${socketableName(s.socketable)} ${s.kind.toUpperCase()}`.substring(0, 28), () => {
                        if (!this.game.workshop.atSettlement()) {
                            return info(undefined, 'The jeweler keeps shop in towns and the Gatehall.');
                        }
                        if (ledger.sold.includes(s.id)) {
                            return info(undefined, 'Already sold. New stock tomorrow.');
                        }
                        if (this.game.party.gold < s.price) {
                            return info(undefined, `Thou needest ${s.price} gold.`);
                        }
                        this.game.party.gold -= s.price;
                        ledger.sold.push(s.id);
                        addToBag(s.kind === 'gem' ? this.ext.save.gems : this.ext.save.runes, s.socketable);
                        return info(undefined, `Bought ${socketableName(s.socketable)}. Socket it at the ${s.kind === 'gem' ? 'GEM' : 'RUNE'} FORGE.`);
                    })),
                    ...stock.length ? [] : [ item('Sold out until tomorrow.', () => undefined) ],
                    item(`RESTOCKS IN ${restockLabel(story.clock)}`, () => info('JEWELER', 'Four gems and two runes each day, near the tier thy level finds.',
                        `Bosses that drop no rune ${RUNE_PITY} times in a row always drop one next.`, 'Each raid boss opens a weekly chest: 2 gems and a rune, a tier higher.',
                        'Lucky gathers find better gems as thy skill grows; mining can turn up runes.')),
                ],
            };
        };
    }

    private describeGear(slot: EquipSlot, gear: GearEnhancement | undefined, baseName: string): string[] {
        if (!gear) {
            return [ `${slot.toUpperCase()}: none` ];
        }
        const lines = [ `${slot.toUpperCase()}: ${gearDisplayName({ ...gear, slot }, baseName)}` ];
        lines.push(`  ${gear.quality} IL${gear.itemLevel}  DUR ${gear.durability}/${gear.maxDurability}  SCORE ${gearScore(gear)}`);
        if (gear.gems.length) {
            lines.push(`  GEMS: ${gear.gems.map((g) => g ? socketableName(g) : '[ ]').join(' ')}`);
        }
        if (gear.runes.length) {
            lines.push(`  RUNES: ${gear.runes.map((g) => g ? socketableName(g) : '[ ]').join(' ')}`);
        }
        const mods = describeMods(gearMods({ ...gear, slot }));
        if (mods) {
            lines.push(`  ${mods}`);
        }
        return lines;
    }

    private equipmentInfo(): MenuInfo {
        const hero = this.game.hero;
        const s = this.ext.save;
        const lines = [
            ...this.describeGear('weapon', s.enhancements.weapon, hero.weapon?.displayName ?? ''),
            ...this.describeGear('armor', s.enhancements.armor, hero.armor?.displayName ?? ''),
            ...this.describeGear('shield', s.enhancements.shield, hero.shield?.displayName ?? ''),
            ...this.describeGear('artifact', s.artifact, ''),
            ...this.describeGear('relic', s.relic, ''),
        ];
        const sets = setBonuses(this.ext.equippedPieces());
        sets.forEach((b) => lines.push(`SET ${b.set.name} (${b.pieces}/3): ${describeMods(b.mods)}`));
        return info('EQUIPMENT', ...lines);
    }

    private bonusInfo(): MenuInfo {
        const hero = this.game.hero;
        const mods = this.ext.derivedMods(hero);
        const desc = describeMods(mods);
        return info('ALL BONUSES',
            `RACE ${getRace(this.ext.save.race).name}, JOB ${getJob(this.ext.save.job).name}`,
            ...desc ? desc.split(', ') : [ 'No bonuses yet.' ]);
    }

    private forgeSlots(kind: SocketKind): MenuNodeFactory {
        return () => ({
            title: kind === 'gem' ? 'GEM FORGE' : 'RUNE FORGE',
            items: [
                ...([ 'weapon', 'armor', 'shield' ] as SocketSlot[]).map((slot) => {
                    const gear = this.ext.save.enhancements[slot];
                    const sockets = gear ? kind === 'gem' ? gear.gems : gear.runes : [];
                    const used = sockets.filter((x) => x).length;
                    return item(`${slot.toUpperCase()} ${used}/${sockets.length}`, () => gear ? this.forgeSlot(kind, slot) : info(undefined, 'Nothing is equipped there.'));
                }),
                item('FUSE 3 INTO 1', () => this.fuseMenu(kind)),
                item('STONES OWNED', () => this.stonesInfo(kind)),
            ],
        });
    }

    private stonesInfo(kind: SocketKind): MenuInfo {
        const bag = kind === 'gem' ? this.ext.save.gems : this.ext.save.runes;
        const lines = Object.keys(bag).sort().map((id) => `${socketableName(id)} x${bag[id]}: ${describeMods({ [parseSocketable(id)!.family.stat]: parseSocketable(id)!.family.perTier * parseSocketable(id)!.tier })}`);
        return info(kind === 'gem' ? 'GEMS' : 'RUNES', ...lines.length ? lines : [ 'Thou hast none.' ]);
    }

    private forgeSlot(kind: SocketKind, slot: SocketSlot): MenuNodeFactory {
        return () => {
            const gear = this.ext.save.enhancements[slot];
            const sockets = gear ? kind === 'gem' ? gear.gems : gear.runes : [];
            const bag = kind === 'gem' ? this.ext.save.gems : this.ext.save.runes;
            const items: MenuItem[] = [];
            sockets.forEach((id, index) => {
                if (id) {
                    items.push(item(`REMOVE ${socketableName(id)}`, () => {
                        const r = this.ext.unsocket(kind, slot, index);
                        this.refresh();
                        return info(undefined, r.message);
                    }));
                }
            });
            if (sockets.includes(null)) {
                Object.keys(bag).sort().forEach((id) => {
                    items.push(item(`SET ${socketableName(id)} x${bag[id]}`, () => {
                        const r = this.ext.socket(kind, slot, id);
                        this.refresh();
                        return info(undefined, r.message, ...this.ext.achievementLines(this.game.hero));
                    }));
                });
            }
            if (!items.length) {
                items.push(item(sockets.length ? 'No stones to set.' : 'No sockets.', () => undefined));
            }
            return { title: slot.toUpperCase(), items };
        };
    }

    private fuseMenu(kind: SocketKind): MenuNodeFactory {
        return () => {
            const bag = kind === 'gem' ? this.ext.save.gems : this.ext.save.runes;
            const items = Object.keys(bag).filter((id) => bag[id] >= 3).sort().map((id) =>
                item(`${socketableName(id)} x${bag[id]}`, () => {
                    const r = this.ext.fuseStones(kind, id);
                    return info(undefined, r.message, ...this.ext.achievementLines(this.game.hero));
                }));
            return { title: 'FUSE', items: items.length ? items : [ item('Need 3 identical stones.', () => undefined) ] };
        };
    }

    private bagMenu(): MenuNodeFactory {
        return () => ({
            title: 'BAG',
            items: this.ext.save.bag.map((gear, index) => item(
                `${pad(gearDisplayName(gear, gear.slot.toUpperCase()), 22)}${gear.slot.substring(0, 3).toUpperCase()}`,
                () => this.bagItem(index), QUALITY_COLOR[gear.quality])),
        });
    }

    private bagItem(index: number): MenuNodeFactory {
        return () => {
            const gear = this.ext.save.bag[index];
            if (!gear) {
                return { title: 'BAG', items: [] };
            }
            const current = this.ext.getSlotGear(gear.slot);
            const delta = gearScore(gear) - (current ? gearScore(current) : 0);
            return {
                title: gearDisplayName(gear, gear.slot.toUpperCase()).substring(0, 18),
                items: [
                    item('INSPECT', () => info(gearDisplayName(gear, gear.slot.toUpperCase()).substring(0, 18),
                        ...this.describeGear(gear.slot, gear, gear.slot),
                        `Compared to equipped: ${delta >= 0 ? '+' : ''}${delta}`,
                        `Sells for ${quoteVendorPrice(gear, 'sell')} gold.`)),
                    item('EQUIP', () => {
                        const r = this.ext.equipFromBag(index, this.game.hero);
                        return r.ok ? { lines: [ r.message ] } : info(undefined, r.message);
                    }),
                    item('SELL', () => {
                        if (!isTown(this.mapName())) {
                            return info(undefined, 'Thou must be in a town to sell.');
                        }
                        return info(undefined, this.ext.sellFromBag(index, this.game.party).message);
                    }),
                ],
            };
        };
    }

    /** Nine-slot talisman collection, slot assignment and full item stat inspection. */
    /** Compare an owned charm against the charm currently occupying a chosen slot. */
    private talismanComparison(candidateId: string, slot: typeof TALISMAN_SLOTS[number]): MenuInfo {
        const candidate = this.ext.save.talismans.inventory.find((entry) => entry.id === candidateId);
        const equippedId = this.ext.save.talismans.equipped[slot];
        const equipped = this.ext.save.talismans.inventory.find((entry) => entry.id === equippedId);
        if (!candidate) return info('TALISMAN COMPARE', 'That charm is no longer in the collection.');
        if (!equipped) return info('TALISMAN COMPARE',
            `${slot} is empty; this charm would add ${candidate.combatPower.toLocaleString()} CP.`,
            `CANDIDATE: ${candidate.name} · ${candidate.rarity} · IL${candidate.itemLevel}`,
            ...describeTalisman(candidate));
        const a = talismanMods(candidate);
        const b = talismanMods(equipped);
        const keys = [ ...new Set([ ...Object.keys(a), ...Object.keys(b) ]) ].sort();
        const deltas = Object.fromEntries(keys.map((key) => [ key, (a[key as keyof typeof a] ?? 0) - (b[key as keyof typeof b] ?? 0) ])) as typeof a;
        const deltaText = keys.filter((key) => (deltas[key as keyof typeof deltas] ?? 0) !== 0).map((key) => {
            const value = deltas[key as keyof typeof deltas] ?? 0;
            const stat = SUBSTATS[key as keyof typeof SUBSTATS];
            return `${value > 0 ? '+' : ''}${Math.round(value * 10) / 10}${stat.unit === '%' ? '%' : ''} ${stat.name}`;
        }).join(', ');
        const cpDelta = candidate.combatPower - equipped.combatPower;
        return info('TALISMAN COMPARISON',
            `CANDIDATE: ${candidate.name} · ${candidate.rarity} · IL${candidate.itemLevel} · ${candidate.combatPower} CP`,
            `EQUIPPED: ${equipped.name} · ${equipped.rarity} · IL${equipped.itemLevel} · ${equipped.combatPower} CP`,
            `COMBAT POWER: ${cpDelta >= 0 ? '+' : ''}${cpDelta} CP`,
            `ITEM LEVEL: ${candidate.itemLevel - equipped.itemLevel >= 0 ? '+' : ''}${candidate.itemLevel - equipped.itemLevel}`,
            `STAT DELTAS: ${deltaText || 'No net stat change.'}`,
            'Positive values favour the candidate; negative values favour the equipped charm.');
    }
    private talismanLoadoutsMenu(): MenuNodeFactory {
        const names = [ 'General', 'Boss Slayer', 'Dungeon Delver', 'PvP Duelist', 'Treasure Hunter' ];
        return () => ({
            title: 'TALISMAN LOADOUTS',
            items: [
                ...names.map((name) => item(`SAVE: ${name.toUpperCase()}`, () =>
                    info('TALISMAN LOADOUT', this.ext.saveTalismanLoadout(name).message))),
                ...(this.ext.save.talismans.presets ?? []).map((preset) => item(preset.name.toUpperCase().substring(0, 28), () => () => ({
                    title: preset.name.toUpperCase(),
                    items: [
                        item('EQUIP THIS LOADOUT', () => info('TALISMAN LOADOUT', this.ext.applyTalismanLoadout(preset.name, this.game.hero).message)),
                        item('INSPECT SLOT ASSIGNMENTS', () => info(preset.name, ...TALISMAN_SLOTS.map((slot) => {
                            const charm = this.ext.save.talismans.inventory.find((entry) => entry.id === preset.equipped[slot]);
                            return `${slot}: ${charm ? talismanDisplay(charm) : 'EMPTY / NO LONGER OWNED'}`;
                        }))),
                        item('DELETE LOADOUT', () => info('TALISMAN LOADOUT', this.ext.deleteTalismanLoadout(preset.name).message)),
                    ],
                }))),
                ...!(this.ext.save.talismans.presets ?? []).length
                    ? [ item('NO SAVED LOADOUTS YET', () => info('LOADOUTS', 'Save a named setup above. Up to eight presets are retained.')) ]
                    : [],
            ],
        });
    }

    private talismansRoot(): MenuNodeFactory {
        return () => ({
            title: `TALISMAN ALTAR · ${this.ext.talismanPower().toLocaleString()} CP`,
            items: [
                ...TALISMAN_SLOTS.map((slot) => {
                    const id = this.ext.save.talismans.equipped[slot];
                    const talisman = this.ext.save.talismans.inventory.find((entry) => entry.id === id);
                    return item(`${slot}: ${talisman ? talisman.name : 'EMPTY'}`.substring(0, 30), () => () => ({
                        title: slot,
                        items: [
                            ...talisman ? [ item('UNEQUIP CHARM', () => info(undefined, this.ext.unequipTalisman(slot, this.game.hero).message)) ] : [],
                            ...this.ext.save.talismans.inventory.map((entry) => item(
                                talismanDisplay(entry).substring(0, 30),
                                () => () => ({
                                    title: entry.name.substring(0, 24),
                                    items: [
                                        item('COMPARE WITH THIS SLOT', () => this.talismanComparison(entry.id, slot)),
                                        item('EQUIP IN THIS SLOT', () => info('TALISMAN EQUIPPED', this.ext.equipTalisman(slot, entry.id, this.game.hero).message)),
                                        item('INSPECT FULL STATS', () => info(entry.name, ...describeTalisman(entry))),
                                    ],
                                }),
                                entry.rarity === 'MYTHIC' ? '#d8a6ff' : entry.rarity === 'LEGENDARY' ? '#e6a23c' : entry.rarity === 'RARE' ? '#66aaff' : '#b8c0cc',
                            )),
                            ...!this.ext.save.talismans.inventory.length ? [ item('NO TALISMANS OWNED', () => info('TALISMAN COLLECTION', 'Find talismans in elite, champion, boss, dungeon, raid, trial and tower reward pools.')) ] : [],
                        ],
                    }));
                }),
                item('SAVED LOADOUTS', () => this.talismanLoadoutsMenu()),
                item('CHARACTER SHEET · TALISMAN BUILD', () => () => ({
                    title: 'TALISMAN CHARACTER SHEET',
                    items: [
                        item(`TOTAL CHARM POWER · ${this.ext.talismanPower().toLocaleString()}`, () => info('TALISMAN POWER', 'Combined combat power from all nine equipped charm slots.')),
                        ...TALISMAN_SLOTS.map((slot) => {
                            const id = this.ext.save.talismans.equipped[slot];
                            const charm = this.ext.save.talismans.inventory.find((entry) => entry.id === id);
                            return item(`${slot}: ${charm ? charm.name : 'EMPTY'}`.substring(0, 30),
                                () => charm ? info(charm.name, ...describeTalisman(charm)) : info(slot, 'No charm equipped.'));
                        }),
                        item(`COLLECTION POWERS · ${this.ext.talismanCollectionProgress()}/9`, () => info('COLLECTION MILESTONES',
                            '3 unique powers: +50 HP, +2 resistance.',
                            '6 unique powers: +2 damage, +1 critical chance.',
                            '9 unique powers: +100 HP, +3 damage, +3 resistance, +1 critical chance.')),
                        item('SET BONUS RULES', () => info('TALISMAN SETS',
                            'Equip 2 matching powers: +20% of that power.',
                            'Equip 4 matching powers: +30% additional power.',
                            'Equip 6 matching powers: +50% additional power.')),
                    ],
                })),
                item(`COLLECTION (${this.ext.save.talismans.inventory.length})`, () => () => ({
                    title: 'TALISMAN COLLECTION',
                    items: this.ext.save.talismans.inventory.map((entry) => item(
                        talismanDisplay(entry).substring(0, 30),
                        () => () => ({
                            title: entry.name,
                            items: [
                                item('COMPARE AGAINST EQUIPPED', () => () => ({
                                    title: 'COMPARE TALISMAN',
                                    items: TALISMAN_SLOTS.map((slot) => item(`${slot}: ${this.ext.save.talismans.equipped[slot] ? this.ext.save.talismans.inventory.find((x) => x.id === this.ext.save.talismans.equipped[slot])?.name ?? 'EMPTY' : 'EMPTY'}`.substring(0, 30),
                                        () => this.talismanComparison(entry.id, slot))),
                                })),
                                item('INSPECT STATS', () => info(entry.name, ...describeTalisman(entry))),
                                item(`TEMPER +${entry.enhancementLevel ?? 0}/20`, () => info('TALISMAN TEMPERING', this.ext.upgradeTalisman(entry.id, this.game.party, this.game.hero).message)),
                                item('ENCHANT · ADD AFFIX', () => info('TALISMAN ENCHANTING', this.ext.enchantTalisman(entry.id, this.game.party, this.game.hero).message)),
                                item('REROLL SECONDARY STAT', () => info('TALISMAN ENCHANTING', this.ext.rerollTalisman(entry.id, this.game.party, this.game.hero).message)),
                                item(`GEM SOCKETS · ${(entry.gemSockets ?? []).filter(Boolean).length}/${socketCapacity('gem', entry.itemLevel)}`, () => () => ({
                                    title: 'TALISMAN GEM SOCKETS',
                                    items: [
                                        ...Object.entries(this.ext.save.gems).filter(([ , count ]) => count > 0).map(([ gemId, count ]) =>
                                            item(`${socketableName(gemId)} ×${count}`, () => info('TALISMAN SOCKET', this.ext.socketTalisman(entry.id, gemId).message))),
                                        ...(entry.gemSockets ?? []).map((gemId, index) => item(
                                            `SOCKET ${index + 1}: ${gemId ? socketableName(gemId) : 'EMPTY'}`,
                                            () => info('TALISMAN SOCKET', gemId ? this.ext.unsocketTalisman(entry.id, index).message : 'This socket is empty.'))),
                                        ...!Object.values(this.ext.save.gems).some((count) => count > 0) ? [ item('NO GEMS IN BAG', () => info('GEM BAG', 'Find gems from monsters, bosses, mining and reward chests.')) ] : [],
                                    ],
                                })),
                            ],
                        }),
                        entry.rarity === 'MYTHIC' ? '#e6a23c' : entry.rarity === 'LEGENDARY' ? '#d58b35' : undefined,
                    )),
                })),
            ],
        });
    }

    private wondrousMenu(): MenuNodeFactory {
        return () => ({
            title: 'ARTIFACT & RELIC',
            items: ([ 'artifact', 'relic' ] as const).map((slot) => {
                const gear = this.ext.save[slot];
                return item(`${slot.toUpperCase()}: ${gear ? gearDisplayName(gear) : 'none'}`.substring(0, 30),
                    () => gear ? info(undefined, this.ext.unequip(slot, this.game.hero).message) :
                        info(undefined, 'Find artifacts and relics from monsters and bosses, then EQUIP them from the BAG.'));
            }),
        });
    }

    private repair(): MenuInfo {
        if (!isTown(this.mapName())) {
            return info(undefined, 'There is no smith here. Repair in a town.');
        }
        return info(undefined, this.ext.repairAll(this.game.party).message);
    }

    // =====================================================================
    // MORE

    moreRoot(): MenuNodeFactory {
        return () => ({
            title: 'MENU',
            items: [
                item('CHARACTER', () => this.characterMenu()),
                item('WORLD', () => () => ({
                    title: 'WORLD',
                    items: [
                        item('ATLAS', () => this.atlasMenu()),
                        item(`WORLD TIER ${this.ext.save.worldTier}`, () => this.worldTierMenu()),
                        item('MOUNTS', () => this.mountsMenu()),
                    ],
                })),
                item('ADVENTURE', () => this.adventureMenu()),
                item('CRAFT', () => () => ({
                    title: 'CRAFT',
                    items: [ ...this.workshopMenus.craftingRoot()().items, item('FISHING & COOKING', () => this.game.angling.root()),
                        item('SUPPLIES', () => this.suppliesMenu()) ],
                })),
                item('SOCIAL', () => this.companionMenu()),
                item('JOURNAL', () => this.journalMenu()),
                item('SEASON', () => this.seasonMenu()),
                item('FACTIONS', () => this.factionMenu()),
                item('TITLE', () => this.titleMenu()),
            ],
        });
    }

    // ---- Character ----

    private characterMenu(): MenuNodeFactory {
        return () => ({
            title: 'CHARACTER',
            items: [
                item('PROFILE', () => {
                    if (this.openCharacterSheet) {
                        this.openCharacterSheet();
                        return 'close';
                    }
                    return this.heroInfo();
                }),
                item(`LEVEL ${this.game.hero.level}/${MAX_LEVEL}`, () => this.levelMenu()),
                item(`POWER ${this.game.workshop.power().total}`, () => this.workshopMenus.powerInfo()),
                item('WEAPON MASTERY', () => this.tradeMenus.masteryRoot()),
                item(`SPELL SCHOOLS ${this.game.spellSchools.book.attuned.length}/3`, () => this.game.spellSchools.root()),
                item('COMBAT & PROGRESS', () => this.game.combatPlus.root()),
                item('STATS & GEAR POWER', () => this.game.gearMastery.root()),
                item('TALENTS & SKILL TREE', () => this.game.heroSystems.talentsRoot()),
                item('PETS', () => this.game.heroSystems.petsRoot()),
                item('WARDROBE & DYES', () => {
                    if (this.openWardrobe) {
                        this.openWardrobe();
                        return 'close';
                    }
                    return this.game.heroSystems.wardrobeRoot();
                }),
                item('APPEARANCE & TRANSMOG', () => this.game.appearance.root()),
                item('GEAR LOADOUTS', () => this.game.heroSystems.loadoutsRoot()),
                item(`COMBAT: ${({ turn: 'ACTION', realtime: 'REAL-TIME', action: 'ACTION' } as const)[this.game.story.combat?.mode ?? 'action'] ?? 'ACTION'}`, () => this.questMenus.rulesMenu()),
                item('D20 ABILITY SCORES', () => this.attributesInfo()),
                item('CLASS & JOBS', () => this.jobsMenu()),
                item('SUBCLASS', () => this.subclassMenu()),
                item(`SKILL CORES ${this.ext.save.equippedCores.length}/${coreSlotsFor(this.game.hero.level)}`, () => this.coresMenu()),
                item('STATS', () => this.bonusInfo()),
                item('CATALOG', () => this.catalogMenu()),
            ],
        });
    }

    private attributesInfo(): MenuInfo {
        const scores = this.ext.attributes();
        return info('ATTRIBUTES',
            ...ATTRIBUTES.map((a) => {
                const mod = attributeModifier(scores[a]);
                return `${a} ${pad(String(scores[a]), 3)}(${mod >= 0 ? '+' : ''}${mod}) ${ATTRIBUTE_INFO[a]}`;
            }),
            'Race gives bonuses; thy class adds +2 to its primary.');
    }

    private subclassMenu(): MenuNodeFactory {
        return () => {
            const cls = getClass(this.ext.save.job);
            if (!cls) {
                return { title: 'SUBCLASS', items: [ item('Advanced jobs have none.', () => undefined) ] };
            }
            const chosen = this.ext.save.subclasses[cls.id];
            return {
                title: `${cls.name} (${cls.type.toUpperCase()}/${cls.subtype.toUpperCase()})`.substring(0, 24),
                items: cls.subclasses.map((s) => item(`${s.name}: ${describeMods(s.mods)}`.substring(0, 30),
                    () => info(undefined, this.ext.chooseSubclass(s.id, this.game.hero).message),
                    s.id === chosen ? 'blue' : undefined)),
            };
        };
    }

    private coresMenu(): MenuNodeFactory {
        return () => {
            const s = this.ext.save;
            const items: MenuItem[] = s.equippedCores.map((id, index) => item(`- ${getCore(id)?.name ?? id}`.substring(0, 30),
                () => info(undefined, this.ext.unequipCore(index, this.game.hero)), 'blue'));
            const counts = new Map<string, number>();
            s.cores.forEach((id) => counts.set(id, (counts.get(id) ?? 0) + 1));
            counts.forEach((count, id) => {
                const core = getCore(id);
                const spare = count - s.equippedCores.filter((c) => c === id).length;
                if (core && spare > 0) {
                    items.push(item(`+ ${core.name} x${spare}`.substring(0, 30), () => {
                        const r = this.ext.equipCore(id, this.game.hero);
                        const detail = core.skill ? 'Grants a battle SKILL.' : describeMods(core.mods ?? {});
                        return info(core.name, detail, r.message);
                    }));
                }
            });
            if (!items.length) {
                items.push(item('Bosses drop skill cores.', () => undefined));
            }
            return { title: `CORES ${s.equippedCores.length}/${coreSlotsFor(this.game.hero.level)}`, items };
        };
    }

    private catalogMenu(): MenuNodeFactory {
        return () => ({
            title: 'CATALOG',
            items: [
                item('RACES (9)', () => info('RACES', ...CORE_RACES.map((r) => `${r.name}: ${Object.entries(r.attributes).map(([ k, v ]) => `${k}+${v}`).join(' ')}. ${r.description}`))),
                item('CLASSES (18)', () => info('CLASSES', ...CLASSES.map((c) => `${c.name} ${c.type}/${c.subtype} ${c.primary}: ${c.subclasses.map((s) => s.name).join(', ')}`))),
                item('WEAPONS (14)', () => info('WEAPON TYPES', ...WEAPON_TYPES.map((w) => `${w.name} (${w.subtype}, ${w.hands}H): ${describeMods(w.mods)}`))),
                item('ARMOR (4)', () => info('ARMOR CLASSES', ...ARMOR_CLASSES.map((a) => `${a.name} (${a.subtypes.join(', ')}): ${describeMods(a.mods)}`))),
                item(`GEAR TIERS (${GEAR_TIERS.length})`, () => info('GEAR TIERS', GEAR_TIERS.map((t, i) => `${i + 1}.${t}`).join('  '))),
                item('RARITY (1-9)', () => info('RARITY', ...QUALITIES.map((q, i) => `${i + 1}. ${q}: ${AFFIX_COUNT[q]} affixes`))),
                item('ITEMS', () => info('ITEMS', ...ITEM_CATEGORIES.map((c) => `${c.name}: ${c.description}`))),
                item(`SKILL CORES (${SKILL_CORES.length})`, () => info('SKILL CORES', ...SKILL_CORES.map((c) => `${c.name} (${c.school} T${c.tier}) ${c.skill ? 'SKILL' : describeMods(c.mods ?? {})}`))),
                item('BUFFS & DEBUFFS', () => info('EFFECTS', ...Object.values(EFFECTS).map((e) => `${e.name} (${e.kind}): ${e.description}`))),
                item('SUBSTATS', () => info('SUBSTATS', ...(Object.keys(SUBSTATS) as (keyof typeof SUBSTATS)[]).map((k) => `${SUBSTATS[k].name}: cap ${SUBSTATS[k].cap}${SUBSTATS[k].unit === '%' ? '%' : ''}`))),
            ],
        });
    }

    // ---- World ----

    private atlasMenu(): MenuNodeFactory {
        const visited = (id: string) => this.ext.save.zonesVisited.includes(id);
        return () => ({
            title: `ATLAS ${this.ext.save.zonesVisited.length}`,
            items: [
                ...CONTINENTS.map((continent) => item(continent.name, () => () => ({
                    title: continent.name,
                    items: COUNTRIES.filter((c) => c.continent === continent.id).map((country) => item(country.name.substring(0, 28), () => () => ({
                        title: country.name.substring(0, 22),
                        items: [
                            item('SETTLEMENTS', () => info(country.name, ...SETTLEMENTS.filter((s) => s.country === country.id)
                                .map((s) => `${visited(s.id) ? '*' : ' '}${s.name} (${s.kind}): ${s.services.join(', ')}`))),
                            item('UNDERGROUND', () => info('UNDERGROUND', ...UNDERGROUND.filter((u) => u.country === country.id)
                                .map((u) => `${u.name} LV${u.minLevel}: ${u.floors.join(' ')}`))),
                            ...ZONES.filter((z) => z.country === country.id).map((zone) => item(
                                `${zone.subZones.some((s) => visited(s.id)) ? '*' : ' '}${zone.name}`.substring(0, 28),
                                () => info(zone.name,
                                    `Biome: ${getBiome(zone.biome)?.name ?? ''}  Level ${zone.minLevel}-${zone.maxLevel}`,
                                    ...zone.subZones.map((s) => `${visited(s.id) ? '*' : ' '}${s.name} (${s.subBiome})`)))),
                        ],
                    }))),
                }))),
                item('BIOMES', () => info('BIOMES', ...BIOMES.map((b) => `${b.name}: ${b.subBiomes.join(', ')}`))),
                item('SUMMARY', () => info('ATLAS',
                    `${CONTINENTS.length} continents, ${COUNTRIES.length} countries`,
                    `${ZONES.length} zones, ${ZONES.length * 3} sub-zones`,
                    `${SETTLEMENTS.length} cities, towns and villages`,
                    `${UNDERGROUND.length} underground zones`,
                    `Explored: ${this.ext.save.zonesVisited.length} places`,
                    'Walk the overworld to cross zones. * marks places visited.')),
            ],
        });
    }

    /** The eight capstone dungeons: status, affixes, boss and reward, and the way in. */
    private capstoneMenu(): MenuNodeFactory {
        return () => {
            const save = this.ext.save;
            return {
                title: 'CAPSTONE DUNGEONS',
                items: CAPSTONES.map((c) => {
                    const cleared = save.capstones.includes(c.id);
                    const lock = capstoneLock(c, this.game.hero.level, save.worldTier);
                    const state = cleared ? '*' : lock ? '-' : '>';
                    return item(`${state}${c.index} ${c.name}`.substring(0, 28), () => () => ({
                        title: c.name,
                        items: [
                            item('ABOUT', () => info(c.name, c.blurb,
                                `Opens world tier ${c.unlocksTier}: ${WORLD_TIER_NAMES[c.unlocksTier - 1]}.`,
                                `Needs level ${c.minLevel} and world tier ${c.requiresTier}+.`,
                                `${c.stages} guarded halls, then ${c.bossName}.`,
                                `Foes x${capstoneScale(c, false)}, boss x${capstoneScale(c, true)}.`,
                                cleared ? 'CLEARED.' : `First clear: ${capstoneChestGold(c)} gold and a Legendary piece.`)),
                            item('AFFIXES', () => info('AFFIXES', ...c.affixes.map((a) => `${CAPSTONE_AFFIXES[a].name}: ${CAPSTONE_AFFIXES[a].blurb}`))),
                            item(cleared ? 'ENTER AGAIN' : 'ENTER', () => {
                                if (save.activeRun) {
                                    return info(undefined, 'Finish or abandon thy current run first.');
                                }
                                const r = this.ext.startRun(c.id, this.game.hero);
                                return r.ok ? this.startRunFight() : info(undefined, r.message);
                            }, lock ? 'statDecrease' : 'blue'),
                        ],
                    }), cleared ? 'statIncrease' : lock ? undefined : 'blue');
                }),
            };
        };
    }

    private worldTierMenu(): MenuNodeFactory {
        return () => ({
            title: `WORLD TIER ${this.ext.save.worldTier}`,
            items: WORLD_TIER_NAMES.map((name, i) => {
                const tier = i + 1;
                const s = worldTierScaling(tier);
                const open = tierUnlocked(this.ext.save.capstones, tier);
                return item(`${tier} ${pad(name, 11)}${open ? `LV${worldTierUnlockLevel(tier)}` : 'CAPSTONE'}`, () => info(`TIER ${tier} ${name}`,
                    `Enemy HP x${s.hpMult.toFixed(2)}, power x${s.strMult.toFixed(2)}`,
                    `XP and gold x${s.rewardMult.toFixed(2)}, rarer loot`,
                    this.ext.setWorldTier(tier, this.game.hero).message), tier === this.ext.save.worldTier ? 'blue' : undefined);
            }),
        });
    }

    // ---- Adventure: dungeons, raids, trials, towers ----

    private adventureMenu(): MenuNodeFactory {
        return () => {
            const run = this.ext.save.activeRun;
            const items: MenuItem[] = [];
            if (run) {
                const enc = this.ext.currentRunEncounter();
                items.push(item(`CONTINUE: ${enc?.label ?? ''}`.substring(0, 30), () => this.startRunFight()));
                items.push(item('ABANDON RUN', () => info(undefined, this.ext.abandonRun())));
            }
            items.push(item('DUNGEON FINDER', () => {
                this.game.openDungeonFinder();
                return 'close';
            }, 'yellow'));
            items.push(item(`CAPSTONE DUNGEONS ${this.ext.save.capstones.length}/${CAPSTONES.length}`, () => this.capstoneMenu()));
            items.push(item(`DIFFICULTY: ${getDifficulty(this.ext.difficulty).name}`, () => this.difficultyMenu()));
            items.push(item('RIFTS', () => this.workshopMenus.riftRoot()));
            items.push(item('WORLD BOSSES', () => this.workshopMenus.bossesRoot()));
            const zone = this.game.zoneActivities();
            if (zone) {
                items.push(item(`ZONE DUNGEON: ${zone.dungeon.name}`.substring(0, 30), () => this.zoneActivityMenu(zone.dungeon)));
                items.push(item(`ZONE RAID: ${zone.raid.name}`.substring(0, 30), () => this.zoneActivityMenu(zone.raid)));
            }
            const region = this.game.currentRegion();
            const here = region ? instancesInZone(region) : [];
            if (here.length) {
                items.push(item(`THIS ZONE'S INSTANCES (${here.length})`, () => this.zoneInstancesMenu(region ?? '')));
            }
            (Object.keys(INSTANCE_COUNTS) as InstanceKind[]).forEach((kind) => {
                items.push(item(`${kind.toUpperCase()}S (${INSTANCE_COUNTS[kind]})`, () => this.instanceList(kind)));
            });
            return { title: 'ADVENTURE', items };
        };
    }

    private zoneActivityMenu(activity: ZoneActivityDef): MenuNodeFactory {
        const sizes: (1 | 4 | 12)[] = activity.kind === 'dungeon' ? [ 1, 4 ] : [ 12 ];
        return () => ({
            title: activity.name.substring(0, 22),
            items: sizes.map((size) => item(size === 1 ? 'ENTER SOLO' : size === 4 ? 'ENTER WITH PARTY OF 4' : 'ENTER WITH RAID OF 12', () => {
                if (size === 1) {
                    try {
                        this.game.startZoneInstance(activity.id, 1);
                    } catch (error) {
                        return info(activity.name, error instanceof Error ? error.message : 'Could not enter.');
                    }
                } else {
                    const started = this.game.groups.startZoneGroup(activity.id, size);
                    if (!started.ok) {
                        return info(activity.name, started.message);
                    }
                }
                if (!activity.encounters.every((encounter) => this.game.getEnemy(encounter.enemy))) {
                    this.game.leaveZoneInstance();
                    return info(activity.name, 'One or more wing encounters could not be loaded.');
                }
                this.game.loadMapAtEntry(zoneActivityMapName(activity.id));
                return 'close';
            })),
        });
    }

    /** Every dungeon, raid and trial whose entrance is in a zone, to walk into. */
    private zoneInstancesMenu(zoneId: string): MenuNodeFactory {
        return () => ({
            title: (getCountry(zoneId)?.name ?? zoneId).toUpperCase().substring(0, 24),
            items: instancesInZone(zoneId).map((inst) => {
                const reach = heroContentLevel(this.game.hero.level) + 20 >= inst.level;
                const locked = isLockedOutOn(this.ext.save.lockouts, inst, this.ext.difficulty);
                const tag = inst.kind === 'dungeon' ? 'D' : inst.kind === 'raid' ? 'R' : 'T';
                return item(`${tag} ${pad(inst.name, 21)}${inst.level}`, () => this.instanceDoor(inst), locked || !reach ? 'blue' : undefined);
            }),
        });
    }

    /** The menu at an instance's door: walk in alone or with a group, or read about it. */
    private instanceDoor(inst: InstanceDef): MenuNodeFactory {
        return () => ({
            title: inst.name.substring(0, 22),
            items: [
                item('WALK IN', () => {
                    if (this.ext.save.activeRun?.instanceId !== inst.id) {
                        const r = this.ext.startRun(inst.id, this.game.hero);
                        if (!r.ok) {
                            return info(undefined, r.message);
                        }
                    }
                    this.game.loadMapAtEntry(instanceMapName(inst.id));
                    return 'close';
                }, 'yellow'),
                item('WALK IN WITH GROUP', () => this.groupMenus.sizeMenu(inst)),
                item(`DIFFICULTY: ${getDifficulty(this.ext.difficulty).name}`, () => this.difficultyMenu(inst)),
                item('QUICK RUN (MENU FIGHTS)', () => {
                    const r = this.ext.startRun(inst.id, this.game.hero);
                    return r.ok ? this.startRunFight() : info(undefined, r.message);
                }),
                item('DETAILS', () => {
                    const boss = instanceBoss(inst);
                    return info(inst.name, `${inst.kind.toUpperCase()} level ${inst.level}, ${getCountry(inst.country)?.name ?? ''}`,
                        inst.stages ? `${inst.stages} guardians, then ${boss.name} (${bossRank(boss.level)})` : `One fight against ${boss.name} (${bossRank(boss.level)})`,
                        `First clear chest: ${instanceClearGold(inst)} gold`,
                        `Cleared ${this.ext.save.instances[inst.id]?.clears ?? 0} times, best ${getDifficulty(bestDifficulty(this.ext.save.instances[inst.id]) || 1).name}`,
                        inst.kind === 'raid' ? 'Raids lock for the week after a clear.' : '');
                }),
            ],
        });
    }

    private instanceList(kind: InstanceKind): MenuNodeFactory {
        return () => ({
            title: `${kind.toUpperCase()}S`,
            items: availableInstances(kind, this.game.hero.level).map((inst) => {
                const rec = this.ext.save.instances[inst.id];
                const locked = isLockedOutOn(this.ext.save.lockouts, inst, this.ext.difficulty);
                return item(`${rec?.clears ? '*' : ' '}${pad(inst.name, 21)}${inst.level}`, () => {
                    const boss = instanceBoss(inst);
                    if (locked) {
                        return info(inst.name, 'Locked until next week.');
                    }
                    return () => ({
                        title: inst.name.substring(0, 22),
                        items: [
                            ...MAPPED_KINDS.includes(inst.kind) ? [ item('WALK IN (THE MAP)', () => this.instanceDoor(inst)().items[0].run()) ] : [],
                            item('ENTER', () => {
                                const r = this.ext.startRun(inst.id, this.game.hero);
                                return r.ok ? this.startRunFight() : info(undefined, r.message);
                            }),
                            item('ENTER WITH GROUP', () => this.groupMenus.sizeMenu(inst)),
                            item(`DIFFICULTY: ${getDifficulty(this.ext.difficulty).name}`, () => this.difficultyMenu(inst)),
                            item('DETAILS', () => info(inst.name,
                                `${kind.toUpperCase()} level ${inst.level}, ${getCountry(inst.country)?.name ?? ''}`,
                                `${inst.stages} fights, then ${boss.name} (${bossRank(boss.level)})`,
                                `First clear chest: ${instanceClearGold(inst)} gold`,
                                `Cleared ${rec?.clears ?? 0} times, best ${rec?.clears ? getDifficulty(bestDifficulty(rec)).name : 'none'}`,
                                kind === 'raid' ? 'Raids lock for the week after a clear.' : '')),
                        ],
                    });
                }, locked ? 'blue' : undefined);
            }),
        });
    }

    /**
     * Difficulty 1-5 for instances. With an instance, shows which are open there; choosing one
     * sets the difficulty for every run that follows.
     */
    private difficultyMenu(inst?: InstanceDef): MenuNodeFactory {
        return () => {
            const record = inst ? this.ext.save.instances[inst.id] : undefined;
            return {
                title: inst ? `${inst.name} DIFFICULTY`.substring(0, 24) : 'INSTANCE DIFFICULTY',
                items: DIFFICULTIES.map((d) => {
                    const lock = inst ? difficultyLock(inst, record, d.level) : undefined;
                    const label = `${d.level === this.ext.difficulty ? '*' : ' '}${d.level} ${pad(d.name, 10)} FOES x${d.scale}`;
                    return item(label, () => {
                        if (lock) {
                            return info(d.name, lock, d.blurb);
                        }
                        return info(d.name, this.ext.setDifficulty(d.level),
                            `Foes x${d.scale}, boss x${Math.round(d.scale * d.bossScale * 100) / 100}. First clear chest x${d.reward} gold.`,
                            d.dropRarity ? 'Every clear drops a piece of gear.' : 'No gear drop on clear.',
                            'Each difficulty opens after a clear on the one below. Raids lock per difficulty.');
                    }, lock ? 'blue' : undefined);
                }),
            };
        };
    }

    private startRunFight(): MenuResult {
        const enc = this.ext.currentRunEncounter();
        if (!enc || !this.game.getEnemy(enc.enemy)) {
            this.ext.abandonRun();
            return info(undefined, 'The way is blocked.');
        }
        this.game.startEncounter(enc.enemy, { bossId: enc.bossId, instance: true, ...enc.scale ? { scale: enc.scale } : {} });
        return 'close';
    }

    // ---- Journal ----

    private journalMenu(): MenuNodeFactory {
        return () => {
            const items: MenuItem[] = [
                item('CAMPAIGN & QUESTS', () => this.questMenus.root()),
                item('HERO', () => this.heroInfo()),
                item('BOSS JOURNAL', () => this.bossJournal()),
                item('ACHIEVEMENTS', () => this.achievementsInfo()),
                item('FACTION REPUTATION', () => this.factionMenu()),
            ];
            if (this.ext.save.discoveries.length) {
                items.push(item('HIDDEN WORLD', () => this.hiddenWorldInfo()));
            }
            if (this.ext.save.eggs.length) {
                items.push(item('SECRET ARCHIVE', () => info('SECRET ARCHIVE',
                    ...eggArchive(this.ext.save.eggs).map((e) => `${e.name}: ${e.hint}`))));
            }
            return { title: 'JOURNAL', items };
        };
    }

    /** Level 1-720: current tier and progress, then every tier. */
    private levelMenu(): MenuNodeFactory {
        return () => {
            const hero = this.game.hero;
            const tier = tierForLevel(hero.level);
            const next = LEVEL_TIERS[tier.tier];
            const overview = (): MenuInfo => info(`LEVEL ${hero.level}`,
                `TIER ${tier.tier}/12 ${tier.name.toUpperCase()}`,
                `LEVELS ${tier.from}-${tier.to}`,
                tier.text,
                `EXP ${hero.exp}`,
                hero.level >= MAX_LEVEL ? 'The highest level in Aelmoor.' : `TO NEXT LEVEL ${xpToNextLevel(hero.level, hero.exp)}`,
                progressBar(levelProgress(hero.level, hero.exp)),
                next ? `NEXT TIER AT LV ${next.from}` : 'Every tier is thine.',
                `GROWTH x${paragonGrowth(hero.level).toFixed(2)}  MASTERY ${masteryPointsForLevel(hero.level)}`);
            return {
                title: `LEVEL ${hero.level}/${MAX_LEVEL}`,
                items: [
                    item('PROGRESS', overview),
                    ...LEVEL_TIERS.map((t) => {
                        const s = statsForLevel(t.to);
                        const name = t.tier === LEVEL_TIERS.length ? 'LEGEND' : t.name.toUpperCase();
                        return item(`${hero.level >= t.from ? '*' : ' '}${t.tier} ${name}`,
                            () => info(`TIER ${t.tier} ${t.name.toUpperCase()}`, `LEVELS ${t.from}-${t.to}`, t.text,
                                `EXP TO REACH ${xpForLevel(t.from)}`,
                                `BASE STATS AT LV ${t.to}:`, `STR ${s.strength} AGI ${s.agility}`, `HP ${s.maxHp} MP ${s.maxMp}`,
                                'Reaching it earns its name as a title.'),
                            tier.tier === t.tier ? 'blue' : hero.level >= t.from ? 'statIncrease' : undefined);
                    }),
                ],
            };
        };
    }

    private heroInfo(): MenuInfo {
        const hero = this.game.hero;
        const s = this.ext.save;
        const lines = [
            `${hero.name}${s.title ? ` ${s.title}` : ''}`,
            `LEVEL ${hero.level}/${MAX_LEVEL} ${tierForLevel(hero.level).name.toUpperCase()}${paragonRank(hero.level) ? ` (PARAGON ${paragonRank(hero.level)})` : ''}`,
            `EXP ${hero.exp}  NEXT ${xpToNextLevel(hero.level, hero.exp)}`,
            progressBar(levelProgress(hero.level, hero.exp)),
            `RACE ${getRace(s.race).name}: ${getRace(s.race).trait}`,
            `JOB ${getJob(s.job).name} LV ${this.ext.jobLevel(s.job)}`,
        ];
        if (s.supportJob) {
            lines.push(`SUPPORT ${getJob(s.supportJob).name} LV ${supportLevel(this.ext.jobLevel(s.job), this.ext.jobLevel(s.supportJob))}`);
        }
        lines.push(`GOLD ${this.game.party.gold}  SIGILS ${s.bossProgress.sigils}`);
        const mastery = this.ext.masteryAvailable(hero);
        if (mastery > 0) {
            lines.push(`${mastery} mastery point(s) to spend in JOBS.`);
        }
        return info('HERO', ...lines);
    }

    private bossJournal(): MenuNodeFactory {
        return () => {
            const progress = this.ext.save.bossProgress;
            const completion = bossCompletion(progress);
            return {
                title: `BOSSES ${completion.cleared}/${completion.total}`,
                items: [
                    item('SUMMARY', () => info('BOSS JOURNAL',
                        `Cleared ${completion.cleared} of ${completion.total} (${completion.percent}%).`,
                        `Sigils: ${progress.sigils}`,
                        `Set pieces found: ${Object.values(progress.named).reduce((a, b) => a + b, 0)}`,
                        'Rare bosses roam the land. Defeat each once for a first-clear reward.')),
                    ...BOSS_CATEGORIES.map((category) => item(category.toUpperCase(), () => {
                        const list = BOSSES.filter((b) => b.category === category);
                        const cleared = list.filter((b) => progress.clears[b.id]);
                        return info(`${category.toUpperCase()} ${cleared.length}/${list.length}`,
                            ...list.map((b) => {
                                const clear = progress.clears[b.id];
                                return clear ? `${bossRank(b.level)} ${b.name} LV${b.level} x${clear.kills}` : `${bossRank(b.level)} ??? LV${b.level}`;
                            }));
                    })),
                ],
            };
        };
    }

    private achievementsInfo(): MenuInfo {
        const unlocked = this.ext.save.achievements;
        return info(`ACHIEVEMENTS ${unlocked.length}/${ACHIEVEMENTS.length}`,
            ...ACHIEVEMENTS.map((a) => `${unlocked.includes(a.id) ? '*' : ' '} ${a.name}: ${a.description}`));
    }

    private hiddenWorldInfo(): MenuInfo {
        const found = this.ext.save.discoveries;
        return info(`HIDDEN WORLD ${found.length}/${WORLD_DISCOVERIES.length}`,
            ...WORLD_DISCOVERIES.filter((d) => found.includes(d.id)).map((d) => `${d.title} (${d.map})`),
            'Undiscovered places glimmer when thou art near. SEARCH there.');
    }

    // ---- Jobs ----

    private jobsMenu(): MenuNodeFactory {
        return () => {
            const hero = this.game.hero;
            const items: MenuItem[] = [
                item('ABOUT MY JOB', () => {
                    const job = getJob(this.ext.save.job);
                    const level = this.ext.jobLevel(job.id);
                    return info(job.name,
                        `Role: ${job.role.toUpperCase()}  Level ${level}`,
                        `Passive: ${describeMods(job.mods) || 'none'}`,
                        ...job.abilities.map((a) => `${a.level <= level ? '*' : ' '} ${a.name} (LV ${a.level})`),
                        'Abilities are used once per battle with SKILL.');
                }),
                item('CHANGE JOB', () => this.changeJobMenu()),
                item('SUPPORT JOB', () => this.supportJobMenu()),
            ];
            if (hero.level <= 5) {
                items.push(item('CHOOSE RACE', () => this.raceMenu()));
            }
            if (this.ext.masteryAvailable(hero) > 0) {
                items.push(item(`MASTERY (${this.ext.masteryAvailable(hero)})`, () => this.masteryMenu()));
            }
            items.push(item('ABILITIES', () => info('ABILITIES', ...availableAbilities(getJob(this.ext.save.job), this.ext.jobLevel(this.ext.save.job),
                this.ext.save.supportJob ? getJob(this.ext.save.supportJob) : undefined,
                this.ext.save.supportJob ? supportLevel(this.ext.jobLevel(this.ext.save.job), this.ext.jobLevel(this.ext.save.supportJob)) : 0)
                .map((a) => `${a.ability.name}${a.support ? ' (SUP)' : ''}`))));
            return { title: 'JOBS', items };
        };
    }

    private changeJobMenu(): MenuNodeFactory {
        return () => ({
            title: 'CHANGE JOB',
            items: JOBS.map((job) => item(`${pad(job.name, 13)}${job.role.substring(0, 1).toUpperCase()} LV${this.ext.jobLevel(job.id)}`, () => {
                const r = this.ext.changeJob(job.id, this.mapName());
                this.refresh();
                return info(undefined, r.message, ...r.ok ? this.ext.achievementLines(this.game.hero) : []);
            }, job.id === this.ext.save.job ? 'blue' : undefined)),
        });
    }

    private supportJobMenu(): MenuNodeFactory {
        return () => {
            if (this.ext.jobLevel(this.ext.save.job) < SUPPORT_UNLOCK_LEVEL) {
                return { title: 'SUPPORT JOB', items: [ item(`Unlocks at job level ${SUPPORT_UNLOCK_LEVEL}.`, () => undefined) ] };
            }
            return {
                title: 'SUPPORT JOB',
                items: [
                    item('NONE', () => info(undefined, this.ext.setSupportJob(undefined, this.game.hero).message)),
                    ...JOBS.filter((j) => j.id !== this.ext.save.job).map((job) => item(`${pad(job.name, 13)}LV${this.ext.jobLevel(job.id)}`,
                        () => info(undefined, this.ext.setSupportJob(job.id, this.game.hero).message),
                        job.id === this.ext.save.supportJob ? 'blue' : undefined)),
                ],
            };
        };
    }

    private raceMenu(): MenuNodeFactory {
        return () => ({
            title: 'RACE',
            items: RACES.map((race) => item(race.name, () => info(race.name, race.bonus, race.trait,
                this.ext.setRace(race.id, this.game.hero).message), race.id === this.ext.save.race ? 'blue' : undefined)),
        });
    }

    private masteryMenu(): MenuNodeFactory {
        const stats: [MasteryStat, string][] = [ [ 'strength', 'STRENGTH +2' ], [ 'agility', 'AGILITY +2' ], [ 'maxHp', 'MAX HP +6' ], [ 'maxMp', 'MAX MP +4' ] ];
        return () => ({
            title: `MASTERY ${this.ext.masteryAvailable(this.game.hero)}`,
            items: stats.map(([ stat, label ]) => item(label, () =>
                info(undefined, this.ext.spendMastery(this.game.hero, stat) ? `${label.split(' ')[0]} increased.` : 'No mastery points left.'))),
        });
    }

    // ---- Professions ----

    perkMenu(profId: string): MenuNodeFactory {
        return () => {
            const prof = PROFESSIONS.find((p) => p.id === profId)!;
            const state = this.ext.profession(profId);
            return {
                title: `PERKS ${perkPointsForSkill(state.skill) - pointsSpent(state.perks)} LEFT`,
                items: [
                    ...perkTree(prof.kind).map((perk) => item(`${state.perks.includes(perk.id) ? '*' : ' '}${perk.name} T${perk.tier}`, () => {
                        const check = canBuyPerk(state, prof.kind, perk.id);
                        if (!check.ok) {
                            return info(undefined, check.reason ?? '');
                        }
                        buyPerk(state, prof.kind, perk.id);
                        return info(undefined, `Learned ${perk.name}.`);
                    })),
                    item('RESET PERKS', () => {
                        const cost = pointsSpent(state.perks) * 100;
                        if (this.game.party.gold < cost) {
                            return info(undefined, `A reset costs ${cost} gold.`);
                        }
                        this.game.party.gold -= resetPerks(state);
                        return info(undefined, 'Thy perks are reset.');
                    }),
                ],
            };
        };
    }

    // ---- Supplies ----

    private suppliesMenu(): MenuNodeFactory {
        return () => {
            const s = this.ext.save.supplies;
            const owned = (Object.keys(SUPPLIES) as SupplyId[]).filter((id) => (s[id] ?? 0) > 0);
            return {
                title: 'SUPPLIES',
                items: owned.length ? owned.map((id) => item(`${pad(SUPPLIES[id].name, 14)}x${s[id]}`, () => {
                    const healMult = 1 + (this.ext.derivedMods(this.game.hero).heal ?? 0) / 100;
                    return info(undefined, this.ext.useSupply(id, this.game.hero, healMult).message);
                })) : [ item('Craft supplies with PROFESSIONS.', () => undefined) ],
            };
        };
    }

    // ---- Companions ----

    private companionMenu(): MenuNodeFactory {
        return () => {
            const s = this.ext.save;
            const active = s.activeCompanion ? getCompanion(s.activeCompanion) : undefined;
            const state = this.ext.activeCompanionState();
            const items: MenuItem[] = [];
            if (active && state) {
                const tier = bondTier(state.affinity);
                items.push(item('STATUS', () => info(active.name,
                    `${getJob(active.job).name}, ${getRace(active.race).name} of ${active.home}`,
                    active.bio,
                    `Affinity ${state.affinity}/100: ${tier.name}`,
                    `Bond bonus: ${describeMods(tier.mods) || 'none'}`,
                    `Stance: ${state.stance}`,
                    `Likes: ${active.likedGift}`)));
                items.push(item(`STANCE: ${state.stance}`, () => () => ({
                    title: 'STANCE',
                    items: STANCES.map((st) => item(st, () => {
                        this.ext.setStance(st);
                        const preview = companionAssist(st, getJob(active.job).role, 1);
                        return info(undefined, `${active.name} will fight ${st.toLowerCase()} (${preview.type}).`);
                    }, st === state.stance ? 'blue' : undefined)),
                })));
                items.push(item('TALK', () => info(undefined, talkToCompanion(state) ?
                    `${active.name}: "${active.bio}" (Affinity +1)` : `${active.name} smiles. Ye have talked today.`)));
                items.push(item('GIVE GIFT', () => () => ({
                    title: 'GIFT',
                    items: (Object.keys(SUPPLIES) as SupplyId[]).filter((id) => (s.supplies[id] ?? 0) > 0)
                        .map((id) => item(`${SUPPLIES[id].name} x${s.supplies[id]}`, () => info(undefined, this.ext.giveGift(id).message))),
                })));
                items.push(item('PART WAYS', () => info(undefined, this.ext.dismissCompanion(this.game.hero))));
            }
            items.push(item('COMPANION BOARD', () => {
                if (!isTown(this.mapName())) {
                    return info(undefined, 'The companion board is at the inns in town.');
                }
                return this.companionBoard();
            }));
            items.push(item('SOCIAL TOOLS', () => this.game.socialTools.root()));
            return { title: active ? active.name : 'COMPANION', items };
        };
    }

    private companionBoard(): MenuNodeFactory {
        return () => ({
            title: 'COMPANION BOARD',
            items: COMPANIONS.map((c) => {
                const known = !!this.ext.save.companions[c.id];
                return item(`${pad(c.name, 9)}${pad(getJob(c.job).name, 13)}${known ? 'OWN' : `${c.fee}G`}`, () => {
                    const r = this.ext.recruitCompanion(c.id, this.game.hero, this.game.party);
                    return info(undefined, r.message, ...r.ok ? this.ext.achievementLines(this.game.hero) : []);
                }, this.game.hero.level >= c.levelReq ? undefined : 'blue');
            }),
        });
    }

    // ---- Mounts ----

    private mountsMenu(): MenuNodeFactory {
        return () => {
            const s = this.ext.save;
            const active = s.activeMount ? getMount(s.activeMount) : undefined;
            return {
                title: 'MOUNTS',
                items: [
                    item(s.riding ? 'DISMOUNT' : `RIDE${active ? ` ${active.name}` : ''}`.substring(0, 28), () => {
                        const r = this.ext.toggleRide(this.mapName());
                        if (r.ok) {
                            playSfx(this.game, 'mount');
                            this.game.director.music(this.game.musicForHere()); // the riding theme
                        }
                        return info(undefined, r.message, ...r.ok ? this.ext.achievementLines(this.game.hero) : []);
                    }),
                    item(`COLLECTION ${s.mounts.length}/${MOUNTS.length}`, () => () => ({
                        title: 'COLLECTION',
                        items: s.mounts.map((id) => getMount(id)).filter((m) => !!m).map((m) => item(`${m.name} (${m.tier})`, () => {
                            s.activeMount = m.id;
                            return info(undefined, `Thou wilt ride the ${m.name}.`);
                        }, m.id === s.activeMount ? 'blue' : undefined)),
                    })),
                    item('STABLE', () => {
                        if (!isTown(this.mapName())) {
                            return info(undefined, 'The stablemaster is in town.');
                        }
                        const stock = stableStock(this.game.hero.level, s.achievements.length);
                        if (!stock.length) {
                            return info(undefined, 'The stablemaster teaches riding to heroes of level 15.');
                        }
                        return () => ({
                            title: 'STABLE',
                            items: stock.map((m) => item(`${pad(m.name, 22)}${s.mounts.includes(m.id) ? 'OWN' : `${mountPrice(m)}G`}`,
                                () => info(undefined, this.ext.buyMount(m, this.game.party).message))),
                        });
                    }),
                ],
            };
        };
    }

    // ---- Season ----

    private factionMenu(): MenuNodeFactory {
        return () => ({
            title: 'FACTION REPUTATION',
            items: FACTIONS.map((faction) => {
                const reputation = this.ext.factionReputation(faction.id);
                const standing = factionStanding(reputation);
                const discount = factionVendorDiscount(reputation);
                return item(`${faction.name.toUpperCase()} - ${standing}`.substring(0, 30), () => info(faction.name,
                    faction.description,
                    `Territory: ${faction.territory}`,
                    `Reputation: ${reputation.toLocaleString()} / 42,000`,
                    `Standing: ${standing}`,
                    discount ? `Faction vendor discount: ${discount}%` : 'Faction vendor discount: none',
                    'Earn reputation by completing campaign quests in this faction’s region.'));
            }),
        });
    }

    private seasonMenu(): MenuNodeFactory {
        return () => {
            const now = new Date();
            this.ext.save.season = refreshSeason(this.ext.save.season, now);
            const st = this.ext.save.season;
            const season = seasonFor(now);
            return {
                title: season.name,
                items: [
                    item('OVERVIEW', () => info(season.name,
                        season.theme,
                        `Rank: ${seasonRank(st)}  Renown: ${st.renown}`,
                        `${season.currency}: ${st.currency}`,
                        `Season pass tier ${passTier(st)}/${PASS_TIERS}`,
                        `This month: ${monthlyEvent(now)}`,
                        `Challenge affix: ${season.affix}`)),
                    item('SEASON REALM', () => {
                        const blessing = blessingFor(now);
                        const seasonal = this.game.realms.seasonal(now);
                        const rank = this.game.realms.blessingRank();
                        const next = BLESSING_CHAPTERS.find((n) => n > st.claimedChapters.length);
                        return info(`${seasonLabel(now)}: ${season.name}`,
                            `${seasonDaysLeft(now)} days left in this season.`,
                            seasonal ? `${blessing.name} rank ${rank}/3: ${describeMods(blessingMods(blessing, rank)) || 'none yet'}` :
                                `Thou art on an eternal realm. Make a hero on ${REALMS.find((r) => r.type === 'SEASONAL')?.name ?? 'the seasonal realm'} to play the season.`,
                            seasonal && next ? `Claim journey chapter ${next} for the next rank.` : blessing.blurb,
                            'Seasonal heroes start fresh with a stash of their own, +25% XP and gold.',
                            `When the season ends they move to ${REALMS[0].name} with all they carry; their stash joins the eternal stash.`);
                    }),
                    item('JOURNEY', () => () => ({
                        title: 'JOURNEY',
                        items: JOURNEY.map((ch) => item(`${st.claimedChapters.includes(ch.chapter) ? '*' : chapterComplete(st, ch) ? '!' : ' '}${ch.chapter} ${ch.text}`.substring(0, 30), () => {
                            const claimable = !st.claimedChapters.includes(ch.chapter) && chapterComplete(st, ch) &&
                                (ch.chapter === 1 || st.claimedChapters.includes(ch.chapter - 1));
                            if (claimable) {
                                return this.realmClaim(`CHAPTER ${ch.chapter}`, 'chapter', String(ch.chapter), () => {
                                    const reward = claimChapter(st, ch.chapter);
                                    if (!reward) {
                                        return [ 'That chapter is already claimed.' ];
                                    }
                                    this.ext.addGold(this.game.party, reward.gold);
                                    return [ `Chapter ${ch.chapter} complete! +${reward.gold} gold, +${reward.currency} ${season.currency}, +${reward.renown} renown.` ];
                                }, () => {
                                    st.claimedChapters.push(ch.chapter);
                                });
                            }
                            return info(`CHAPTER ${ch.chapter}`, ch.text, `Progress ${Math.min(ch.target, st.progress[ch.objective] ?? 0)}/${ch.target}`,
                                st.claimedChapters.includes(ch.chapter) ? 'Claimed.' : 'Claim chapters in order.');
                        })),
                    })),
                    item('WEEKLY QUESTS', () => () => ({
                        title: 'WEEKLY',
                        items: weeklyQuests(now).map((q) => item(`${st.weekClaimed.includes(q.id) ? '*' : ' '}${q.text} ${Math.min(q.target, weeklyProgress(st, q))}/${q.target}`.substring(0, 30), () => {
                            if (st.weekClaimed.includes(q.id)) {
                                return info(undefined, 'Already claimed this week.');
                            }
                            if (weeklyProgress(st, q) < q.target) {
                                return info(undefined, 'Not finished yet.');
                            }
                            return this.realmClaim('WEEKLY QUEST', 'weekly', q.id, () => {
                                claimWeekly(st, q);
                                this.ext.addGold(this.game.party, 300);
                                return [ 'Weekly quest complete! +300 gold, +5 currency, +15 renown.' ];
                            }, () => {
                                st.weekClaimed.push(q.id);
                            });
                        })),
                    })),
                    item('EVENT CACHE', () => {
                        const key = eventKey(now);
                        if (st.eventClaims.includes(key) || !(st.eventBossKills[key] ?? 0)) {
                            return info(undefined, 'Defeat a world boss this month to open the event cache (once a month).');
                        }
                        return this.realmClaim('EVENT CACHE', 'event', key, () => {
                            claimEventCache(st, now);
                            this.ext.addGold(this.game.party, 1000);
                            return [ `${monthlyEvent(now)} cache opened! +1000 gold, +15 ${season.currency}.` ];
                        }, () => {
                            st.eventClaims.push(key);
                        });
                    }),
                    item('SEASON PASS', () => {
                        const tier = passTier(st);
                        const open = Array.from({ length: tier }, (u, i) => i + 1).filter((t) => !st.claimedPassTiers.includes(t));
                        if (!open.length) {
                            return info('SEASON PASS', `Tier ${tier}/${PASS_TIERS}. Fight and craft to earn pass XP.`);
                        }
                        const grant = (t: number): string => {
                            st.claimedPassTiers.push(t);
                            const reward = passTierReward(t);
                            this.ext.addGold(this.game.party, reward.gold);
                            st.currency += reward.currency;
                            return `Tier ${t}: +${reward.gold} gold, +${reward.currency} ${season.currency}`;
                        };
                        const realm = this.game.ui.realm;
                        if (!realm.signedIn) {
                            return info('SEASON PASS', ...open.map(grant));
                        }
                        const report = seasonReport(st, now);
                        void Promise.all(open.map(async(t) => ({ t, r: await realm.claimSeason('pass', String(t), report) }))).then((results) => {
                            const lines = results.map(({ t, r }) => {
                                if (r.ok && r.value.duplicate) {
                                    st.claimedPassTiers.push(t);
                                    return `Tier ${t}: already claimed on this realm account.`;
                                }
                                if (!r.ok && realmRefused(r)) {
                                    return `Tier ${t}: the realm says ${r.error}`.substring(0, 120);
                                }
                                return grant(t);
                            });
                            openPanel({ title: 'SEASON PASS', lines });
                        });
                        return info(undefined, 'Checking thy claims with the realm...');
                    }),
                    item('REALM RANKINGS', () => this.rankingsMenu()),
                ],
            };
        };
    }

    /**
     * Claims a seasonal reward. Signed in to a realm, the server records the claim first, so the
     * same reward cannot be taken again from another device; offline the claim is local only.
     */
    private realmClaim(title: string, kind: SeasonClaimKind, id: string, grant: () => string[], markOnly: () => void): MenuResult {
        const realm = this.game.ui.realm;
        if (!realm.signedIn) {
            return info(undefined, ...grant());
        }
        void realm.claimSeason(kind, id, seasonReport(this.ext.save.season)).then((r) => {
            if (r.ok && r.value.duplicate) {
                markOnly();
                openPanel({ title, lines: [ 'Already claimed on this realm account (perhaps on another device).' ] });
                return;
            }
            // the realm answered and said no (for instance, it has not seen enough progress yet):
            // nothing is granted, so the reward can be claimed once the realm agrees
            if (!r.ok && realmRefused(r)) {
                openPanel({ title, lines: [ 'The realm did not accept this claim:', r.error ] });
                return;
            }
            const lines = grant();
            openPanel({ title, lines: r.ok ? lines : [ ...lines, '(The realm could not be reached; claimed on this device only.)' ] });
        });
        return info(undefined, 'Checking thy claim with the realm...');
    }

    private rankingsMenu(): MenuNodeFactory {
        return () => {
            const realm = this.game.ui.realm;
            if (!realm.signedIn) {
                return {
                    title: 'REALM RANKINGS',
                    items: [ item('Sign in to a realm first', () => info('REALM RANKINGS', 'Rankings live on a realm server.',
                        'Sign in under INTERFACE & STORY > REALM SERVER.')) ],
                };
            }
            const st = this.ext.save.season;
            return {
                title: 'REALM RANKINGS',
                items: [
                    item('SEND MY SCORES', () => {
                        void realm.sendSeasonScores(seasonReport(st)).then((r) => {
                            if (!r.ok) {
                                openPanel({ title: 'REALM RANKINGS', lines: [ r.error ] });
                                return;
                            }
                            const local = seasonScores(st);
                            openPanel({ title: 'REALM RANKINGS', lines: [
                                'The realm counted thy season:',
                                ...RANKING_CATEGORIES.map((cat) => `${RANKING_LABEL[cat].padEnd(16)} ${r.value.scores[cat] ?? 0}${(r.value.scores[cat] ?? 0) < local[cat] ? ` (here ${local[cat]})` : ''}`),
                                ...r.value.clamped.length ? [ 'Some counters rose faster than the realm allows.' ] : [],
                                'Only claims made while signed in count on the realm.',
                            ] });
                        });
                        return info(undefined, 'Sending...');
                    }),
                    ...RANKING_CATEGORIES.map((cat) => item(RANKING_LABEL[cat], () => this.showRanking(cat))),
                    item('HIDE ME FROM RANKINGS', () => {
                        void realm.setSeasonHidden(true).then((r) => {
                            openPanel({ title: 'REALM RANKINGS', lines: [ r.ok ? 'Thou art hidden from the season rankings.' : r.error ] });
                        });
                        return info(undefined, 'Updating...');
                    }),
                    item('SHOW ME IN RANKINGS', () => {
                        void realm.setSeasonHidden(false).then((r) => {
                            openPanel({ title: 'REALM RANKINGS', lines: [ r.ok ? 'Thou art shown in the season rankings.' : r.error ] });
                        });
                        return info(undefined, 'Updating...');
                    }),
                ],
            };
        };
    }

    private showRanking(cat: RankingCategory): MenuResult {
        void this.game.ui.realm.seasonRankings(cat).then((r) => {
            if (!r.ok) {
                openPanel({ title: RANKING_LABEL[cat], lines: [ r.error ] });
                return;
            }
            const v = r.value;
            openPanel({ title: `${RANKING_LABEL[cat]} - ${v.season}`, lines: [
                ...v.top.length ? v.top.slice(0, 10).map((row) => `${String(row.rank).padStart(2)}. ${row.name.padEnd(12)} ${row.score}`) : [ 'No scores yet this season.' ],
                v.you ? `Thou art #${v.you.rank} with ${v.you.score}.` : v.hidden ? 'Thou art hidden from this board.' : 'Send thy scores to appear here.',
            ] });
        });
        return info(undefined, 'Fetching the board...');
    }

    // ---- Title ----

    private titleMenu(): MenuNodeFactory {
        return () => {
            const titles = this.ext.titles();
            return {
                title: 'TITLE',
                items: [
                    item('NONE', () => {
                        delete this.ext.save.title;
                        return info(undefined, 'Title cleared.');
                    }),
                    ...titles.map((t) => item(t, () => {
                        this.ext.save.title = t;
                        return info(undefined, `Thou art now known as ${this.game.hero.name} ${t}.`);
                    }, t === this.ext.save.title ? 'blue' : undefined)),
                ],
            };
        };
    }

    /** Adds herbs to the classic inventory; returns how many fit. */
    addHerbs(count: number): number {
        let added = 0;
        for (let i = 0; i < count; i++) {
            if (this.game.party.addInventoryItem(HERB)) {
                added++;
            }
        }
        return added;
    }
}
