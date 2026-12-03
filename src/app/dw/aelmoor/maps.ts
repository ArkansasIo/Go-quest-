/**
 * Registry of every generated map: region towns, region dungeon floors, the Gatehall, the
 * 90 instance floors and the 100 Tower floors. A map is built the first time the hero goes
 * there (see DwGame.ensureMap) and then cached like any loaded Tiled map.
 *
 * Each generated map also brings its NPC conversations, and which NPCs are present depends
 * on story progress (a defeated tyrant is gone).
 */
import { TiledMapData } from 'gtp';
import type { DwGame } from '../DwGame';
import { Conversation } from '../Conversation';
import { NpcText } from '../mapLogic/MapLogic';
import { NpcTextGenerator } from '../mapLogic/AbstractMapLogic';
import { REGIONS, getRegion, landmarkForMap } from '../systems/world';
import { hashString, seededRng } from '../systems/rng';
import {
    DUNGEON_THEMES, MapBuilder, NpcSpec, Point, TOWN_THEMES, TILE, buildArena, buildTown, carveFloor, freeNeighbour, freeSpotInRooms,
    placeSolidSafely,
} from './procgen';
import { DUNGEONS, DungeonDef, TOWNS, TownDef, dungeonForMap, getTown } from './regions';
import {
    GATES, GateDef, TOWER_FLOORS, gateMapName, gateUnlockLevel, isTowerBossFloor, paragonScale, parseGateMap, parseTowerMap,
    towerBoss, towerLevel, towerMapName, towerTheme,
} from './gates';
import { EquipmentTables, rollLoot, shopStock } from './gearSystem';
import { getPage, hasFlag, nextObjective, roman } from './story';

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
    for (const [ dr, dc ] of [ [ 1, 0 ], [ 0, 1 ], [ 0, -1 ], [ -1, 0 ], [ 1, 1 ], [ 1, -1 ] ]) {
        const r = lm.row + dr;
        const c = lm.col + dc;
        if (coll?.getData(r, c) === 0) {
            return { map: 'overworld', row: r, col: c };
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

const merchantFor = (game: DwGame, town: TownDef, kind: 'weapons' | 'armor' | 'items'): NpcText => {
    const eq: EquipmentTables = game.assets.get('equipment');
    if (kind === 'items') {
        return { conversationType: 'merchant', choices: town.items, introText: 'Welcome! Supplies for the road. Wilt thou buy something?' };
    }
    const intro = kind === 'weapons' ? 'Steel forged for these dark days. Care to look?' : 'Armour and shields, fitted while thou waitest. Care to look?';
    return { conversationType: 'merchant', choices: shopStock(eq, town.tier, kind), introText: intro };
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
        weaponsmith: (g) => merchantFor(g, town, 'weapons'),
        armorer: (g) => merchantFor(g, town, 'armor'),
    };
    talks.item_merchant = (g) => merchantFor(g, town, 'items');
    talks.lantern_keeper = lanternKeeperTalk;
    town.people.forEach((p, i) => {
        const spot = plan.plaza[i];
        if (spot) {
            b.npcs.push({ name: p.name, type: p.type, row: spot.row, col: spot.col, wanders: i % 2 === 0,
                range: `${spot.col - 3}, ${spot.row - 3}, ${spot.col + 3}, ${spot.row + 3}` });
            talks[p.name] = () => say(...p.lines);
        }
    });
    b.properties.logicFile = town.map;
    b.properties.music = town.music;
    b.properties.displayName = town.name;
    return { name: town.map, data: b.build(), entry: plan.entry, talks, npcConditions: {} };
};

// ---------------------------------------------------------------------------------- region dungeons

const buildDungeonFloor = (game: DwGame, def: DungeonDef, floor: number): GeneratedMap => {
    const name = `${def.prefix}${floor}`;
    const theme = DUNGEON_THEMES[def.theme] ?? DUNGEON_THEMES.stone;
    const plan = carveFloor(`dungeon:${name}`, 34 + floor * 3, 28 + floor * 2, theme, 6 + floor);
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
    // treasure
    const rng = seededRng(hashString(`loot:${name}`));
    const eq: EquipmentTables = game.assets.get('equipment');
    for (let i = 0; i < 2 + floor; i++) {
        const spot = freeSpotInRooms(plan);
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
    b.properties.music = 'MUSIC_DUNGEON_FLOOR_1';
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
        const theme = DUNGEON_THEMES[def.theme] ?? DUNGEON_THEMES.stone;
        const plan = carveFloor(`dungeon:${name}`, 34 + floor * 3, 28 + floor * 2, theme, 6 + floor);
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
        b.npcs.push({ name, type, row: 6, col: 6 + i * 6, wanders: false });
    });
    b.npcs.push({ name: 'gate_keeper', type: 'priest', row: 12, col: 10, wanders: false });
    b.npcs.push({ name: 'gate_scholar', type: 'man_blue', row: 12, col: 19, wanders: true, range: '16, 10, 23, 14' });
    const talks: Record<string, NpcTextGenerator> = {};
    talks.gate_keeper = lanternKeeperTalk;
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
    b.properties.music = 'MUSIC_TANTEGEL_LOWER';
    b.properties.displayName = 'THE GATEHALL';
    return { name: 'gatehall', data: b.build(), entry: { row: H - 2, col: 14 }, talks, npcConditions: {} };
};

