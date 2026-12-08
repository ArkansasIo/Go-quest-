/**
 * The campaign: acts, main quests and side quests, built from the authored outlines in
 * campaignData.ts and the loaded world.
 *
 * - **Base game:** 12 acts, one per region. Each has 8 main quests, ending with the region's
 *   tyrant and its Codex page, and 25 side quests.
 * - **Expansions:** 9 expansions of 6 acts each, spanning levels 31-720. Each act has 6 main
 *   quests, ending with a villain the hero confronts from the quest log, and 18 side quests.
 *
 * Objectives are tied to things the game already tracks: zones and maps visited, monsters
 * beaten (by zone, region or biome), boss and instance flags, shrines, tower floors, rifts,
 * gathering and crafting, masterwork ranks, D20 ability checks, and story-boss fights.
 */
import { LEGACY_ZONE_COUNT, REGIONS, SITES, SETTLEMENTS, ZONES, ZoneDef } from '../systems/world';
import { MAX_LEVEL, xpForLevel } from '../systems/progression';
import { hashString, seededRng } from '../systems/rng';
import { BASE_ACTS, EXPANSIONS, Ability, ChallengeKind } from './campaignData';
import { DUNGEONS, TOWNS } from './regions';
import { GATES, TOWER_FLOORS, towerFlag } from './gates';
import { gatePortals } from './atlas';
import { archBossFirstFlag, archBossZone, getArchBoss, zoneBossFirstFlag, zoneBosses } from './worldBosses';
import { MAX_GREATER_TIER } from './rifts';

export type Objective =
    | { type: 'visit'; zone: number; label: string }
    | { type: 'enter'; map: string; label: string }
    | { type: 'kill'; count: number; zone?: number; region?: string; biomes?: string[]; label: string }
    | { type: 'flag'; flag: string; label: string }
    | { type: 'shrine'; region: string; label: string }
    | { type: 'level'; level: number; label: string }
    | { type: 'counter'; counter: QuestCounter; count: number; label: string }
    | { type: 'greater'; tier: number; label: string }
    | { type: 'masterwork'; rank: number; label: string }
    | { type: 'check'; ability: Ability; dc: number; label: string }
    | { type: 'confront'; villain: string; art: string; level: number; flag: string; label: string };

export type QuestCounter = 'gathered' | 'crafted' | 'rifts';

export interface QuestDef {
    id: string;
    title: string;
    kind: 'main' | 'side';
    act: string;
    giver: string;
    text: string;
    level: number;
    objectives: Objective[];
    xp: number;
    gold: number;
}

export interface ActDef {
    id: string;
    /** 'base' or an expansion id (x1-x9). */
    campaign: string;
    campaignName: string;
    /** 1-12 for the base game, 1-6 within an expansion. */
    number: number;
    title: string;
    synopsis: string;
    epilogue: string;
    minLevel: number;
    maxLevel: number;
    main: string[];
    side: string[];
}

export interface Campaign {
    acts: ActDef[];
    quests: Map<string, QuestDef>;
}

/** What objective checks need to know about the game. */
export interface QuestWorld {
    flags: readonly string[];
    shrines: readonly string[];
    heroLevel: number;
    counters: Record<QuestCounter, number>;
    greaterBest: number;
    maxMasterwork: number;
}

export interface QuestProgress {
    id: string;
    /** Kill counts / check passes per objective. */
    counts: number[];
    /** Counter values when the quest was accepted. */
    base: number[];
    ready: boolean;
}

export interface QuestLog {
    active: QuestProgress[];
    done: string[];
    /** Quest id -> game clock of the last failed check (checks can be retried an hour later). */
    lastCheck: Record<string, number>;
}

export const createQuestLog = (): QuestLog => ({ active: [], done: [], lastCheck: {} });

export const MAX_SIDE_QUESTS = 25;
export const BASE_MAIN_PER_ACT = 8;
export const BASE_SIDE_PER_ACT = 25;
export const EXP_MAIN_PER_ACT = 6;
export const EXP_SIDE_PER_ACT = 18;

// ------------------------------------------------------------------------------ names & text

const NAME_A = [ 'Bren', 'Cora', 'Dov', 'Elsa', 'Fen', 'Garr', 'Hild', 'Ivo', 'Jessa', 'Kel', 'Lorn', 'Mira', 'Nell', 'Orrin', 'Pell', 'Quin',
    'Rhea', 'Sten', 'Tova', 'Ulric', 'Vesna', 'Wynn', 'Yara', 'Zeb' ];
