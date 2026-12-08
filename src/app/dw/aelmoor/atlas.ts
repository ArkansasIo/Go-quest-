/**
 * The world atlas: every place the world map can show, by category. It covers towns,
 * dungeons (region dungeons, underground sites and instance gates), raids, trials, towers,
 * shrines, other buildings, the Gatehall and bosses (zone, arch and field). Each place knows
 * when the hero has discovered it and what its status is.
 *
 * Each of the Gatehall's 90 instances also opens onto the world: one instance gate stands
 * in each zone, matched by level. Instances are entered from these gates or from the
 * Gatehall wardens.
 */
import { LEGACY_ZONE_COUNT, REGIONS, SITES, ZONES, ZoneDef, getLandmarks } from '../systems/world';
import { GATES, GateDef, TOWER_FLOORS, gateUnlockLevel } from './gates';
import { dungeonForMap } from './regions';
import { FIELD_BOSSES, fieldBossZone } from './features';
import { ARCH_BOSSES, archBossAwake, archBossFirstFlag, archBossLevel, archBossZone, zoneBossFirstFlag, zoneBosses } from './worldBosses';

import { worldTowers } from './worldTowers';
import { SKY_ANCHOR, SKY_FLOORS, SKY_NAME, highestSkyFloor, skyCleared, skyLevel } from './skyreach';

export type PoiCategory = 'town' | 'dungeon' | 'raid' | 'trial' | 'tower' | 'boss' | 'shrine' | 'site' | 'hub';

export interface MapPoi {
    id: string;
    name: string;
    category: PoiCategory;
    /** Short type label, e.g. CAVE, RAID, ARCH-BOSS. */
    kind: string;
    row: number;
    col: number;
    region?: string;
    zone?: ZoneDef;
    level?: number;
    /** Generated or hand-made map the place leads to. */
    map?: string;
    gate?: GateDef;
}

/** What the atlas needs to know about the hero's progress. */
export interface AtlasContext {
    flags: readonly string[];
    shrines: readonly string[];
    towerFloor: number;
    heroLevel: number;
}

export const POI_CATEGORIES: PoiCategory[] = [ 'town', 'dungeon', 'raid', 'trial', 'tower', 'boss', 'shrine', 'site', 'hub' ];

export const CATEGORY_LABEL: Record<PoiCategory, string> = {
    town: 'TOWNS', dungeon: 'DUNGEONS', raid: 'RAIDS', trial: 'TRIALS', tower: 'TOWERS', boss: 'BOSSES', shrine: 'SHRINES',
    site: 'OTHER SITES', hub: 'GATEHALL',
};

const SITE_CATEGORY: Record<string, PoiCategory> = {
    village: 'town', town: 'town', cave: 'dungeon', mine: 'dungeon', crypt: 'dungeon', catacomb: 'dungeon', tower: 'tower',
    watchtower: 'tower', lighthouse: 'tower', fort: 'site', ruin: 'site', temple: 'site', farm: 'site', camp: 'site',
};

const LANDMARK_CATEGORY: Record<string, PoiCategory> = {
    town: 'town', keep: 'town', dungeon: 'dungeon', raid: 'raid', shrine: 'shrine', tower: 'tower', gatehall: 'hub',
};

/** Pairs the 90 instances with zones, lowest level with lowest level. */
export const gatePortals = (): { gate: GateDef; zone: ZoneDef; row: number; col: number }[] => {
    const zones = ZONES.filter((z) => z.index < LEGACY_ZONE_COUNT && z.row !== undefined && z.col !== undefined)
        .sort((a, b) => a.maxLevel - b.maxLevel || a.minLevel - b.minLevel || a.index - b.index);
    if (!zones.length) {
        return [];
    }
    const gates = [ ...GATES ].sort((a, b) => a.level - b.level || a.index - b.index);
    return gates.map((gate, i) => {
        const zone = zones[Math.min(zones.length - 1, Math.floor(i * zones.length / gates.length))];
        const spot = zone.subZones[2] ?? zone.subZones[0];
        return { gate, zone, row: spot?.row ?? zone.row!, col: spot?.col ?? zone.col! };
    });
};

