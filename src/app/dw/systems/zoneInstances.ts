/**
 * Zone-owned dungeon and raid encounters.
 *
 * Every campaign region that has a dungeon receives a local dungeon entrance and a
 * raid entrance in the same zone. The registry reuses the campaign's canonical region
 * and dungeon definitions; it does not create detached Activity Finder-only instances.
 */
import { DUNGEONS, DungeonDef } from '../aelmoor/regions';
import { bossBaseForLevel } from '../aelmoor/gates';
import type { MechanicId } from '../aelmoor/encounters';
import type { MonsterJobId } from './jobs';

export type ZoneActivityKind = 'dungeon' | 'raid';

export interface ZoneEncounterDef {
    id: string;
    name: string;
    role: 'lieutenant' | 'wingBoss' | 'finalBoss';
    mechanics: string[];
    /** Mechanics enforced by the shared battle runtime for authored raid bosses. */
    combatMechanics?: MechanicId[];
    /** Existing enemy asset used by the shared BattleState runtime. */
    enemy: string;
}

export interface ZonePatrolDef {
    name: string;
    enemy: string;
    role: MonsterJobId;
    /** Encounter index that makes this patrol available. */
    unlockAt: number;
}

export interface ZoneActivityDef {
    id: string;
    name: string;
    kind: ZoneActivityKind;
    zoneId: string;
    recommendedLevel: number;
    minPlayers: number;
    maxPlayers: number;
    encounters: ZoneEncounterDef[];
    /** Authored raid mobs; other activities use their region's encounter pool. */
    patrols?: ZonePatrolDef[];
    sourceDungeon: DungeonDef;
}

export interface ZoneInstanceDef {
    zoneId: string;
    dungeon: ZoneActivityDef;
    raid: ZoneActivityDef;
}

const RAID_TITLES: Record<string, string> = {
    elderwood: 'THE GOBLIN WARCAMP',
    hollowmere: 'THE DROWNED CATHEDRAL',
    thornwood: 'THE THORN COURT',
    greypeak: "THE STORM GIANT'S HALL",
    sandspire: 'THE SAND KINGDOM',
    saltreach: "THE KRAKEN'S MAW",
    emberwaste: 'THE CINDERHEART CALDERA',
    frostmarch: 'THE RIME DYNASTY',
    verdantdeep: 'THE WORLD ROOT',
    ashenbarrows: 'THE BARROW KINGS',
    silverhaven: 'THE GLASSWAKE ARCHIVE',
    duskmoor: 'THE ETERNAL NIGHT',
};

const RAID_MECHANICS = [
    [ 'interruptible charge', 'cleave zones', 'adds' ],
    [ 'elemental hazards', 'stacking debuff', 'phase transition' ],
    [ 'raid-wide pulse', 'spread markers', 'adds' ],
    [ 'enrage timer', 'safe-zone rotation', 'final stand' ],
];

const GLASSWAKE_ENCOUNTERS: ZoneEncounterDef[] = [
    {
        id: 'zone:silverhaven:raid:wing-1', name: 'Lenskeeper Orra', role: 'wingBoss',
        mechanics: [ 'phase transition', 'telegraphed lens-flare' ], combatMechanics: [ 'phases', 'telegraph' ], enemy: 'MirrorKnight',
    },
    {
        id: 'zone:silverhaven:raid:wing-2', name: 'The Shard Cantor', role: 'wingBoss',
        mechanics: [ 'crystal barrier', 'life drain' ], combatMechanics: [ 'barrier', 'drain' ], enemy: 'StormWisp',
    },
    {
        id: 'zone:silverhaven:raid:wing-3', name: 'The Glass Marshal', role: 'wingBoss',
        mechanics: [ 'phase transition', 'enrage', 'telegraphed sweep' ], combatMechanics: [ 'phases', 'enrage', 'telegraph' ], enemy: 'PrismWyrm',
    },
    {
        id: 'zone:silverhaven:raid:final', name: 'Serrin, Unshadowed', role: 'finalBoss',
        mechanics: [ 'three phases', 'mirror-crash telegraph', 'crystal barrier', 'enrage' ],
        combatMechanics: [ 'phases', 'telegraph', 'barrier', 'enrage' ], enemy: 'Serrin',
    },
];

const GLASSWAKE_PATROLS: ZonePatrolDef[] = [
    { name: 'Glassfang Scout', enemy: 'Glassfang', role: 'ARCHER', unlockAt: 0 },
    { name: 'Refraction Hexer', enemy: 'StormWisp', role: 'HEXER', unlockAt: 1 },
    { name: 'Mirrorbound Sentinel', enemy: 'MirrorKnight', role: 'GUARDIAN', unlockAt: 2 },
    { name: 'Prism Mender', enemy: 'CrystalOoze', role: 'MENDER', unlockAt: 2 },
];

const titleCase = (value: string): string => value.toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());

