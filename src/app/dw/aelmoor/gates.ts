/**
 * The Gatehall's 90 explorable instances (30 dungeons, 30 raids, 30 trials) and the
 * 100-floor Tower of Trials. Every floor is generated from its id, so each instance is
 * always the same place.
 *
 * Content levels use the classic 1-30 scale; past 30 monsters are scaled up for paragon
 * heroes (levels 31-720).
 */
import { hashString, pick, seededRng } from '../systems/rng';

export type GateKind = 'dungeon' | 'raid' | 'trial';

export interface GateDef {
    id: string;
    index: number;
    kind: GateKind;
    name: string;
    level: number;
    floors: number;
    theme: string;
    /** Enemy key whose art and base stats the final guardian uses. */
    bossBase: string;
    bossName: string;
    /** Armour set favoured in this instance's loot. */
    rewardSet?: string;
}

export const GATE_COUNTS: Record<GateKind, number> = { dungeon: 30, raid: 30, trial: 30 };

const ADJ = [ 'Sunken', 'Burning', 'Frozen', 'Howling', 'Forsaken', 'Gilded', 'Shattered', 'Black', 'Crimson', 'Silent',
    'Hollow', 'Iron', 'Starlit', 'Withered', 'Drowned', 'Thundering', 'Lantern-Lost', 'Ashen', 'Weeping', 'Moonless',
    'Verdant', 'Bleak', 'Rime-Locked', 'Cinder', 'Mirrored', 'Thorned', 'Golden', 'Abyssal', 'Storm-Torn', 'Last' ];
const NOUN: Record<GateKind, string[]> = {
    dungeon: [ 'Crypt', 'Catacombs', 'Halls', 'Depths', 'Warrens', 'Sanctum', 'Mines', 'Barrow', 'Grotto', 'Vaults' ],
    raid: [ 'Citadel', 'Throne', 'Fortress', 'Spire', 'Necropolis', 'Bastion', 'Court', 'Cathedral' ],
    trial: [ 'Arena', 'Crucible', 'Proving Ground', 'Gauntlet', 'Colosseum', 'Pit' ],
};
const THEMES: Record<GateKind, string[]> = {
    dungeon: [ 'cave', 'ruin', 'crypt', 'sand', 'ice', 'temple', 'forge', 'crystal', 'swamp', 'stone' ],
    raid: [ 'dusk', 'crypt', 'forge', 'ice', 'crystal', 'temple', 'stone' ],
    trial: [ 'arena' ],
};
const GUARDIAN_TITLES = [ 'Warden', 'Tyrant', 'Sovereign', 'Devourer', 'Herald', 'Reaver', 'Matriarch', 'Colossus',
    'Revenant', 'Overseer', 'Behemoth', 'Executioner', 'Champion', 'Hierophant' ];
const RAID_SETS = [ 'emberlord', 'rimeguard', 'idolwarden', 'barrowking', 'silverwarden', 'longnight', 'dawnward' ];
const DUNGEON_SETS = [ 'fenwalker', 'briarknight', 'stonekin', 'nomad', 'corsair', 'gatewarden' ];

/** Guardian art by rough content level. */
const BOSS_BASES: [number, string][] = [
    [ 4, 'Specter' ], [ 8, 'Droll' ], [ 12, 'Druinlord' ], [ 16, 'Golem' ], [ 20, 'GreenDragon' ], [ 24, 'Stoneman' ],
    [ 28, 'BlueDragon' ], [ 34, 'ArmoredKnight' ], [ 44, 'RedDragon' ], [ 60, 'Shadowwyrm' ], [ 80, 'Eclipse' ], [ 999, 'DuskKingUnbound' ],
];

export const bossBaseForLevel = (level: number): string => BOSS_BASES.find(([ max ]) => level <= max)![1];

