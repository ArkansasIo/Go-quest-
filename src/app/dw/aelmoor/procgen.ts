/**
 * Procedural map builder. Produces Tiled-format map data (the same shape as the JSON maps in
 * public/res/maps) for towns, dungeon floors, arenas and tower floors, so generated maps run
 * through exactly the same code as hand-made ones.
 *
 * Everything is seeded: the same name and seed always build the same map.
 */
import { TiledMapData } from 'gtp';
import { Rng, hashString, seededRng } from '../systems/rng';

/** 0-based tile indices in tiles.png (see tools/art/tile_index.json). */
export const TILE = {
    stoneFloor: 0, wall: 1, brickFloor: 3, chest: 4, door: 5, stairsDown: 6, stairsUp: 7, carpet: 8,
    signWeapons: 9, signInn: 10, caveFloor: 11, counter: 13, hearth: 14, barrierFloor: 20, signArmor: 21,
    grass: 26, forest: 27, hills: 28, mountain: 29, desert: 32, swamp: 33, water: 48,
    snow: 72, snowForest: 73, ice: 75, jungle: 77, jungleFloor: 78, ash: 79, lava: 80, deadForest: 83, blight: 84,
    graves: 85, crystals: 86, beach: 87, briar: 89, duskGround: 92, duskForest: 93, meadow: 107, marshReeds: 109,
    iceFloor: 112, iceWall: 113, lavaRockFloor: 114, volcanicWall: 115, mudFloor: 116, mossyWall: 117,
    sandFloor: 118, sandstoneWall: 119, boneFloor: 120, cryptWall: 121, crystalFloor: 122, crystalWall: 123,
    duskFloor: 124, duskWall: 125, templeFloor: 126, vineWall: 127, shipDeck: 128, hullWall: 129, throne: 130,
    pagePedestal: 131, lanternPost: 132, redCarpet: 133, waterChannel: 134, pillar: 135, bookshelf: 136, barrels: 137,
    bed: 138, table: 139, signItems: 140, signSmith: 141, fountain: 142, statue: 143, flowerBed: 144, fence: 145,
    cobble: 147, woodFloor: 148, path: 149, well: 150, altar: 151, snowFloor: 152,
} as const;

const COLLISION_GID = 361;

export interface Theme {
    id: string;
    floor: number;
    wall: number;
    /** Optional scatter of decorative solid tiles inside rooms. */
    decor?: number[];
    /** Optional hazard floor tile, scattered. */
    hazard?: number;
    dark?: boolean;
    backdrop: string;
}

export const DUNGEON_THEMES: Record<string, Theme> = {
    cave: { id: 'cave', floor: TILE.caveFloor, wall: TILE.wall, decor: [ TILE.barrels ], dark: true, backdrop: 'cave' },
    ruin: { id: 'ruin', floor: TILE.mudFloor, wall: TILE.mossyWall, decor: [ TILE.pillar ], backdrop: 'dungeon' },
    crypt: { id: 'crypt', floor: TILE.boneFloor, wall: TILE.cryptWall, decor: [ TILE.pillar, TILE.altar ], dark: true, backdrop: 'dungeon' },
    sand: { id: 'sand', floor: TILE.sandFloor, wall: TILE.sandstoneWall, decor: [ TILE.pillar ], backdrop: 'desert' },
    ship: { id: 'ship', floor: TILE.shipDeck, wall: TILE.hullWall, decor: [ TILE.barrels ], backdrop: 'coast' },
    forge: { id: 'forge', floor: TILE.lavaRockFloor, wall: TILE.volcanicWall, hazard: TILE.lava, decor: [ TILE.hearth ], backdrop: 'volcanic' },
    ice: { id: 'ice', floor: TILE.iceFloor, wall: TILE.iceWall, decor: [ TILE.pillar ], backdrop: 'tundra' },
    temple: { id: 'temple', floor: TILE.templeFloor, wall: TILE.vineWall, decor: [ TILE.statue ], backdrop: 'jungle' },
    crystal: { id: 'crystal', floor: TILE.crystalFloor, wall: TILE.crystalWall, decor: [ TILE.crystals ], backdrop: 'crystal' },
    dusk: { id: 'dusk', floor: TILE.duskFloor, wall: TILE.duskWall, hazard: TILE.barrierFloor, decor: [ TILE.lanternPost ], backdrop: 'dusk' },
    briar: { id: 'briar', floor: TILE.grass, wall: TILE.briar, decor: [ TILE.forest ], backdrop: 'forest' },
    swamp: { id: 'swamp', floor: TILE.mudFloor, wall: TILE.mossyWall, hazard: TILE.swamp, decor: [ TILE.marshReeds ], backdrop: 'swamp' },
    stone: { id: 'stone', floor: TILE.stoneFloor, wall: TILE.wall, decor: [ TILE.pillar ], backdrop: 'dungeon' },
    tower: { id: 'tower', floor: TILE.stoneFloor, wall: TILE.cryptWall, decor: [ TILE.lanternPost, TILE.pillar ], backdrop: 'tower' },
    arena: { id: 'arena', floor: TILE.sandFloor, wall: TILE.sandstoneWall, decor: [ TILE.statue ], backdrop: 'badlands' },
};