const NAME_B = [ 'Ashby', 'Brightwater', 'Coldbrook', 'Dunmore', 'Emberly', 'Fairweather', 'Greyhill', 'Hollins', 'Ironside', 'Juniper',
    'Kettle', 'Larkspur', 'Millstone', 'Nightingale', 'Oakes', 'Pennyworth', 'Quarry', 'Redfern', 'Stonebridge', 'Thatcher' ];
const ROLES = [ 'the farmer', 'the hunter', 'the innkeeper', 'the scholar', 'the miner', 'the herbalist', 'the guard captain', 'the merchant',
    'the priest', 'the smith', 'the trapper', 'the cartographer', 'the ferryman', 'the widow', 'the bard', 'the alchemist' ];

const giverFor = (seed: string): string => {
    const rng = seededRng(hashString(seed));
    return `${NAME_A[Math.floor(rng() * NAME_A.length)]} ${NAME_B[Math.floor(rng() * NAME_B.length)]}, ${ROLES[Math.floor(rng() * ROLES.length)]}`;
};

const pick = <T>(arr: readonly T[], n: number): T => arr[(n % arr.length + arr.length) % arr.length];

const titleCase = (s: string): string => s.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase());

/** Monster flavour per biome, for bounty text. */
const BIOME_FOES: Record<string, string[]> = {
    grassland: [ 'wolves', 'bandits', 'gnolls', 'wild boars' ], forest: [ 'goblins', 'briar hounds', 'spiders', 'twig blights' ],
    hills: [ 'hill trolls', 'crag goblins', 'barrow wights', 'ogres' ], mountain: [ 'golems', 'wyverns', 'harpies', 'stone trolls' ],
    desert: [ 'scorpions', 'mummies', 'dune stingers', 'sand wraiths' ], badlands: [ 'hellhounds', 'salamanders', 'raiders', 'vultures' ],
    swamp: [ 'bog oozes', 'hags\' servants', 'lizardfolk', 'will-o\'-wisps' ], coast: [ 'sahuagin', 'wreckers', 'giant crabs', 'merrow' ],
    volcanic: [ 'magma oozes', 'fire cultists', 'salamanders', 'forge golems' ], tundra: [ 'frost wolves', 'yetis', 'snow wraiths', 'ice trolls' ],
    jungle: [ 'raptors', 'idol guards', 'vine horrors', 'serpents' ], blight: [ 'ghouls', 'skeletons', 'grave hounds', 'liches\' acolytes' ],
    crystal: [ 'crystal oozes', 'glassfangs', 'mirror knights', 'storm wisps' ], dusk: [ 'shadows', 'dusk hounds', 'night knights', 'wraiths' ],
};

const BOUNTY_TITLES = [ 'Bounty: {foe} of {place}', 'Thin the {foe}', 'Trouble in {place}', 'Clear the Road', 'No Rest for the {foe}', 'Hunters Wanted' ];
const BOUNTY_TEXT = [ '{foe} have overrun {place}. Drive them back before they reach the farms.',
    'The roads through {place} are not safe. Put down the {foe} and I will pay well.',
    'My family cannot leave the house for fear of the {foe} in {place}. Please.',
    'The garrison is stretched thin. Cull the {foe} around {place} and report back.' ];
const EXPLORE_TITLES = [ 'Map the {place}', 'The Lost Surveyor', 'What Lies in {place}', 'Old Paths' ];
const EXPLORE_TEXT = [ 'Nobody has charted {place} in a generation. Walk it and tell me what is there.',
    'A surveyor went into {place} and never came back. Find out what became of the trail.',
    'Something glimmers in {place} at night. Go and look, so I do not have to.' ];
const SITE_TITLES = [ 'A Letter for {place}', 'Supplies for {place}', 'Secrets of {place}', 'The Keeper of {place}' ];
const SITE_TEXT = [ 'Carry this letter to {place}. Do not open it.', '{place} has run short of supplies. Deliver this pack.',
    'They say {place} hides something old. See for thyself.', 'Go to {place} and make sure all is well there.' ];
