/**
 * Registry of every generated map: region towns, region dungeon floors, the Gatehall, the
 * 90 instance floors and the 100 Tower floors. A map is built the first time the hero goes
 * there (see DwGame.ensureMap) and then cached like any loaded Tiled map.
 *
 * Each generated map also brings its NPC conversations, and which NPCs are present depends
 * on story progress (a defeated tyrant is gone).
 */
import { TiledMapData } from 'gtp';
import { getDifficulty } from '../systems/difficulty';
import type { DwGame } from '../DwGame';
import { Conversation } from '../Conversation';
import { NpcText } from '../engine/systems/scripting/MapLogic';
import { NpcTextGenerator } from '../engine/systems/scripting/AbstractMapLogic';
import { REGIONS, SITES, SiteDef, ZONES, getBiome, getRegion, kingdomForRegion, landmarkForMap, siteForMap } from '../systems/world';
import { hashString, seededRng } from '../systems/rng';
import { INSTANCES, InstanceDef, instanceBoss } from '../systems/instances';
import { CAPSTONES } from '../systems/capstones';
import { getZoneActivityForMapName, zoneActivityMapName } from '../systems/zoneInstances';
import { serviceTalk, servicesFor } from '../WorldServices';
import { MAPPED_KINDS, instanceLayout, instanceMapName, instanceTheme, parseInstanceMap } from './instanceMaps';
import { dungeonTrack, townTrack } from './soundtrack';
import { RIFT_FLOORS, RIFT_THEMES, parseRiftMap, riftLabel, riftMapName, riftParagon } from './rifts';
import {
    DUNGEON_THEMES, FloorPlan, MapBuilder, NpcSpec, Point, TOWN_THEMES, TILE, buildArena, buildTown, carveFloor, freeNeighbour, freeSpotInRooms,
    placeSolidSafely, townThemeForBiome, BuildingSpec, Theme,
} from './procgen';
import { DUNGEONS, DungeonDef, TOWNS, TownDef, dungeonForMap, getTown } from './regions';
import { InstanceLayout, planInstanceLayout } from './instanceLayouts';
import { MechanicOptions, placeDungeonMechanics } from './dungeonMechanics';
import { ensureMapMechanicState, interactWithDungeonMechanic } from './worldMechanicSystem';
import {
    bossBaseForLevel, GATES, GateDef, TOWER_FLOORS, gateMapName, gateUnlockLevel, isTowerBossFloor, paragonScale, parseGateMap, parseTowerMap,
    towerBoss, towerFlag, towerLevel, towerMapName, towerTheme,
} from './gates';
import { EquipmentTables, rollLoot, shopStock } from './gearSystem';
import {
    SKY_ANCHOR, SKY_FLOORS, SKY_NAME, SKY_SPOTS, highestSkyFloor, isTierLord, parseSkyMap, planSkyFloor, skyCleared, skyFlag, skyGuardianName,
    skyLevel, skyMapName, tierForFloor,
} from './skyreach';
import { WorldTower, parseWorldTowerMap, towerMapNameFor, worldTowerFlag, worldTowerFloorLevel, worldTowers } from './worldTowers';
import { StoryState, getPage, hasFlag, nextObjective, roman, setFlag } from './story';

export interface GeneratedMap {
    name: string;
    data: TiledMapData;
    /** Where the hero appears when arriving from the overworld or a gate. */
    entry: Point;
    talks: Record<string, NpcTextGenerator>;
    /** NPCs that only appear while the condition holds. */
    npcConditions: Record<string, (game: DwGame) => boolean>;
}

/** Extra NPCs added to hand-made maps (keepers, tyrants). */
export interface ExtraNpc {
    spec: Omit<NpcSpec, 'row' | 'col'>;
    /** 'far': farthest walkable tile from the map's first warp; 'near': close to the given point. */
    place: { kind: 'far' } | { kind: 'near'; row: number; col: number };
    talk: NpcTextGenerator;
    visible?: (game: DwGame) => boolean;
}

// ---------------------------------------------------------------------------------- helpers

/** Solid margin added around every generated map so the camera never shows past its edge. */
export const MAP_PAD = 9;

interface RawLayer {
    name: string;
    width?: number;
    height?: number;
    data?: number[];
    objects?: { x: number; y: number; type: string; properties?: { name: string; value: unknown }[] }[];
}

/**
 * Surrounds a generated map with MAP_PAD tiles of its own border, shifting objects. Warps
 * that lead into other generated maps are shifted too (they are all padded the same way).
 */
const padMap = (gen: GeneratedMap): GeneratedMap => {
    const data = gen.data as unknown as { width: number; height: number; layers: RawLayer[] };
    const w = data.width;
    const h = data.height;
    const nw = w + MAP_PAD * 2;
    const nh = h + MAP_PAD * 2;
    for (const layer of data.layers) {
        if (layer.data) {
            const fill = layer.name === 'collisionLayer' ? 361 : layer.data[0];
            const out = new Array<number>(nw * nh).fill(fill);
            for (let r = 0; r < h; r++) {
                for (let c = 0; c < w; c++) {
                    out[(r + MAP_PAD) * nw + c + MAP_PAD] = layer.data[r * w + c];
                }
            }
            layer.data = out;
            layer.width = nw;
            layer.height = nh;
        }
        for (const o of layer.objects ?? []) {
            o.x += MAP_PAD * 16;
            o.y += MAP_PAD * 16;
            if (o.type === 'warp') {
                const props = o.properties ?? [];
                const targetValue = props.find((p) => p.name === 'map')?.value;
                const target = typeof targetValue === 'string' ? targetValue : '';
                if (isGeneratedMap(target)) {
                    for (const p of props) {
                        if (p.name === 'row' || p.name === 'col') {
                            p.value = String(parseInt(String(p.value), 10) + MAP_PAD);
                        }
                    }
                }
            }
        }
    }
    data.width = nw;
    data.height = nh;
    return { ...gen, entry: { row: gen.entry.row + MAP_PAD, col: gen.entry.col + MAP_PAD } };
};

const say = (...lines: string[]): NpcText => lines.length === 1 ? lines[0] : lines;

/** Overworld spot to return to when leaving a map that a landmark leads to. */
export const exitPointFor = (game: DwGame, mapName: string): { map: string; row: number; col: number } => {
    const lm = landmarkForMap(mapName);
    if (!lm) {
        return { map: 'overworld', row: 51, col: 50 };
    }
    const ow = game.maps['overworld.json'];
    const coll = ow?.getLayerIfExists('collisionLayer');
    const warps = ow?.getLayerIfExists('warpLayer');
    // Do not return the hero onto another entrance's warp tile (which would chain-warp).
    for (let radius = 1; radius <= 8; radius++) {
        for (let dr = -radius; dr <= radius; dr++) {
            for (let dc = -radius; dc <= radius; dc++) {
                if (Math.max(Math.abs(dr), Math.abs(dc)) !== radius) continue;
                const row = lm.row + dr;
                const col = lm.col + dc;
                if (coll?.getData(row, col) !== 0) continue;
                if (warps?.getObjectIntersecting(col * 16, row * 16, 16, 16)) continue;
                return { map: 'overworld', row, col };
            }
        }
    }
    return { map: 'overworld', row: lm.row, col: lm.col };
};

const territoryPool = (game: DwGame, region: string, band: 0 | 1 | 2): string[] => {
    const idx = Math.max(0, REGIONS.findIndex((r) => r.id === region));
    const terr: string[][] = game.assets.get('enemyTerritories');
    if (band === 2) {
        return [ ...terr[idx * 2] ?? [], ...terr[idx * 2 + 1] ?? [] ];
    }
    return terr[idx * 2 + band] ?? terr[0];
};

/** Enemy pool for an arbitrary content level (instances, tower). */
export const poolForLevel = (game: DwGame, level: number): string[] => {
    const capped = Math.min(30, level);
    const region = REGIONS.find((r) => capped >= r.levels[0] && capped <= r.levels[1]) ?? REGIONS[REGIONS.length - 1];
    return territoryPool(game, region.id, capped >= (region.levels[0] + region.levels[1]) / 2 ? 1 : 0);
};

const goldFor = (level: number, rng: () => number): number => Math.round((10 + level * level * 3) * (0.7 + rng() * 0.6));

const itemFor = (level: number, rng: () => number): string => {
    const early = [ 'Herb', 'Herb', 'Torch', 'Ward Oil', 'Homeward Feather' ];
    const mid = [ 'Greater Herb', 'Ward Oil', 'Homeward Feather', 'Lantern Oil', 'Magic Key' ];
    const late = [ 'Elixir', 'Greater Herb', 'Lantern Oil', 'Homeward Feather' ];
    const pool = level < 8 ? early : level < 18 ? mid : late;
    return pool[Math.floor(rng() * pool.length)];
};

/** The Lantern Keeper found in every town: records the adventure and points the way. */
export const lanternKeeperTalk = (game: DwGame): NpcText => [
    {
        text: `The lantern burns for thee, \\w{hero.name}. ${nextObjective(game.story)}`,
    },
    {
        text: 'Shall I record thy deeds in the Lantern Ledger?',
        choices: [ { text: 'Yes', next: 'save' }, { text: 'No', next: 'nosave' } ],
    },
    {
        id: 'save',
        text: 'Thy deeds are written. Thou mayest rest from thy quest and return to it later.',
        action: () => {
            game.setHomeward({ map: game.getMap().name, row: game.hero.mapRow, col: game.hero.mapCol });
            game.saveAdventureLog();
        },
        next: Conversation.DONE,
    },
    { id: 'nosave', text: 'Then go with the light.', next: Conversation.DONE },
];

/**
 * Attaches one-time control-room interactions to the seeded environmental set-pieces.
 * Players can safely disarm a device or overload it and fight its bound sentinel.
 */
const wireDungeonMechanics = (
    game: DwGame,
    seed: string,
    theme: Theme,
    rooms: readonly { r0: number; c0: number; r1: number; c1: number; role?: string }[],
    builder: MapBuilder,
    options: MechanicOptions,
    talks: Record<string, NpcTextGenerator>,
    npcConditions: Record<string, (g: DwGame) => boolean>,
    visibleWhen: (g: DwGame) => boolean = () => true,
): void => {
    const plan = placeDungeonMechanics(seed, theme, rooms, builder, options);
    // Seed is unique per generated floor/run and remains stable when the map is rebuilt.
    game.story.worldMechanics = ensureMapMechanicState(game.story.worldMechanics ?? {}, seed, plan.mechanics);
    plan.mechanics.forEach((mechanic) => {
        const flag = `dungeonMechanic:${seed}:${mechanic.id}`;
        const enemy = poolForLevel(game, mechanic.difficulty)[0] ?? 'slime';
        talks[mechanic.id] = (g) => hasFlag(g.story, flag) ?
            [ { text: `${mechanic.title} is silent. Its hazard has been disabled.` } ] : [
                { text: `${mechanic.title}. ${mechanic.description}`, choices: [
                    { text: 'DISARM DEVICE', next: 'disable' },
                    { text: 'OVERLOAD IT', next: 'overload' },
                    { text: 'LEAVE IT', next: 'leave' },
                ] },
                { id: 'disable', text: 'The mechanism powers down. The route is safe.', action: () => {
                    const attackable = mechanic.kind === 'crystalReactor' || mechanic.kind === 'wardPylon' || mechanic.kind === 'soulConduit';
                    let save = g.story.worldMechanics ?? {};
                    // Complete multi-stage consoles through the same deterministic runtime used after reload.
                    for (let step = 0; step < 3; step++) {
                        const result = interactWithDungeonMechanic(save, seed, mechanic, attackable ? 'attack' : 'interact');
                        if (!result.accepted) break;
                        save = result.save;
                        if (result.completed) break;
                    }
                    g.story.worldMechanics = save;
                    setFlag(g.story, flag);
                    g.setStatusMessage('MECHANISM DISABLED');
                    g.refreshCurrentMap();
                }, next: Conversation.DONE },
                { id: 'overload', text: 'The machine screams as its guardian tears free!', action: () => {
                    const attackable = mechanic.kind === 'crystalReactor' || mechanic.kind === 'wardPylon' || mechanic.kind === 'soulConduit';
                    let save = g.story.worldMechanics ?? {};
                    for (let step = 0; step < 3; step++) {
                        const result = interactWithDungeonMechanic(save, seed, mechanic, attackable ? 'attack' : 'interact');
                        if (!result.accepted) break;
                        save = result.save;
                        if (result.completed) break;
                    }
                    g.story.worldMechanics = save;
                    setFlag(g.story, flag);
                    g.queueAfterTalk(() => {
                        g.startEncounter(enemy, {
                            bossName: `${mechanic.title} Sentinel`,
                            name: `${mechanic.title} Sentinel`,
                            scale: options.content === 'raid' ? 1.8 : 1.25,
                            mechanics: [ 'telegraph', 'phases' ],
                        });
                    });
                }, next: Conversation.DONE },
                { id: 'leave', text: 'The device continues its cycle.', next: Conversation.DONE },
            ];
        npcConditions[mechanic.id] = (g) => visibleWhen(g) && !hasFlag(g.story, flag);
    });
};

