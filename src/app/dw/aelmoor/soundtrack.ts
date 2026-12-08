/**
 * The soundtrack of Aelmoor: 77 music tracks, the jingles and the sound effects, and which
 * track plays where (docs/MUSIC_AND_AUDIO.md). All of it is generated: the orchestral title theme
 * by tools/audio/gen_title_theme.py, the orchestral prologue and core in-game tracks (castle,
 * town, overworld, dungeon, battle, boss) by tools/audio/gen_orchestral.py, the rest (chiptune)
 * by tools/audio/gen_audio.py.
 *
 * The 12 core tracks load with the game. The other 65 load in the background after the
 * title screen, and on demand the first time they are needed; until then the track's
 * fallback (a core track of the same mood) plays.
 */

export type TrackCategory = 'menu' | 'field' | 'town' | 'dungeon' | 'instance' | 'battle' | 'story' | 'vocal';

export interface TrackDef {
    id: string;
    file: string;
    title: string;
    category: TrackCategory;
    /** Core tracks load with the game; the rest stream in later. */
    core: boolean;
    /** What plays until a streamed track has loaded. */
    fallback: string;
}

const core = (id: string, file: string, title: string, category: TrackCategory): TrackDef => ({ id, file, title, category, core: true, fallback: id });
const lazy = (id: string, file: string, title: string, category: TrackCategory, fallback: string): TrackDef =>
    ({ id, file, title, category, core: false, fallback });