const GATHER_TITLES = [ 'Herbs for {place}', 'Ore for the Forge of {place}', 'Hides for a {place} Winter', 'A Full Larder in {place}', 'The {place} Apothecary' ];
const GATHER_TEXT = [ 'Gather what the land offers: herbs, ore or hides. Any will help.', 'Our stores are empty before the cold. Bring materials from the wild.' ];
const CRAFT_TITLES = [ 'Tools for {place}', 'The {place} Apprentice', 'Made to Last in {place}', 'A {place} Commission' ];
const CRAFT_TEXT = [ 'Show me thou canst make something useful with thine own hands.', 'The guild needs goods. Craft them and the guild will remember.' ];
const BOSS_TITLES = [ 'The Master of {place}', 'Terror of {place}', 'Head of the Beast', 'A Bounty on {boss}' ];
const BOSS_TEXT = [ '{boss} rules {place} and nothing is safe while it lives.', 'Bring down {boss} of {place}. The reward is posted in every tavern.' ];
const GATE_TITLES = [ 'Into {place}', 'Beyond the Gate', 'The Warden\'s Challenge', 'Clear {place}' ];
const GATE_TEXT = [ 'The gate to {place} has been left open too long. Go in and finish whatever waits at the end.',
    'The Gatehall wardens want {place} cleared. Prove thyself there.' ];
const CHECK_TASKS: Record<Ability, string[]> = {
    STR: [ 'lift the fallen beam off the trapped miner', 'force open the rusted floodgate', 'win the arm-wrestling bout at the inn' ],
    DEX: [ 'pick the lock of the old strongbox', 'cross the rotten rope bridge', 'catch the runaway goat' ],
    CON: [ 'drink the dwarves under the table', 'march through the night without rest', 'endure the fever-swamp air' ],
    INT: [ 'decipher the faded map', 'solve the riddle-lock', 'identify the strange potion' ],
    WIS: [ 'track the missing child through the woods', 'calm the spooked horses', 'sense the ambush before it springs' ],
    CHA: [ 'talk down the angry mob', 'haggle with the stubborn merchant', 'perform for the crowd at the festival' ],
};
const ABILITIES: Ability[] = [ 'STR', 'DEX', 'CON', 'INT', 'WIS', 'CHA' ];
const ABILITY_TITLE: Record<Ability, string> = {
    STR: 'A Test of Strength', DEX: 'Nimble Work', CON: 'Endurance', INT: 'A Puzzle', WIS: 'Keen Senses', CHA: 'A Silver Tongue',
};

const capitalize = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

const fill = (t: string, vars: Record<string, string>): string => capitalize(t.replace(/\{(\w+)\}/g, (m, k: string) => vars[k] ?? m));

// ------------------------------------------------------------------------------ rewards

/** Experience a quest pays: a share of the XP needed to level at its level. */
export const questXp = (level: number, kind: 'main' | 'side'): number => {
    const l = Math.max(1, Math.min(MAX_LEVEL - 1, level));
    const gap = xpForLevel(l + 1) - xpForLevel(l);
    return Math.max(kind === 'main' ? 12 : 5, Math.round(gap * (kind === 'main' ? 0.6 : 0.25)));
};

export const questGold = (level: number, kind: 'main' | 'side'): number => Math.round((10 + level * 6) * (kind === 'main' ? 3 : 1.5));

/** DC for an ability check at a level: 10 at the start, up to 25 by level 720. */
export const checkDc = (level: number): number => Math.min(25, 10 + Math.floor(Math.min(level, MAX_LEVEL) / 48));

// ------------------------------------------------------------------------------ building

const townMapFor = (region: string): { map: string; name: string } | undefined => {
    const town = TOWNS.find((t) => t.region === region);
    if (town) {
        return { map: town.map, name: town.name };
    }
    const s = SETTLEMENTS.find((x) => x.country === region);
    return s ? { map: s.map, name: s.name } : undefined;
};

const regionLevels = (region: string): [number, number] => REGIONS.find((r) => r.id === region)?.levels ?? [ 1, 5 ];

const zoneRef = (z: ZoneDef): string => titleCase(z.name);

const make = (q: Omit<QuestDef, 'xp' | 'gold'>): QuestDef => ({ ...q, xp: questXp(q.level, q.kind), gold: questGold(q.level, q.kind) });

