/**
 * Designed layouts for dungeon and raid floors, in the style of an MMO instance: an
 * entrance, trash halls, a boss room at the end of each wing, side vaults and a final
 * chamber with the last boss at the far end.
 *
 * A layout is a small graph of rooms placed on a coarse grid of cells, then carved with
 * corridors along the graph's edges. Three styles exist:
 *
 * * spine - one central hall runs from the entrance to the final chamber; wings branch
 *   off to either side, nearest boss first.
 * * hub - a courtyard behind the entrance with wings to the west, east and north; the
 *   final chamber lies past the northern wing (raids).
 * * serpent - a winding descent through rooms, with a boss at the end of each turn.
 *
 * Like every generated map, a layout is fully seeded: the same seed builds the same floor.
 */
import { hashString, seededRng } from '../systems/rng';
import { FloorPlan, MapBuilder, Point, TILE, Theme, allReachable, placeSolidSafely } from './procgen';

export type LayoutStyle = 'spine' | 'hub' | 'serpent';

export type RoomRole = 'entrance' | 'hall' | 'hub' | 'boss' | 'vault' | 'final';

export interface LayoutRoom {
    r0: number;
    c0: number;
    r1: number;
    c1: number;
    role: RoomRole;
}

export interface LayoutOptions {
    kind: 'dungeon' | 'raid';
    /** Boss rooms before the final chamber, in the order they should be fought. */
    bosses: number;
    /** Optional side rooms for treasure. */
    vaults?: number;
    /** Styles to pick from; defaults by kind. */
    styles?: LayoutStyle[];
}

export interface InstanceLayout extends FloorPlan {
    style: LayoutStyle;
    rooms: LayoutRoom[];
    entrance: LayoutRoom;
    /** Trash rooms along the route, nearest the entrance first. */
    halls: LayoutRoom[];
    /** Wing boss rooms in fighting order. */
    bossRooms: LayoutRoom[];
    vaults: LayoutRoom[];
    finalRoom: LayoutRoom;
    /** Where each wing boss stands (same order as bossRooms). */
    bossSpots: Point[];
}

interface Node {
    col: number;
    row: number;
    span: number;
    role: RoomRole;
}

interface Graph {
    cols: number;
    rows: number;
    nodes: Node[];
    edges: [number, number][];
}

const DEFAULT_STYLES: Record<LayoutOptions['kind'], LayoutStyle[]> = {
    dungeon: [ 'spine', 'spine', 'serpent' ],
    raid: [ 'hub', 'hub', 'spine' ],
};

/** A central hall with wings off both sides; final chamber across the top. */
const spineGraph = (bosses: number, vaults: number): Graph => {
    const sides = bosses + vaults;
    const hallRows = Math.max(2, Math.ceil(sides / 2));
    const rows = hallRows + 2;
    const nodes: Node[] = [ { col: 1, row: rows - 1, span: 1, role: 'entrance' } ];
    const edges: [number, number][] = [];
    let prev = 0;
    const hallIndex: number[] = [];
    for (let r = rows - 2; r >= 1; r--) {
        nodes.push({ col: 1, row: r, span: 1, role: 'hall' });
        edges.push([ prev, nodes.length - 1 ]);
        prev = nodes.length - 1;
        hallIndex.push(prev);
    }
    nodes.push({ col: 0, row: 0, span: 3, role: 'final' });
    edges.push([ prev, nodes.length - 1 ]);
    // side rooms fill from the entrance upwards, bosses first, alternating west and east
    for (let i = 0; i < sides; i++) {
        const level = Math.floor(i / 2);
        const hall = hallIndex[Math.min(level, hallIndex.length - 1)];
        const col = i % 2 === 0 ? 0 : 2;
        nodes.push({ col, row: nodes[hall].row, span: 1, role: i < bosses ? 'boss' : 'vault' });
        edges.push([ hall, nodes.length - 1 ]);
    }
    return { cols: 3, rows, nodes, edges };
};

/** A courtyard with three wings; the final chamber is reached past the northern wing. */
const hubGraph = (bosses: number, vaults: number): Graph => {
    const nodes: Node[] = [
        { col: 2, row: 5, span: 1, role: 'entrance' }, // 0
        { col: 2, row: 4, span: 1, role: 'hall' }, // 1
        { col: 2, row: 3, span: 1, role: 'hub' }, // 2
        { col: 1, row: 3, span: 1, role: 'hall' }, // 3 west approach
        { col: 0, row: 3, span: 1, role: bosses >= 1 ? 'boss' : 'vault' }, // 4 west wing
        { col: 3, row: 3, span: 1, role: 'hall' }, // 5 east approach
        { col: 4, row: 3, span: 1, role: bosses >= 2 ? 'boss' : 'vault' }, // 6 east wing
        { col: 2, row: 2, span: 1, role: 'hall' }, // 7 north approach
        { col: 2, row: 1, span: 1, role: bosses >= 3 ? 'boss' : 'hall' }, // 8 north wing
        { col: 1, row: 0, span: 3, role: 'final' }, // 9
    ];
    const edges: [number, number][] = [ [ 0, 1 ], [ 1, 2 ], [ 2, 3 ], [ 3, 4 ], [ 2, 5 ], [ 5, 6 ], [ 2, 7 ], [ 7, 8 ], [ 8, 9 ] ];
    // vaults tuck into the courtyard's corners
    const corners: [number, number][] = [ [ 1, 4 ], [ 3, 4 ], [ 1, 2 ], [ 3, 2 ] ];
    for (let i = 0; i < Math.min(vaults, corners.length); i++) {
        const [ col, row ] = corners[i];
        nodes.push({ col, row, span: 1, role: 'vault' });
        // connect to the approach hall beside it
        edges.push([ row === 4 ? 1 : 7, nodes.length - 1 ]);
    }
    return { cols: 5, rows: 6, nodes, edges };
};

