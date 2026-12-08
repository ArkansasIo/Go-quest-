/**
 * The world map's zone grid: the overworld drawn as a grid of zone cells, filled in zone order.
 * Used by WorldMapView and world events (from the Souldcrest Stormfire branch). The zones
 * themselves (systems/world.ts) carry no grid position, so the layout is worked out here.
 */
import { ZONES, ZoneDef } from './world';

export const ZONE_GRID_COLS = Math.max(1, Math.ceil(Math.sqrt(ZONES.length)));
export const ZONE_GRID_ROWS = Math.max(1, Math.ceil(ZONES.length / ZONE_GRID_COLS));

const position = (zone: ZoneDef): number => Math.max(0, ZONES.indexOf(zone));

/** A zone's column on the grid (0 = west). */
export const gridCol = (zone: ZoneDef): number => position(zone) % ZONE_GRID_COLS;

/** A zone's row on the grid (0 = north). */
export const gridRow = (zone: ZoneDef): number => Math.floor(position(zone) / ZONE_GRID_COLS);

/** The grid cell, and its zone, under an overworld tile. */
export const zoneAt = (row: number, col: number, mapHeight: number, mapWidth: number): { zone: ZoneDef; gridRow: number; gridCol: number } => {
    const r = Math.max(0, Math.min(ZONE_GRID_ROWS - 1, Math.floor(row / Math.max(1, mapHeight) * ZONE_GRID_ROWS)));
    const c = Math.max(0, Math.min(ZONE_GRID_COLS - 1, Math.floor(col / Math.max(1, mapWidth) * ZONE_GRID_COLS)));
    return { zone: ZONES[Math.min(ZONES.length - 1, r * ZONE_GRID_COLS + c)], gridRow: r, gridCol: c };
};