/** Every place on the world map. */
export const atlasPois = (fortressPosition?: { row: number; col: number }): MapPoi[] => {
    const pois: MapPoi[] = [];
    const regionLevel = (id: string) => REGIONS.find((r) => r.id === id)?.levels[1];
    for (const lm of getLandmarks()) {
        pois.push({
            id: `lm:${lm.name}`, name: lm.name, category: LANDMARK_CATEGORY[lm.kind] ?? 'site', kind: lm.kind === 'gatehall' ? 'GATEHALL' : lm.kind.toUpperCase(),
            row: lm.row, col: lm.col, region: lm.region, map: lm.map, level: lm.kind === 'tower' ? undefined : regionLevel(lm.region),
        });
    }
    for (const site of SITES) {
        pois.push({
            id: `site:${site.id}`, name: site.name, category: SITE_CATEGORY[site.kind] ?? 'site', kind: site.kind.toUpperCase(),
            row: site.row, col: site.col, region: site.region, zone: ZONES.find((z) => z.index === site.zone), level: site.level, map: site.map,
        });
    }
    for (const p of gatePortals()) {
        pois.push({
            id: `gate:${p.gate.id}`, name: p.gate.name, category: p.gate.kind, kind: `${p.gate.kind.toUpperCase()} GATE`,
            row: p.row, col: p.col, region: p.zone.country, zone: p.zone, level: p.gate.level, gate: p.gate,
        });
    }
    for (const b of zoneBosses()) {
        pois.push({ id: `zb:${b.id}`, name: b.name, category: 'boss', kind: 'ZONE BOSS', row: b.row, col: b.col, region: b.zone.country, zone: b.zone, level: b.level });
    }
    for (const a of ARCH_BOSSES) {
        const zone = archBossZone(a.biome);
        const spot = zone?.subZones[0] ?? zone;
        if (zone && spot?.row !== undefined && spot.col !== undefined) {
            pois.push({ id: `arch:${a.biome}`, name: a.name, category: 'boss', kind: 'ARCH-BOSS', row: spot.row, col: spot.col, region: zone.country, zone, level: archBossLevel(a.biome) });
        }
    }
    for (const t of worldTowers()) {
        pois.push({ id: `wt:${t.instance.id}`, name: t.instance.name, category: 'tower', kind: 'WORLD TOWER', row: t.row, col: t.col,
            region: t.zone.country, zone: t.zone, level: t.instance.level });
    }
    const fortress = fortressPosition ?? SKY_ANCHOR;
    pois.push({ id: 'sky:fortress', name: SKY_NAME, category: 'tower', kind: 'FLOATING FORTRESS', row: fortress.row, col: fortress.col, level: skyLevel(1) });
    for (const f of FIELD_BOSSES) {
        const zone = fieldBossZone(f);
        if (zone?.row !== undefined && zone.col !== undefined) {
            pois.push({ id: `fb:${f.id}`, name: f.name, category: 'boss', kind: 'FIELD BOSS', row: zone.row, col: zone.col, region: zone.country, zone, level: f.level });
        }
    }
    return pois;
};

/** Has the hero found this place? Zone-bound places need the zone; the rest their region. */
export const poiDiscovered = (poi: MapPoi, ctx: AtlasContext): boolean => {
    const zoneBound = !!poi.gate || poi.id.startsWith('zb:') || poi.id.startsWith('arch:') || poi.id.startsWith('wt:');
    if (zoneBound && poi.zone) {
        return ctx.flags.includes(`zone:${poi.zone.index}`);
    }
    return !poi.region || ctx.flags.includes(`visit:${poi.region}`);
};

/** A short status: CLEARED, LOCKED LV12, AWAKE, LIT, FLOOR 30/100... ('' when nothing to say). */
export const poiStatus = (poi: MapPoi, ctx: AtlasContext): string => {
    const has = (f: string) => ctx.flags.includes(f);
    if (poi.gate) {
        if (has(`inst:${poi.gate.id}`)) {
            return 'CLEARED';
        }
        const need = gateUnlockLevel(poi.gate);
        return ctx.heroLevel < need ? `LOCKED LV${need}` : 'OPEN';
    }
    if (poi.id.startsWith('zb:')) {
        return has(zoneBossFirstFlag(poi.id.substring(3))) ? 'BEATEN' : 'UNBEATEN';
    }
    if (poi.id.startsWith('arch:')) {
        const biome = poi.id.substring(5);
        return has(archBossFirstFlag(biome)) ? 'SLAIN' : archBossAwake(ctx.flags, biome) ? 'AWAKE' : 'ASLEEP';
    }
    if (poi.id.startsWith('fb:')) {
        return 'NIGHTS ONLY';
    }
    if (poi.id.startsWith('wt:')) {
        return has(`wtower:${poi.id.substring(3)}`) ? 'CLEARED' : 'UNCLIMBED';
    }
    if (poi.id === 'sky:fortress') {
        return skyCleared(ctx.flags) ? 'CLEARED' : `FLOOR ${highestSkyFloor(ctx.flags)}/${SKY_FLOORS}`;
    }
    if (poi.category === 'shrine') {
        return poi.region && ctx.shrines.includes(poi.region) ? 'LIT' : 'UNLIT';
    }
    if (poi.kind === 'TOWER' && poi.id.startsWith('lm:')) {
        return `FLOOR ${ctx.towerFloor}/${TOWER_FLOORS}`;
    }
    if (poi.id.startsWith('site:') && has(poi.id)) {
        return 'CLEARED';
    }
    if (poi.map) {
        const dungeon = dungeonForMap(poi.map);
        if (dungeon && poi.category === 'dungeon' && poi.id.startsWith('lm:')) {
            return has(`boss:${dungeon.def.boss}`) ? 'CLEARED' : 'TYRANT WAITS';
        }
    }
    return '';
};

/** Is the place done (cleared, beaten, lit)? */
export const poiDone = (poi: MapPoi, ctx: AtlasContext): boolean =>
    [ 'CLEARED', 'BEATEN', 'SLAIN', 'LIT' ].includes(poiStatus(poi, ctx));

/** Places found and done per category, for the map's summary line. */
export const atlasTotals = (pois: MapPoi[], ctx: AtlasContext): Record<PoiCategory, { found: number; done: number; total: number }> => {
    const out = {} as Record<PoiCategory, { found: number; done: number; total: number }>;
    for (const c of POI_CATEGORIES) {
        out[c] = { found: 0, done: 0, total: 0 };
    }
    for (const p of pois) {
        const t = out[p.category];
        t.total++;
        if (poiDiscovered(p, ctx)) {
            t.found++;
            if (poiDone(p, ctx)) {
                t.done++;
            }
        }
    }
    return out;
};