/** A tyrant or guardian: talk to start the fight. */
const guardianTalk = (game: DwGame, lines: string[], enemy: string, opts: Record<string, unknown>): NpcText => [
    ...lines.slice(0, -1).map((text) => ({ text })),
    {
        text: lines[lines.length - 1],
        action: () => {
            game.queueAfterTalk(() => {
                game.startEncounter(enemy, opts);
            });
        },
        next: Conversation.DONE,
    },
];

// ---------------------------------------------------------------------------------- towns

/** A shopkeeper who opens the vendor menu: weapons, armour or items, stocked for the town's tier. */
const vendorTalk = (kind: 'weapons' | 'armor' | 'items', tier: number, shopId: string, items: string[]): NpcTextGenerator => (g) => [
    { text: kind === 'weapons' ? 'Steel forged for these dark days. Buy, sell, or buy back?' :
        kind === 'armor' ? 'Armour of every weight, and trinkets too. Buy, sell, or buy back?' : 'Supplies for the road, and a bigger pack if thou needest one.',
    action: () => {
        g.queueAfterTalk(() => {
            g.openVendor(kind, tier, shopId, items);
        });
    }, next: Conversation.DONE },
];

/** The Banker: gold, the shared vault and pack upgrades, in every town and village. */
const bankerTalk: NpcTextGenerator = (g) => [
    { text: 'Welcome to the Lantern Bank. Thy gold earns interest here, and thy vault follows thee to every town.',
        action: () => {
            g.queueAfterTalk(() => {
                g.openWorkshopMenu('bank');
            });
        }, next: Conversation.DONE },
];

const placeBanker = (b: MapBuilder, spot: Point | undefined, talks: Record<string, NpcTextGenerator>) => {
    if (spot && b.isFree(spot.row, spot.col)) {
        b.npcs.push({ name: 'banker', type: 'noble', row: spot.row, col: spot.col, wanders: false });
        talks.banker = bankerTalk;
    }
};

/** The service NPCs (auctioneer, flight master and the rest) on free plaza spots. */
const placeServices = (b: MapBuilder, spots: Point[], village: boolean, talks: Record<string, NpcTextGenerator>) => {
    let k = 0;
    for (const s of servicesFor(village)) {
        while (k < spots.length && !b.isFree(spots[k].row, spots[k].col)) {
            k++;
        }
        const spot = spots[k++] as Point | undefined;
        if (!spot) {
            return;
        }
        b.npcs.push({ name: s.name, type: s.type, row: spot.row, col: spot.col, wanders: false });
        talks[s.name] = serviceTalk(s);
    }
};

const buildTownMap = (game: DwGame, town: TownDef): GeneratedMap => {
    const exit = exitPointFor(game, town.map);
    const plan = buildTown(`town:${town.map}`, TOWN_THEMES[town.theme] ?? TOWN_THEMES.stone, [
        { kind: 'inn', keeper: 'innkeeper', keeperType: 'man_blue' },
        { kind: 'weapons', keeper: 'weaponsmith', keeperType: 'smith' },
        { kind: 'shrine', keeper: 'lantern_keeper', keeperType: town.keeperType },
        { kind: 'items', keeper: 'item_merchant', keeperType: 'merchant_green' },
        { kind: 'armor', keeper: 'armorer', keeperType: 'stonekin' },
        { kind: 'house' },
    ], exit);
    const b = plan.builder;
    const talks: Record<string, NpcTextGenerator> = {
        innkeeper: () => ({ conversationType: 'innkeeper', cost: town.innCost }),
        weaponsmith: vendorTalk('weapons', town.tier, town.map, town.items),
        armorer: vendorTalk('armor', town.tier, town.map, town.items),
    };
    talks.item_merchant = vendorTalk('items', town.tier, town.map, town.items);
    talks.lantern_keeper = lanternKeeperTalk;
    town.people.forEach((p, i) => {
        const spot = plan.plaza[i];
        if (spot) {
            b.npcs.push({ name: p.name, type: p.type, row: spot.row, col: spot.col, wanders: i % 2 === 0,
                range: `${spot.col - 3}, ${spot.row - 3}, ${spot.col + 3}, ${spot.row + 3}` });
            talks[p.name] = () => say(...p.lines);
        }
    });
    const guardSpot = plan.plaza[town.people.length + 1];
    if (guardSpot && b.isFree(guardSpot.row, guardSpot.col)) {
        b.npcs.push({ name: 'town_guard', type: 'soldier_red', row: guardSpot.row, col: guardSpot.col,
            wanders: false, behavior: 'guard', detectionRadius: 5, dir: 'south' });
        talks.town_guard = () => say('The town watch keeps the roads safe.', 'Stay within the lantern light, traveller.');
    }
    placeBanker(b, plan.plaza[town.people.length] ?? freeNeighbour(b, plan.entry), talks);
    placeServices(b, plan.plaza.slice(town.people.length + 2), false, talks);
    b.properties.logicFile = town.map;
    b.properties.music = town.music === 'MUSIC_TOWN' ? townTrack(town.theme) : town.music;
    b.properties.displayName = town.name;
    return { name: town.map, data: b.build(), entry: plan.entry, talks, npcConditions: {} };
};

// ---------------------------------------------------------------------------------- zone-owned dungeon and raid maps

const buildZoneActivityMap = (game: DwGame, activity: import('../systems/zoneInstances').ZoneActivityDef): GeneratedMap => {
    const def = activity.sourceDungeon;
    const name = zoneActivityMapName(activity.id);
    const theme = DUNGEON_THEMES[def.theme] ?? DUNGEON_THEMES.stone;
    // wing bosses get their own rooms; the final boss waits at the end of the throne chamber
    const plan = planInstanceLayout(`zone-activity:${activity.id}`, theme, {
        kind: activity.kind, bosses: activity.encounters.length - 1, vaults: activity.kind === 'raid' ? 2 : 1,
        styles: activity.patrols?.length ? [ 'hub' ] : undefined,
    });
    const encounterSpot = (index: number) => index === activity.encounters.length - 1 ? plan.down : plan.bossSpots[index] ?? plan.down;
    const b = plan.builder;
    const exit = exitPointFor(game, `${def.prefix}1`);
    b.set(plan.up.row, plan.up.col, TILE.stairsUp, false);
    b.warps.push({ name: 'exit', row: plan.up.row, col: plan.up.col, map: exit.map, toRow: exit.row, toCol: exit.col, dir: 'south' });

    const talks: Record<string, NpcTextGenerator> = {};
    const npcConditions: Record<string, (g: DwGame) => boolean> = {};
    wireDungeonMechanics(game, `zone-activity:${activity.id}`, theme, plan.rooms, b,
        { content: activity.kind, intensity: activity.kind === 'raid' ? Math.max(1, Math.floor((game.zoneInstancePartySize || 4) / 4)) : 1 }, talks, npcConditions);

    activity.encounters.forEach((encounter, index) => {
        const spot = encounterSpot(index);
        const npcName = `zone_boss_${index}`;
        b.set(spot.row, spot.col, index === activity.encounters.length - 1 ? TILE.redCarpet : theme.floor, false);
        b.npcs.push({ name: npcName, type: def.bossType, row: spot.row, col: spot.col, wanders: false });
        talks[npcName] = (g) => guardianTalk(g, [
            `${encounter.name} guards this wing.`,
            `Mechanics: ${encounter.mechanics.join(', ')}.`,
        ], encounter.enemy, {
            name: encounter.name,
            bossName: encounter.role === 'lieutenant' ? undefined : encounter.name,
            mechanics: encounter.combatMechanics,
            zoneEncounterId: encounter.id,
            groupContent: g.zoneInstancePartySize > 1,
            groupContentFinal: g.zoneInstancePartySize > 1 && encounter.role === 'finalBoss',
            raid: activity.kind === 'raid',
            raidFinal: activity.kind === 'raid' && encounter.role === 'finalBoss',
        });
        npcConditions[npcName] = (g) => g.currentZoneEncounter()?.id === encounter.id;
    });

    // Optional patrol packs hold the trash halls along the route and can be cleared once per run.
    const mobPool = territoryPool(game, def.region, 0);
    const patrolHalls = plan.halls.slice(1);
    const mobCount = Math.min(activity.patrols?.length ?? (activity.kind === 'raid' ? 4 : 2), patrolHalls.length,
        activity.patrols?.length ?? mobPool.length);
    for (let i = 0; i < mobCount; i++) {
        const room = patrolHalls[i];
        const spot = freeNeighbour(b, { row: Math.floor((room.r0 + room.r1) / 2), col: Math.floor((room.c0 + room.c1) / 2) });
        if (!spot) continue;
        const patrol = activity.patrols?.[i];
        const enemy = patrol?.enemy ?? mobPool[i];
        const npcName = `zone_patrol_${i}`;
        b.npcs.push({ name: npcName, type: def.bossType, row: spot.row, col: spot.col, wanders: false });
        talks[npcName] = (g) => guardianTalk(g, [
            patrol ? `${patrol.name}, a ${patrol.role.toLowerCase()}, blocks the passage.` : `A patrol of ${enemy} blocks the passage.`,
            patrol ? `Defeat the ${patrol.role.toLowerCase()} before the next wing opens.` : 'The patrol attacks!',
        ], enemy, {
            name: patrol?.name ?? `${activity.zoneId} Patrol`,
            monsterJob: patrol?.role,
            groupContent: g.zoneInstancePartySize > 1,
            raid: activity.kind === 'raid',
            flag: `zoneTrash:${activity.id}:${g.zoneInstanceStartedAt}:${i}`,
        });
        const unlockAt = Math.min(activity.encounters.length - 1, patrol?.unlockAt ?? i + 1);
        npcConditions[npcName] = (g) => {
            const activeId = g.currentZoneEncounter()?.id;
            const activeIndex = activity.encounters.findIndex((encounter) => encounter.id === activeId);
            return activeIndex >= unlockAt && !hasFlag(g.story, `zoneTrash:${activity.id}:${g.zoneInstanceStartedAt}:${i}`);
        };
    }

    // Wing caches provide a tangible reward for exploring each boss chamber.
    activity.encounters.forEach((encounter, index) => {
        const cache = freeNeighbour(b, encounterSpot(index));
        if (cache) {
            const rng = seededRng(hashString(`zone-cache:${activity.id}:${index}`));
            b.chests.push({
                name: `wing_cache_${index}`, row: cache.row, col: cache.col,
                contentType: 'gold', contents: goldFor(activity.recommendedLevel, rng),
            });
        }
    });

    b.properties.logicFile = name;
    b.properties.music = dungeonTrack(def.theme);
    b.properties.displayName = activity.name;
    b.properties.encounterPool = territoryPool(game, def.region, 1).join(',');
    b.properties.battleBg = theme.backdrop;
    if (theme.dark) b.properties.requiresTorch = 'true';
    return { name, data: b.build(), entry: plan.up, talks, npcConditions };
};