export const TRACKS: TrackDef[] = [
    // core (12)
    // orchestral, with choir (tools/audio/gen_title_theme.py)
    core('MUSIC_TITLE_SCREEN', 'title_theme', 'The Lantern-Bearer\'s Vigil', 'menu'),
    // orchestral (tools/audio/gen_orchestral.py); the chiptune versions of these stay in the folder
    // as castle, town, overworld, dungeon, battle and boss
    core('MUSIC_PROLOGUE', 'prologue', 'Ashes of the Twelve Lanterns', 'story'),
    core('MUSIC_TANTEGEL', 'orch_castle', 'Lanternhold Keep', 'town'),
    core('MUSIC_TOWN', 'orch_town', 'Hearth and Market', 'town'),
    core('MUSIC_OVERWORLD', 'orch_overworld', 'The Heartland Road', 'field'),
    core('MUSIC_DUNGEON_FLOOR_1', 'orch_dungeon', 'Into the Depths', 'dungeon'),
    core('MUSIC_BATTLE', 'orch_battle', 'Steel and Ember', 'battle'),
    core('MUSIC_BOSS', 'orch_boss', 'The Tyrant Wakes', 'battle'),
    // chiptune (gen_audio.py)
    core('MUSIC_TANTEGEL_LOWER', 'castle_lower', 'Halls Below the Keep', 'town'),
    core('MUSIC_OVERWORLD_SOUTH', 'overworld_south', 'Southreach Wanderer', 'field'),
    core('MUSIC_OVERWORLD_EAST', 'overworld_east', 'Eastmarch Wind', 'field'),
    core('MUSIC_OVERWORLD_DUSK', 'overworld_dusk', 'Duskmoor', 'field'),
    // fields (10)
    lazy('MUSIC_FIELD_ELDERWOOD', 'field_elderwood', 'Elderwood Canopy', 'field', 'MUSIC_OVERWORLD'),
    lazy('MUSIC_FIELD_THORNWOOD', 'field_thornwood', 'Briar and Bramble', 'field', 'MUSIC_OVERWORLD'),
    lazy('MUSIC_FIELD_GREYPEAK', 'field_greypeak', 'Greypeak Ascent', 'field', 'MUSIC_OVERWORLD_EAST'),
    lazy('MUSIC_FIELD_SANDSPIRE', 'field_sandspire', 'Sands of Sandspire', 'field', 'MUSIC_OVERWORLD_SOUTH'),
    lazy('MUSIC_FIELD_SALTREACH', 'field_saltreach', 'Salt on the Wind', 'field', 'MUSIC_OVERWORLD_SOUTH'),
    lazy('MUSIC_FIELD_FROSTMARCH', 'field_frostmarch', 'Frostmarch', 'field', 'MUSIC_OVERWORLD_EAST'),
    lazy('MUSIC_FIELD_VERDANTDEEP', 'field_verdantdeep', 'The Verdant Deep', 'field', 'MUSIC_OVERWORLD_SOUTH'),
    lazy('MUSIC_FIELD_SILVERHAVEN', 'field_silverhaven', 'Silverhaven Lights', 'field', 'MUSIC_OVERWORLD_EAST'),
    lazy('MUSIC_FIELD_NIGHT', 'field_night', 'Under the Lantern Moon', 'field', 'MUSIC_OVERWORLD_DUSK'),
    lazy('MUSIC_RIDING', 'riding', 'Gallop Across Aelmoor', 'field', 'MUSIC_OVERWORLD'),
    // towns (4)
    lazy('MUSIC_TOWN_PORT', 'town_port', 'Harbour Bells', 'town', 'MUSIC_TOWN'),
    lazy('MUSIC_TOWN_MOUNTAIN', 'town_mountain', 'Stonekin Hearth', 'town', 'MUSIC_TOWN'),
    lazy('MUSIC_TOWN_DESERT', 'town_desert', 'Cinder Bazaar', 'town', 'MUSIC_TOWN'),
    lazy('MUSIC_VILLAGE', 'village', 'Little Village', 'town', 'MUSIC_TOWN'),
    // dungeons (6)
    lazy('MUSIC_CAVE', 'cave', 'Dripping Stone', 'dungeon', 'MUSIC_DUNGEON_FLOOR_1'),
    lazy('MUSIC_CRYPT', 'crypt', 'The Restless Dead', 'dungeon', 'MUSIC_DUNGEON_FLOOR_1'),
    lazy('MUSIC_RUINS', 'ruins', 'Forgotten Ruins', 'dungeon', 'MUSIC_DUNGEON_FLOOR_1'),
    lazy('MUSIC_ICE_CAVERN', 'ice_cavern', 'Crystal Hollow', 'dungeon', 'MUSIC_DUNGEON_FLOOR_1'),
    lazy('MUSIC_FIRE_DEPTHS', 'fire_depths', 'Forge of the Deep', 'dungeon', 'MUSIC_DUNGEON_FLOOR_1'),
    lazy('MUSIC_SUNKEN', 'sunken', 'Sunken Halls', 'dungeon', 'MUSIC_DUNGEON_FLOOR_1'),
    // instances (6)
    lazy('MUSIC_GATEHALL', 'gatehall', 'The Gatehall', 'instance', 'MUSIC_TANTEGEL_LOWER'),
    lazy('MUSIC_GROUP_DUNGEON', 'group_dungeon', 'Four Against the Dark', 'instance', 'MUSIC_DUNGEON_FLOOR_1'),
    lazy('MUSIC_RAID', 'raid', 'Twelve Banners', 'instance', 'MUSIC_DUNGEON_FLOOR_1'),
    lazy('MUSIC_TRIAL', 'trial', 'The Crucible', 'instance', 'MUSIC_DUNGEON_FLOOR_1'),
    lazy('MUSIC_TOWER', 'tower', 'Tower of Trials', 'instance', 'MUSIC_DUNGEON_FLOOR_1'),
    lazy('MUSIC_RIFT', 'rift', 'Riftlight', 'instance', 'MUSIC_DUNGEON_FLOOR_1'),
    // battles (5)
    lazy('MUSIC_BATTLE_NIGHT', 'battle_night', 'Moonlit Skirmish', 'battle', 'MUSIC_BATTLE'),
    lazy('MUSIC_ARCH_BOSS', 'arch_boss', 'Arch-Tyrant', 'battle', 'MUSIC_BOSS'),
    lazy('MUSIC_RAID_BOSS', 'raid_boss', 'Raid Lord', 'battle', 'MUSIC_BOSS'),
    lazy('MUSIC_ARENA', 'arena', 'Arena of Honor', 'battle', 'MUSIC_BATTLE'),
    lazy('MUSIC_FINAL_BOSS', 'final_boss', 'The Dusk King', 'battle', 'MUSIC_BOSS'),
    lazy('MUSIC_CHARACTER_CREATE', 'character_create', 'The Shape of a Hero', 'story', 'MUSIC_TITLE_SCREEN'),
    lazy('MUSIC_CLASS_WARRIOR', 'class_warrior', 'Oath of the Ironbound', 'story', 'MUSIC_BATTLE'),
    lazy('MUSIC_CLASS_MAGE', 'class_mage', 'The Arcane Constellation', 'story', 'MUSIC_TITLE_SCREEN'),
    lazy('MUSIC_CLASS_ROGUE', 'class_rogue', 'A Knife in the Moonlight', 'story', 'MUSIC_BATTLE'),
    lazy('MUSIC_CLASS_CLERIC', 'class_cleric', 'Vigil of the Dawn', 'story', 'MUSIC_TITLE_SCREEN'),
    lazy('MUSIC_STORY_GRIEF', 'story_grief', 'Elegy for a Fallen Crown', 'story', 'MUSIC_OVERWORLD_DUSK'),
    lazy('MUSIC_STORY_REVELATION', 'story_revelation', 'The Truth in the Ember', 'story', 'MUSIC_TITLE_SCREEN'),
    lazy('MUSIC_STORY_VICTORY', 'story_victory', 'A Dawn Reclaimed', 'story', 'MUSIC_OVERWORLD'),
    lazy('MUSIC_CUTSCENE_LAST_LIGHT', 'cutscene_last_light', 'The Last Light', 'story', 'MUSIC_TITLE_SCREEN'),
    lazy('MUSIC_CREDITS', 'credits', 'Where the Lanterns Lead', 'story', 'MUSIC_TITLE_SCREEN'),
    lazy('MUSIC_VOCAL_LAST_LIGHT', 'vocal_last_light', 'The Last Light (Song)', 'vocal', 'MUSIC_TITLE_SCREEN'),
    lazy('MUSIC_VOCAL_CROWN_ASHES', 'vocal_crown_ashes', 'Crown of Ashes (Song)', 'vocal', 'MUSIC_BOSS'),
    lazy('MUSIC_VOCAL_HEROES', 'vocal_heroes', 'Where Heroes Go to Die (Song)', 'vocal', 'MUSIC_OVERWORLD_DUSK'),
    lazy('MUSIC_FIELD_HOLLOWMERE', 'field_hollowmere', 'The Mire Remembers', 'field', 'MUSIC_OVERWORLD_SOUTH'),
    lazy('MUSIC_FIELD_ASHENBARROWS', 'field_ashenbarrows', 'Barrows of the Unquiet', 'field', 'MUSIC_OVERWORLD_DUSK'),
    lazy('MUSIC_FIELD_EMBERWASTE', 'field_emberwaste', 'Ashwind Expanse', 'field', 'MUSIC_OVERWORLD_EAST'),
    lazy('MUSIC_FIELD_MOONGLADE', 'field_moonglade', 'Silver Moon Glade', 'field', 'MUSIC_OVERWORLD'),
    lazy('MUSIC_TOWN_CAPITAL', 'town_capital', 'The Great Lanternhold', 'town', 'MUSIC_TANTEGEL'),
    lazy('MUSIC_TOWN_FRONTIER', 'town_frontier', 'The Frontier Hearth', 'town', 'MUSIC_TOWN'),
    lazy('MUSIC_TOWN_SACRED', 'town_sacred', 'Sanctuary of Bells', 'town', 'MUSIC_TOWN'),
    lazy('MUSIC_DUNGEON_ABYSS', 'dungeon_abyss', 'The Abyss Hungers', 'dungeon', 'MUSIC_DUNGEON_FLOOR_1'),
    lazy('MUSIC_DUNGEON_SHADOW', 'dungeon_shadow', 'Cathedral of the Hollow', 'dungeon', 'MUSIC_DUNGEON_FLOOR_1'),
    lazy('MUSIC_DUNGEON_DRAGON', 'dungeon_dragon', 'The Dragon\'s Sepulchre', 'dungeon', 'MUSIC_DUNGEON_FLOOR_1'),
    lazy('MUSIC_INSTANCE_CITADEL', 'instance_citadel', 'Citadel of Shadowbane', 'instance', 'MUSIC_BOSS'),
    lazy('MUSIC_INSTANCE_WAR', 'instance_war', 'The Twelve Banners', 'instance', 'MUSIC_BOSS'),
    lazy('MUSIC_INSTANCE_SANCTUM', 'instance_sanctum', 'Sanctum of the First Flame', 'instance', 'MUSIC_DUNGEON_FLOOR_1'),
    lazy('MUSIC_INSTANCE_APEX', 'instance_apex', 'The Apex Throne', 'instance', 'MUSIC_BOSS'),
    lazy('MUSIC_BATTLE_ELITE', 'battle_elite', 'Blood of the Fallen', 'battle', 'MUSIC_BATTLE'),
    lazy('MUSIC_BATTLE_CHAMPION', 'battle_champion', 'The Unbroken Champion', 'battle', 'MUSIC_BOSS'),
    lazy('MUSIC_BOSS_DRAGON', 'boss_dragon', 'The World-Eater\'s Oath', 'battle', 'MUSIC_BOSS'),
    lazy('MUSIC_BOSS_SHADOWBANE', 'boss_shadowbane', 'Crown of the Fallen', 'battle', 'MUSIC_BOSS'),
    lazy('MUSIC_BOSS_MALGRETH', 'boss_malgreth', 'Malgreth, King of the Eclipse', 'battle', 'MUSIC_BOSS'),
    lazy('MUSIC_BOSS_PHASE_TWO', 'boss_phase_two', 'Eclipse Ascendant', 'battle', 'MUSIC_BOSS'),
    lazy('MUSIC_BOSS_FINAL_REQUIEM', 'boss_final_requiem', 'Requiem of the Last King', 'battle', 'MUSIC_BOSS'),
];