/** A winding path, left to right then back, with a boss at each turn. */
const serpentGraph = (bosses: number, vaults: number): Graph => {
    const cols = 4;
    const path: RoomRole[] = [ 'entrance' ];
    for (let i = 0; i < bosses; i++) {
        path.push('hall', 'boss');
    }
    path.push('hall', 'final');
    const rows = Math.ceil((path.length + vaults) / cols);
    const cellAt = (i: number) => {
        const lane = Math.floor(i / cols);
        const step = i % cols;
        return { row: rows - 1 - lane, col: lane % 2 === 0 ? step : cols - 1 - step };
    };
    const nodes: Node[] = path.map((role, i) => ({ ...cellAt(i), span: 1, role }));
    const edges: [number, number][] = path.slice(1).map((r, i) => [ i, i + 1 ]);
    // vaults fill cells left over after the final chamber, hanging off a path room beside them
    for (let i = 0; i < vaults; i++) {
        const cell = cellAt(path.length + i);
        if (cell.row < 0) {
            break;
        }
        const below = nodes.findIndex((n) => n.col === cell.col && n.row === cell.row + 1 && n.role !== 'final');
        if (below < 0) {
            continue;
        }
        nodes.push({ ...cell, span: 1, role: 'vault' });
        edges.push([ below, nodes.length - 1 ]);
    }
    return { cols, rows, nodes, edges };
};

const graphFor = (style: LayoutStyle, opts: LayoutOptions): Graph => {
    const vaults = opts.vaults ?? 0;
    if (style === 'hub' && opts.bosses <= 3) {
        return hubGraph(opts.bosses, vaults);
    }
    if (style === 'serpent') {
        return serpentGraph(opts.bosses, vaults);
    }
    return spineGraph(opts.bosses, vaults);
};

const centerOf = (room: LayoutRoom): Point => ({ row: Math.floor((room.r0 + room.r1) / 2), col: Math.floor((room.c0 + room.c1) / 2) });

/**
 * Plans and carves a dungeon or raid floor. `up` is the entrance stair; `down` is the far end
 * of the final chamber (the last boss, or the stairs to the next floor).
 */