// ---------------------------------------------------------------------------------- group instances

/** The run in progress in this instance, if any. */
const runIn = (g: DwGame, inst: InstanceDef) => {
    const run = g.ext.save.activeRun;
    return run?.instanceId === inst.id ? run : undefined;
};

/**
 * A group dungeon, raid or trial as a walkable map: the warden at the entrance starts or ends
 * the run, one guardian per stage appears in turn, and the boss waits in the last chamber.
 */
const buildInstanceMap = (game: DwGame, inst: InstanceDef): GeneratedMap => {
    const name = instanceMapName(inst.id);
    const region = DUNGEONS.find((d) => d.region === inst.country) ?? DUNGEONS[0];
    const theme = DUNGEON_THEMES[instanceTheme(inst)] ?? DUNGEON_THEMES.stone;
    const layout = instanceLayout(inst);
    const plan = inst.kind === 'trial' ? buildArena(`instance:${inst.id}`, theme) :
        carveFloor(`instance:${inst.id}`, layout.width, layout.height, theme, layout.rooms, layout.wide);
    const b = plan.builder;
    const talks: Record<string, NpcTextGenerator> = {};
    const npcConditions: Record<string, (g: DwGame) => boolean> = {};
    // Trial maps are single arena encounters; keep their NPC roster limited to
    // the warden and boss. Dungeon/raid mechanisms become visible only after the
    // player starts this specific instance run.
    if (inst.kind !== 'trial') {
        wireDungeonMechanics(game, `instance:${inst.id}`, theme, plan.rooms, b,
            { content: inst.kind, intensity: inst.kind === 'raid' ? 3 : 1 }, talks, npcConditions,
            (g) => !!runIn(g, inst));
    }
    const centre = (i: number): Point => {
        const room = plan.rooms[i];
        return room ? { row: Math.floor((room.r0 + room.r1) / 2), col: Math.floor((room.c0 + room.c1) / 2) } : plan.down;
    };

    // the way out leads back to the zone, beside the region's dungeon entrance
    const exit = exitPointFor(game, `${region.prefix}1`);
    b.set(plan.up.row, plan.up.col, TILE.stairsUp, false);
    b.warps.push({ name: 'exit', row: plan.up.row, col: plan.up.col, map: exit.map, toRow: exit.row, toCol: exit.col, dir: 'south' });

    // the warden: starts the run for those who walk in, and tells how far it has come
    const warden = freeNeighbour(b, plan.up);
    if (warden) {
        b.npcs.push({ name: 'instance_warden', type: 'man_blue', row: warden.row, col: warden.col, wanders: false });
        talks.instance_warden = (g) => {
            const run = runIn(g, inst);
            if (run) {
                const enc = g.ext.currentRunEncounter();
                return [
                    { text: `${inst.name}: ${run.stage >= inst.stages ? 'only the master of this place remains' : `guardian ${run.stage + 1} of ${inst.stages} awaits`}.` },
                    { text: `Seek out ${enc?.label ?? 'the next foe'} deeper within. Shall I lead thee out and end the run?`, choices: [ { text: 'Stay', next: 'stay' }, { text: 'Leave', next: 'leave' } ] },
                    { id: 'stay', text: 'Then go with the light.', next: Conversation.DONE },
                    { id: 'leave', text: 'Thou leavest the instance.', action: () => {
                        g.ext.abandonRun();
                        g.queueAfterTalk(() => {
                            g.loadMap(exit.map, exit.row, exit.col);
                        });
                    }, next: Conversation.DONE },
                ];
            }
            return [
                { text: `This is ${inst.name}, a ${inst.kind} of ${getRegion(inst.country)?.name ?? inst.country}.` },
                { text: `${inst.stages ? `${inst.stages} guardians, then ` : ''}${instanceBoss(inst).name}, on ${getDifficulty(g.ext.difficulty).name}. Shall I open the way?`,
                    choices: [ { text: 'Yes', next: 'begin' }, { text: 'No', next: 'later' } ] },
                { id: 'begin', text: 'The way is open. The first guardian awaits.', action: () => {
                    const r = g.ext.startRun(inst.id, g.hero);
                    g.setStatusMessage(r.message.substring(0, 33));
                    g.refreshCurrentMap();
                }, next: Conversation.DONE },
                { id: 'later', text: 'Return when thou art ready.', next: Conversation.DONE },
            ];
        };
    }

    // a guardian per stage, each in its own chamber, shown only while it is its turn
    const fight = (g: DwGame, lines: string[]): NpcText => {
        const enc = g.ext.currentRunEncounter();
        return enc ? guardianTalk(g, lines, enc.enemy, { bossId: enc.bossId, instance: true, instanceMap: true, ...enc.scale ? { scale: enc.scale } : {} }) : [ { text: 'Nothing stirs.' } ];
    };
    for (let stage = 0; stage < inst.stages; stage++) {
        const spot = centre(Math.min(stage + 1, plan.rooms.length - 2));
        const npcName = `instance_stage_${stage}`;
        b.npcs.push({ name: npcName, type: region.bossType, row: spot.row, col: spot.col, wanders: false });
        talks[npcName] = (g) => fight(g, [ `Guardian ${stage + 1} of ${inst.stages} bars the way!` ]);
        npcConditions[npcName] = (g) => runIn(g, inst)?.stage === stage;
    }

    // the boss's chamber
    const bossSpot = plan.down;
    b.set(bossSpot.row, bossSpot.col, TILE.redCarpet, false);
    const boss = instanceBoss(inst);
    b.npcs.push({ name: 'instance_boss', type: region.bossType, row: bossSpot.row, col: bossSpot.col, wanders: false });
    talks.instance_boss = (g) => fight(g, [ `${boss.name} rises before thee.`, inst.kind === 'raid' ? 'The raid begins!' : 'Steel thyself!' ]);
    npcConditions.instance_boss = (g) => runIn(g, inst)?.stage === inst.stages;

    // side chambers hold a little gold, once per save
    const used = new Set([ 0, plan.rooms.length - 1, ...[ ...Array(inst.stages).keys() ].map((i) => Math.min(i + 1, plan.rooms.length - 2)) ]);
    plan.rooms.forEach((room, i) => {
        if (used.has(i)) return;
        const spot = freeNeighbour(b, centre(i));
        if (spot) {
            const rng = seededRng(hashString(`instance-cache:${inst.id}:${i}`));
            b.chests.push({ name: `instance_cache_${i}`, row: spot.row, col: spot.col, contentType: 'gold', contents: goldFor(Math.min(30, Math.round(inst.level / 24)), rng) });
        }
    });

    b.properties.logicFile = name;
    b.properties.music = dungeonTrack(theme.id);
    b.properties.displayName = inst.name;
    b.properties.encounterPool = poolForLevel(game, Math.max(1, Math.round(inst.level / 24))).join(',');
    b.properties.battleBg = theme.backdrop;
    // instances are lit by braziers: no torch needed, even in caves and crypts
    return { name, data: b.build(), entry: plan.up, talks, npcConditions };
};

// ---------------------------------------------------------------------------------- region dungeons

/** A story dungeon floor: the same instance layouts as the Gatehall, with one optional wing champion. */
const planDungeonFloor = (def: DungeonDef, floor: number): InstanceLayout =>
    planInstanceLayout(`dungeon:${def.prefix}${floor}`, DUNGEON_THEMES[def.theme] ?? DUNGEON_THEMES.stone,
        { kind: 'dungeon', bosses: 1, vaults: 1 + Math.floor(floor / 2) });

const buildDungeonFloor = (game: DwGame, def: DungeonDef, floor: number): GeneratedMap => {
    const name = `${def.prefix}${floor}`;
    const theme = DUNGEON_THEMES[def.theme] ?? DUNGEON_THEMES.stone;
    const plan = planDungeonFloor(def, floor);
    const b = plan.builder;
    const last = floor === def.floors;
    // stairs: up goes to the previous floor's down stairs (or outside)
    b.set(plan.up.row, plan.up.col, TILE.stairsUp, false);
    if (floor === 1) {
        const exit = exitPointFor(game, name);
        b.warps.push({ name: 'exit', row: plan.up.row, col: plan.up.col, map: exit.map, toRow: exit.row, toCol: exit.col, dir: 'south' });
    } else {
        const prev = getFloorStairs(game, def, floor - 1);
        b.warps.push({ name: 'up', row: plan.up.row, col: plan.up.col, map: `${def.prefix}${floor - 1}`, toRow: prev.down.row, toCol: prev.down.col });
    }
    const talks: Record<string, NpcTextGenerator> = {};
    const npcConditions: Record<string, (g: DwGame) => boolean> = {};
    wireDungeonMechanics(game, `dungeon:${name}`, theme, plan.rooms, b,
        { content: 'dungeon', floor, intensity: Math.max(1, Math.floor(floor / 2)) }, talks, npcConditions);
    if (!last) {
        b.set(plan.down.row, plan.down.col, TILE.stairsDown, false);
        const next = getFloorStairs(game, def, floor + 1);
        b.warps.push({ name: 'down', row: plan.down.row, col: plan.down.col, map: `${def.prefix}${floor + 1}`, toRow: next.up.row, toCol: next.up.col });
    } else {
        // the tyrant's chamber: pedestal, carpet and the tyrant before it
        b.set(plan.down.row, plan.down.col, TILE.redCarpet, false);
        for (const [ dr, dc ] of [ [ -1, 0 ], [ 0, -1 ], [ 0, 1 ], [ 1, 0 ] ]) {
            if (placeSolidSafely(b, plan.down.row + dr, plan.down.col + dc, TILE.pagePedestal, plan.up, [ plan.down ])) {
                break;
            }
        }
        b.npcs.push({ name: 'tyrant', type: def.bossType, row: plan.down.row, col: plan.down.col, wanders: false });
        const page = getPage(DUNGEONS.indexOf(def) + 1);
        talks.tyrant = (g) => guardianTalk(g, def.bossLines, def.boss, { pageId: page?.number, flag: `boss:${def.boss}`,
            finalBoss: def.boss === 'DuskKing' });
        npcConditions.tyrant = (g) => !hasFlag(g.story, `boss:${def.boss}`);
    }
    // an optional champion holds the side wing; beaten once, he stays beaten
    const championPool = territoryPool(game, def.region, 2);
    const championSpot = plan.bossSpots[0];
    if (championSpot && championPool.length && b.isFree(championSpot.row, championSpot.col)) {
        const championFlag = `dungeon:${name}:champion`;
        const enemy = championPool[(floor + DUNGEONS.indexOf(def)) % championPool.length];
        b.npcs.push({ name: 'champion_0', type: 'gatekeeper', row: championSpot.row, col: championSpot.col, wanders: false });
        talks.champion_0 = (g) => guardianTalk(g, [ `The warden of the ${def.name.toLowerCase()} wing blocks thy path.`, 'Turn back, or fall!' ], enemy,
            { bossName: `${def.name.charAt(0)}${def.name.slice(1).toLowerCase()} Warden`, scale: 1.5, flag: championFlag,
                loot: { level: def.level, setBias: 0.2, count: 1 } });
        npcConditions.champion_0 = (g) => !hasFlag(g.story, championFlag);
    }
    // treasure: the vaults first, then along the route
    const rng = seededRng(hashString(`loot:${name}`));
    const eq: EquipmentTables = game.assets.get('equipment');
    const vaultSpots = plan.vaults.map((v) => ({ row: Math.floor((v.r0 + v.r1) / 2), col: Math.floor((v.c0 + v.c1) / 2) }));
    for (let i = 0; i < 2 + floor; i++) {
        const vault = vaultSpots[i];
        const spot = vault && b.isFree(vault.row, vault.col) ? vault : freeSpotInRooms(plan);
        if (!spot) {
            continue;
        }
        const roll = rng();
        if (roll < 0.3) {
            const gear = rollLoot(eq, rng, def.level, 0.3);
            if (gear) {
                b.chests.push({ name: `chest_${i}`, row: spot.row, col: spot.col, contentType: 'gear', contents: gear.key });
                continue;
            }
        }
        if (roll < 0.65) {
            b.chests.push({ name: `chest_${i}`, row: spot.row, col: spot.col, contentType: 'item', contents: itemFor(def.level, rng) });
        } else {
            b.chests.push({ name: `chest_${i}`, row: spot.row, col: spot.col, contentType: 'gold', contents: goldFor(def.level, rng) });
        }
    }
    b.properties.logicFile = name;
    b.properties.music = dungeonTrack(def.theme);
    b.properties.displayName = `${def.name} B${floor}`;
    b.properties.encounterPool = territoryPool(game, def.region, floor === 1 ? 1 : 2).join(',');
    b.properties.battleBg = theme.backdrop;
    if (theme.dark) {
        b.properties.requiresTorch = 'true';
    }
    return { name, data: b.build(), entry: plan.up, talks, npcConditions };
};