const buildGates = (): GateDef[] => {
    const out: GateDef[] = [];
    for (const kind of [ 'dungeon', 'raid', 'trial' ] as GateKind[]) {
        const rng = seededRng(hashString(`gates:${kind}`));
        const used = new Set<string>();
        for (let i = 0; i < GATE_COUNTS[kind]; i++) {
            let name = '';
            for (let t = 0; t < 60 && (!name || used.has(name)); t++) {
                name = `${pick(rng, ADJ)} ${pick(rng, NOUN[kind])}`.toUpperCase();
            }
            used.add(name);
            const level = Math.round(kind === 'dungeon' ? 3 + i * 2.2 : kind === 'raid' ? 12 + i * 2.6 : 6 + i * 3);
            const floors = kind === 'dungeon' ? 2 + Math.floor(i / 10) : kind === 'raid' ? 3 + Math.floor(i / 10) : 1;
            const bossBase = bossBaseForLevel(level + (kind === 'raid' ? 6 : 0));
            out.push({
                id: `${kind}_${i}`, index: i, kind, name, level, floors,
                theme: THEMES[kind][i % THEMES[kind].length],
                bossBase,
                bossName: `${name.split(' ')[0].charAt(0)}${name.split(' ')[0].slice(1).toLowerCase()} ${pick(rng, GUARDIAN_TITLES)}`,
                rewardSet: kind === 'raid' ? RAID_SETS[i % RAID_SETS.length] : kind === 'dungeon' ? DUNGEON_SETS[i % DUNGEON_SETS.length] : 'gatewarden',
            });
        }
    }
    return out;
};

export const GATES: GateDef[] = buildGates();

export const getGate = (id: string): GateDef | undefined => GATES.find((g) => g.id === id);

/** Generated map name for an instance floor, and back. */
export const gateMapName = (gate: GateDef, floor: number): string => `gate_${gate.id}_f${floor}`;

export const parseGateMap = (map: string): { gate: GateDef; floor: number } | undefined => {
    const m = /^gate_(dungeon|raid|trial)_(\d+)_f(\d+)$/.exec(map);
    if (!m) {
        return undefined;
    }
    const gate = getGate(`${m[1]}_${m[2]}`);
    return gate ? { gate, floor: parseInt(m[3], 10) } : undefined;
};

/** Hero level needed to enter (paragon levels count). */
export const gateUnlockLevel = (gate: GateDef): number => Math.max(1, gate.level - 4);

/** Stat multiplier for monsters above the classic level cap. */
export const paragonScale = (level: number): number => level <= 30 ? 1 : 1 + (level - 30) * 0.07;

// ---------------------------------------------------------------------------- Tower of Trials

export const TOWER_FLOORS = 100;

export const towerMapName = (floor: number): string => `tower${floor}`;

export const parseTowerMap = (map: string): number | undefined => {
    const m = /^tower(\d+)$/.exec(map);
    if (!m) {
        return undefined;
    }
    const f = parseInt(m[1], 10);
    return f >= 1 && f <= TOWER_FLOORS ? f : undefined;
};

export const towerLevel = (floor: number): number => Math.round(1 + floor * 0.9);

export const isTowerBossFloor = (floor: number): boolean => floor % 10 === 0;

const TOWER_BOSS_NAMES = [ 'Sentinel of the First Stair', 'Warden of Ten Lanterns', 'The Gilded Gaoler', 'The Hollow Choir',
    'Lord of the Middle Floors', 'The Ember Arbiter', 'The Rime Adjudicator', 'The Verdant Judge', 'The Ashen Magistrate',
    'The First Shadow' ];

export const towerBoss = (floor: number): { base: string; name: string } => ({
    base: bossBaseForLevel(towerLevel(floor) + 4),
    name: TOWER_BOSS_NAMES[Math.min(TOWER_BOSS_NAMES.length - 1, floor / 10 - 1)],
});

export const towerTheme = (floor: number): string => [ 'tower', 'stone', 'crypt', 'crystal', 'dusk' ][Math.floor((floor - 1) / 20)] ?? 'tower';
