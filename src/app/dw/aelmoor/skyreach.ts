/**
 * SKYREACH, the floating fortress (docs/SKYREACH.md): an island of stone drifting high over
 * the heart of Aelmoor, carrying fifty stacked floors. Each floor is a world of its own: a
 * small sky-town around the arrival gate, open fields with monsters, and a labyrinth whose
 * heart holds the floor's guardian and the stairs to the floor above.
 *
 * The floors come in five tiers of ten (verdant, sunscorched, frozen, crystal and starfall),
 * climbing from level 16 to 720. Beating a guardian unlocks the next floor for good; the
 * gatekeeper on every floor sends thee to any floor already reached, or back to the ground.
 *
 * Everything here is pure and seeded per floor.
 */
import { hashString, pick, seededRng } from '../systems/rng';
import { MapBuilder, Point, TILE, allReachable, placeSolidSafely } from './procgen';

export const SKY_FLOORS = 50;
export const SKY_NAME = 'SKYREACH';
/** Hero level needed to ride the sky anchor up. */
export const SKY_UNLOCK_LEVEL = 5;

/** Where the sky anchor stands on the overworld (the fortress floats above it). */
export const SKY_ANCHOR = { row: 82, col: 100 };

export const skyMapName = (floor: number): string => `sky${floor}`;

export const parseSkyMap = (name: string): number | undefined => {
    const m = /^sky(\d+)$/.exec(name);
    const floor = m ? parseInt(m[1], 10) : NaN;
    return floor >= 1 && floor <= SKY_FLOORS ? floor : undefined;
};

/** Content level (1-720) of a floor. */
export const skyLevel = (floor: number): number => Math.min(720, Math.round(16 + (floor - 1) * 14.37));

export const skyFlag = (floor: number): string => `sky:${floor}`;

/** Highest floor the hero may travel to: floor 1, plus one past every guardian beaten in a row. */
export const highestSkyFloor = (flags: readonly string[]): number => {
    let f = 1;
    while (f < SKY_FLOORS && flags.includes(skyFlag(f))) {
        f++;
    }
    return f;
};

export const skyCleared = (flags: readonly string[]): boolean => flags.includes(skyFlag(SKY_FLOORS));

// ------------------------------------------------------------------------------ tiers

export interface SkyTier {
    id: string;
    name: string;
    ground: number;
    decor: number[];
    mazeFloor: number;
    mazeWall: number;
    backdrop: string;
    music: string;
    /** Words for guardian names. */
    adjectives: string[];
}

export const SKY_TIERS: SkyTier[] = [
    { id: 'verdant', name: 'VERDANT TIERS', ground: TILE.meadow, decor: [ TILE.forest, TILE.flowerBed, TILE.hills ], mazeFloor: TILE.mudFloor,
        mazeWall: TILE.mossyWall, backdrop: 'forest', music: 'MUSIC_FIELD_ELDERWOOD', adjectives: [ 'MOSSBACK', 'GREENHORN', 'THORNED', 'BLOOMING', 'WILDROOT' ] },
    { id: 'sun', name: 'SUNSCORCHED TIERS', ground: TILE.desert, decor: [ TILE.hills, TILE.pillar, TILE.statue ], mazeFloor: TILE.sandFloor,
        mazeWall: TILE.sandstoneWall, backdrop: 'desert', music: 'MUSIC_FIELD_SANDSPIRE', adjectives: [ 'SUNFORGED', 'DUNE', 'GILDED', 'SCORCHING', 'MIRAGE' ] },
    { id: 'frozen', name: 'FROZEN TIERS', ground: TILE.snow, decor: [ TILE.snowForest, TILE.ice, TILE.hills ], mazeFloor: TILE.iceFloor,
        mazeWall: TILE.iceWall, backdrop: 'tundra', music: 'MUSIC_FIELD_FROSTMARCH', adjectives: [ 'RIMEBOUND', 'GLACIAL', 'FROSTFANG', 'HOARFROST', 'WINTER' ] },
    { id: 'crystal', name: 'CRYSTAL TIERS', ground: TILE.crystalFloor, decor: [ TILE.crystals, TILE.pillar, TILE.statue ], mazeFloor: TILE.crystalFloor,
        mazeWall: TILE.crystalWall, backdrop: 'crystal', music: 'MUSIC_FIELD_SILVERHAVEN', adjectives: [ 'PRISMATIC', 'SHARDBORN', 'GLITTERING', 'RESONANT', 'FACETED' ] },
    { id: 'starfall', name: 'STARFALL TIERS', ground: TILE.duskGround, decor: [ TILE.duskForest, TILE.lanternPost, TILE.crystals ], mazeFloor: TILE.duskFloor,
        mazeWall: TILE.duskWall, backdrop: 'dusk', music: 'MUSIC_OVERWORLD_DUSK', adjectives: [ 'STARFALLEN', 'VOIDWING', 'ECLIPSE', 'COMETBORN', 'NIGHTCROWN' ] },
];