export interface TownTheme {
    ground: number;
    border: number;
    wall: number;
    floor: number;
    plaza: number;
    feature: number;
}

export const TOWN_THEMES: Record<string, TownTheme> = {
    swamp: { ground: TILE.grass, border: TILE.marshReeds, wall: TILE.mossyWall, floor: TILE.woodFloor, plaza: TILE.path, feature: TILE.well },
    mountain: { ground: TILE.grass, border: TILE.mountain, wall: TILE.wall, floor: TILE.stoneFloor, plaza: TILE.cobble, feature: TILE.statue },
    coast: { ground: TILE.beach, border: TILE.water, wall: TILE.hullWall, floor: TILE.shipDeck, plaza: TILE.cobble, feature: TILE.fountain },
    volcanic: { ground: TILE.ash, border: TILE.lava, wall: TILE.volcanicWall, floor: TILE.lavaRockFloor, plaza: TILE.cobble, feature: TILE.lanternPost },
    tundra: { ground: TILE.snow, border: TILE.snowForest, wall: TILE.iceWall, floor: TILE.woodFloor, plaza: TILE.snowFloor, feature: TILE.lanternPost },
    jungle: { ground: TILE.jungleFloor, border: TILE.jungle, wall: TILE.vineWall, floor: TILE.templeFloor, plaza: TILE.path, feature: TILE.statue },
    blight: { ground: TILE.blight, border: TILE.deadForest, wall: TILE.cryptWall, floor: TILE.boneFloor, plaza: TILE.cobble, feature: TILE.lanternPost },
    crystal: { ground: TILE.meadow, border: TILE.crystals, wall: TILE.crystalWall, floor: TILE.crystalFloor, plaza: TILE.cobble, feature: TILE.fountain },
    dusk: { ground: TILE.duskGround, border: TILE.duskForest, wall: TILE.duskWall, floor: TILE.duskFloor, plaza: TILE.cobble, feature: TILE.lanternPost },
    stone: { ground: TILE.stoneFloor, border: TILE.wall, wall: TILE.cryptWall, floor: TILE.redCarpet, plaza: TILE.carpet, feature: TILE.lanternPost },
    meadow: { ground: TILE.grass, border: TILE.forest, wall: TILE.wall, floor: TILE.woodFloor, plaza: TILE.path, feature: TILE.well },
    desert: { ground: TILE.desert, border: TILE.sandstoneWall, wall: TILE.sandstoneWall, floor: TILE.sandFloor, plaza: TILE.cobble, feature: TILE.fountain },
};

/** Town look for a biome. */
const TOWN_THEME_BY_BIOME: Record<string, string> = {
    grassland: 'meadow', forest: 'meadow', hills: 'meadow', mountain: 'mountain', desert: 'desert', badlands: 'desert', swamp: 'swamp',
    coast: 'coast', volcanic: 'volcanic', tundra: 'tundra', jungle: 'jungle', blight: 'blight', crystal: 'crystal', dusk: 'dusk',
    lanternwood: 'meadow', siltsong: 'swamp', mirrorglass: 'crystal',
};

export const townThemeForBiome = (biome: string): TownTheme => TOWN_THEMES[TOWN_THEME_BY_BIOME[biome] ?? 'meadow'];

export interface Point {
    row: number;
    col: number;
}