const buildZone = (dungeon: DungeonDef): ZoneInstanceDef => {
    const zoneId = dungeon.region;
    const dungeonId = `zone:${zoneId}:dungeon`;
    const raidId = `zone:${zoneId}:raid`;
    const base = Math.max(1, dungeon.level);
    const raidTitle = RAID_TITLES[zoneId] ?? `THE ${titleCase(zoneId)} WARHOST`;
    const raidEncounters: ZoneEncounterDef[] = zoneId === 'silverhaven' ? GLASSWAKE_ENCOUNTERS : [
        { id: `${raidId}:wing-1`, name: `${titleCase(zoneId)} Vanguard`, role: 'wingBoss', mechanics: RAID_MECHANICS[0], enemy: bossBaseForLevel(base + 5) },
        { id: `${raidId}:wing-2`, name: `${titleCase(zoneId)} Warden`, role: 'wingBoss', mechanics: RAID_MECHANICS[1], enemy: bossBaseForLevel(base + 7) },
        { id: `${raidId}:wing-3`, name: `${titleCase(zoneId)} Champion`, role: 'wingBoss', mechanics: RAID_MECHANICS[2], enemy: bossBaseForLevel(base + 9) },
        { id: `${raidId}:final`, name: dungeon.boss, role: 'finalBoss', mechanics: RAID_MECHANICS[3], enemy: dungeon.boss },
    ];
    return {
        zoneId,
        dungeon: {
            id: dungeonId, name: dungeon.name, kind: 'dungeon', zoneId, recommendedLevel: base,
            minPlayers: 1, maxPlayers: 5,
            encounters: [
                { id: `${dungeonId}:guard`, name: `${titleCase(zoneId)} Gatekeeper`, role: 'lieutenant', mechanics: [ 'front-facing attack', 'reinforcements' ], enemy: bossBaseForLevel(base) },
                { id: `${dungeonId}:champion`, name: `${titleCase(zoneId)} Champion`, role: 'lieutenant', mechanics: [ 'telegraphed strike', 'area hazard' ], enemy: bossBaseForLevel(base + 2) },
                { id: `${dungeonId}:final`, name: dungeon.boss, role: 'finalBoss', mechanics: [ 'boss phases', 'enrage', 'interruptible ability' ], enemy: dungeon.boss },
            ],
            sourceDungeon: dungeon,
        },
        raid: {
            id: raidId, name: raidTitle, kind: 'raid', zoneId, recommendedLevel: Math.min(720, base + 5),
            minPlayers: 10, maxPlayers: 20, encounters: raidEncounters,
            patrols: zoneId === 'silverhaven' ? GLASSWAKE_PATROLS : undefined,
            sourceDungeon: dungeon,
        },
    };
};

export const ZONE_INSTANCES: ZoneInstanceDef[] = DUNGEONS.map(buildZone);

export const getZoneInstances = (zoneId: string): ZoneInstanceDef | undefined =>
    ZONE_INSTANCES.find((zone) => zone.zoneId === zoneId);

export const zoneActivityMapName = (activityId: string): string =>
    `zoneactivity_${activityId.replace(/^zone:/, '').replace(/:/g, '_')}`;

export const getZoneActivityForMapName = (mapName: string): ZoneActivityDef | undefined =>
    ZONE_INSTANCES.flatMap((zone) => [ zone.dungeon, zone.raid ])
        .find((activity) => zoneActivityMapName(activity.id) === mapName);

export const getZoneActivity = (activityId: string): ZoneActivityDef | undefined => {
    for (const zone of ZONE_INSTANCES) {
        if (zone.dungeon.id === activityId) return zone.dungeon;
        if (zone.raid.id === activityId) return zone.raid;
    }
    return undefined;
};

export interface ZoneInstanceRun {
    activityId: string;
    zoneId: string;
    kind: ZoneActivityKind;
    encounterIndex: number;
    defeatedEncounterIds: string[];
    completed: boolean;
    startedAt: number;
    partySize: number;
}

export const startZoneActivity = (activityId: string, partySize: number, now: number, activeRun?: ZoneInstanceRun): ZoneInstanceRun => {
    if (activeRun && !activeRun.completed) {
        throw new Error('Finish or leave the current zone activity before starting another.');
    }
    const activity = getZoneActivity(activityId);
    if (!activity) throw new Error('Unknown zone activity.');
    if (!Number.isInteger(partySize) || partySize < activity.minPlayers || partySize > activity.maxPlayers) {
        throw new Error(`${activity.name} requires ${activity.minPlayers}-${activity.maxPlayers} players.`);
    }
    if (!Number.isFinite(now) || now < 0) throw new Error('A valid start time is required.');
    return {
        activityId: activity.id, zoneId: activity.zoneId, kind: activity.kind,
        encounterIndex: 0, defeatedEncounterIds: [], completed: false, startedAt: now, partySize,
    };
};

/** Record a victory for the current encounter; progression is strictly sequential. */
export const defeatZoneEncounter = (run: ZoneInstanceRun, encounterId: string): ZoneInstanceRun => {
    const activity = getZoneActivity(run.activityId);
    if (activity?.zoneId !== run.zoneId || activity?.kind !== run.kind) {
        throw new Error('Run does not match a registered zone activity.');
    }
    if (run.completed) throw new Error('This activity is already complete.');
    const current = activity.encounters[run.encounterIndex];
    if (current?.id !== encounterId) throw new Error('Defeat the current encounter before advancing.');
    const defeatedEncounterIds = [ ...run.defeatedEncounterIds, current.id ];
    const encounterIndex = run.encounterIndex + 1;
    return {
        ...run, defeatedEncounterIds, encounterIndex,
        completed: encounterIndex >= activity.encounters.length,
    };
};