export const getTrack = (id: string): TrackDef | undefined => TRACKS.find((t) => t.id === id);

/** Short sounds (loaded with the game): jingles and effects, by asset id -> file. */
export const JINGLES: Record<string, string> = {
    victory: 'victory', dead: 'dead', overnight: 'overnight', special: 'special_item',
    levelUp: 'jingle_levelUp', questComplete: 'jingle_questComplete', achievement: 'jingle_achievement',
};

export const SFX_IDS = [
    'menu', 'confirmation', 'talk', 'bump', 'stairs', 'run', 'door', 'openChest', 'attack', 'hit', 'excellentMove',
    'receiveDamage', 'prepareToAttack', 'missed1', 'missed2', 'castSpell', 'breatheFire',
    // added with the audio system
    'coin', 'purchase', 'equip', 'denied', 'heal', 'buff', 'debuff', 'critical', 'emberBurst', 'craftSuccess', 'craftFail',
    'forge', 'riftOpen', 'portal', 'partyJoin', 'readyCheck', 'lootRoll', 'questAccept', 'mapOpen', 'pageTurn', 'mount',
    'gather', 'shieldBlock', 'footstep',
] as const;

export type SfxId = typeof SFX_IDS[number];

// ------------------------------------------------------------------------------ where music plays

const FIELD_BY_REGION: Record<string, string> = {
    elderwood: 'MUSIC_FIELD_ELDERWOOD', thornwood: 'MUSIC_FIELD_THORNWOOD', greypeak: 'MUSIC_FIELD_GREYPEAK',
    sandspire: 'MUSIC_FIELD_SANDSPIRE', saltreach: 'MUSIC_FIELD_SALTREACH', frostmarch: 'MUSIC_FIELD_FROSTMARCH',
    verdantdeep: 'MUSIC_FIELD_VERDANTDEEP', silverhaven: 'MUSIC_FIELD_SILVERHAVEN', hollowmere: 'MUSIC_OVERWORLD_SOUTH',
    ashenbarrows: 'MUSIC_OVERWORLD_SOUTH', emberwaste: 'MUSIC_OVERWORLD_EAST', duskmoor: 'MUSIC_OVERWORLD_DUSK',
};