/** Builds one side quest of the given variety. */
const sideQuest = (id: string, act: string, n: number, level: number, zones: ZoneDef[], opts: {
    region?: string; sites: { map: string; name: string }[]; gates: { id: string; name: string; level: number }[]; endgame: boolean;
}): QuestDef => {
    const zone = pick(zones, n * 3 + 1);
    const biome = zone?.biome ?? 'grassland';
    const foe = pick(BIOME_FOES[biome] ?? BIOME_FOES.grassland, n);
    const place = zone ? zoneRef(zone) : 'the wilds';
    const giver = giverFor(id);
    const kinds = opts.endgame ?
        [ 'bounty', 'boss', 'rift', 'check', 'gate', 'gather', 'bounty', 'greater', 'craft', 'masterwork', 'explore', 'tower', 'bounty', 'boss', 'check', 'rift', 'gate', 'site' ] :
        [ 'bounty', 'explore', 'gather', 'bounty', 'check', 'boss', 'site', 'craft', 'bounty', 'gate', 'explore', 'check', 'bounty' ];
    const kind = pick(kinds, n);
    const base = { id, act, kind: 'side' as const, giver, level };
    switch (kind) {
        case 'explore':
            if (zone) {
                return make({ ...base, title: fill(pick(EXPLORE_TITLES, n), { place }), text: fill(pick(EXPLORE_TEXT, n), { place }),
                    objectives: [ { type: 'visit', zone: zone.index, label: `Explore ${place}` } ] });
            }
            break;
        case 'site': {
            const site = opts.sites.length ? pick(opts.sites, n) : undefined;
            if (site) {
                const p = titleCase(site.name);
                return make({ ...base, title: fill(pick(SITE_TITLES, n), { place: p }), text: fill(pick(SITE_TEXT, n), { place: p }),
                    objectives: [ { type: 'enter', map: site.map, label: `Go to ${p}` } ] });
            }
            break;
        }
        case 'gather': {
            const count = 3 + n % 4 + (opts.endgame ? 3 : 0);
            return make({ ...base, title: fill(pick(GATHER_TITLES, n), { place }), text: pick(GATHER_TEXT, n),
                objectives: [ { type: 'counter', counter: 'gathered', count, label: `Gather materials ${count} times` } ] });
        }
        case 'craft': {
            const count = 2 + n % 3;
            return make({ ...base, title: fill(pick(CRAFT_TITLES, n), { place }), text: pick(CRAFT_TEXT, n),
                objectives: [ { type: 'counter', counter: 'crafted', count, label: `Craft ${count} items` } ] });
        }
        case 'check': {
            const ability = pick(ABILITIES, n + hashString(id));
            const task = pick(CHECK_TASKS[ability], n);
            const dc = checkDc(level);
            return make({ ...base, title: `${ABILITY_TITLE[ability]} in ${place}`, text: `${giver.split(',')[0]} of ${place} needs someone to ${task}.`,
                objectives: [ { type: 'check', ability, dc, label: `${ability} DC ${dc}: ${task}` } ] });
        }
        case 'boss': {
            const zb = zone ? zoneBosses().find((b) => b.zone.index === zone.index) : undefined;
            if (zb) {
                return make({ ...base, title: fill(pick(BOSS_TITLES, n), { place, boss: zb.name }), text: fill(pick(BOSS_TEXT, n), { place, boss: zb.name }),
                    objectives: [ { type: 'flag', flag: zoneBossFirstFlag(zb.id), label: `Defeat ${zb.name}` } ] });
            }
            break;
        }
        case 'gate': {
            const g = opts.gates.length ? pick(opts.gates, n) : undefined;
            if (g) {
                const p = titleCase(g.name);
                return make({ ...base, title: fill(pick(GATE_TITLES, n), { place: p }), text: fill(pick(GATE_TEXT, n), { place: p }),
                    objectives: [ { type: 'flag', flag: `inst:${g.id}`, label: `Clear ${p} (L${g.level})` } ] });
            }
            break;
        }
        case 'rift': {
            const count = 1 + n % 3;
            return make({ ...base, title: `Rift Tears near ${place}`, text: `The rifts are widening near ${place}. Clear some, and the Riftkeeper will breathe easier.`,
                objectives: [ { type: 'counter', counter: 'rifts', count, label: `Clear ${count} rift${count > 1 ? 's' : ''}` } ] });
        }
        case 'greater': {
            const tier = Math.max(1, Math.min(MAX_GREATER_TIER, Math.ceil((level - 10) / 5) - 4));
            return make({ ...base, title: `Greater Rift ${tier}`, text: `Push deeper into the greater rifts than most dare. ${giver.split(',')[0]} has wagered on thee.`,
                objectives: [ { type: 'greater', tier, label: `Clear greater rift tier ${tier}` } ] });
        }
        case 'masterwork': {
            const rank = Math.max(1, Math.min(12, Math.floor(level / 60)));
            return make({ ...base, title: `Steel for ${place}`, text: `The smiths of ${place} judge a warrior by their steel. Bring a masterworked piece.`,
                objectives: [ { type: 'masterwork', rank, label: `Masterwork any piece to rank ${rank}` } ] });
        }
        case 'tower': {
            const asc = Math.max(0, Math.min(7, Math.floor((level - 2) / 90)));
            const floor = Math.max(10, Math.min(TOWER_FLOORS, Math.round((level - asc * 90 - 1) / 0.9 / 10) * 10));
            return make({ ...base, title: `Tower Floor ${floor}${asc ? ` A${asc}` : ''}`, text: 'Light another lantern in the Tower of Trials.',
                objectives: [ { type: 'flag', flag: towerFlag(floor, asc), label: `Beat the floor ${floor} sentinel${asc ? ` (ascension ${asc})` : ''}` } ] });
        }
        default:
            break;
    }
    const count = 5 + n % 6 + (opts.endgame ? 5 : 0);
    return make({ ...base, title: fill(pick(BOUNTY_TITLES, n), { foe: titleCase(foe), place }), text: fill(pick(BOUNTY_TEXT, n), { foe, place }),
        objectives: [ zone ? { type: 'kill', count, zone: zone.index, label: `Defeat ${count} monsters in ${place}` } :
            { type: 'kill', count, region: opts.region, label: `Defeat ${count} monsters` } ] });
};