const stairsCache = new Map<string, { up: Point; down: Point }>();

/** Stairs positions of a dungeon floor, without building its NPCs. */
const getFloorStairs = (game: DwGame, def: DungeonDef, floor: number): { up: Point; down: Point } => {
    const name = `${def.prefix}${floor}`;
    let s = stairsCache.get(name);
    if (!s) {
        const plan = planDungeonFloor(def, floor);
        s = { up: plan.up, down: plan.down };
        stairsCache.set(name, s);
    }
    return s;
};

// ---------------------------------------------------------------------------------- Gatehall

const buildGatehall = (game: DwGame): GeneratedMap => {
    const W = 30;
    const H = 22;
    const b = new MapBuilder(W, H, TILE.cryptWall, true);
    b.rect(2, 2, H - 3, W - 3, TILE.duskFloor, false);
    b.rect(H - 3, 13, H - 1, 16, TILE.redCarpet, false);
    b.rect(3, 14, H - 3, 15, TILE.redCarpet, false);
    for (let c = 4; c < W - 4; c += 4) {
        b.set(3, c, TILE.lanternPost, true);
        b.set(H - 4, c, TILE.pillar, true);
    }
    const exit = exitPointFor(game, 'gatehall');
    b.warps.push({ name: 'exit', row: H - 1, col: 13, width: 4, height: 1, map: exit.map, toRow: exit.row, toCol: exit.col, dir: 'south' });
    const wardens: [string, string, 'dungeon' | 'raid' | 'trial' | 'tower'][] = [
        [ 'dungeon_warden', 'gatekeeper', 'dungeon' ], [ 'raid_warden', 'soldier_red', 'raid' ],
        [ 'trial_warden', 'stonekin', 'trial' ], [ 'tower_warden', 'elder', 'tower' ],
    ];
    wardens.forEach(([ name, type, kind ], i) => {
        b.npcs.push({ name, type, row: 6, col: 6 + i * 6, wanders: false, behavior: 'guard', detectionRadius: 6 });
    });
    b.npcs.push({ name: 'gate_keeper', type: 'priest', row: 12, col: 10, wanders: false });
    b.npcs.push({ name: 'riftkeeper', type: 'noble', row: 16, col: 6, wanders: false });
    b.npcs.push({ name: 'forgemaster', type: 'smith', row: 16, col: 23, wanders: false });
    b.npcs.push({ name: 'arena_master', type: 'soldier_gray', row: 9, col: 4, wanders: false });
    b.npcs.push({ name: 'quartermaster', type: 'merchant_green', row: 9, col: 25, wanders: false });
    b.npcs.push({ name: 'gate_scholar', type: 'man_blue', row: 12, col: 19, wanders: true, range: '16, 10, 23, 14' });
    const talks: Record<string, NpcTextGenerator> = {};
    talks.gate_keeper = lanternKeeperTalk;
    talks.riftkeeper = (g) => [
        { text: g.story.workshop?.rift ? 'Thy rift still hangs open. Shall I send thee back, or seal it?' :
            'Rifts tear open between the gates: three floors of a far biome, and a guardian waiting at the end. Clear one for a keystone; keystones open greater rifts, and greater rifts are timed.',
        action: () => {
            g.queueAfterTalk(() => {
                g.openWorkshopMenu('rift');
            });
        }, next: Conversation.DONE },
    ];
    talks.arena_master = (g) => [
        { text: 'The arena pits adventurer against adventurer. Win duels for Honor and climb from Bronze to Champion. Lose, and thou only yieldest.',
            action: () => {
                g.queueAfterTalk(() => {
                    g.openWorkshopMenu('arena');
                });
            }, next: Conversation.DONE },
    ];
    talks.quartermaster = (g) => [
        { text: 'The market, the Valor and Honor vendors, the exchange, and trade codes for dealing with other players. What will it be?',
            action: () => {
                g.queueAfterTalk(() => {
                    g.openWorkshopMenu('market');
                });
            }, next: Conversation.DONE },
    ];
    talks.forgemaster = (g) => [
        { text: 'Hammer, anvil and rune-stone. Here thou canst temper, masterwork and salvage gear, carve runes, fuse boonstones, and learn a profession.',
            action: () => {
                g.queueAfterTalk(() => {
                    g.openWorkshopMenu('forge');
                });
            }, next: Conversation.DONE },
    ];
    talks.gate_scholar = () => say('Ninety gates, each a world folded into a room. Thirty dungeons, thirty raids, thirty trials.',
        'Clear one and its warden marks it in thy record. The tower to the south-west climbs a hundred floors.');
    for (const [ name, , kind ] of wardens) {
        talks[name] = (g) => [
            { text: kind === 'tower' ? 'The Tower of Trials. Shall I send thee to a floor thou hast reached?' :
                `Beyond these doors wait the ${kind === 'dungeon' ? 'dungeons' : kind === 'raid' ? 'raids' : 'trials'}. Choose thy gate.`,
            action: () => {
                g.queueAfterTalk(() => {
                    g.openGateMenu(kind);
                });
            }, next: Conversation.DONE },
        ];
    }
    b.properties.logicFile = 'gatehall';
    b.properties.music = 'MUSIC_GATEHALL';
    b.properties.displayName = 'THE GATEHALL';
    return { name: 'gatehall', data: b.build(), entry: { row: H - 2, col: 14 }, talks, npcConditions: {} };
};

// ---------------------------------------------------------------------------------- instance floors

const gateStairs = new Map<string, { up: Point; down: Point }>();

/** Wing champions on each instance floor: raids two (they hold the seal), dungeons one optional, trials three. */
const GATE_CHAMPIONS: Record<GateDef['kind'], number> = { dungeon: 1, raid: 2, trial: 3 };

const carveGateFloor = (gate: GateDef, floor: number): FloorPlan | InstanceLayout => {
    const theme = DUNGEON_THEMES[gate.theme] ?? DUNGEON_THEMES.stone;
    if (gate.kind === 'trial') {
        return buildArena(`gate:${gate.id}:${floor}`, theme);
    }
    return planInstanceLayout(`gate:${gate.id}:${floor}`, theme, { kind: gate.kind, bosses: GATE_CHAMPIONS[gate.kind], vaults: 1 + Math.floor(floor / 3) });
};

const gateFloorStairs = (gate: GateDef, floor: number) => {
    const key = `${gate.id}:${floor}`;
    let s = gateStairs.get(key);
    if (!s) {
        const plan = carveGateFloor(gate, floor);
        s = { up: plan.up, down: plan.down };
        gateStairs.set(key, s);
    }
    return s;
};

const GATEHALL_RETURN = { map: 'gatehall', row: 19 + MAP_PAD, col: 14 + MAP_PAD };