export const tierForFloor = (floor: number): SkyTier => SKY_TIERS[Math.min(SKY_TIERS.length - 1, Math.floor((floor - 1) / 10))];

const GUARDIAN_KINDS = [ 'COLOSSUS', 'WARDEN', 'BEHEMOTH', 'SENTINEL', 'WYRM', 'KNIGHT', 'HYDRA', 'GOLEM', 'REVENANT', 'SERAPH', 'CHIMERA', 'TITAN' ];

/** The guardian of a floor (floor 50: the fortress's sovereign). */
export const skyGuardianName = (floor: number): string => {
    if (floor === SKY_FLOORS) {
        return 'THE SKY SOVEREIGN';
    }
    const rng = seededRng(hashString(`skyguardian:${floor}`));
    const tier = tierForFloor(floor);
    return `${pick(rng, tier.adjectives)} ${pick(rng, GUARDIAN_KINDS)}`;
};

/** Every tenth floor's guardian is a tier lord: tougher, with better loot and a title. */
export const isTierLord = (floor: number): boolean => floor % 10 === 0;

export const skyTitle = (floor: number): string | undefined => {
    if (floor === SKY_FLOORS) {
        return 'Sovereign of the Sky';
    }
    return isTierLord(floor) ? `Conqueror of the ${tierForFloor(floor).name.replace(' TIERS', '').toLowerCase().replace(/^./, (c) => c.toUpperCase())} Tier` : undefined;
};

/** First-clear rewards for a floor's guardian. */
export const skyReward = (floor: number): { gold: number; valor: number } => ({
    gold: Math.round(200 + floor * 60 * (isTierLord(floor) ? 2 : 1)),
    valor: isTierLord(floor) ? 25 : 8,
});

// ------------------------------------------------------------------------------ layout

export const SKY_W = 44;
export const SKY_H = 42;

/** Fixed spots on every floor. */
export const SKY_SPOTS = {
    entry: { row: 32, col: 22 },
    down: { row: 35, col: 22 },
    gatekeeper: { row: 33, col: 20 },
    innkeeper: { row: 33, col: 24 },
    merchant: { row: 31, col: 18 },
    herald: { row: 31, col: 26 },
    mazeGate: { row: 19, col: 22 },
    up: { row: 6, col: 22 },
} as const;

const MAZE = { r0: 5, c0: 9, r1: 19, c1: 35 };

export interface SkyPlan {
    builder: MapBuilder;
    chests: Point[];
}

/**
 * Builds a floor: sky all around (solid), an island of the tier's ground, the sky-town plaza
 * at the bottom, decor scattered on the fields, and a labyrinth at the top with the
 * guardian's chamber at its heart.
 */
