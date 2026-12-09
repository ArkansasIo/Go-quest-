/**
 * Walkable maps for every group dungeon, raid and trial, each in the zone (region) it belongs to.
 *
 * A map follows the instance's run: one guardian per stage appears in turn, and the boss waits
 * in the last chamber. Talking to the guardian whose turn it is starts that stage's fight, so the
 * run, lockouts, Valor, clear chests and loot rolls work exactly as from the menus.
 */
import { INSTANCES, InstanceDef, InstanceKind } from '../systems/instances';
import { CAPSTONES } from '../systems/capstones';
import { DUNGEONS } from './regions';

/** Kinds that get a walkable map (towers already climb floor by floor). */
export const MAPPED_KINDS: InstanceKind[] = [ 'dungeon', 'raid', 'trial' ];

export const INSTANCE_MAP_PREFIX = 'instance_';

export const instanceMapName = (instanceId: string): string => `${INSTANCE_MAP_PREFIX}${instanceId}`;

export const parseInstanceMap = (mapName: string): InstanceDef | undefined => {
    if (!mapName.startsWith(INSTANCE_MAP_PREFIX)) {
        return undefined;
    }
    const id = mapName.substring(INSTANCE_MAP_PREFIX.length);
    const inst = INSTANCES.find((i) => i.id === id) ?? CAPSTONES.find((i) => i.id === id);
    return inst && (MAPPED_KINDS.includes(inst.kind) || CAPSTONES.includes(inst as typeof CAPSTONES[number])) ? inst : undefined;
};

/** The instances whose entrances are in a zone, dungeons first, weakest first. */
export const instancesInZone = (zoneId: string): InstanceDef[] => {
    const order: Record<string, number> = { dungeon: 0, raid: 1, trial: 2 };
    return INSTANCES.filter((i) => i.country === zoneId && MAPPED_KINDS.includes(i.kind))
        .sort((a, b) => order[a.kind] - order[b.kind] || a.level - b.level);
};

/** Look of a map from the instance's name: "FROZEN CRYPT" is icy, "BLACK MINES" a cave... */
const ADJECTIVE_THEMES: Record<string, string> = {
    FROZEN: 'ice', BURNING: 'forge', SUNKEN: 'swamp', DROWNED: 'swamp', STARLIT: 'crystal', GILDED: 'temple', WITHERED: 'briar', CRIMSON: 'forge',
};

const NOUN_THEMES: Record<string, string> = {
    CRYPT: 'crypt', CATACOMBS: 'crypt', BARROW: 'crypt', NECROPOLIS: 'crypt', MINES: 'cave', DEPTHS: 'cave', WARRENS: 'cave',
    CITADEL: 'stone', FORTRESS: 'stone', BASTION: 'stone', THRONE: 'temple', SPIRE: 'tower', SANCTUM: 'temple',
};

export const instanceTheme = (inst: InstanceDef): string => {
    if (inst.kind === 'trial') {
        return 'arena';
    }
    const words = inst.name.split(' ');
    for (const w of words) {
        if (ADJECTIVE_THEMES[w]) {
            return ADJECTIVE_THEMES[w];
        }
    }
    for (const w of words) {
        if (NOUN_THEMES[w]) {
            return NOUN_THEMES[w];
        }
    }
    return DUNGEONS.find((d) => d.region === inst.country)?.theme ?? (inst.id.startsWith('capstone_') ? 'crypt' : 'stone');
};

/** Map size and number of chambers per kind (the stages, plus the entry, the boss and side rooms). */
export const instanceLayout = (inst: InstanceDef): { width: number; height: number; rooms: number; wide: boolean } =>
    inst.kind === 'raid' ? { width: 58, height: 46, rooms: inst.stages + 6, wide: true } :
        { width: 42, height: 34, rooms: inst.stages + 4, wide: false };