const buildBase = (quests: Map<string, QuestDef>): ActDef[] => BASE_ACTS.map((outline, i) => {
    const actId = `base${i + 1}`;
    const [ lo, hi ] = regionLevels(outline.region);
    const zones = ZONES.filter((z) => z.index < LEGACY_ZONE_COUNT && z.country === outline.region)
        .sort((a, b) => a.minLevel - b.minLevel || a.index - b.index);
    const town = townMapFor(outline.region);
    const dungeon = DUNGEONS.find((d) => d.region === outline.region);
    const top = [ ...zones ].sort((a, b) => b.maxLevel - a.maxLevel)[0] as ZoneDef | undefined;
    const zb = top ? zoneBosses().find((b) => b.zone.index === top.index) : undefined;
    const levelAt = (stage: number) => Math.round(lo + stage * (hi - lo) / (BASE_MAIN_PER_ACT - 1));
    const giver = outline.ally;
    const main: QuestDef[] = [];
    const add = (stage: number, title: string, text: string, objectives: Objective[]) => {
        main.push(make({ id: `${actId}:m${stage + 1}`, act: actId, kind: 'main', giver, level: levelAt(stage), title, text, objectives }));
    };
    add(0, outline.title, `${outline.hook} Seek out ${outline.ally}${town ? ` in ${titleCase(town.name)}` : ''}.`,
        town ? [ { type: 'enter', map: town.map, label: `Reach ${titleCase(town.name)}` } ] : [ { type: 'level', level: lo, label: `Reach level ${lo}` } ]);
    add(1, 'Lay of the Land', `${outline.ally} wants to know how far the trouble has spread.`,
        zones.slice(0, 2).map((z): Objective => ({ type: 'visit', zone: z.index, label: `Explore ${zoneRef(z)}` })));
    add(2, 'Thin the Shadows', 'Monsters grow bold across the region. Drive them back.',
        [ { type: 'kill', count: 8, region: outline.region, label: 'Defeat 8 monsters in the region' } ]);
    add(3, `${outline.ally.split(' of ')[0]}'s Request`, `Before ${outline.ally} will trust thee with more, thou must ${outline.check.task}.`,
        [ { type: 'check', ability: outline.check.ability, dc: checkDc(levelAt(3)) + Math.floor(i / 3), label: `${outline.check.ability} check: ${outline.check.task}` } ]);
    add(4, titleCase(outline.lieutenant), `${titleCase(outline.lieutenant)} answer to a master in the region's wildest zone.`,
        zb ? [ { type: 'flag', flag: zoneBossFirstFlag(zb.id), label: `Defeat ${zb.name}` } ] : [ { type: 'kill', count: 10, region: outline.region, label: 'Defeat 10 monsters' } ]);
    add(5, 'Light the Lantern', 'A lantern shrine in this land still holds a spark of the Codex. Light it.',
        [ { type: 'shrine', region: outline.region, label: 'Light the region\'s lantern shrine' } ]);
    if (dungeon) {
        add(6, `Into ${titleCase(dungeon.name)}`, `The trail leads into ${titleCase(dungeon.name)}.`,
            [ { type: 'enter', map: `${dungeon.prefix}1`, label: `Enter ${titleCase(dungeon.name)}` } ]);
        add(7, `The Tyrant of ${titleCase(dungeon.name)}`, `Face the tyrant at the bottom of ${titleCase(dungeon.name)} and recover the Codex page.`,
            [ { type: 'flag', flag: `boss:${dungeon.boss}`, label: 'Defeat the tyrant' } ]);
    }
    const sites = SITES.filter((s) => s.zone < LEGACY_ZONE_COUNT && s.region === outline.region).map((s) => ({ map: s.map, name: s.name }));
    const gates = gatePortals().filter((p) => p.zone.country === outline.region && p.gate.level <= hi + 8).map((p) => p.gate);
    const side = Array.from({ length: BASE_SIDE_PER_ACT }, (u, n) =>
        sideQuest(`${actId}:s${n + 1}`, actId, n + i * 7, Math.min(hi, lo + Math.floor(n * (hi - lo + 1) / BASE_SIDE_PER_ACT)), zones,
            { region: outline.region, sites, gates, endgame: false }));
    [ ...main, ...side ].forEach((q) => quests.set(q.id, q));
    return {
        id: actId, campaign: 'base', campaignName: 'LANTERNS OF AELMOOR', number: i + 1, title: outline.title, synopsis: outline.hook,
        epilogue: outline.epilogue, minLevel: lo, maxLevel: hi, main: main.map((q) => q.id), side: side.map((q) => q.id),
    };
});

