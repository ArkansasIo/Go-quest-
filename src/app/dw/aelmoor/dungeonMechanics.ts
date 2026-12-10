/**
 * Seeded environmental set-pieces for dungeons, raids, towers, trials and rifts.
 *
 * This module lays out readable trap lanes, machinery, switches, runic devices and
 * environmental hazards without blocking the only route through a generated floor.
 */
import { hashString, seededRng } from '../systems/rng';
import { MapBuilder, Point, TILE, Theme } from './procgen';

export type DungeonMechanicKind =
    | 'pressurePlate' | 'spikeLane' | 'flameJet' | 'crusher'
    | 'rotatingBlades' | 'steamVent' | 'floodgate' | 'runeLock'
    | 'gearEngine' | 'soulConduit' | 'crystalReactor' | 'wardPylon';

export interface DungeonMechanic {
    id: string;
    kind: DungeonMechanicKind;
    title: string;
    description: string;
    row: number;
    col: number;
    roomIndex: number;
    difficulty: number;
}

export interface MechanicPlan {
    mechanics: DungeonMechanic[];
    /** Tiles used by each set-piece, all cosmetic/walkable until the runtime hazard system handles them. */
    hazardTiles: Point[];
}

export interface MechanicOptions {
    content: 'dungeon' | 'raid' | 'tower' | 'trial' | 'rift';
    floor?: number;
    intensity?: number;
}

const COMMON: DungeonMechanicKind[] = [ 'pressurePlate', 'spikeLane', 'flameJet', 'crusher', 'rotatingBlades', 'steamVent' ];
const MACHINES: DungeonMechanicKind[] = [ 'floodgate', 'gearEngine', 'soulConduit', 'crystalReactor', 'wardPylon', 'runeLock' ];

const DETAILS: Record<DungeonMechanicKind, { title: string; description: string; tile: number }> = {
    [ 'pressurePlate' ]: { title: 'Pressure Plate Array', description: 'A linked floor plate sequence. Read the lit markers and cross only when the mechanism resets.', tile: TILE.door },
    [ 'spikeLane' ]: { title: 'Retracting Spike Lane', description: 'Rows of concealed spikes cycle up and down. Watch the warning marks and cross during the safe interval.', tile: TILE.barrierFloor },
    [ 'flameJet' ]: { title: 'Flame Jet Turbines', description: 'Ancient vents sweep fire across the passage in timed bursts. The side alcoves provide temporary cover.', tile: TILE.hearth },
    crusher: { title: 'Pendulum Crusher', description: 'A heavy stone head sweeps the marked lane. Bait its strike, evade, then pass while it recovers.', tile: TILE.pillar },
    [ 'rotatingBlades' ]: { title: 'Rotating Blade Assembly', description: 'A gear-driven blade ring guards the chamber. Circle with its rotation and use the central safe pocket.', tile: TILE.statue },
    [ 'steamVent' ]: { title: 'Pressure Steam Vents', description: 'Boilers release scalding steam in alternating bursts. The pipe lights indicate which vent fires next.', tile: TILE.hearth },
    floodgate: { title: 'Floodgate Control', description: 'A crank wheel controls a water channel. Redirect the current to reveal a route and uncover a submerged cache.', tile: TILE.waterChannel },
    [ 'gearEngine' ]: { title: 'Ancient Gear Engine', description: 'Three interlocked gears must be aligned. The machine can open sealed passages or awaken its guardian.', tile: TILE.barrels },
    [ 'soulConduit' ]: { title: 'Soul Conduit Network', description: 'A conduit transfers energy between pylons. Break the correct sequence to disable the ward before the chamber guardian.', tile: TILE.altar },
    [ 'crystalReactor' ]: { title: 'Crystal Reactor', description: 'The reactor pulses in a repeating pattern. Its exposed core is vulnerable only between energy surges.', tile: TILE.crystals },
    [ 'wardPylon' ]: { title: 'Arcane Ward Pylons', description: 'Linked pylons sustain a barrier. Disable their anchors in sequence to suppress the room-wide ward.', tile: TILE.lanternPost },
    [ 'runeLock' ]: { title: 'Runic Lock Console', description: 'A rotating rune lock protects a cache. Match the symbols and the vault opens; force it and call its sentinel.', tile: TILE.pagePedestal },
};

const patternFor = (kind: DungeonMechanicKind): Point[] => {
    switch (kind) {
        case 'spikeLane':
        case 'flameJet':
        case 'steamVent':
        case 'floodgate':
            return [ { row: 0, col: -2 }, { row: 0, col: -1 }, { row: 0, col: 1 }, { row: 0, col: 2 } ];
        case 'crusher':
        case 'rotatingBlades':
            return [ { row: -1, col: -1 }, { row: -1, col: 1 }, { row: 1, col: -1 }, { row: 1, col: 1 } ];
        case 'gearEngine':
        case 'soulConduit':
        case 'crystalReactor':
        case 'wardPylon':
            return [ { row: -1, col: 0 }, { row: 0, col: -1 }, { row: 0, col: 1 }, { row: 1, col: 0 } ];
        default:
            return [ { row: -1, col: 0 }, { row: 0, col: -1 }, { row: 0, col: 1 } ];
    }
};