export interface FieldContext {
    region?: string;
    night: boolean;
    riding: boolean;
}

/** Overworld music: riding beats night, night beats the region's theme. */
export const fieldTrack = (ctx: FieldContext): string => {
    if (ctx.riding) {
        return 'MUSIC_RIDING';
    }
    if (ctx.region === 'duskmoor') {
        return 'MUSIC_OVERWORLD_DUSK';
    }
    if (ctx.night) {
        return 'MUSIC_FIELD_NIGHT';
    }
    return (ctx.region ? FIELD_BY_REGION[ctx.region] : undefined) ?? 'MUSIC_OVERWORLD';
};

const TOWN_MUSIC = [ 'MUSIC_TOWN', 'MUSIC_TOWN_PORT', 'MUSIC_TOWN_MOUNTAIN', 'MUSIC_TOWN_DESERT', 'MUSIC_VILLAGE' ];

/** Whether a map's music marks it as a town (no ESCAPE, no random fights). */
export const isTownMusic = (id: string | undefined): boolean => !!id && TOWN_MUSIC.includes(id);

/** Town music by the town's theme. */
export const townTrack = (theme: string | undefined): string => {
    switch (theme) {
        case 'coast': case 'ship':
            return 'MUSIC_TOWN_PORT';
        case 'mountain': case 'stone': case 'ice': case 'tundra': case 'crystal':
            return 'MUSIC_TOWN_MOUNTAIN';
        case 'sand': case 'forge': case 'volcanic':
            return 'MUSIC_TOWN_DESERT';
        case 'village': case 'farm': case 'camp':
            return 'MUSIC_VILLAGE';
        default:
            return 'MUSIC_TOWN';
    }
};