export interface NpcSpec {
    name: string;
    type: string;
    row: number;
    col: number;
    wanders?: boolean;
    dir?: string;
    range?: string;
    behavior?: 'stationary' | 'wander' | 'guard' | 'patrol' | 'flee';
    detectionRadius?: number;
}

export interface ChestSpec {
    name: string;
    row: number;
    col: number;
    contentType: 'gold' | 'item' | 'gear';
    contents: number | string;
}

export interface WarpSpec {
    name: string;
    row: number;
    col: number;
    width?: number;
    height?: number;
    map: string;
    toRow: number;
    toCol: number;
    dir?: string;
}

/** A map being built: tiles, collision and objects. */
export class MapBuilder {

    readonly tiles: number[];
    readonly solid: boolean[];
    readonly warps: WarpSpec[] = [];
    readonly npcs: NpcSpec[] = [];
    readonly chests: ChestSpec[] = [];
    readonly talkAcross: Point[] = [];
    readonly properties: Record<string, string> = {};

    constructor(readonly width: number, readonly height: number, fill: number, solid: boolean) {
        this.tiles = new Array<number>(width * height).fill(fill);
        this.solid = new Array<boolean>(width * height).fill(solid);
    }

    inside(row: number, col: number): boolean {
        return row >= 0 && col >= 0 && row < this.height && col < this.width;
    }

    set(row: number, col: number, tile: number, solid: boolean) {
        if (this.inside(row, col)) {
            this.tiles[row * this.width + col] = tile;
            this.solid[row * this.width + col] = solid;
        }
    }

    get(row: number, col: number): number {
        return this.inside(row, col) ? this.tiles[row * this.width + col] : -1;
    }

    isSolid(row: number, col: number): boolean {
        return !this.inside(row, col) || this.solid[row * this.width + col];
    }

    rect(r0: number, c0: number, r1: number, c1: number, tile: number, solid: boolean) {
        for (let r = r0; r <= r1; r++) {
            for (let c = c0; c <= c1; c++) {
                this.set(r, c, tile, solid);
            }
        }
    }

    /** A free walkable tile with nothing on it. */
    isFree(row: number, col: number): boolean {
        return !this.isSolid(row, col) &&
            !this.npcs.some((n) => n.row === row && n.col === col) &&
            !this.chests.some((c) => c.row === row && c.col === col) &&
            !this.warps.some((w) => row >= w.row && row < w.row + (w.height ?? 1) && col >= w.col && col < w.col + (w.width ?? 1));
    }

    /** Builds Tiled map data. */
    build(): TiledMapData {
        const ts = 16;
        let id = 1;
        const prop = (name: string, value: string | number) => ({ name, type: 'string', value: String(value) });
        const warpObjs = this.warps.map((w) => ({
            id: id++, name: w.name, type: 'warp', x: w.col * ts, y: w.row * ts, width: (w.width ?? 1) * ts, height: (w.height ?? 1) * ts,
            rotation: 0, visible: true,
            properties: [ prop('map', w.map), prop('row', w.toRow), prop('col', w.toCol), ...w.dir ? [ prop('dir', w.dir) ] : [] ],
        }));
        const npcObjs = [
            ...this.npcs.map((n) => ({
                id: id++, name: n.name, type: 'npc', x: n.col * ts, y: n.row * ts, width: ts, height: ts, rotation: 0, visible: true,
                properties: [ prop('type', n.type.toLowerCase()), prop('wanders', n.wanders ? 'true' : 'false'),
                    ...n.dir ? [ prop('dir', n.dir) ] : [], ...n.range ? [ prop('range', n.range) ] : [],
                    ...n.behavior ? [ prop('behavior', n.behavior) ] : [],
                    ...n.detectionRadius !== undefined ? [ prop('detectionRadius', n.detectionRadius) ] : [] ],
            })),
            ...this.chests.map((c) => ({
                id: id++, name: c.name, type: 'chest', x: c.col * ts, y: c.row * ts, width: ts, height: ts, rotation: 0, visible: true,
                properties: [ prop('contentType', c.contentType), { name: 'contents', type: typeof c.contents === 'number' ? 'int' : 'string', value: c.contents } ],
            })),
            ...this.talkAcross.map((p) => ({
                id: id++, name: 'talkAcross', type: 'talkAcross', x: p.col * ts, y: p.row * ts, width: ts, height: ts, rotation: 0, visible: true,
                properties: [],
            })),
        ];
        const layer = (name: string, data: number[], lid: number) => ({
            data, height: this.height, width: this.width, id: lid, name, opacity: 1, type: 'tilelayer', visible: true, x: 0, y: 0,
        });
        const data = {
            compressionlevel: -1, width: this.width, height: this.height, infinite: false, orientation: 'orthogonal',
            renderorder: 'right-down', tiledversion: '1.11.2', version: '1.11', type: 'map', tilewidth: ts, tileheight: ts,
            nextlayerid: 6, nextobjectid: id,
            properties: Object.entries(this.properties).map(([ k, v ]) => prop(k, v)),
            tilesets: [ { firstgid: 1, source: 'tileset_tiles.json' }, { firstgid: COLLISION_GID, source: 'collision_tiles.json' } ],
            layers: [
                layer('tileLayer', this.tiles.map((t) => t + 1), 1),
                layer('collisionLayer', this.solid.map((s) => s ? COLLISION_GID : 0), 2),
                { draworder: 'topdown', id: 3, name: 'warpLayer', objects: warpObjs, opacity: 1, type: 'objectgroup', visible: true, x: 0, y: 0 },
                { draworder: 'topdown', id: 4, name: 'npcLayer', objects: npcObjs, opacity: 1, type: 'objectgroup', visible: true, x: 0, y: 0 },
            ],
        };
        return data as unknown as TiledMapData;
    }
}