const buildGateFloor = (game: DwGame, gate: GateDef, floor: number): GeneratedMap => {
    const name = gateMapName(gate, floor);
    const theme = DUNGEON_THEMES[gate.theme] ?? DUNGEON_THEMES.stone;
    const plan = carveGateFloor(gate, floor);
    const b = plan.builder;
    const last = floor === gate.floors;
    const level = gate.level + (floor - 1) * 2;
    const paragon = paragonScale(level);
    b.set(plan.up.row, plan.up.col, TILE.stairsUp, false);
    if (floor === 1) {
        b.warps.push({ name: 'exit', row: plan.up.row, col: plan.up.col, map: GATEHALL_RETURN.map, toRow: GATEHALL_RETURN.row, toCol: GATEHALL_RETURN.col, dir: 'north' });
    } else {
        const prev = gateFloorStairs(gate, floor - 1);
        b.warps.push({ name: 'up', row: plan.up.row, col: plan.up.col, map: gateMapName(gate, floor - 1), toRow: prev.down.row, toCol: prev.down.col });
    }
    const talks: Record<string, NpcTextGenerator> = {};
    const npcConditions: Record<string, (g: DwGame) => boolean> = {};
    wireDungeonMechanics(game, `gate:${gate.id}:${floor}`, theme, plan.rooms, b,
        { content: gate.kind, floor, intensity: gate.kind === 'raid' ? 3 : 1 }, talks, npcConditions);
    const flag = `inst:${gate.id}`;
    const bossOpts = {
        bossName: gate.bossName, scale: gate.kind === 'raid' ? 2.6 : gate.kind === 'trial' ? 2.0 : 1.8, paragon,
        raid: gate.kind === 'raid', raidFinal: gate.kind === 'raid',
        flag, returnTo: GATEHALL_RETURN, loot: { level, setBias: gate.kind === 'raid' ? 0.8 : 0.4, set: gate.rewardSet, count: gate.kind === 'raid' ? 2 : 1 },
    };
    if (!last) {
        b.set(plan.down.row, plan.down.col, TILE.stairsDown, false);
        const next = gateFloorStairs(gate, floor + 1);
        b.warps.push({ name: 'down', row: plan.down.row, col: plan.down.col, map: gateMapName(gate, floor + 1), toRow: next.up.row, toCol: next.up.col });
    } else {
        for (const [ dr, dc ] of [ [ -1, 0 ], [ 0, -1 ], [ 0, 1 ], [ 1, 0 ] ]) {
            if (placeSolidSafely(b, plan.down.row + dr, plan.down.col + dc, TILE.altar, plan.up, [ plan.down ])) {
                break;
            }
        }
        b.npcs.push({ name: 'guardian', type: gate.kind === 'raid' ? 'boss_royal' : gate.kind === 'trial' ? 'boss_beast' : 'boss_shade',
            row: plan.down.row, col: plan.down.col, wanders: false });
        talks.guardian = (g) => guardianTalk(g, [ `${gate.bossName.toUpperCase()} bars the way.`,
            gate.kind === 'trial' ? 'Prove thyself, challenger!' : 'None leave this place alive!' ], gate.bossBase, bossOpts);
        if (gate.kind === 'raid') {
            const championFlags = [ 0, 1 ].map((i) => `${flag}:f${floor}:c${i}`);
            npcConditions.guardian = (g) => championFlags.every((id) => hasFlag(g.story, id)) && !hasFlag(g.story, flag);
        }
    }
    // raids: elite champions guard the halls; trials: three champions before the master
    // dungeons: an optional champion holds the side wing
    const champions = GATE_CHAMPIONS[gate.kind];
    const pool = poolForLevel(game, level);
    for (let i = 0; i < champions; i++) {
        const spot = gate.kind === 'trial' ? { row: plan.down.row + 3 + i % 2 * 2, col: plan.down.col - 6 + i * 6 } :
            'bossSpots' in plan ? plan.bossSpots[i] : freeSpotInRooms(plan, 2);
        if (!spot || !b.isFree(spot.row, spot.col)) {
            continue;
        }
        const enemy = pool[(i * 3 + gate.index) % pool.length];
        const npc = `champion_${i}`;
        b.npcs.push({ name: npc, type: i % 2 ? 'soldier_red' : 'gatekeeper', row: spot.row, col: spot.col, wanders: false });
        const championFlag = `${flag}:f${floor}:c${i}`;
        talks[npc] = (g) => guardianTalk(g, [ `Champion ${roman(i + 1)} of the ${gate.name.toLowerCase()} stands ready.`, 'En garde!' ], enemy,
            { bossName: `Champion ${roman(i + 1)}`, scale: 1.6, paragon, raid: gate.kind === 'raid',
                flag: championFlag, loot: { level, setBias: 0.2, count: 1 } });
        npcConditions[npc] = (g) => !hasFlag(g.story, championFlag) && !hasFlag(g.story, flag);
    }
    if (gate.kind === 'raid' && !last) {
        // The exit seal blocks the next wing until both champions on this floor are defeated.
        const championFlags = [ 0, 1 ].map((i) => `${flag}:f${floor}:c${i}`);
        b.npcs.push({ name: 'raid_seal', type: 'gatekeeper', row: plan.down.row, col: plan.down.col, wanders: false });
        talks.raid_seal = (g) => {
            const remaining = championFlags.filter((id) => !hasFlag(g.story, id)).length;
            return remaining ? `The wing seal holds. Defeat the ${remaining} remaining champion${remaining === 1 ? '' : 's'} to proceed.` :
                'The seal is broken. The next wing lies beyond.';
        };
        npcConditions.raid_seal = (g) => championFlags.some((id) => !hasFlag(g.story, id));
    }
    if (gate.kind === 'trial') {
        // the master only accepts a challenge once the champions have fallen
        const base = talks.guardian;
        talks.guardian = (g) => {
            const left = [ 0, 1, 2 ].filter((i) => !hasFlag(g.story, `${flag}:f${floor}:c${i}`)).length;
            return left > 0 ? `Defeat my ${left} remaining champion${left > 1 ? 's' : ''} first.` : base(g);
        };
    }
    const rng = seededRng(hashString(`loot:${name}`));
    const eq: EquipmentTables = game.assets.get('equipment');
    // treasure vaults are always stocked first, then chests are scattered along the route
    const vaultSpots = 'vaults' in plan ? plan.vaults.map((v) => ({ row: Math.floor((v.r0 + v.r1) / 2), col: Math.floor((v.c0 + v.c1) / 2) })) : [];
    for (let i = 0; i < (gate.kind === 'trial' ? 0 : 2 + floor); i++) {
        const vault = vaultSpots[i];
        const spot = vault && b.isFree(vault.row, vault.col) ? vault : freeSpotInRooms(plan);
        if (!spot) {
            continue;
        }
        const gear = rng() < 0.45 ? rollLoot(eq, rng, level, gate.kind === 'raid' ? 0.5 : 0.2, gate.rewardSet) : undefined;
        b.chests.push(gear ? { name: `chest_${i}`, row: spot.row, col: spot.col, contentType: 'gear', contents: gear.key } :
            rng() < 0.5 ? { name: `chest_${i}`, row: spot.row, col: spot.col, contentType: 'item', contents: itemFor(level, rng) } :
                { name: `chest_${i}`, row: spot.row, col: spot.col, contentType: 'gold', contents: goldFor(level, rng) });
    }
    b.properties.logicFile = name;
    b.properties.music = gate.kind === 'raid' ? 'MUSIC_RAID' : gate.kind === 'trial' ? 'MUSIC_TRIAL' : 'MUSIC_GROUP_DUNGEON';
    b.properties.displayName = `${gate.name} ${gate.kind === 'trial' ? '' : `F${floor}`}`.trim();
    b.properties.encounterPool = gate.kind === 'trial' ? '' : pool.join(',');
    b.properties.paragonScale = String(paragon);
    b.properties.battleBg = theme.backdrop;
    if (theme.dark) {
        b.properties.requiresTorch = 'true';
    }
    return { name, data: b.build(), entry: plan.up, talks, npcConditions };
};

// ---------------------------------------------------------------------------------- Tower of Trials

const towerStairs = new Map<number, { up: Point; down: Point }>();

const carveTowerFloor = (floor: number) => {
    const theme = DUNGEON_THEMES[towerTheme(floor)] ?? DUNGEON_THEMES.tower;
    if (isTowerBossFloor(floor)) {
        return buildArena(`tower:${floor}`, theme);
    }
    return carveFloor(`tower:${floor}`, 26 + Math.floor(floor / 10), 22 + Math.floor(floor / 20), theme, 5 + Math.floor(floor / 25));
};

const towerFloorStairs = (floor: number) => {
    let s = towerStairs.get(floor);
    if (!s) {
        const plan = carveTowerFloor(floor);
        s = { up: plan.up, down: plan.down };
        towerStairs.set(floor, s);
    }
    return s;
};

const buildTowerFloor = (game: DwGame, floor: number): GeneratedMap => {
    const name = towerMapName(floor);
    const plan = carveTowerFloor(floor);
    const b = plan.builder;
    // story is absent while maps are built for tests without a running game
    const ascension = (game.story as StoryState | undefined)?.ascension ?? 0;
    const level = towerLevel(floor, ascension);
    const paragon = paragonScale(level);
    // In the tower, "up" stairs lead to the next floor; arrival is on the down stairs.
    b.set(plan.up.row, plan.up.col, TILE.stairsDown, false);
    if (floor === 1) {
        const exit = exitPointFor(game, 'tower1');
        b.warps.push({ name: 'exit', row: plan.up.row, col: plan.up.col, map: exit.map, toRow: exit.row, toCol: exit.col, dir: 'south' });
    } else {
        const prev = towerFloorStairs(floor - 1);
        b.warps.push({ name: 'down', row: plan.up.row, col: plan.up.col, map: towerMapName(floor - 1), toRow: prev.down.row, toCol: prev.down.col });
    }
    const talks: Record<string, NpcTextGenerator> = {};
    const npcConditions: Record<string, (g: DwGame) => boolean> = {};
    wireDungeonMechanics(game, `tower:${floor}:${ascension}`, DUNGEON_THEMES[towerTheme(floor)] ?? DUNGEON_THEMES.tower, plan.rooms, b,
        { content: 'tower', floor, intensity: Math.max(1, Math.floor(floor / 10)) }, talks, npcConditions);
    if (floor < TOWER_FLOORS) {
        b.set(plan.down.row, plan.down.col, TILE.stairsUp, false);
        const next = towerFloorStairs(floor + 1);
        b.warps.push({ name: 'up', row: plan.down.row, col: plan.down.col, map: towerMapName(floor + 1), toRow: next.up.row, toCol: next.up.col });
    }
    if (isTowerBossFloor(floor)) {
        // the floor's sentinel stands on the stairs up until defeated
        const boss = towerBoss(floor, ascension);
        b.npcs.push({ name: 'sentinel', type: floor === 100 ? 'boss_royal' : 'boss_shade', row: plan.down.row, col: plan.down.col, wanders: false });
        const flag = towerFlag(floor, ascension);
        talks.sentinel = (g) => guardianTalk(g, [ `FLOOR ${floor}. ${boss.name.toUpperCase()} awaits.`,
            floor === 100 ? 'I was the first shadow the lantern ever cast. Let us see whose light remains.' : 'Climb no further, lantern-bearer!' ],
        boss.base, { bossName: boss.name, scale: 2.2, paragon, flag, towerFloor: floor,
            loot: { level, setBias: 0.7, set: 'towerclimber', count: floor === 100 ? 3 : 1 } });
        npcConditions.sentinel = (g) => !hasFlag(g.story, flag);
    }
    const guideSpot = floor === 1 ? freeNeighbour(b, plan.up) : undefined;
    if (guideSpot) {
        b.npcs.push({ name: 'tower_guide', type: 'elder', row: guideSpot.row, col: guideSpot.col, wanders: false });
        talks.tower_guide = (g) => [
            { text: g.story.ascension ? `Ascension ${g.story.ascension}: the same hundred floors, ${g.story.ascension * 90} levels fiercer. Each sentinel thou besteth becomes a lantern I can send thee to.` :
                'A hundred floors, and a sentinel every tenth. Each sentinel thou besteth becomes a lantern I can send thee to. Best the hundredth and the Tower can be climbed again, fiercer.',
            action: () => {
                g.queueAfterTalk(() => {
                    g.openGateMenu('tower');
                });
            }, next: Conversation.DONE },
        ];
    }
    const rng = seededRng(hashString(`loot:${name}`));
    const eq: EquipmentTables = game.assets.get('equipment');
    if (!isTowerBossFloor(floor)) {
        const spot = freeSpotInRooms(plan);
        if (spot) {
            const gear = rng() < 0.3 ? rollLoot(eq, rng, level, 0.3, 'towerclimber') : undefined;
            b.chests.push(gear ? { name: 'chest_0', row: spot.row, col: spot.col, contentType: 'gear', contents: gear.key } :
                { name: 'chest_0', row: spot.row, col: spot.col, contentType: 'gold', contents: goldFor(level, rng) });
        }
    }
    b.properties.logicFile = name;
    b.properties.music = 'MUSIC_TOWER';
    b.properties.displayName = `TOWER OF TRIALS ${floor}F${ascension ? ` A${ascension}` : ''}`;
    b.properties.encounterPool = isTowerBossFloor(floor) ? '' : poolForLevel(game, level).join(',');
    b.properties.paragonScale = String(paragon);
    b.properties.battleBg = 'tower';
    return { name, data: b.build(), entry: plan.up, talks, npcConditions };
};


// ---------------------------------------------------------------------------------- rifts

const riftPlan = (seed: number, floor: number, theme: Theme) => carveFloor(`rift:${seed}:${floor}`, 34, 28, theme, 7);

/** A floor of the open rift, themed by its biome. Built fresh for every rift. */
const buildRiftFloor = (game: DwGame, floor: number): GeneratedMap => {
    const run = (game.story as StoryState | undefined)?.workshop?.rift;
    const name = riftMapName(floor);
    const biome = run?.biome ?? 'grassland';
    const seed = run?.seed ?? 1;
    const level = run?.level ?? 1;
    const theme = DUNGEON_THEMES[RIFT_THEMES[biome] ?? 'stone'] ?? DUNGEON_THEMES.stone;
    const plan = riftPlan(seed, floor, theme);
    const b = plan.builder;
    const talks: Record<string, NpcTextGenerator> = {};
    const npcConditions: Record<string, (g: DwGame) => boolean> = {};
    wireDungeonMechanics(game, `rift:${seed}:${floor}`, theme, plan.rooms, b,
        { content: 'rift', floor, intensity: Math.max(1, Math.floor(level / 10)) }, talks, npcConditions);
    b.set(plan.up.row, plan.up.col, TILE.stairsUp, false);
    if (floor === 1) {
        b.warps.push({ name: 'exit', row: plan.up.row, col: plan.up.col, map: GATEHALL_RETURN.map, toRow: GATEHALL_RETURN.row, toCol: GATEHALL_RETURN.col, dir: 'north' });
    } else {
        const prev = riftPlan(seed, floor - 1, theme);
        b.warps.push({ name: 'up', row: plan.up.row, col: plan.up.col, map: riftMapName(floor - 1), toRow: prev.down.row, toCol: prev.down.col });
    }
    if (floor < RIFT_FLOORS) {
        const next = riftPlan(seed, floor + 1, theme);
        b.set(plan.down.row, plan.down.col, TILE.stairsDown, false);
        b.warps.push({ name: 'down', row: plan.down.row, col: plan.down.col, map: riftMapName(floor + 1), toRow: next.up.row, toCol: next.up.col });
    }
    b.properties.logicFile = name;
    b.properties.music = 'MUSIC_RIFT';
    b.properties.displayName = `${run ? riftLabel(run) : 'RIFT'} ${floor}F`;
    b.properties.encounterPool = poolForLevel(game, level).join(',');
    b.properties.paragonScale = String(run ? riftParagon(run) : 1);
    b.properties.battleBg = getBiome(biome)?.backdrop ?? theme.backdrop;
    return { name, data: b.build(), entry: plan.up, talks, npcConditions };
};

