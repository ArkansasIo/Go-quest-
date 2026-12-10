export interface RoamingCombatTarget {
    id: string;
    map: string;
    row: number;
    col: number;
    hostile: boolean;
    hp: number;
}

export interface ThreatTelegraph {
    targetId: string;
    remainingMs: number;
    totalMs: number;
}

/** Chooses the nearest living hostile using the same Manhattan range as world-server combat. */
export function selectThreatTarget(
    targets: RoamingCombatTarget[],
    map: string,
    row: number,
    col: number,
    range = 1,
): RoamingCombatTarget | undefined {
    return targets
        .filter((target) => target.map === map && target.hostile && target.hp > 0)
        .map((target) => ({
            target,
            distance: Math.abs(target.row - row) + Math.abs(target.col - col),
        }))
        .filter((entry) => entry.distance <= range)
        .sort((a, b) => a.distance - b.distance || a.target.id.localeCompare(b.target.id))[0]?.target;
}

export function beginThreatTelegraph(targetId: string, durationMs = 650): ThreatTelegraph {
    const duration = Math.max(100, Math.min(3000, durationMs));
    return { targetId, remainingMs: duration, totalMs: duration };
}

/** Advances a telegraph; the caller sends the server intent only when ready is true. */
export function stepThreatTelegraph(
    telegraph: ThreatTelegraph,
    deltaMs: number,
): { telegraph: ThreatTelegraph | undefined; ready: boolean } {
    const remainingMs = Math.max(0, telegraph.remainingMs - Math.max(0, Math.min(250, deltaMs)));
    return remainingMs === 0
        ? { telegraph: undefined, ready: true }
        : { telegraph: { ...telegraph, remainingMs }, ready: false };
}