/** Whether every target can be walked to from a start tile. */
export const allReachable = (b: MapBuilder, from: Point, targets: Point[]): boolean => {
    const seen = new Set<number>([ from.row * b.width + from.col ]);
    const queue = [ from ];
    while (queue.length) {
        const cur = queue.shift()!;
        for (const [ dr, dc ] of [ [ 1, 0 ], [ -1, 0 ], [ 0, 1 ], [ 0, -1 ] ]) {
            const r = cur.row + dr;
            const c = cur.col + dc;
            const k = r * b.width + c;
            if (!seen.has(k) && !b.isSolid(r, c)) {
                seen.add(k);
                queue.push({ row: r, col: c });
            }
        }
    }
    return targets.every((t) => seen.has(t.row * b.width + t.col));
};

/**
 * Places a solid tile only if it keeps every target reachable from `from`; returns whether it was placed.
 */
export const placeSolidSafely = (b: MapBuilder, row: number, col: number, tile: number, from: Point, targets: Point[]): boolean => {
    if (!b.inside(row, col) || b.isSolid(row, col)) {
        return false;
    }
    const prevTile = b.get(row, col);
    b.set(row, col, tile, true);
    if (allReachable(b, from, targets)) {
        return true;
    }
    b.set(row, col, prevTile, false);
    return false;
};

interface Room {
    r0: number;
    c0: number;
    r1: number;
    c1: number;
}

const center = (room: Room): Point => ({ row: Math.floor((room.r0 + room.r1) / 2), col: Math.floor((room.c0 + room.c1) / 2) });

export interface FloorPlan {
    builder: MapBuilder;
    rooms: Room[];
    up: Point;
    down: Point;
    rng: Rng;
}

/**
 * Carves a rooms-and-corridors floor. `up` is in the first room, `down` in the last one.
 */