/**
 * Adds a seeded set of environmental mechanics to the existing room graph.
 * Entrance, exit and boss rooms are skipped by default so the critical path remains fair.
 */
export const placeDungeonMechanics = (
    seed: string,
    theme: Theme,
    rooms: readonly { r0: number; c0: number; r1: number; c1: number; role?: string }[],
    builder: MapBuilder,
    options: MechanicOptions,
): MechanicPlan => {
    const rng = seededRng(hashString(`dungeon-mechanics:${seed}`));
    const floor = Math.max(1, options.floor ?? 1);
    const intensity = Math.max(1, options.intensity ?? 1);
    const eligible = rooms.map((room, index) => ({ room, index })).filter(({ room, index }) =>
        (options.content === 'trial' || options.content === 'tower') && rooms.length === 1 ? room.r1 - room.r0 >= 7 && room.c1 - room.c0 >= 7 :
            index > 0 && index < rooms.length - 1 && room.role !== 'boss' && room.role !== 'final' && room.role !== 'entrance');
    const count = Math.min(eligible.length, options.content === 'raid' ? 3 + Math.min(2, Math.floor(intensity / 3)) :
        options.content === 'trial' ? 2 : options.content === 'tower' ? 1 + (floor % 5 === 0 ? 2 : 0) :
            options.content === 'rift' ? 2 : 1 + (floor % 3 === 0 ? 1 : 0));
    const mechanics: DungeonMechanic[] = [];
    const hazardTiles: Point[] = [];
    const used = new Set<string>();
    for (let i = 0; i < count; i++) {
        const candidate = eligible[(i + Math.floor(rng() * eligible.length)) % eligible.length];
        if (!candidate) continue;
        const room = candidate.room;
        // Larger rooms retain a two-tile buffer; compact rooms use one tile so
        // generated mechanics remain placeable without consuming their walkable core.
        const rowMargin = room.r1 - room.r0 >= 7 ? 2 : 1;
        const colMargin = room.c1 - room.c0 >= 7 ? 2 : 1;
        const minRow = room.r0 + rowMargin, maxRow = room.r1 - rowMargin;
        const minCol = room.c0 + colMargin, maxCol = room.c1 - colMargin;
        if (minRow > maxRow || minCol > maxCol) continue;
        let spot: Point | undefined;
        for (let attempt = 0; attempt < 24; attempt++) {
            const row = options.content === 'trial' && rooms.length === 1 ? Math.floor((minRow + maxRow) / 2) : minRow + Math.floor(rng() * (maxRow - minRow + 1));
            const col = options.content === 'trial' && rooms.length === 1 ? minCol + 2 : minCol + Math.floor(rng() * (maxCol - minCol + 1));
            const key = `${row},${col}`;
            if (builder.isFree(row, col) && !used.has(key)) {
                spot = { row, col };
                used.add(key);
                break;
            }
        }
        if (!spot) {
            const center = { row: Math.floor((room.r0 + room.r1) / 2), col: Math.floor((room.c0 + room.c1) / 2) };
            const centerKey = `${center.row},${center.col}`;
            if (builder.isFree(center.row, center.col) && !used.has(centerKey)) {
                spot = center;
                used.add(centerKey);
            }
        }
        if (!spot) continue;
        const pool = options.content === 'raid' || options.content === 'trial' || options.content === 'tower' ? MACHINES : [ ...COMMON, ...MACHINES ];
        const kind = pool[Math.floor(rng() * pool.length)];
        const detail = DETAILS[kind];
        const id = `${options.content}_mechanic_${floor}_${i}`;
        const mechanic = { id, kind, title: detail.title, description: detail.description, ...spot, roomIndex: candidate.index, difficulty: Math.max(1, floor + intensity) };
        mechanics.push(mechanic);
        for (const offset of patternFor(kind)) {
            const row = spot.row + offset.row, col = spot.col + offset.col;
            if (!builder.inside(row, col) || builder.isSolid(row, col)) continue;
            // The marker is deliberately walkable: no generated obstacle can seal a route.
            builder.set(row, col, theme.hazard ?? detail.tile, false);
            hazardTiles.push({ row, col });
        }
        // Use a familiar NPC sprite as the visible engineer/console interaction point.
        builder.npcs.push({ name: id, type: kind.includes('rune') || kind.includes('soul') ? 'man_blue' : 'stonekin',
            row: spot.row, col: spot.col, wanders: false, behavior: 'stationary' });
    }
    builder.properties.dungeonMechanics = String(mechanics.length);
    builder.properties.mechanicTypes = mechanics.map((m) => m.kind).join(',');
    return { mechanics, hazardTiles };
};