const challengeObjective = (kind: ChallengeKind, level: number, zones: ZoneDef[], biomes: string[], n: number): Objective => {
    if (kind === 'arch') {
        const biome = biomes.find((b) => archBossZone(b)) ?? biomes[0];
        const arch = getArchBoss(biome);
        if (arch && archBossZone(biome)) {
            return { type: 'flag', flag: archBossFirstFlag(biome), label: `Defeat ${arch.name}` };
        }
    }
    if (kind === 'zoneboss') {
        const zb = zones.length ? zoneBosses().find((b) => b.zone.index === pick(zones, n).index) : undefined;
        if (zb) {
            return { type: 'flag', flag: zoneBossFirstFlag(zb.id), label: `Defeat ${zb.name}` };
        }
    }
    if (kind === 'tower') {
        const asc = Math.max(0, Math.min(7, Math.floor((level - 2) / 90)));
        const floor = Math.max(10, Math.min(TOWER_FLOORS, Math.round((level - asc * 90 - 1) / 0.9 / 10) * 10));
        return { type: 'flag', flag: towerFlag(floor, asc), label: `Beat the Tower floor ${floor} sentinel${asc ? ` (ascension ${asc})` : ''}` };
    }
    const tier = Math.max(1, Math.min(MAX_GREATER_TIER, Math.ceil((level - 10) / 5)));
    return { type: 'greater', tier, label: `Clear greater rift tier ${tier}` };
};

/** Content levels of expansion e (1-9), act a (1-6). */
export const expansionActLevels = (e: number, a: number): [number, number] => {
    const lo = 31 + (e - 1) * 77 + (a - 1) * 13;
    const hi = e === 9 && a === 6 ? MAX_LEVEL : Math.min(MAX_LEVEL, lo + 12);
    return [ lo, hi ];
};

