/**
 * The 18 world towers (docs/SKYREACH.md): the tower instances, now standing on the world map.
 * Each rises in its own zone (spread from the easiest zones to the hardest), with a warden at
 * the door, 6 to 11 floors of monsters and chests, and the tower's boss on the top floor.
 */
import { INSTANCES, InstanceDef } from '../systems/instances';
import { LEGACY_ZONE_COUNT, ZONES, ZoneDef } from '../systems/world';

export interface WorldTower {
    index: number;
    instance: InstanceDef;
    zone: ZoneDef;
    row: number;
    col: number;
    floors: number;
    /** Dungeon theme for the floors. */
    theme: string;
    /** Body and roof colours of the spire drawn on the overworld. */
    stone: string;
    roof: string;
}

const THEMES = [ 'tower', 'ruin', 'crypt', 'sand', 'ice', 'temple', 'crystal', 'forge', 'dusk' ];
const STONES = [ '#b8b2a6', '#8f8a80', '#7c8a9a', '#c9b38a', '#cfe2ee', '#8fa77c', '#b9a7e0', '#9a5a46', '#5e5470' ];
const ROOFS = [ '#3d5fa8', '#7a3d3d', '#2f6f5a', '#a8742a', '#4e86b8', '#2f7a3a', '#7a4cc0', '#c0461e', '#3a2f58' ];

let cache: WorldTower[] | undefined;

/** The towers, placed in zones sorted by level (gate portals use another spot in each zone). */
export const worldTowers = (): WorldTower[] => {
    if (cache?.length) {
        return cache;
    }
    const towers = INSTANCES.filter((i) => i.kind === 'tower').sort((a, b) => a.level - b.level);
    const zones = ZONES.filter((z) => z.index < LEGACY_ZONE_COUNT && z.row !== undefined && z.col !== undefined)
        .sort((a, b) => a.maxLevel - b.maxLevel || a.minLevel - b.minLevel || a.index - b.index);
    if (!zones.length) {
        return [];
    }
    cache = towers.map((instance, i) => {
        const zone = zones[Math.min(zones.length - 1, Math.floor((i + 0.5) * zones.length / towers.length))];
        const spot = zone.subZones[1] ?? zone.subZones[0];
        const t = i % THEMES.length;
        return {
            index: i, instance, zone, row: spot?.row ?? zone.row!, col: spot?.col ?? zone.col!,
            floors: instance.stages, theme: THEMES[t], stone: STONES[t], roof: ROOFS[t],
        };
    });
    return cache;
};

export const towerMapNameFor = (index: number, floor: number): string => `wtower${index}_${floor}`;

export const parseWorldTowerMap = (name: string): { tower: WorldTower; floor: number } | undefined => {
    const m = /^wtower(\d+)_(\d+)$/.exec(name);
    if (!m) {
        return undefined;
    }
    const tower = worldTowers()[parseInt(m[1], 10)] as WorldTower | undefined;
    const floor = parseInt(m[2], 10);
    return tower && floor >= 1 && floor <= tower.floors ? { tower, floor } : undefined;
};

export const worldTowerFlag = (t: WorldTower): string => `wtower:${t.instance.id}`;

/** Content level of a floor: climbs a little toward the tower's level at the top. */
export const worldTowerFloorLevel = (t: WorldTower, floor: number): number =>
    Math.max(1, Math.round(t.instance.level * (0.8 + 0.2 * (floor / t.floors))));

/** Hero level suggested at the door (the 720 scale back to hero levels). */
export const worldTowerHeroLevel = (t: WorldTower): number =>
    t.instance.level <= 120 ? Math.max(1, Math.ceil(t.instance.level / 4)) : Math.ceil(30 + (t.instance.level - 120) / 0.87);