export const planSkyFloor = (floor: number): SkyPlan => {
    const tier = tierForFloor(floor);
    const rng = seededRng(hashString(`skyfloor:${floor}`));
    const b = new MapBuilder(SKY_W, SKY_H, TILE.water, true);

    // the island: a ragged ellipse
    const cy = 21;
    const cx = 22;
    for (let r = 0; r < SKY_H; r++) {
        const dy = (r - cy) / 19.5;
        if (Math.abs(dy) > 1) {
            continue;
        }
        const half = Math.floor(20.5 * Math.sqrt(1 - dy * dy)) - (rng() < 0.4 ? 1 : 0);
        for (let c = cx - half; c <= cx + half; c++) {
            if (b.inside(r, c)) {
                b.set(r, c, tier.ground, false);
            }
        }
    }

    // the labyrinth: a walled block, carved as a perfect maze (recursive backtracker)
    b.rect(MAZE.r0, MAZE.c0, MAZE.r1, MAZE.c1, tier.mazeWall, true);
    const cellsH = (MAZE.r1 - MAZE.r0) / 2;
    const cellsW = (MAZE.c1 - MAZE.c0) / 2;
    const seen = new Set<number>();
    const stack: [number, number][] = [ [ cellsH - 1, Math.floor(cellsW / 2) ] ];
    const cell = (i: number, j: number): Point => ({ row: MAZE.r0 + 1 + i * 2, col: MAZE.c0 + 1 + j * 2 });
    seen.add(stack[0][0] * 100 + stack[0][1]);
    b.set(cell(stack[0][0], stack[0][1]).row, cell(stack[0][0], stack[0][1]).col, tier.mazeFloor, false);
    const deadEnds: Point[] = [];
    while (stack.length) {
        const [ i, j ] = stack[stack.length - 1];
        const options = ([ [ 1, 0 ], [ -1, 0 ], [ 0, 1 ], [ 0, -1 ] ] as [number, number][])
            .map(([ di, dj ]) => [ i + di, j + dj ] as [number, number])
            .filter(([ ni, nj ]) => ni >= 0 && nj >= 0 && ni < cellsH && nj < cellsW && !seen.has(ni * 100 + nj));
        if (!options.length) {
            if (stack.length > 1) {
                deadEnds.push(cell(i, j));
            }
            stack.pop();
            continue;
        }
        const [ ni, nj ] = options[Math.floor(rng() * options.length)];
        const a = cell(i, j);
        const c2 = cell(ni, nj);
        b.set((a.row + c2.row) / 2, (a.col + c2.col) / 2, tier.mazeFloor, false);
        b.set(c2.row, c2.col, tier.mazeFloor, false);
        seen.add(ni * 100 + nj);
        stack.push([ ni, nj ]);
    }
    // a few extra openings so the maze has loops
    for (let k = 0; k < 6; k++) {
        const r = MAZE.r0 + 2 + Math.floor(rng() * (cellsH - 1)) * 2;
        const c = MAZE.c0 + 1 + Math.floor(rng() * cellsW) * 2;
        if (r < MAZE.r1 && b.inside(r, c)) {
            b.set(r, c, tier.mazeFloor, false);
        }
    }
    // the guardian's chamber at the top of the maze, and the gate at the bottom
    b.rect(MAZE.r0 + 1, 18, MAZE.r0 + 3, 26, TILE.templeFloor, false);
    b.set(SKY_SPOTS.up.row, SKY_SPOTS.up.col, TILE.stairsUp, false);
    b.set(SKY_SPOTS.mazeGate.row, SKY_SPOTS.mazeGate.col, tier.mazeFloor, false);
    b.set(SKY_SPOTS.mazeGate.row + 1, SKY_SPOTS.mazeGate.col, TILE.path, false);

    // the sky-town plaza
    b.rect(30, 16, 36, 28, TILE.cobble, false);
    b.set(34, 22, TILE.fountain, true);
    for (const [ r, c ] of [ [ 30, 16 ], [ 30, 28 ], [ 36, 16 ], [ 36, 28 ] ]) {
        b.set(r, c, TILE.lanternPost, true);
    }
    b.set(SKY_SPOTS.down.row, SKY_SPOTS.down.col, TILE.stairsDown, false);
    // a path from the plaza to the labyrinth gate
    for (let r = SKY_SPOTS.mazeGate.row + 1; r < 30; r++) {
        b.set(r, 22, TILE.path, false);
    }

    // decor on the fields, never blocking the way
    const keep: Point[] = [ SKY_SPOTS.mazeGate, SKY_SPOTS.up, SKY_SPOTS.down, SKY_SPOTS.gatekeeper, SKY_SPOTS.innkeeper, SKY_SPOTS.merchant, SKY_SPOTS.herald ];
    for (let k = 0; k < 70; k++) {
        const r = 20 + Math.floor(rng() * 18);
        const c = 2 + Math.floor(rng() * (SKY_W - 4));
        const inPlaza = r >= 29 && r <= 37 && c >= 15 && c <= 29;
        if (!inPlaza && b.get(r, c) === tier.ground) {
            placeSolidSafely(b, r, c, pick(rng, tier.decor), SKY_SPOTS.entry, keep);
        }
    }
    // chests: two in the fields, one in a far dead end of the maze
    const chests: Point[] = [];
    for (let k = 0; k < 40 && chests.length < 2; k++) {
        const r = 21 + Math.floor(rng() * 9);
        const c = 4 + Math.floor(rng() * (SKY_W - 8));
        if (b.isFree(r, c) && b.get(r, c) === tier.ground && Math.abs(c - 22) > 2) {
            chests.push({ row: r, col: c });
        }
    }
    const far = deadEnds.filter((p) => p.row > MAZE.r0 + 4).sort((p, q) => Math.abs(q.col - 22) - Math.abs(p.col - 22))[0] as Point | undefined;
    if (far) {
        chests.push(far);
    }
    return { builder: b, chests };
};

/** Whether the floor's key spots can all be reached from the arrival point (used by tests). */
export const skyFloorConnected = (plan: SkyPlan): boolean =>
    allReachable(plan.builder, SKY_SPOTS.entry, [ SKY_SPOTS.up, SKY_SPOTS.down, SKY_SPOTS.mazeGate, ...plan.chests ]);