const buildExpansions = (quests: Map<string, QuestDef>): ActDef[] => EXPANSIONS.flatMap((exp, ei) => exp.acts.map((outline, ai) => {
    const actId = `${exp.id}a${ai + 1}`;
    const [ lo, hi ] = expansionActLevels(ei + 1, ai + 1);
    const zones = ZONES.filter((z) => z.index < LEGACY_ZONE_COUNT && exp.biomes.includes(z.biome) && z.row !== undefined);
    const zone = zones.length ? pick(zones, ai * 5 + ei * 3) : ZONES[0];
    const gate = pick(GATES, ei * 6 + ai * 5 + 7);
    const levelAt = (stage: number) => Math.round(lo + stage * (hi - lo) / (EXP_MAIN_PER_ACT - 1));
    const giver = giverFor(`${actId}:ally`);
    const main: QuestDef[] = [];
    const add = (stage: number, title: string, text: string, objectives: Objective[]) => {
        main.push(make({ id: `${actId}:m${stage + 1}`, act: actId, kind: 'main', giver, level: levelAt(stage), title, text, objectives }));
    };
    const place = zone ? zoneRef(zone) : 'the wilds';
    add(0, outline.title, `${outline.synopsis} The first signs were seen in ${place}.`,
        zone ? [ { type: 'visit', zone: zone.index, label: `Go to ${place}` } ] : [ { type: 'level', level: lo, label: `Reach level ${lo}` } ]);
    add(1, `Servants of ${outline.villain}`, `${outline.villain}'s creatures roam the ${exp.biomes.join(', ')} lands and the rifts of those biomes.`,
        [ { type: 'kill', count: 12, biomes: exp.biomes, label: `Defeat 12 monsters in ${exp.biomes.join('/')} lands or rifts` } ]);
    add(2, ABILITY_TITLE[outline.check.ability], `To go on, thou must ${outline.check.task}.`,
        [ { type: 'check', ability: outline.check.ability, dc: checkDc(levelAt(2)), label: `${outline.check.ability} check: ${outline.check.task}` } ]);
    add(3, `The Gate of ${titleCase(gate.name)}`, `A clue to ${outline.villain}'s plan lies at the end of ${titleCase(gate.name)}.`,
        [ { type: 'flag', flag: `inst:${gate.id}`, label: `Clear ${titleCase(gate.name)}` } ]);
    add(4, 'Proving Ground', `Only the strongest can stand before ${outline.villain}. Prove thy strength.`,
        [ challengeObjective(outline.challenge, levelAt(4), zones, exp.biomes, ai + ei) ]);
    add(5, `Confront ${outline.villain}`, `${outline.villain} waits. End this.`,
        [ { type: 'confront', villain: outline.villain, art: outline.art, level: hi, flag: `qboss:${actId}`, label: `Defeat ${outline.villain} (L${hi})` } ]);
    const gates = gatePortals().filter((p) => exp.biomes.includes(p.zone.biome)).map((p) => p.gate);
    const sites = SITES.filter((s) => s.zone < LEGACY_ZONE_COUNT && exp.biomes.includes(s.biome)).map((s) => ({ map: s.map, name: s.name }));
    const side = Array.from({ length: EXP_SIDE_PER_ACT }, (u, n) =>
        sideQuest(`${actId}:s${n + 1}`, actId, n + ai * 5 + ei * 11, Math.min(hi, lo + Math.floor(n * (hi - lo + 1) / EXP_SIDE_PER_ACT)), zones,
            { sites, gates, endgame: true }));
    [ ...main, ...side ].forEach((q) => quests.set(q.id, q));
    return {
        id: actId, campaign: exp.id, campaignName: exp.name.toUpperCase(), number: ai + 1, title: outline.title, synopsis: outline.synopsis,
        epilogue: `${outline.villain} is defeated.${ai === 5 ? ` ${exp.name} is over, for now.` : ''}`, minLevel: lo, maxLevel: hi,
        main: main.map((q) => q.id), side: side.map((q) => q.id),
    };
}));

let cache: { zones: number; campaign: Campaign } | undefined;

/** The whole campaign (rebuilt once the world is loaded). */
export const campaign = (): Campaign => {
    if (cache?.zones !== ZONES.length) {
        const quests = new Map<string, QuestDef>();
        const acts = [ ...buildBase(quests), ...buildExpansions(quests) ];
        cache = { zones: ZONES.length, campaign: { acts, quests } };
    }
    return cache.campaign;
};

export const getQuest = (id: string): QuestDef | undefined => campaign().quests.get(id);
export const getAct = (id: string): ActDef | undefined => campaign().acts.find((a) => a.id === id);