// ---------------------------------------------------------------------------------- instance floors

const gateStairs = new Map<string, { up: Point; down: Point }>();

const carveGateFloor = (gate: GateDef, floor: number) => {
    const theme = DUNGEON_THEMES[gate.theme] ?? DUNGEON_THEMES.stone;
    if (gate.kind === 'trial') {
        return buildArena(`gate:${gate.id}:${floor}`, theme);
    }
    const raid = gate.kind === 'raid';
    return carveFloor(`gate:${gate.id}:${floor}`, raid ? 44 : 36, raid ? 36 : 30, theme, raid ? 9 : 7, raid);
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
    const scale = paragonScale(level);
    b.set(plan.up.row, plan.up.col, TILE.stairsUp, false);
    if (floor === 1) {
        b.warps.push({ name: 'exit', row: plan.up.row, col: plan.up.col, map: GATEHALL_RETURN.map, toRow: GATEHALL_RETURN.row, toCol: GATEHALL_RETURN.col, dir: 'north' });
    } else {
        const prev = gateFloorStairs(gate, floor - 1);
        b.warps.push({ name: 'up', row: plan.up.row, col: plan.up.col, map: gateMapName(gate, floor - 1), toRow: prev.down.row, toCol: prev.down.col });
    }
    const talks: Record<string, NpcTextGenerator> = {};
    const npcConditions: Record<string, (g: DwGame) => boolean> = {};
    const flag = `inst:${gate.id}`;
    const bossOpts = {
        bossName: gate.bossName, scale: scale * (gate.kind === 'raid' ? 2.6 : gate.kind === 'trial' ? 2.0 : 1.8),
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
    }
    // raids: elite champions guard the halls; trials: three champions before the master
    const champions = gate.kind === 'trial' ? 3 : gate.kind === 'raid' ? 2 : 0;
    const pool = poolForLevel(game, level);
    for (let i = 0; i < champions; i++) {
        const spot = gate.kind === 'trial' ? { row: plan.down.row + 3 + i % 2 * 2, col: plan.down.col - 6 + i * 6 } : freeSpotInRooms(plan, 2);
        if (!spot || !b.isFree(spot.row, spot.col)) {
            continue;
        }
        const enemy = pool[(i * 3 + gate.index) % pool.length];
        const npc = `champion_${i}`;
        b.npcs.push({ name: npc, type: i % 2 ? 'soldier_red' : 'gatekeeper', row: spot.row, col: spot.col, wanders: false });
        talks[npc] = (g) => guardianTalk(g, [ `Champion ${roman(i + 1)} of the ${gate.name.toLowerCase()} stands ready.`, 'En garde!' ], enemy,
            { bossName: `Champion ${roman(i + 1)}`, scale: scale * 1.6, flag: `${flag}:c${i}`, loot: { level, setBias: 0.2, count: 1 } });
        npcConditions[npc] = (g) => !hasFlag(g.story, `${flag}:c${i}`) || hasFlag(g.story, flag);
    }
    if (gate.kind === 'trial') {
        // the master only accepts a challenge once the champions have fallen
        const base = talks.guardian;
        talks.guardian = (g) => {
            const left = [ 0, 1, 2 ].filter((i) => !hasFlag(g.story, `${flag}:c${i}`)).length;
            return left > 0 ? `Defeat my ${left} remaining champion${left > 1 ? 's' : ''} first.` : base(g);
        };
    }
    const rng = seededRng(hashString(`loot:${name}`));
    const eq: EquipmentTables = game.assets.get('equipment');
    for (let i = 0; i < (gate.kind === 'trial' ? 0 : 2 + floor); i++) {
        const spot = freeSpotInRooms(plan);
        if (!spot) {
            continue;
        }
        const gear = rng() < 0.45 ? rollLoot(eq, rng, level, gate.kind === 'raid' ? 0.5 : 0.2, gate.rewardSet) : undefined;
        b.chests.push(gear ? { name: `chest_${i}`, row: spot.row, col: spot.col, contentType: 'gear', contents: gear.key } :
            rng() < 0.5 ? { name: `chest_${i}`, row: spot.row, col: spot.col, contentType: 'item', contents: itemFor(level, rng) } :
                { name: `chest_${i}`, row: spot.row, col: spot.col, contentType: 'gold', contents: goldFor(level, rng) });
    }
    b.properties.logicFile = name;
    b.properties.music = gate.kind === 'raid' ? 'MUSIC_BATTLE' : 'MUSIC_DUNGEON_FLOOR_1';
    b.properties.displayName = `${gate.name} ${gate.kind === 'trial' ? '' : `F${floor}`}`.trim();
    b.properties.encounterPool = gate.kind === 'trial' ? '' : pool.join(',');
    b.properties.enemyScale = String(scale);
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
    const level = towerLevel(floor);
    const scale = paragonScale(level);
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
    if (floor < TOWER_FLOORS) {
        b.set(plan.down.row, plan.down.col, TILE.stairsUp, false);
        const next = towerFloorStairs(floor + 1);
        b.warps.push({ name: 'up', row: plan.down.row, col: plan.down.col, map: towerMapName(floor + 1), toRow: next.up.row, toCol: next.up.col });
    }
    if (isTowerBossFloor(floor)) {
        // the floor's sentinel stands on the stairs up until defeated
        const boss = towerBoss(floor);
        b.npcs.push({ name: 'sentinel', type: floor === 100 ? 'boss_royal' : 'boss_shade', row: plan.down.row, col: plan.down.col, wanders: false });
        const flag = `tower:${floor}`;
        talks.sentinel = (g) => guardianTalk(g, [ `FLOOR ${floor}. ${boss.name.toUpperCase()} awaits.`,
            floor === 100 ? 'I was the first shadow the lantern ever cast. Let us see whose light remains.' : 'Climb no further, lantern-bearer!' ],
        boss.base, { bossName: boss.name, scale: scale * 2.2, flag, towerFloor: floor,
            loot: { level, setBias: 0.7, set: 'towerclimber', count: floor === 100 ? 3 : 1 } });
        npcConditions.sentinel = (g) => !hasFlag(g.story, flag);
    }
    const guideSpot = floor === 1 ? freeNeighbour(b, plan.up) : undefined;
    if (guideSpot) {
        b.npcs.push({ name: 'tower_guide', type: 'elder', row: guideSpot.row, col: guideSpot.col, wanders: false });
        talks.tower_guide = (g) => [
            { text: 'A hundred floors, and a sentinel every tenth. Each sentinel thou besteth becomes a lantern I can send thee to.',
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
    b.properties.music = isTowerBossFloor(floor) ? 'MUSIC_BATTLE' : 'MUSIC_DUNGEON_FLOOR_1';
    b.properties.displayName = `TOWER OF TRIALS ${floor}F`;
    b.properties.encounterPool = isTowerBossFloor(floor) ? '' : poolForLevel(game, level).join(',');
    b.properties.enemyScale = String(scale);
    b.properties.battleBg = 'tower';
    return { name, data: b.build(), entry: plan.up, talks, npcConditions };
};

// ---------------------------------------------------------------------------------- registry

/** Whether a map name is generated rather than loaded from a JSON file. */
export const isGeneratedMap = (name: string): boolean =>
    !!getTown(name) || !!dungeonForMap(name) && !name.startsWith('erdricksCave') || name === 'gatehall' || !!parseGateMap(name) || parseTowerMap(name) !== undefined;

export const buildGeneratedMap = (game: DwGame, name: string): GeneratedMap | undefined => {
    const gen = buildUnpadded(game, name);
    return gen ? padMap(gen) : undefined;
};

const buildUnpadded = (game: DwGame, name: string): GeneratedMap | undefined => {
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
];

export { GATES, gateUnlockLevel, getRegion };