/** Dungeon music by theme or place kind. */
export const dungeonTrack = (theme: string | undefined): string => {
    switch (theme) {
        case 'cave': case 'mine': case 'stone': case 'mountain':
            return 'MUSIC_CAVE';
        case 'crypt': case 'catacomb': case 'blight': case 'dusk':
            return 'MUSIC_CRYPT';
        case 'ruin': case 'temple': case 'fort': case 'watchtower': case 'lighthouse': case 'sand':
            return 'MUSIC_RUINS';
        case 'ice': case 'tundra': case 'crystal':
            return 'MUSIC_ICE_CAVERN';
        case 'volcanic': case 'forge':
            return 'MUSIC_FIRE_DEPTHS';
        case 'swamp': case 'coast': case 'ship': case 'jungle': case 'briar':
            return 'MUSIC_SUNKEN';
        default:
            return 'MUSIC_DUNGEON_FLOOR_1';
    }
};

export interface BattleContext {
    finalBoss?: boolean;
    archBoss?: boolean;
    raidBoss?: boolean;
    boss?: boolean;
    arena?: boolean;
    night?: boolean;
}

/** Battle music: the biggest threat wins. */
export const battleTrack = (ctx: BattleContext): string => {
    if (ctx.finalBoss) {
        return 'MUSIC_FINAL_BOSS';
    }
    if (ctx.archBoss) {
        return 'MUSIC_ARCH_BOSS';
    }
    if (ctx.raidBoss) {
        return 'MUSIC_RAID_BOSS';
    }
    if (ctx.boss) {
        return 'MUSIC_BOSS';
    }
    if (ctx.arena) {
        return 'MUSIC_ARENA';
    }
    return ctx.night ? 'MUSIC_BATTLE_NIGHT' : 'MUSIC_BATTLE';
};