// ---------------------------------------------------------------------------------- zone sites

const COMPASS = [ 'north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west' ];

const direction = (from: { row: number; col: number }, to: { row: number; col: number }): string => {
    const angle = Math.atan2(to.col - from.col, from.row - to.row); // 0 = north, clockwise
    return COMPASS[(Math.round(angle / (Math.PI / 4)) + 8) % 8];
};

/** A few rumours about other places in the region, for villagers. */
const rumoursFor = (site: SiteDef): string[] => {
    const others = SITES.filter((x) => x.region === site.region && x.id !== site.id)
        .sort((a, b) => Math.hypot(a.row - site.row, a.col - site.col) - Math.hypot(b.row - site.row, b.col - site.col));
    const lines: string[] = [];
    for (const o of others.slice(0, 4)) {
        const dir = direction(site, o);
        switch (o.kind) {
            case 'tower':
                lines.push(`An old tower rises to the ${dir}: the ${o.name.toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase())}. Something guards its top.`);
                break;
            case 'cave':
            case 'mine':
            case 'crypt':
            case 'catacomb':
                lines.push(`Don't go down into the ${o.kind} to the ${dir} without a torch.`);
                break;
            case 'village':
            case 'town':
                lines.push(`There's a ${o.kind} to the ${dir}, a few days' walk.`);
                break;
            default:
                lines.push(`Travellers speak of a ${o.kind} to the ${dir}.`);
        }
    }
    return lines;
};

const siteItems = (level: number): string[] => level < 8 ? [ 'Herb', 'Torch', 'Homeward Feather', 'Ward Oil' ] :
    level < 18 ? [ 'Herb', 'Greater Herb', 'Homeward Feather', 'Ward Oil', 'Lantern Oil' ] :
        [ 'Greater Herb', 'Elixir', 'Homeward Feather', 'Ward Oil', 'Lantern Oil' ];

const siteTier = (level: number): number => Math.max(1, Math.min(12, Math.round(level / 2.5)));

const VILLAGER_TYPES = [ 'man_blue', 'woman_blue', 'child', 'old_man_gray', 'fenfolk', 'nomad', 'sailor', 'stonekin' ];

const buildSettlementSite = (game: DwGame, site: SiteDef): GeneratedMap => {
    const exit = exitPointFor(game, site.map);
    const town = site.kind === 'town';
    const buildings: BuildingSpec[] = town ? [
        { kind: 'inn', keeper: 'innkeeper', keeperType: 'man_blue' }, { kind: 'weapons', keeper: 'weaponsmith', keeperType: 'smith' },
        { kind: 'shrine', keeper: 'lantern_keeper', keeperType: 'priest' }, { kind: 'items', keeper: 'item_merchant', keeperType: 'merchant_green' },
        { kind: 'armor', keeper: 'armorer', keeperType: 'stonekin' }, { kind: 'house' },
    ] : [
        { kind: 'inn', keeper: 'innkeeper', keeperType: 'man_blue' }, { kind: 'house' },
        { kind: 'shrine', keeper: 'lantern_keeper', keeperType: 'priest' }, { kind: 'items', keeper: 'item_merchant', keeperType: 'merchant_green' },
    ];
    const plan = buildTown(`site:${site.id}`, townThemeForBiome(site.biome), buildings, exit);
    const b = plan.builder;
    const tier = siteTier(site.level);
    const zone = ZONES[site.zone];
    const kingdom = kingdomForRegion(site.region);
    const talks: Record<string, NpcTextGenerator> = {
        innkeeper: () => ({ conversationType: 'innkeeper', cost: Math.max(6, site.level * 4) }),
        weaponsmith: vendorTalk('weapons', tier, site.map, siteItems(site.level)),
        armorer: vendorTalk('armor', tier, site.map, siteItems(site.level)),
    };
    talks.item_merchant = vendorTalk('items', tier, site.map, siteItems(site.level));
    talks.lantern_keeper = lanternKeeperTalk;
    const rumours = rumoursFor(site);
    const count = town ? 5 : 3;
    for (let i = 0; i < count; i++) {
        const spot = plan.plaza[i];
        if (!spot) {
            continue;
        }
        const name = `villager_${i}`;
        b.npcs.push({ name, type: VILLAGER_TYPES[(site.id + i) % VILLAGER_TYPES.length], row: spot.row, col: spot.col, wanders: i % 2 === 0,
            range: `${spot.col - 3}, ${spot.row - 3}, ${spot.col + 3}, ${spot.row + 3}` });
        const lines = i === 0 ? [ `Welcome to ${site.name.toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase())}, in the ${zone?.name ?? ''}.`,
            kingdom ? `We are subjects of the ${kingdom.name.toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase())}.` : '' ].filter(Boolean) :
            [ rumours[(i - 1) % Math.max(1, rumours.length)] ?? 'Mind the road after dark.' ];
        talks[name] = () => say(...lines);
    }
    placeBanker(b, plan.plaza[count] ?? freeNeighbour(b, plan.entry), talks);
    placeServices(b, plan.plaza.slice(count + 1), true, talks);
    b.properties.logicFile = site.map;
    b.properties.music = townTrack(site.kind);
    b.properties.displayName = site.name;
    return { name: site.map, data: b.build(), entry: plan.entry, talks, npcConditions: {} };
};

/** Single-room buildings: forts, ruins, temples, watchtowers, lighthouses, farms and camps. */
const buildBuildingSite = (game: DwGame, site: SiteDef): GeneratedMap => {
    const W = 18;
    const H = 14;
    const town = townThemeForBiome(site.biome);
    const wall = site.kind === 'ruin' ? TILE.mossyWall : site.kind === 'temple' ? TILE.crystalWall : town.wall;
    const floor = site.kind === 'farm' || site.kind === 'camp' ? town.ground : site.kind === 'temple' ? TILE.templeFloor : town.floor;
    const b = new MapBuilder(W, H, wall, true);
    b.rect(1, 1, H - 2, W - 2, floor, false);
    const door = { row: H - 1, col: Math.floor(W / 2) };
    b.set(door.row, door.col, floor, false);
    const exit = exitPointFor(game, site.map);
    b.warps.push({ name: 'exit', row: door.row, col: door.col, map: exit.map, toRow: exit.row, toCol: exit.col, dir: 'south' });
    const entry = { row: H - 2, col: door.col };
    const talks: Record<string, NpcTextGenerator> = {};
    const npcConditions: Record<string, (g: DwGame) => boolean> = {};
    const rng = seededRng(hashString(`site:${site.id}`));
    const eq: EquipmentTables = game.assets.get('equipment');
    const rumours = rumoursFor(site);
    const npc = (name: string, type: string, row: number, col: number, text: NpcTextGenerator, wanders = false) => {
        b.npcs.push({ name, type, row, col, wanders, range: `${col - 2}, ${row - 2}, ${col + 2}, ${row + 2}` });
        talks[name] = text;
    };
    const chest = (i: number, row: number, col: number, gearChance: number) => {
        const gear = rng() < gearChance ? rollLoot(eq, rng, site.level, 0.3) : undefined;
        b.chests.push(gear ? { name: `chest_${i}`, row, col, contentType: 'gear', contents: gear.key } :
            rng() < 0.5 ? { name: `chest_${i}`, row, col, contentType: 'item', contents: itemFor(site.level, rng) } :
                { name: `chest_${i}`, row, col, contentType: 'gold', contents: goldFor(site.level, rng) });
    };
    const decor = (tile: number, cells: [number, number][]) => {
        cells.forEach(([ r, c ]) => placeSolidSafely(b, r, c, tile, entry, [ { row: 4, col: 9 } ]));
    };
    switch (site.kind) {
        case 'fort':
            decor(TILE.barrels, [ [ 2, 2 ], [ 2, 3 ], [ 2, W - 3 ] ]);
            decor(TILE.bookshelf, [ [ 2, 8 ], [ 2, 9 ] ]);
            npc('captain', 'soldier_red', 4, 9, () => say('This garrison holds the road for the crown.', ...rumours.slice(0, 1)));
            npc('guard_a', 'soldier_gray', 7, 5, () => say('Stay out of trouble, traveller.'), true);
            npc('guard_b', 'soldier_gray', 7, 13, () => say('We lost two patrols to the dark this month.'), true);
            chest(0, 2, 12, 0.5);
            break;
        case 'ruin':
            decor(TILE.pillar, [ [ 3, 3 ], [ 3, W - 4 ], [ 8, 3 ], [ 8, W - 4 ] ]);
            decor(TILE.statue, [ [ 2, 9 ] ]);
            npc('lore_stone', 'boss_shade', 4, 9, (g) => guardianTalk(g, [ 'A shade rises from the rubble, clutching what was its treasure.', 'MINE...' ],
                bossBaseForLevel(site.level), { bossName: 'Ruin Shade', scale: 1.4, flag: `site:${site.id}`, loot: { level: site.level, count: 1 } }));
            npcConditions.lore_stone = (g) => !hasFlag(g.story, `site:${site.id}`);
            chest(0, 2, 2, 0.4);
            chest(1, 10, W - 3, 0.2);
            break;
        case 'temple':
            decor(TILE.lanternPost, [ [ 2, 3 ], [ 2, W - 4 ] ]);
            decor(TILE.altar, [ [ 2, 9 ] ]);
            npc('lantern_keeper', 'priest', 4, 9, lanternKeeperTalk);
            npc('healer', 'elder', 6, 5, (g) => [ { text: 'Let the light mend thee.', action: () => {
                g.hero.replenishHealthAndMagic();
            }, sound: 'castSpell' } ]);
            break;
        case 'watchtower':
        case 'lighthouse':
            decor(TILE.stairsUp, [ [ 2, 2 ] ]);
            decor(TILE.barrels, [ [ 2, W - 3 ] ]);
            npc('scout', site.kind === 'lighthouse' ? 'sailor' : 'soldier_gray', 5, 9, () => say(
                site.lore ?? (site.kind === 'lighthouse' ? 'I keep the light burning so the ships find home. Not many ships, lately.' :
                    'From up top I can see half the region.'), ...rumours.slice(0, 2)));
            chest(0, 3, 12, 0.3);
            break;
        case 'farm':
            decor(TILE.fence, [ [ 3, 2 ], [ 3, 3 ], [ 3, 4 ], [ 3, 13 ], [ 3, 14 ], [ 3, 15 ] ]);
            decor(TILE.flowerBed, [ [ 6, 2 ], [ 6, 3 ], [ 6, 14 ], [ 6, 15 ] ]);
            npc('farmer', 'man_blue', 5, 9, () => ({ conversationType: 'merchant', choices: [ 'Herb', 'Greater Herb', 'Torch' ],
                introText: 'Fresh herbs from my own fields. Wilt thou buy?' }));
            npc('farm_child', 'child', 8, 6, () => say(...rumours.slice(0, 1), 'Papa says the crops grow slower without the sun.'), true);
            break;
        case 'camp':
        default:
            decor(TILE.barrels, [ [ 2, 2 ], [ 2, 3 ] ]);
            decor(TILE.lanternPost, [ [ 6, 9 ] ]);
            npc('trader', 'nomad', 4, 9, () => ({ conversationType: 'merchant',
                choices: [ ...siteItems(site.level), ...shopStock(eq, siteTier(site.level), 'accessories') ], introText: 'Goods from every road!' }));
            npc('traveller', 'man_blue', 8, 5, () => say(...rumours.slice(0, 2)), true);
            break;
    }
    b.properties.logicFile = site.map;
    b.properties.music = townTrack(site.kind);
    b.properties.displayName = site.name;
    return { name: site.map, data: b.build(), entry, talks, npcConditions };
};

