/**
 * The quest compass: which quest the compass follows, and which way and how far its next
 * objective lies from the hero.
 *
 * The HUD draws it as a compass rose under the minimap (UiSystems.renderCompass). A quest can
 * be followed from the quest log; otherwise the compass follows the first tracked quest whose
 * next objective has a place on the overworld.
 */

export interface CompassReading {
    /** Degrees clockwise from north (0 = north, 90 = east). */
    bearing: number;
    /** N, NNE, NE ... the 16 points of the compass. */
    point: string;
    /** Straight-line distance in tiles, rounded. */
    dist: number;
}

const POINTS = [ 'N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW' ];

/** Within this many tiles the compass says the hero has arrived. */
export const ARRIVED_TILES = 1;

/** Which way and how far a map tile is from the hero. Rows grow southward. */
export const compassReading = (fromRow: number, fromCol: number, toRow: number, toCol: number): CompassReading => {
    const dr = toRow - fromRow;
    const dc = toCol - fromCol;
    const dist = Math.round(Math.hypot(dr, dc));
    if (dist === 0) {
        return { bearing: 0, point: 'HERE', dist: 0 };
    }
    const bearing = (Math.atan2(dc, -dr) * 180 / Math.PI + 360) % 360;
    return { bearing, point: POINTS[Math.round(bearing / 22.5) % 16], dist };
};

export interface CompassCandidate {
    id: string;
    title: string;
    target?: { row: number; col: number };
}

/**
 * The quest the compass follows: the followed quest if it is still in the list, otherwise the
 * first candidate with a place on the map, otherwise the first candidate.
 */
export const pickCompassQuest = (followed: string | undefined, candidates: CompassCandidate[]): CompassCandidate | undefined =>
    candidates.find((c) => c.id === followed) ?? candidates.find((c) => !!c.target) ?? candidates[0];

/** The line under the compass: distance and direction, or why there is no needle. */
export const compassCaption = (reading: CompassReading | undefined, onOverworld: boolean): string => {
    if (!onOverworld) {
        return 'FOLLOW OUTSIDE';
    }
    if (!reading) {
        return 'NO PLACE ON MAP';
    }
    return reading.dist <= ARRIVED_TILES ? 'YOU ARE HERE' : `${reading.dist} ${reading.point}`;
};