export const carveFloor = (seed: string, width: number, height: number, theme: Theme, roomCount: number, wide = false): FloorPlan => {
    const rng = seededRng(hashString(seed));
    const b = new MapBuilder(width, height, theme.wall, true);
    const rooms: Room[] = [];
    for (let tries = 0; tries < 400 && rooms.length < roomCount; tries++) {
        const h = 4 + Math.floor(rng() * 4);
        const w = 5 + Math.floor(rng() * 6);
        const r0 = 2 + Math.floor(rng() * (height - h - 4));
        const c0 = 2 + Math.floor(rng() * (width - w - 4));
        const room = { r0, c0, r1: r0 + h - 1, c1: c0 + w - 1 };
        if (rooms.some((o) => room.r0 - 2 <= o.r1 && room.r1 + 2 >= o.r0 && room.c0 - 2 <= o.c1 && room.c1 + 2 >= o.c0)) {
            continue;
        }
        rooms.push(room);
    }
    // order rooms into a winding path: nearest-neighbour from the left-most room
    rooms.sort((a, z) => a.c0 - z.c0);
    const ordered: Room[] = [ rooms.shift()! ];
    while (rooms.length) {
        const last = center(ordered[ordered.length - 1]);
        rooms.sort((a, z) => {
            const ca = center(a);
            const cz = center(z);
            return Math.abs(ca.row - last.row) + Math.abs(ca.col - last.col) - (Math.abs(cz.row - last.row) + Math.abs(cz.col - last.col));
        });
        ordered.push(rooms.shift()!);
    }
    for (const room of ordered) {
        b.rect(room.r0, room.c0, room.r1, room.c1, theme.floor, false);
    }
    const corridor = (a: Point, z: Point) => {
        let { row, col } = a;
        const horizFirst = rng() < 0.5;
        const stepCol = () => {
            while (col !== z.col) {
                b.set(row, col, theme.floor, false);
                if (wide) {
                    b.set(row + 1, col, theme.floor, false);
                }
                col += z.col > col ? 1 : -1;
            }
        };
        const stepRow = () => {
            while (row !== z.row) {
                b.set(row, col, theme.floor, false);
                if (wide) {
                    b.set(row, col + 1, theme.floor, false);
                }
                row += z.row > row ? 1 : -1;
            }
        };
        if (horizFirst) {
            stepCol();
            stepRow();
        } else {
            stepRow();
            stepCol();
        }
        b.set(row, col, theme.floor, false);
    };
    for (let i = 1; i < ordered.length; i++) {
        corridor(center(ordered[i - 1]), center(ordered[i]));
    }
    // one extra loop for variety
    if (ordered.length > 3) {
        corridor(center(ordered[0]), center(ordered[Math.floor(ordered.length / 2)]));
    }
    // hazards and decor (never on corridors' room centres)
    for (const room of ordered.slice(1)) {
        if (theme.hazard && rng() < 0.6) {
            const r = room.r0 + 1 + Math.floor(rng() * Math.max(1, room.r1 - room.r0 - 1));
            const c = room.c0 + 1 + Math.floor(rng() * Math.max(1, room.c1 - room.c0 - 1));
            const solidHazard = theme.hazard === TILE.lava;
            b.set(r, c, theme.hazard, solidHazard && false);
        }
    }
    const up = center(ordered[0]);
    const down = center(ordered[ordered.length - 1]);
    const centers = ordered.map(center);
    for (const room of ordered.slice(1)) {
        if (theme.decor && room.r1 - room.r0 >= 4 && room.c1 - room.c0 >= 5) {
            const d = theme.decor[Math.floor(rng() * theme.decor.length)];
            placeSolidSafely(b, room.r0, room.c0, d, up, centers);
            placeSolidSafely(b, room.r0, room.c1, d, up, centers);
        }
    }
    return { builder: b, rooms: ordered, up, down, rng };
};

/** A random free tile inside one of the rooms (skipping the first `skip` rooms). */
export const freeSpotInRooms = (plan: FloorPlan, skip = 1): Point | undefined => {
    const { rooms, builder, rng } = plan;
    for (let tries = 0; tries < 80; tries++) {
        const room = rooms[skip + Math.floor(rng() * Math.max(1, rooms.length - skip))] ?? rooms[rooms.length - 1];
        const row = room.r0 + Math.floor(rng() * (room.r1 - room.r0 + 1));
        const col = room.c0 + Math.floor(rng() * (room.c1 - room.c0 + 1));
        if (builder.isFree(row, col) && builder.get(row, col) !== TILE.stairsUp && builder.get(row, col) !== TILE.stairsDown) {
            return { row, col };
        }
    }
    return undefined;
};

/** A free tile next to a point (for NPC guards beside stairs etc.). */
export const freeNeighbour = (b: MapBuilder, p: Point): Point | undefined => {
    for (const [ dr, dc ] of [ [ 1, 0 ], [ 0, 1 ], [ 0, -1 ], [ -1, 0 ], [ 1, 1 ], [ -1, -1 ], [ 1, -1 ], [ -1, 1 ] ]) {
        if (b.isFree(p.row + dr, p.col + dc)) {
            return { row: p.row + dr, col: p.col + dc };
        }
    }
    return undefined;
};