const siteStairs = new Map<string, { up: Point; down: Point }>();

const siteTheme = (site: SiteDef): string => {
    if (site.kind === 'tower') {
        const byBiome: Record<string, string> = { crystal: 'crystal', dusk: 'dusk', tundra: 'ice', volcanic: 'forge', desert: 'sand', jungle: 'temple' };
        return byBiome[site.biome] ?? 'tower';
    }
    const byKind: Record<string, string> = { cave: 'cave', mine: 'stone', crypt: 'crypt', catacomb: 'crypt' };
    return byKind[site.kind] ?? 'cave';
};

const carveSiteFloor = (site: SiteDef, floor: number) =>
    carveFloor(`site:${site.id}:${floor}`, 28 + floor * 2, 24 + floor, DUNGEON_THEMES[siteTheme(site)] ?? DUNGEON_THEMES.cave, 5 + floor);

const siteFloorStairs = (site: SiteDef, floor: number) => {
    const key = `${site.id}:${floor}`;
    let st = siteStairs.get(key);
    if (!st) {
        const plan = carveSiteFloor(site, floor);
        st = { up: plan.up, down: plan.down };
        siteStairs.set(key, st);
    }
    return st;
};

const siteFloorName = (site: SiteDef, floor: number) => `site${site.id}_f${floor}`;

/** Towers (climb up) and underground areas (go down): several floors, a guardian at the end. */
const buildSiteFloor = (game: DwGame, site: SiteDef, floor: number): GeneratedMap => {
    const name = siteFloorName(site, floor);
    const theme = DUNGEON_THEMES[siteTheme(site)] ?? DUNGEON_THEMES.cave;
    const plan = carveSiteFloor(site, floor);
    const b = plan.builder;
    const tower = site.kind === 'tower';
    const level = site.level + floor - 1;
    // arrival stairs: down in a tower (back the way you came), up underground
    b.set(plan.up.row, plan.up.col, tower ? TILE.stairsDown : TILE.stairsUp, false);
    if (floor === 1) {
        const exit = exitPointFor(game, name);
        b.warps.push({ name: 'exit', row: plan.up.row, col: plan.up.col, map: exit.map, toRow: exit.row, toCol: exit.col, dir: 'south' });
    } else {
        const prev = siteFloorStairs(site, floor - 1);
        b.warps.push({ name: 'back', row: plan.up.row, col: plan.up.col, map: siteFloorName(site, floor - 1), toRow: prev.down.row, toCol: prev.down.col });
    }
    const talks: Record<string, NpcTextGenerator> = {};
    const npcConditions: Record<string, (g: DwGame) => boolean> = {};
    wireDungeonMechanics(game, `site:${site.id}:${floor}`, theme, plan.rooms, b,
        { content: tower ? 'tower' : 'dungeon', floor, intensity: Math.max(1, Math.floor(level / 10)) }, talks, npcConditions);
    const flag = `site:${site.id}`;
    if (floor < site.floors) {
        b.set(plan.down.row, plan.down.col, tower ? TILE.stairsUp : TILE.stairsDown, false);
        const next = siteFloorStairs(site, floor + 1);
        b.warps.push({ name: 'onward', row: plan.down.row, col: plan.down.col, map: siteFloorName(site, floor + 1), toRow: next.up.row, toCol: next.up.col });
    } else {
        for (const [ dr, dc ] of [ [ -1, 0 ], [ 0, -1 ], [ 0, 1 ], [ 1, 0 ] ]) {
            if (placeSolidSafely(b, plan.down.row + dr, plan.down.col + dc, TILE.altar, plan.up, [ plan.down ])) {
                break;
            }
        }
        b.npcs.push({ name: 'guardian', type: tower ? 'boss_royal' : 'boss_beast', row: plan.down.row, col: plan.down.col, wanders: false });
        const bossName = `${site.name.split(' ')[0].charAt(0)}${site.name.split(' ')[0].slice(1).toLowerCase()} ${tower ? 'Warden' : 'Lurker'}`;
        talks.guardian = (g) => guardianTalk(g, [ `The ${bossName} stirs.`, tower ? 'Who dares climb my tower?' : 'It lunges from the dark!' ],
            bossBaseForLevel(level), { bossName, scale: 1.5, flag, loot: { level, setBias: 0.3, count: 1 } });
        npcConditions.guardian = (g) => !hasFlag(g.story, flag);
    }
    const rng = seededRng(hashString(`loot:${name}`));
    const eq: EquipmentTables = game.assets.get('equipment');
    for (let i = 0; i < 1 + floor; i++) {
        const spot = freeSpotInRooms(plan);
        if (!spot) {
            continue;
        }
        const gear = rng() < 0.3 ? rollLoot(eq, rng, level, 0.2) : undefined;
        b.chests.push(gear ? { name: `chest_${i}`, row: spot.row, col: spot.col, contentType: 'gear', contents: gear.key } :
            rng() < 0.5 ? { name: `chest_${i}`, row: spot.row, col: spot.col, contentType: 'item', contents: itemFor(level, rng) } :
                { name: `chest_${i}`, row: spot.row, col: spot.col, contentType: 'gold', contents: goldFor(level, rng) });
    }
    b.properties.logicFile = name;
    b.properties.music = dungeonTrack(site.kind);
    b.properties.displayName = `${site.name} ${tower ? `${floor}F` : `B${floor}`}`;
    b.properties.encounterPool = poolForLevel(game, level).join(',');
    b.properties.battleBg = theme.backdrop;
    if (theme.dark) {
        b.properties.requiresTorch = 'true';
    }
    return { name, data: b.build(), entry: plan.up, talks, npcConditions };
};

const buildSite = (game: DwGame, mapName: string): GeneratedMap | undefined => {
    const found = siteForMap(mapName);
    if (!found) {
        return undefined;
    }
    const { site, floor } = found;
    if (site.floors > 0) {
        return floor >= 1 && floor <= site.floors ? buildSiteFloor(game, site, floor) : undefined;
    }
    return site.kind === 'village' || site.kind === 'town' ? buildSettlementSite(game, site) : buildBuildingSite(game, site);
};


// ---------------------------------------------------------------------------------- SKYREACH and the world towers

/** A walkable overworld tile near a spot (searches outward), for warps back to the ground. */
const overworldSpotNear = (game: DwGame, row: number, col: number): { map: string; row: number; col: number } => {
    const ow = game.maps['overworld.json'] as typeof game.maps[string] | undefined;
    const coll = ow?.getLayerIfExists('collisionLayer');
    for (let rad = 1; rad <= 6; rad++) {
        for (let dr = -rad; dr <= rad; dr++) {
            for (let dc = -rad; dc <= rad; dc++) {
                if (Math.max(Math.abs(dr), Math.abs(dc)) === rad && coll?.getData(row + dr, col + dc) === 0) {
                    return { map: 'overworld', row: row + dr, col: col + dc };
                }
            }
        }
    }
    return { map: 'overworld', row: row + 1, col };
};

const SKY_ITEMS = [ 'Herb', 'Torch', 'Homeward Feather', 'Ward Oil' ];

const buildSkyFloor = (game: DwGame, floor: number): GeneratedMap => {
    const name = skyMapName(floor);
    const plan = planSkyFloor(floor);
    const b = plan.builder;
    const tier = tierForFloor(floor);
    const level = skyLevel(floor);
    const paragon = paragonScale(level);
    const talks: Record<string, NpcTextGenerator> = {};
    const npcConditions: Record<string, (g: DwGame) => boolean> = {};
    const S = SKY_SPOTS;

    // down to the floor below (or back to the ground), up to the floor above
    if (floor === 1) {
        const exit = overworldSpotNear(game, SKY_ANCHOR.row, SKY_ANCHOR.col);
        b.warps.push({ name: 'down', row: S.down.row, col: S.down.col, map: exit.map, toRow: exit.row, toCol: exit.col, dir: 'south' });
    } else {
        b.warps.push({ name: 'down', row: S.down.row, col: S.down.col, map: skyMapName(floor - 1), toRow: S.entry.row, toCol: S.entry.col, dir: 'south' });
    }
    if (floor < SKY_FLOORS) {
        b.warps.push({ name: 'up', row: S.up.row, col: S.up.col, map: skyMapName(floor + 1), toRow: S.entry.row, toCol: S.entry.col, dir: 'north' });
    }

    // the guardian stands on the stairs up until beaten
    const flag = skyFlag(floor);
    const guardian = skyGuardianName(floor);
    const lord = isTierLord(floor);
    b.npcs.push({ name: 'sky_guardian', type: floor === SKY_FLOORS ? 'boss_royal' : lord ? 'boss_beast' : 'boss_shade', row: S.up.row, col: S.up.col, wanders: false });
    talks.sky_guardian = (g) => guardianTalk(g, [
        `FLOOR ${floor} OF ${SKY_NAME}. ${guardian} guards the way up.`,
        floor === SKY_FLOORS ? 'Fifty floors thou hast climbed. The sky is mine, and so is thy fall.' : lord ? `I am lord of the ${tier.name}. None pass.` : 'Turn back, groundling!',
    ], bossBaseForLevel(level), {
        bossName: guardian, scale: floor === SKY_FLOORS ? 3.4 : lord ? 3 : 2.4, paragon, flag,
        loot: { level, setBias: 0.5, count: floor === SKY_FLOORS ? 3 : lord ? 2 : 1 },
    });
    npcConditions.sky_guardian = (g) => !hasFlag(g.story, flag);

    // the sky-town
    b.npcs.push({ name: 'sky_gatekeeper', type: 'gatekeeper', row: S.gatekeeper.row, col: S.gatekeeper.col, wanders: false });
    talks.sky_gatekeeper = (g) => [
        { text: `Welcome to floor ${floor} of ${SKY_NAME}, in the ${tier.name}. I can send thee to any floor thou hast reached, or down to the ground.`,
            action: () => {
                g.queueAfterTalk(() => {
                    g.openWorkshopMenu('sky');
                });
            }, next: Conversation.DONE },
    ];
    b.npcs.push({ name: 'innkeeper', type: 'man_blue', row: S.innkeeper.row, col: S.innkeeper.col, wanders: false });
    talks.innkeeper = () => ({ conversationType: 'innkeeper', cost: Math.max(10, floor * 12) });
    b.npcs.push({ name: 'item_merchant', type: 'merchant_green', row: S.merchant.row, col: S.merchant.col, wanders: false });
    talks.item_merchant = vendorTalk('items', Math.min(12, 2 + Math.floor(floor / 4)), `sky${floor}`, SKY_ITEMS);
    b.npcs.push({ name: 'sky_herald', type: 'elder', row: S.herald.row, col: S.herald.col, wanders: false });
    talks.sky_herald = (g) => {
        const top = highestSkyFloor(g.story.flags);
        return [
            `Floor ${floor} of ${SKY_FLOORS}: monsters of level ${level}. The labyrinth lies north; its guardian waits at the heart.`,
            hasFlag(g.story, flag) ? `${guardian} has fallen. The stairs up are open.` : `${guardian} still holds the stairs.`,
            `Thou hast reached floor ${top}.${skyCleared(g.story.flags) ? ' The Sky Sovereign is no more. Thou rulest these skies.' : ''}`,
        ];
    };

    // chests
    const rng = seededRng(hashString(`loot:${name}`));
    const eq: EquipmentTables = game.assets.get('equipment');
    plan.chests.forEach((spot, i) => {
        const gear = i === plan.chests.length - 1 || rng() < 0.25 ? rollLoot(eq, rng, level, 0.3) : undefined;
        b.chests.push(gear ? { name: `chest_${i}`, row: spot.row, col: spot.col, contentType: 'gear', contents: gear.key } :
            { name: `chest_${i}`, row: spot.row, col: spot.col, contentType: 'gold', contents: goldFor(level, rng) });
    });

    b.properties.logicFile = name;
    b.properties.music = floor === SKY_FLOORS ? 'MUSIC_FINAL_BOSS' : tier.music;
    b.properties.displayName = `${SKY_NAME} ${floor}F`;
    b.properties.encounterPool = poolForLevel(game, level).join(',');
    b.properties.paragonScale = String(paragon);
    b.properties.battleBg = tier.backdrop;
    return { name, data: b.build(), entry: S.entry, talks, npcConditions };
};