export const planInstanceLayout = (seed: string, theme: Theme, opts: LayoutOptions): InstanceLayout => {
    const rng = seededRng(hashString(`layout:${seed}`));
    const styles = opts.styles?.length ? opts.styles : DEFAULT_STYLES[opts.kind];
    const style = styles[Math.floor(rng() * styles.length)];
    const graph = graphFor(style, opts);
    const raid = opts.kind === 'raid';
    const cellW = raid ? 13 : 12;
    const cellH = raid ? 10 : 9;
    const width = graph.cols * cellW + 2;
    const height = graph.rows * cellH + 2;
    const b = new MapBuilder(width, height, theme.wall, true);
    const between = (lo: number, hi: number) => lo + Math.floor(rng() * (hi - lo + 1));

    const rooms: LayoutRoom[] = graph.nodes.map((n) => {
        const x0 = 1 + n.col * cellW;
        const y0 = 1 + n.row * cellH;
        const areaW = n.span * cellW - 2;
        const areaH = cellH - 2;
        let w: number;
        let h: number;
        switch (n.role) {
            case 'entrance': w = 7; h = 5; break;
            case 'vault': w = between(5, 7); h = between(4, 5); break;
            case 'hall': w = between(Math.max(5, areaW - 4), areaW); h = between(Math.max(4, areaH - 3), areaH); break;
            default: w = areaW; h = areaH; // boss, hub and final rooms fill their cells
        }
        const c0 = x0 + 1 + Math.floor(rng() * (areaW - w + 1));
        const r0 = y0 + 1 + Math.floor(rng() * (areaH - h + 1));
        return { r0, c0, r1: r0 + h - 1, c1: c0 + w - 1, role: n.role };
    });

    for (const room of rooms) {
        b.rect(room.r0, room.c0, room.r1, room.c1, theme.floor, false);
    }

    // corridors: raids get grand three-wide halls, dungeons two-wide passages
    const corridorWidth = raid ? 3 : 2;
    const brush = (row: number, col: number) => {
        const lo = -Math.floor((corridorWidth - 1) / 2);
        for (let dr = lo; dr < lo + corridorWidth; dr++) {
            for (let dc = lo; dc < lo + corridorWidth; dc++) {
                const r = row + dr;
                const c = col + dc;
                // never cut through the outer wall
                if (r > 0 && c > 0 && r < height - 1 && c < width - 1) {
                    b.set(r, c, theme.floor, false);
                }
            }
        }
    };
    for (const [ ai, zi ] of graph.edges) {
        const a = centerOf(rooms[ai]);
        const z = centerOf(rooms[zi]);
        // leave each room along the axis that separates the two cells, so corridors meet doorways head on
        const vertical = graph.nodes[ai].row !== graph.nodes[zi].row;
        let { row, col } = a;
        const stepRow = () => {
            while (row !== z.row) {
                brush(row, col);
                row += z.row > row ? 1 : -1;
            }
        };
        const stepCol = () => {
            while (col !== z.col) {
                brush(row, col);
                col += z.col > col ? 1 : -1;
            }
        };
        if (vertical) {
            // go halfway, cross over, then finish: a clean dog-leg between stacked rooms
            const midRow = Math.floor((a.row + z.row) / 2);
            while (row !== midRow) {
                brush(row, col);
                row += z.row > row ? 1 : -1;
            }
            stepCol();
            stepRow();
        } else {
            const midCol = Math.floor((a.col + z.col) / 2);
            while (col !== midCol) {
                brush(row, col);
                col += z.col > col ? 1 : -1;
            }
            stepRow();
            stepCol();
        }
        brush(row, col);
    }

    const entrance = rooms[graph.nodes.findIndex((n) => n.role === 'entrance')];
    const finalRoom = rooms[graph.nodes.findIndex((n) => n.role === 'final')];
    const up = centerOf(entrance);
    // the last boss waits at the far end of the final chamber, away from where the hall enters
    const finalEntersFromBelow = graph.nodes.find((n) => n.role === 'final')!.row < graph.rows - 1 &&
        graph.edges.some(([ a, z ]) => {
            const other = rooms[a] === finalRoom ? z : rooms[z] === finalRoom ? a : -1;
            return other >= 0 && graph.nodes[other].row > graph.nodes.find((n) => n.role === 'final')!.row;
        });
    const down: Point = finalEntersFromBelow ?
        { row: finalRoom.r0 + 1, col: centerOf(finalRoom).col } :
        centerOf(finalRoom);

    const bossRooms = rooms.filter((r) => r.role === 'boss');
    const bossSpots = bossRooms.map(centerOf);
    const halls = rooms.filter((r) => r.role === 'hall' || r.role === 'hub');
    const vaults = rooms.filter((r) => r.role === 'vault');

    // a carpet runway up the final chamber to the throne end
    if (finalEntersFromBelow) {
        for (let r = finalRoom.r1; r > down.row; r--) {
            b.set(r, down.col, TILE.redCarpet, false);
        }
    }

    // pillars: flanking the final runway, and at the inner corners of boss rooms and the hub
    const keep = [ up, down, ...rooms.map(centerOf), ...bossSpots ];
    const pillar = theme.decor?.includes(TILE.pillar) ? TILE.pillar : theme.decor?.[0] ?? TILE.pillar;
    if (finalEntersFromBelow) {
        for (let r = finalRoom.r1 - 1; r > down.row + 1; r -= 2) {
            placeSolidSafely(b, r, down.col - 3, pillar, up, keep);
            placeSolidSafely(b, r, down.col + 3, pillar, up, keep);
        }
    }
    for (const room of [ ...bossRooms, ...rooms.filter((r) => r.role === 'hub') ]) {
        if (room.r1 - room.r0 >= 4 && room.c1 - room.c0 >= 6) {
            for (const [ r, c ] of [ [ room.r0 + 1, room.c0 + 1 ], [ room.r0 + 1, room.c1 - 1 ], [ room.r1 - 1, room.c0 + 1 ], [ room.r1 - 1, room.c1 - 1 ] ]) {
                placeSolidSafely(b, r, c, pillar, up, keep);
            }
        }
    }
    // the theme's hazard (lava, barrier, bog) seeps into some trash halls; it is walkable
    if (theme.hazard) {
        for (const room of halls) {
            if (room.role === 'hall' && rng() < 0.5) {
                const r = between(room.r0 + 1, Math.max(room.r0 + 1, room.r1 - 1));
                const c = between(room.c0 + 1, Math.max(room.c0 + 1, room.c1 - 1));
                if (!keep.some((p) => p.row === r && p.col === c)) {
                    b.set(r, c, theme.hazard, false);
                }
            }
        }
    }

    if (!allReachable(b, up, keep)) {
        throw new Error(`Layout ${seed} (${style}) is not connected`);
    }

    // route order for FloorPlan users: entrance first, final chamber last
    const ordered = [ entrance, ...halls, ...bossRooms, ...vaults, finalRoom ];
    return { builder: b, rooms: ordered, up, down, rng, style, entrance, halls, bossRooms, vaults, finalRoom, bossSpots };
};