// ---------------------------------------------------------------------------------------- towns

export type BuildingKind = 'inn' | 'weapons' | 'armor' | 'items' | 'shrine' | 'house' | 'gate';

export interface BuildingSpec {
    kind: BuildingKind;
    /** Name of the NPC who works there (behind the counter). */
    keeper?: string;
    keeperType?: string;
}

export interface TownPlan {
    builder: MapBuilder;
    entry: Point;
    /** Free spots in the plaza for villagers. */
    plaza: Point[];
}

const SIGN: Partial<Record<BuildingKind, number>> = {
    inn: TILE.signInn, weapons: TILE.signWeapons, armor: TILE.signArmor, items: TILE.signItems, shrine: TILE.lanternPost,
    gate: TILE.statue,
};

/**
 * Builds a walled town with a plaza and up to six buildings around it. Exits on every edge
 * warp back to `exit` on the overworld.
 */
export const buildTown = (seed: string, theme: TownTheme, buildings: BuildingSpec[], exit: { map: string; row: number; col: number }): TownPlan => {
    const rng = seededRng(hashString(seed));
    const W = 34;
    const H = 30;
    const b = new MapBuilder(W, H, theme.ground, false);
    // border ring with four gates
    for (let c = 0; c < W; c++) {
        b.set(0, c, theme.border, true);
        b.set(H - 1, c, theme.border, true);
    }
    for (let r = 0; r < H; r++) {
        b.set(r, 0, theme.border, true);
        b.set(r, W - 1, theme.border, true);
    }
    const midC = Math.floor(W / 2);
    const midR = Math.floor(H / 2);
    for (const c of [ midC - 1, midC, midC + 1 ]) {
        b.set(0, c, theme.plaza, false);
        b.set(H - 1, c, theme.plaza, false);
    }
    for (const r of [ midR - 1, midR, midR + 1 ]) {
        b.set(r, 0, theme.plaza, false);
        b.set(r, W - 1, theme.plaza, false);
    }
    b.warps.push({ name: 'exitNorth', row: 0, col: midC - 1, width: 3, height: 1, map: exit.map, toRow: exit.row, toCol: exit.col, dir: 'south' });
    b.warps.push({ name: 'exitSouth', row: H - 1, col: midC - 1, width: 3, height: 1, map: exit.map, toRow: exit.row, toCol: exit.col, dir: 'south' });
    b.warps.push({ name: 'exitWest', row: midR - 1, col: 0, width: 1, height: 3, map: exit.map, toRow: exit.row, toCol: exit.col, dir: 'south' });
    b.warps.push({ name: 'exitEast', row: midR - 1, col: W - 1, width: 1, height: 3, map: exit.map, toRow: exit.row, toCol: exit.col, dir: 'south' });
    // streets
    b.rect(1, midC - 1, H - 2, midC + 1, theme.plaza, false);
    b.rect(midR - 1, 1, midR + 1, W - 2, theme.plaza, false);
    // plaza and its feature
    b.rect(midR - 3, midC - 4, midR + 3, midC + 4, theme.plaza, false);
    b.set(midR, midC, theme.feature, true);
    // scattered greenery
    for (let i = 0; i < 18; i++) {
        const r = 1 + Math.floor(rng() * (H - 2));
        const c = 1 + Math.floor(rng() * (W - 2));
        if (b.get(r, c) === theme.ground) {
            b.set(r, c, rng() < 0.5 ? TILE.flowerBed : theme.border === TILE.water ? TILE.barrels : theme.border, true);
        }
    }
    // building slots: 3 above the east-west street, 3 below
    const slots: Point[] = [
        { row: 2, col: 2 }, { row: 2, col: 12 }, { row: 2, col: 23 },
        { row: 18, col: 2 }, { row: 18, col: 12 }, { row: 18, col: 23 },
    ];
    // keep slots clear of the north-south street
    const bw = 9;
    const bh = 8;
    buildings.slice(0, slots.length).forEach((spec, i) => {
        const s = slots[i];
        let c0 = s.col;
        if (c0 <= midC + 1 && c0 + bw - 1 >= midC - 1) {
            c0 = c0 < midC ? midC - 2 - bw : midC + 2;
        }
        const r0 = s.row;
        const r1 = r0 + bh - 1;
        const c1 = c0 + bw - 1;
        b.rect(r0, c0, r1, c1, theme.wall, true);
        b.rect(r0 + 1, c0 + 1, r1 - 1, c1 - 1, theme.floor, false);
        // door faces the street
        const doorRow = i < 3 ? r1 : r0;
        const doorCol = c0 + Math.floor(bw / 2);
        b.set(doorRow, doorCol, theme.floor, false);
        const sign = SIGN[spec.kind];
        if (sign !== undefined) {
            b.set(doorRow, doorCol - 1, sign, true);
        }
        // path from the door to the street
        const step = i < 3 ? 1 : -1;
        for (let r = doorRow + step; r >= 1 && r <= H - 2 && Math.abs(r - midR) > 1; r += step) {
            if (!b.isSolid(r, doorCol) || b.get(r, doorCol) === theme.ground || b.get(r, doorCol) === TILE.flowerBed) {
                b.set(r, doorCol, theme.plaza, false);
            }
        }
        // interior
        const innerTop = r0 + 1;
        const innerBottom = r1 - 1;
        const backRow = i < 3 ? innerTop : innerBottom;
        const counterRow = i < 3 ? innerTop + 1 : innerBottom - 1;
        if (spec.kind === 'house') {
            b.set(backRow, c0 + 1, TILE.bed, true);
            b.set(backRow, c1 - 1, TILE.bookshelf, true);
            b.set(counterRow + (i < 3 ? 1 : -1), c0 + 2, TILE.table, true);
        } else {
            for (let c = c0 + 2; c <= c1 - 2; c++) {
                b.set(counterRow, c, TILE.counter, true);
                b.talkAcross.push({ row: counterRow, col: c });
            }
            if (spec.kind === 'inn') {
                b.set(backRow, c0 + 1, TILE.bed, true);
                b.set(backRow, c1 - 1, TILE.bed, true);
            } else if (spec.kind === 'shrine') {
                b.set(backRow, c0 + 1, TILE.lanternPost, true);
                b.set(backRow, c1 - 1, TILE.lanternPost, true);
            } else if (spec.kind === 'weapons' || spec.kind === 'armor') {
                b.set(backRow, c0 + 1, TILE.barrels, true);
                b.set(backRow, c1 - 1, TILE.hearth, true);
            } else {
                b.set(backRow, c0 + 1, TILE.bookshelf, true);
                b.set(backRow, c1 - 1, TILE.barrels, true);
            }
            if (spec.keeper) {
                b.npcs.push({ name: spec.keeper, type: spec.keeperType ?? 'merchant_green', row: backRow, col: doorCol, wanders: false,
                    dir: i < 3 ? 'south' : 'north' });
            }
        }
    });
    const plaza: Point[] = [];
    for (let r = midR - 3; r <= midR + 3; r++) {
        for (let c = midC - 4; c <= midC + 4; c++) {
            if (b.isFree(r, c) && (r !== midR || Math.abs(c - midC) > 1)) {
                plaza.push({ row: r, col: c });
            }
        }
    }
    // shuffle plaza spots deterministically
    for (let i = plaza.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [ plaza[i], plaza[j] ] = [ plaza[j], plaza[i] ];
    }
    return { builder: b, entry: { row: H - 2, col: midC }, plaza };
};

/** A single big arena room (trials). */
export const buildArena = (seed: string, theme: Theme): FloorPlan => {
    const rng = seededRng(hashString(seed));
    const W = 26;
    const H = 22;
    const b = new MapBuilder(W, H, theme.wall, true);
    b.rect(2, 2, H - 3, W - 3, theme.floor, false);
    for (const [ r, c ] of [ [ 4, 4 ], [ 4, W - 5 ], [ H - 5, 4 ], [ H - 5, W - 5 ] ]) {
        b.set(r, c, theme.decor?.[0] ?? TILE.pillar, true);
    }
    const room = { r0: 2, c0: 2, r1: H - 3, c1: W - 3 };
    return { builder: b, rooms: [ room ], up: { row: H - 4, col: Math.floor(W / 2) }, down: { row: 3, col: Math.floor(W / 2) }, rng };
};
