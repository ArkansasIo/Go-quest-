/**
 * AINCRAD SKY FORTRESS
 * Original mobile sky-city inspired by the floating-castle fantasy genre.
 * The 100-floor fortress follows a deterministic route across the overworld.
 */
export interface SkyFortressPosition {
    row: number;
    col: number;
    zoneIndex: number;
    zoneName: string;
    phase: "cruising" | "docking";
    floorCount: 100;
}

export const AINCRAD_SKY_FORTRESS = {
    id: "aincrad-sky-fortress",
    name: "AINCRAD SKY FORTRESS",
    floorCount: 100,
    safeHubFloor: 1,
    highestUnlockedFloor: 1,
    routeDurationMs: 18 * 60 * 1000,
    dockingDurationMs: 90 * 1000,
    description: "A colossal 100-floor city-citadel suspended above Aelmoor. It drifts between regions and periodically anchors at a sky-dock above a settlement.",
} as const;

/** Interpolates the fortress along region centers; route is stable for every client/save. */
export function getSkyFortressPosition(
    elapsedMs: number,
    waypoints: { row: number; col: number; name: string; zoneIndex: number }[],
): SkyFortressPosition | undefined {
    if (waypoints.length < 2) return undefined;
    const route = AINCRAD_SKY_FORTRESS.routeDurationMs;
    const dock = AINCRAD_SKY_FORTRESS.dockingDurationMs;
    const cycle = route + dock;
    const cycleTime = ((Math.max(0, elapsedMs) % cycle) + cycle) % cycle;
    const phase = cycleTime >= route ? "docking" : "cruising";
    const travelT = Math.min(0.999999, cycleTime / route) * waypoints.length;
    const index = Math.floor(travelT) % waypoints.length;
    const next = (index + 1) % waypoints.length;
    const t = travelT - Math.floor(travelT);
    const smooth = t * t * (3 - 2 * t);
    const a = waypoints[index];
    const b = waypoints[next];
    return {
        row: a.row + (b.row - a.row) * smooth,
        col: a.col + (b.col - a.col) * smooth,
        zoneIndex: t < 0.5 ? a.zoneIndex : b.zoneIndex,
        zoneName: t < 0.5 ? a.name : b.name,
        phase,
        floorCount: AINCRAD_SKY_FORTRESS.floorCount,
    };
}