const worldTowerStairs = new Map<string, { up: Point; down: Point }>();

const carveWorldTowerFloor = (t: WorldTower, floor: number) => {
    const theme = DUNGEON_THEMES[t.theme] ?? DUNGEON_THEMES.tower;
    if (floor === t.floors) {
        return buildArena(`wtower:${t.index}:${floor}`, theme);
    }
    return carveFloor(`wtower:${t.index}:${floor}`, 24 + floor, 20 + Math.floor(floor / 2), theme, 4 + Math.floor(floor / 3));
};

const worldTowerFloorStairs = (t: WorldTower, floor: number) => {
    const key = `${t.index}:${floor}`;
    let s = worldTowerStairs.get(key);
    if (!s) {
        const plan = carveWorldTowerFloor(t, floor);
        s = { up: plan.up, down: plan.down };
        worldTowerStairs.set(key, s);
    }
    return s;
};

const buildWorldTowerFloor = (game: DwGame, t: WorldTower, floor: number): GeneratedMap => {
    const name = towerMapNameFor(t.index, floor);
    const plan = carveWorldTowerFloor(t, floor);
    const b = plan.builder;
    const level = worldTowerFloorLevel(t, floor);
    const paragon = paragonScale(level);
    const talks: Record<string, NpcTextGenerator> = {};
    const npcConditions: Record<string, (g: DwGame) => boolean> = {};
    wireDungeonMechanics(game, `world-tower:${t.index}:${floor}`, DUNGEON_THEMES[t.theme] ?? DUNGEON_THEMES.tower, plan.rooms, b,
        { content: 'tower', floor, intensity: Math.max(1, Math.floor(level / 10)) }, talks, npcConditions);
    // arrival on the "up" spot (stairs down); the "down" spot holds the stairs to the next floor
    b.set(plan.up.row, plan.up.col, TILE.stairsDown, false);
    if (floor === 1) {
        const exit = overworldSpotNear(game, t.row, t.col);
        b.warps.push({ name: 'exit', row: plan.up.row, col: plan.up.col, map: exit.map, toRow: exit.row, toCol: exit.col, dir: 'south' });
    } else {
        const prev = worldTowerFloorStairs(t, floor - 1);
        b.warps.push({ name: 'down', row: plan.up.row, col: plan.up.col, map: towerMapNameFor(t.index, floor - 1), toRow: prev.down.row, toCol: prev.down.col });
    }
    if (floor < t.floors) {
        b.set(plan.down.row, plan.down.col, TILE.stairsUp, false);
        const next = worldTowerFloorStairs(t, floor + 1);
        b.warps.push({ name: 'up', row: plan.down.row, col: plan.down.col, map: towerMapNameFor(t.index, floor + 1), toRow: next.up.row, toCol: next.up.col });
        const rng = seededRng(hashString(`loot:${name}`));
        const spot = freeSpotInRooms(plan);
        const eq: EquipmentTables = game.assets.get('equipment');
        if (spot) {
            const gear = rng() < 0.3 ? rollLoot(eq, rng, level, 0.3) : undefined;
            b.chests.push(gear ? { name: 'chest_0', row: spot.row, col: spot.col, contentType: 'gear', contents: gear.key } :
                { name: 'chest_0', row: spot.row, col: spot.col, contentType: 'gold', contents: goldFor(level, rng) });
        }
    } else {
        // the tower's boss waits on the top floor
        const boss = instanceBoss(t.instance);
        const flag = worldTowerFlag(t);
        b.npcs.push({ name: 'tower_boss', type: 'boss_shade', row: plan.down.row, col: plan.down.col, wanders: false });
        talks.tower_boss = (g) => guardianTalk(g, [ `The top of ${t.instance.name}.`, `${boss.name.toUpperCase()} turns to face thee!` ],
            boss.baseEnemy, { bossId: boss.id, scale: 1.4, paragon, flag, loot: { level, setBias: 0.6, count: 2 } });
        npcConditions.tower_boss = (g) => !hasFlag(g.story, flag);
    }
    b.properties.logicFile = name;
    b.properties.music = 'MUSIC_TOWER';
    b.properties.displayName = `${t.instance.name} ${floor}F`.substring(0, 26);
    b.properties.encounterPool = floor === t.floors ? '' : poolForLevel(game, level).join(',');
    b.properties.paragonScale = String(paragon);
    b.properties.battleBg = 'tower';
    return { name, data: b.build(), entry: plan.up, talks, npcConditions };
};

// ---------------------------------------------------------------------------------- registry

/** Whether a map name is generated rather than loaded from a JSON file. */
export const isGeneratedMap = (name: string): boolean =>
    !!getZoneActivityForMapName(name) || !!parseInstanceMap(name) || /^site\d+(_f\d+)?$/.test(name) || !!getTown(name) || !!dungeonForMap(name) && !name.startsWith('erdricksCave') || name === 'gatehall' || !!parseGateMap(name) || parseTowerMap(name) !== undefined || parseRiftMap(name) !== undefined ||
    parseSkyMap(name) !== undefined || !!parseWorldTowerMap(name);

export const buildGeneratedMap = (game: DwGame, name: string): GeneratedMap | undefined => {
    const gen = buildUnpadded(game, name);
    return gen ? padMap(gen) : undefined;
};

const buildUnpadded = (game: DwGame, name: string): GeneratedMap | undefined => {
    const zoneActivity = getZoneActivityForMapName(name);
    if (zoneActivity) {
        return buildZoneActivityMap(game, zoneActivity);
    }
    const instance = parseInstanceMap(name);
    if (instance) {
        return buildInstanceMap(game, instance);
    }
    if (name.startsWith('site')) {
        return buildSite(game, name);
    }
    const town = getTown(name);
    if (town) {
        return buildTownMap(game, town);
    }
    const dungeon = dungeonForMap(name);
    if (dungeon && !name.startsWith('erdricksCave') && dungeon.floor >= 1 && dungeon.floor <= dungeon.def.floors) {
        return buildDungeonFloor(game, dungeon.def, dungeon.floor);
    }
    if (name === 'gatehall') {
        return buildGatehall(game);
    }
    const gate = parseGateMap(name);
    if (gate && gate.floor >= 1 && gate.floor <= gate.gate.floors) {
        return buildGateFloor(game, gate.gate, gate.floor);
    }
    const tower = parseTowerMap(name);
    if (tower !== undefined) {
        return buildTowerFloor(game, tower);
    }
    const rift = parseRiftMap(name);
    if (rift !== undefined) {
        return buildRiftFloor(game, rift);
    }
    const sky = parseSkyMap(name);
    if (sky !== undefined) {
        return buildSkyFloor(game, sky);
    }
    const wt = parseWorldTowerMap(name);
    if (wt) {
        return buildWorldTowerFloor(game, wt.tower, wt.floor);
    }
    return undefined;
};

/** NPCs added to the hand-made maps for the Aelmoor story. */
export const extraNpcsFor = (mapName: string): ExtraNpc[] => {
    switch (mapName) {
        case 'erdricksCave2': {
            const def = DUNGEONS[0];
            return [ {
                spec: { name: 'tyrant', type: def.bossType, wanders: false },
                place: { kind: 'far' },
                talk: (g) => guardianTalk(g, def.bossLines, def.boss, { pageId: 1, flag: `boss:${def.boss}` }),
                visible: (g) => !hasFlag(g.story, `boss:${def.boss}`),
            } ];
        }
        case 'brecconary':
            return [
                { spec: { name: 'lantern_keeper', type: 'priest', wanders: false }, place: { kind: 'near', row: 9, col: 6 }, talk: lanternKeeperTalk },
                { spec: { name: 'elder', type: 'elder', wanders: false }, place: { kind: 'near', row: 5, col: 9 }, talk: elderTalk },
            ];
        case 'garinham':
            return [ { spec: { name: 'lantern_keeper', type: 'priest', wanders: false }, place: { kind: 'near', row: 14, col: 4 }, talk: lanternKeeperTalk } ];
        case 'kol':
            return [ { spec: { name: 'lantern_keeper', type: 'priest', wanders: false }, place: { kind: 'near', row: 22, col: 20 }, talk: lanternKeeperTalk } ];
        default:
            return [];
    }
};

/** The Elder of Elderwood: the story's guide. */
export const elderTalk = (game: DwGame): NpcText => {
    const s = game.story;
    if (s.complete) {
        return [ 'The sun... I had forgotten its colour.', 'Rest now, lantern-bearer. Aelmoor remembers thy name.' ];
    }
    if (!s.pages.length) {
        return [
            'Thou art awake. Good. The lantern chose thee while thou slept in the ash.',
            'The Ember Codex is torn into twelve pages. Each is held by a tyrant who would keep the dark.',
            'Goblins have taken the warren in the north-west hills. Their king, Gruk, holds the first page.',
            'Take a torch. The warren is dark. And speak to the Lantern Keeper before thou goest.',
        ];
    }
    return [ `Thou carriest ${s.pages.length} of the twelve pages. I can feel their warmth from here.`, nextObjective(s) ];
};

/** Every generated map name the game knows about (for tests and the warp cheat). */
export const allGeneratedMapNames = (): string[] => [
    ...TOWNS.map((t) => t.map),
    ...DUNGEONS.filter((d) => d.prefix !== 'erdricksCave').flatMap((d) => Array.from({ length: d.floors }, (u, i) => `${d.prefix}${i + 1}`)),
    'gatehall',
    ...GATES.flatMap((g) => Array.from({ length: g.floors }, (u, i) => gateMapName(g, i + 1))),
    ...Array.from({ length: TOWER_FLOORS }, (u, i) => towerMapName(i + 1)),
    ...SITES.flatMap((site) => site.floors ? Array.from({ length: site.floors }, (u, i) => siteFloorName(site, i + 1)) : [ site.map ]),
    ...Array.from({ length: SKY_FLOORS }, (u, i) => skyMapName(i + 1)),
    ...worldTowers().flatMap((t) => Array.from({ length: t.floors }, (u, i) => towerMapNameFor(t.index, i + 1))),
    ...INSTANCES.filter((i) => MAPPED_KINDS.includes(i.kind)).map((i) => instanceMapName(i.id)),
    ...CAPSTONES.map((i) => instanceMapName(i.id)),
];

export { GATES, gateUnlockLevel, getRegion };