// ------------------------------------------------------------------------------ settings

export interface AudioSettings {
    master: number;
    music: number;
    sfx: number;
    muted: boolean;
    /** Track ids heard at least once (unlocks them in the Music Room). */
    heard: string[];
}

export const DEFAULT_AUDIO: AudioSettings = { master: 0.8, music: 0.7, sfx: 0.9, muted: false, heard: [] };

export const VOLUME_STEPS = 10;

/** Steps a 0-1 volume up or down by one tenth, clamped. */
export const stepVolume = (v: number, delta: number): number =>
    Math.round(Math.max(0, Math.min(1, v + delta / VOLUME_STEPS)) * VOLUME_STEPS) / VOLUME_STEPS;

/** A 10-cell text bar for a volume. */
export const volumeBar = (v: number): string => {
    const n = Math.round(v * VOLUME_STEPS);
    return `${'#'.repeat(n)}${'.'.repeat(VOLUME_STEPS - n)} ${Math.round(v * 100)}%`;
};

export const parseAudioSettings = (raw: string | null): AudioSettings => {
    try {
        const v = raw ? JSON.parse(raw) as Partial<AudioSettings> : {};
        const num = (x: unknown, d: number) => typeof x === 'number' && x >= 0 && x <= 1 ? x : d;
        return {
            master: num(v.master, DEFAULT_AUDIO.master),
            music: num(v.music, DEFAULT_AUDIO.music),
            sfx: num(v.sfx, DEFAULT_AUDIO.sfx),
            muted: v.muted === true,
            heard: Array.isArray(v.heard) ? v.heard.filter((h): h is string => typeof h === 'string') : [],
        };
    } catch {
        return { ...DEFAULT_AUDIO, heard: [] };
    }
};

// ------------------------------------------------------------------------------ menu cues

const CUES: [RegExp, SfxId | 'questComplete' | 'achievement' | 'levelUp'][] = [
    [ /achievement unlocked/i, 'achievement' ],
    [ /promoted to the next level/i, 'levelUp' ],
    [ /joins thy party/i, 'partyJoin' ],
    [ /ready check/i, 'readyCheck' ],
    [ /loot roll/i, 'lootRoll' ],
    [ /thou needest|not enough|cannot|must |is full|art not|no such|locked/i, 'denied' ],
    [ /quest complete|rewards?:|claimed/i, 'questComplete' ],
    [ /accepted|quest added/i, 'questAccept' ],
    [ /rift opens|keystone|enterest the rift/i, 'riftOpen' ],
    [ /temper|masterwork|reforge|salvage/i, 'forge' ],
    [ /crafted|thou makest|thou hast made|learned/i, 'craftSuccess' ],
    [ /failed|ruined/i, 'craftFail' ],
    [ /bought|purchased|thou buyest/i, 'purchase' ],
    [ /sold|gold\.?$|deposited|withdr/i, 'coin' ],
    [ /equipped|thou wearest|thou wieldest/i, 'equip' ],
    [ /enterest|travel|warp/i, 'portal' ],
];

/** A sound effect that fits a message shown in a menu (first match wins). */
export const cueFor = (lines: string[]): SfxId | 'questComplete' | 'achievement' | 'levelUp' | undefined => {
    const text = lines.join(' ');
    return CUES.find(([ re ]) => re.test(text))?.[1];
};
