/**
 * Housing (docs/WORLD_SYSTEMS.md): buy a house in a town, then build and upgrade four rooms.
 *
 * - BEDROOM: rest at home for free; each level also gives WELL RESTED for more fights.
 * - GARDEN: a daily harvest of herbs (and materials from level 2).
 * - WORKSHOP: a daily bundle of crafting materials.
 * - TROPHY HALL: shows the bosses thou hast slain; each 5 trophies add 1% damage (up to the
 *   hall's level x 3%).
 */
import { StatMods } from '../systems/stats';

export type RoomId = 'bedroom' | 'garden' | 'workshop' | 'trophy';

export interface RoomDef {
    id: RoomId;
    name: string;
    blurb: string;
    /** Cost to build (level 1) and upgrade to levels 2 and 3. */
    costs: [number, number, number];
}

export const ROOMS: RoomDef[] = [
    { id: 'bedroom', name: 'BEDROOM', blurb: 'Rest for free. WELL RESTED: +10% XP for a few fights.', costs: [ 300, 900, 2500 ] },
    { id: 'garden', name: 'GARDEN', blurb: 'Daily harvest of herbs; materials from level 2.', costs: [ 400, 1200, 3000 ] },
    { id: 'workshop', name: 'WORKSHOP', blurb: 'Daily bundle of crafting materials.', costs: [ 500, 1500, 3500 ] },
    { id: 'trophy', name: 'TROPHY HALL', blurb: '+1% damage per 5 boss trophies (cap: 3% per level).', costs: [ 600, 1800, 4000 ] },
];

export const MAX_ROOM_LEVEL = 3;
export const HOUSE_COST = 1200;

export interface HouseState {
    town: string;
    townName: string;
    rooms: Partial<Record<RoomId, number>>;
    /** Day of the last garden and workshop collection. */
    harvestedDay: number;
    crafted: number;
    /** Fights left with WELL RESTED. */
    wellRested: number;
}

export const buyHouse = (town: string, townName: string, day: number): HouseState =>
    ({ town, townName, rooms: {}, harvestedDay: day - 1, crafted: 0, wellRested: 0 });

export const roomLevel = (h: HouseState | undefined, id: RoomId): number => h?.rooms[id] ?? 0;

/** Cost of the next level of a room, or undefined at max. */
export const upgradeCost = (h: HouseState, id: RoomId): number | undefined => {
    const lvl = roomLevel(h, id);
    const def = ROOMS.find((r) => r.id === id);
    return def && lvl < MAX_ROOM_LEVEL ? def.costs[lvl] : undefined;
};

export const upgradeRoom = (h: HouseState, id: RoomId): void => {
    h.rooms[id] = Math.min(MAX_ROOM_LEVEL, roomLevel(h, id) + 1);
};

/** Resting at home: WELL RESTED fights by bedroom level. */
export const restAtHome = (h: HouseState): number => {
    const lvl = roomLevel(h, 'bedroom');
    h.wellRested = lvl * 5;
    return h.wellRested;
};

/** Daily yields from the garden and workshop (for each day not yet collected, at most 3). */
export const dailyYield = (h: HouseState, day: number): { days: number; herbs: number; gardenMaterials: number; workshopMaterials: number } => {
    const days = Math.min(3, Math.max(0, day - h.harvestedDay));
    const garden = roomLevel(h, 'garden');
    const shop = roomLevel(h, 'workshop');
    return {
        days,
        herbs: days * garden,
        gardenMaterials: days * Math.max(0, garden - 1),
        workshopMaterials: days * shop * 2,
    };
};

/** Trophy hall damage bonus from the number of bosses slain. */
export const trophyBonus = (h: HouseState | undefined, trophies: number): number =>
    Math.min(roomLevel(h, 'trophy') * 3, Math.floor(trophies / 5));

export const housingMods = (h: HouseState | undefined, trophies: number): StatMods => {
    const mods: StatMods = {};
    const dmg = trophyBonus(h, trophies);
    if (dmg) {
        mods.dmg = dmg;
    }
    if (h && h.wellRested > 0) {
        mods.xp = 10;
    }
    return mods;
};