// ------------------------------------------------------------------------------ progress

export const actDone = (act: ActDef, done: readonly string[]): boolean => act.main.every((id) => done.includes(id));

/** Is an act open? Base acts open in order; expansions open after the base game, each after the last. */
export const actUnlocked = (act: ActDef, done: readonly string[]): boolean => {
    const acts = campaign().acts;
    const idx = acts.indexOf(act);
    if (idx <= 0) {
        return true;
    }
    const prev = act.number === 1 && act.campaign !== 'base' ?
        acts.filter((a) => a.campaign === (act.campaign === 'x1' ? 'base' : `x${parseInt(act.campaign.substring(1), 10) - 1}`)).at(-1) :
        acts[idx - 1];
    return !prev || actDone(prev, done);
};

/** The next main quest of each open campaign track (the base game and each expansion). */
export const currentMainQuests = (done: readonly string[]): QuestDef[] => {
    const out: QuestDef[] = [];
    for (const track of [ 'base', ...EXPANSIONS.map((e) => e.id) ]) {
        const act = campaign().acts.find((a) => a.campaign === track && !actDone(a, done));
        if (act && actUnlocked(act, done)) {
            const id = act.main.find((q) => !done.includes(q));
            const q = id ? getQuest(id) : undefined;
            if (q) {
                out.push(q);
            }
        }
    }
    return out;
};

export const counterValue = (w: QuestWorld, c: QuestCounter): number => w.counters[c];

export const startProgress = (q: QuestDef, w: QuestWorld): QuestProgress => ({
    id: q.id, ready: false, counts: q.objectives.map(() => 0),
    base: q.objectives.map((o) => o.type === 'counter' ? counterValue(w, o.counter) : 0),
});

/** How far along an objective is: [current, needed]. */
export const objectiveProgress = (o: Objective, p: QuestProgress, i: number, w: QuestWorld): [number, number] => {
    switch (o.type) {
        case 'visit':
            return [ w.flags.includes(`zone:${o.zone}`) ? 1 : 0, 1 ];
        case 'enter':
            return [ w.flags.includes(`map:${o.map}`) ? 1 : 0, 1 ];
        case 'kill':
            return [ Math.min(o.count, p.counts[i] ?? 0), o.count ];
        case 'flag':
            return [ w.flags.includes(o.flag) ? 1 : 0, 1 ];
        case 'confront':
            return [ w.flags.includes(o.flag) ? 1 : 0, 1 ];
        case 'shrine':
            return [ w.shrines.includes(o.region) ? 1 : 0, 1 ];
        case 'level':
            return [ Math.min(o.level, w.heroLevel), o.level ];
        case 'counter':
            return [ Math.min(o.count, Math.max(0, counterValue(w, o.counter) - (p.base[i] ?? 0))), o.count ];
        case 'greater':
            return [ Math.min(o.tier, w.greaterBest), o.tier ];
        case 'masterwork':
            return [ Math.min(o.rank, w.maxMasterwork), o.rank ];
        case 'check':
            return [ Math.min(1, p.counts[i] ?? 0), 1 ];
    }
};

export const questComplete = (q: QuestDef, p: QuestProgress, w: QuestWorld): boolean =>
    q.objectives.every((o, i) => {
        const [ cur, need ] = objectiveProgress(o, p, i, w);
        return cur >= need;
    });

/** Counts a beaten monster towards kill objectives. */
export const countKill = (q: QuestDef, p: QuestProgress, where: { zone?: number; region?: string; biome?: string }): boolean => {
    let changed = false;
    q.objectives.forEach((o, i) => {
        if (o.type !== 'kill') {
            return;
        }
        const ok = o.zone !== undefined ? where.zone === o.zone : o.region ? where.region === o.region : o.biomes ? !!where.biome && o.biomes.includes(where.biome) : true;
        if (ok && (p.counts[i] ?? 0) < o.count) {
            p.counts[i] = (p.counts[i] ?? 0) + 1;
            changed = true;
        }
    });
    return changed;
};

export const campaignTotals = (): { acts: number; main: number; side: number } => {
    const qs = [ ...campaign().quests.values() ];
    return { acts: campaign().acts.length, main: qs.filter((q) => q.kind === 'main').length, side: qs.filter((q) => q.kind === 'side').length };
};
