/**
 * Narrative content for the twelve regions: each generated town (name, look, shops, people,
 * rumours) and each region dungeon (look, floors, the tyrant holding a Codex page).
 */

export interface TownDef {
    region: string;
    map: string;
    name: string;
    theme: string;
    music: string;
    innCost: number;
    /** Gear tier sold here (1-12). */
    tier: number;
    items: string[];
    /** Villager lines: name, sprite type, what they say. */
    people: { name: string; type: string; lines: string[] }[];
    keeperType: string;
}

export interface DungeonDef {
    region: string;
    /** Map name prefix; floors are <prefix>1..N. */
    prefix: string;
    name: string;
    theme: string;
    floors: number;
    /** Enemy key of the tyrant on the last floor. */
    boss: string;
    bossType: string;
    /** What the tyrant says before the fight. */
    bossLines: string[];
    /** Enemy pool for random encounters (falls back to the region's territories). */
    level: number;
}

const TOWN_ITEMS_EARLY = [ 'Herb', 'Torch', 'Homeward Feather', 'Ward Oil' ];
const TOWN_ITEMS_MID = [ 'Herb', 'Greater Herb', 'Homeward Feather', 'Ward Oil', 'Lantern Oil' ];
const TOWN_ITEMS_LATE = [ 'Greater Herb', 'Elixir', 'Homeward Feather', 'Ward Oil', 'Lantern Oil', 'Magic Key' ];

export const TOWNS: TownDef[] = [
    {
        region: 'hollowmere', map: 'hollowmereTown', name: 'FENWICK', theme: 'swamp', music: 'MUSIC_TOWN', innCost: 12, tier: 2,
        items: TOWN_ITEMS_EARLY, keeperType: 'fenfolk',
        people: [
            { name: 'fen_mother', type: 'woman_blue', lines: [ 'Three children gone this moon. Taken from their beds.',
                'The old ones say Grandma Silt calls them down into the Drowned Shrine.' ] },
            { name: 'reed_cutter', type: 'fenfolk', lines: [ 'Keep to the boardwalks. The mire eats the careless.' ] },
            { name: 'fen_child', type: 'child', lines: [ 'If you hear singing from the water, don\'t answer it!' ] },
            { name: 'fen_elder', type: 'old_man_gray', lines: [ 'The shrine flooded the night the sun failed over Duskmoor.',
                'A page of the Codex lies at its bottom, they say. Silt sits on it like an egg.' ] },
        ],
    },
    {
        region: 'greypeak', map: 'greypeakTown', name: 'STONEKIN HOLD', theme: 'mountain', music: 'MUSIC_TOWN', innCost: 25, tier: 4,
        items: TOWN_ITEMS_EARLY, keeperType: 'stonekin',
        people: [
            { name: 'oath_keeper', type: 'stonekin', lines: [ 'We stonekin keep our oaths in stone. Khalvorn broke the mountain\'s.',
                'The wyrm sleeps in the Stonekin Deep, coiled around a burning page.' ] },
            { name: 'healer', type: 'priest', lines: [ 'Frostbloom grows on the high passes. It soothes the cold sickness.' ] },
            { name: 'young_miner', type: 'stonekin', lines: [ 'My pick broke on a crystal that glowed like a lantern. Strange times.' ] },
            { name: 'traveller', type: 'man_blue', lines: [ 'East of here the sands begin. Sandspire, where the old spire points at nothing.' ] },
        ],
    },
    {
        region: 'saltreach', map: 'saltreachTown', name: 'SALTREACH PORT', theme: 'coast', music: 'MUSIC_TOWN', innCost: 35, tier: 6,
        items: TOWN_ITEMS_MID, keeperType: 'sailor',
        people: [
            { name: 'harbour_master', type: 'sailor', lines: [ 'No ship leaves port. The wreckers light false lanterns on the rocks.',
                'Captain Verra runs them from a cove to the east. Bring her down and the sea opens again.' ] },
            { name: 'fishwife', type: 'woman_blue', lines: [ 'The fish taste of ash lately. Even the sea knows the sun is gone.' ] },
            { name: 'old_salt', type: 'old_man_gray', lines: [ 'They say a tower rises from the sea west of here. A hundred floors, and a trial on each.' ] },
            { name: 'deckhand', type: 'sailor', lines: [ 'Beyond the eastern bridge the ground smokes. That\'s the Emberwaste. Bring water.' ] },
        ],
    },
    {
        region: 'emberwaste', map: 'emberwasteTown', name: 'CINDERHOLD', theme: 'volcanic', music: 'MUSIC_TOWN', innCost: 45, tier: 7,
        items: TOWN_ITEMS_MID, keeperType: 'smith',
        people: [
            { name: 'forge_master', type: 'smith', lines: [ 'The Molten Forge made the finest steel in Aelmoor.',
                'Now Pyrrhax burns in its heart and the anvils sing only for him.' ] },
            { name: 'ash_walker', type: 'nomad', lines: [ 'Don\'t walk on the bright rock. It is not rock.' ] },
            { name: 'apprentice', type: 'child', lines: [ 'Master says Emberforged steel never dulls. I believe him!' ] },
            { name: 'cinder_priest', type: 'priest', lines: [ 'North, past the mountains, the land freezes white. Frostmarch. The Queen of Rime rules there.' ] },
        ],
    },
    {
        region: 'frostmarch', map: 'frostmarchTown', name: 'RIMEHOLLOW', theme: 'tundra', music: 'MUSIC_TOWN', innCost: 55, tier: 8,
        items: TOWN_ITEMS_MID, keeperType: 'priest',
        people: [
            { name: 'huntress', type: 'woman_blue', lines: [ 'The queen\'s soldiers hunt survivors in the snow. They do not bleed.' ] },
            { name: 'trapper', type: 'man_blue', lines: [ 'Isvara keeps her heart in a box of ice. That box is a page of the Codex.' ] },
            { name: 'shivering_child', type: 'child', lines: [ 'Is it true there used to be a sun?' ] },
            { name: 'ice_monk', type: 'priest', lines: [ 'The Rime Palace lies in the far north-east. Its halls are mirrors of ice.' ] },
        ],
    },
    {
        region: 'verdantdeep', map: 'verdantdeepTown', name: 'TANGLEROOT', theme: 'jungle', music: 'MUSIC_TOWN', innCost: 60, tier: 9,
        items: TOWN_ITEMS_MID, keeperType: 'fenfolk',
        people: [
            { name: 'idol_carver', type: 'fenfolk', lines: [ 'The Old Idol woke when the dark came. Its temple swallows those who pray.' ] },
            { name: 'lost_scholar', type: 'man_blue', lines: [ 'I came to study the ruins. That was a year ago. Or yesterday. The jungle eats time.' ] },
            { name: 'jungle_child', type: 'child', lines: [ 'The vines move when you aren\'t looking.' ] },
            { name: 'canopy_guard', type: 'soldier_gray', lines: [ 'West of here, past the bridge, the land is grey and dead. The Ashen Barrows.' ] },
        ],
    },
    {
        region: 'ashenbarrows', map: 'ashenbarrowsTown', name: 'BARROWGATE', theme: 'blight', music: 'MUSIC_TOWN', innCost: 70, tier: 10,
        items: TOWN_ITEMS_LATE, keeperType: 'priest',
        people: [
            { name: 'gravedigger', type: 'old_man_gray', lines: [ 'The old kings stir in their barrows. I dig the graves deeper every week.' ] },
            { name: 'widow', type: 'woman_blue', lines: [ 'Vael Morrow was a scholar once. He tore the Codex to make himself immortal.' ] },
            { name: 'barrow_watch', type: 'soldier_red', lines: [ 'The Kings\' Barrow lies south. Holy steel bites the dead deepest.' ] },
            { name: 'mourner', type: 'nomad', lines: [ 'Silverhaven shines to the east. Lady Serrin welcomes all travellers... too warmly, some say.' ] },
        ],
    },
    {
        region: 'silverhaven', map: 'silverhavenTown', name: 'SILVERHAVEN CITY', theme: 'crystal', music: 'MUSIC_TANTEGEL', innCost: 90, tier: 11,
        items: TOWN_ITEMS_LATE, keeperType: 'noble',
        people: [
            { name: 'lady_serrin_herald', type: 'soldier_gray', lines: [ 'Welcome to the crystal haven! Lady Serrin keeps the dark at bay with her mirrors.' ] },
            { name: 'glass_artist', type: 'woman_blue', lines: [ 'The mirrors in the Crystal Vault show things that haven\'t happened yet.' ] },
            { name: 'nervous_clerk', type: 'man_blue', lines: [ 'Don\'t tell anyone I said so, but the Lady meets with someone who casts no shadow.' ] },
            { name: 'bridge_warden', type: 'gatekeeper', lines: [ 'The Dusk Bridge to the east is sealed by a wall of night.',
                'Only one who carries eleven pages of the Codex may break it.' ] },
        ],
    },
    {
        region: 'duskmoor', map: 'duskmoorTown', name: 'LAST LIGHT CAMP', theme: 'dusk', music: 'MUSIC_DUNGEON_FLOOR_1', innCost: 100, tier: 12,
        items: TOWN_ITEMS_LATE, keeperType: 'elder',
        people: [
            { name: 'last_lantern', type: 'elder', lines: [ 'You came. The Elder said you would.',
                'The Dusk Citadel stands to the east. The king waits on its highest floor.' ] },
            { name: 'veteran', type: 'soldier_red', lines: [ 'Forty of us crossed. Six are left. Don\'t let the dark talk to you.' ] },
            { name: 'pilgrim', type: 'priest', lines: [ 'When the twelfth page returns to the Codex, the sun will remember how to rise.' ] },
        ],
    },
];

export const DUNGEONS: DungeonDef[] = [
    {
        region: 'elderwood', prefix: 'erdricksCave', name: 'GOBLIN WARREN', theme: 'cave', floors: 2, boss: 'KingGruk', bossType: 'boss_beast',
        bossLines: [ 'GRUK IS KING! Little lantern-thing come to Gruk\'s keep?', 'Gruk eat lantern. Gruk eat page. Gruk eat YOU!' ], level: 5,
    },
    {
        region: 'hollowmere', prefix: 'hollowmereDungeon', name: 'DROWNED SHRINE', theme: 'swamp', floors: 2, boss: 'GrandmaSilt', bossType: 'boss_shade',
        bossLines: [ 'Hush now, little lamp. The children are sleeping.', 'Grandma Silt will tuck you in too. Forever and ever.' ], level: 8,
    },
    {
        region: 'thornwood', prefix: 'thornwoodDungeon', name: 'BRIAR HOLLOW', theme: 'briar', floors: 2, boss: 'Briarqueen', bossType: 'boss_royal',
        bossLines: [ 'You cut my briars. You trampled my roses.', 'Kneel to the Thorn Crown, or be woven into it!' ], level: 10,
    },
    {
        region: 'greypeak', prefix: 'greypeakDungeon', name: 'STONEKIN DEEP', theme: 'stone', floors: 3, boss: 'Khalvorn', bossType: 'boss_beast',
        bossLines: [ 'A lantern... in MY dark? The stonekin swore this mountain to me.', 'Their oaths are broken bones now. Join them.' ], level: 12,
    },
    {
        region: 'sandspire', prefix: 'sandspireDungeon', name: 'BONE CRYPT', theme: 'sand', floors: 3, boss: 'DuneDevourer', bossType: 'boss_beast',
        bossLines: [ 'The sand trembles. Something vast turns beneath the crypt floor...', 'The Dune Devourer rises, hungry for the light!' ], level: 14,
    },
    {
        region: 'saltreach', prefix: 'saltreachDungeon', name: 'WRECKERS\' COVE', theme: 'ship', floors: 3, boss: 'CaptainVerra', bossType: 'soldier_red',
        bossLines: [ 'Another lamp on my rocks? Ha! I collect those.', 'The Scourge of the Salt keeps her plunder, lantern-bearer. Draw steel!' ], level: 16,
    },
    {
        region: 'emberwaste', prefix: 'emberwasteDungeon', name: 'MOLTEN FORGE', theme: 'forge', floors: 3, boss: 'Pyrrhax', bossType: 'boss_beast',
        bossLines: [ 'LITTLE FLAME. YOU BRING A CANDLE TO THE FORGE OF THE WORLD?', 'BURN, AND BE MADE INTO SOMETHING USEFUL.' ], level: 18,
    },
    {
        region: 'frostmarch', prefix: 'frostmarchDungeon', name: 'RIME PALACE', theme: 'ice', floors: 3, boss: 'Isvara', bossType: 'noble',
        bossLines: [ 'Warmth is a lie the sun told you. Stay. Grow still. Grow perfect.', 'My heart is ice, and it is MINE.' ], level: 20,
    },
    {
        region: 'verdantdeep', prefix: 'verdantdeepDungeon', name: 'IDOL TEMPLE', theme: 'temple', floors: 3, boss: 'OldIdol', bossType: 'boss_beast',
        bossLines: [ 'The stone face grinds open its eyes.', 'OFFERING... ACCEPTED.' ], level: 22,
    },
    {
        region: 'ashenbarrows', prefix: 'ashenbarrowsDungeon', name: 'KINGS\' BARROW', theme: 'crypt', floors: 3, boss: 'VaelMorrow', bossType: 'boss_shade',
        bossLines: [ 'Ah. The Elder\'s little candle. I tore the Codex, child. I can tear you.', 'Every page you carry, I will write my name upon.' ], level: 24,
    },
    {
        region: 'silverhaven', prefix: 'silverhavenDungeon', name: 'CRYSTAL VAULT', theme: 'crystal', floors: 3, boss: 'Serrin', bossType: 'noble',
        bossLines: [ 'You were always welcome in my city. You still are... as a reflection.',
            'The Dusk King promised me a dawn of my own. I will not give it back!' ], level: 26,
    },
    {
        region: 'duskmoor', prefix: 'duskmoorDungeon', name: 'DUSK CITADEL', theme: 'dusk', floors: 4, boss: 'DuskKing', bossType: 'boss_royal',
        bossLines: [ 'So. The last lantern walks into my hall.', 'Eleven pages. You have done my gathering for me.',
            'Give me the Codex, bearer, and I will let you keep the dark.' ], level: 30,
    },
];

export const getTown = (map: string): TownDef | undefined => TOWNS.find((t) => t.map === map);

export const dungeonForMap = (map: string): { def: DungeonDef; floor: number } | undefined => {
    const m = /^([A-Za-z]+?)(\d+)$/.exec(map);
    if (!m) {
        return undefined;
    }
    const def = DUNGEONS.find((d) => d.prefix === m[1]);
    return def ? { def, floor: parseInt(m[2], 10) } : undefined;
};

export const dungeonForRegion = (region: string): DungeonDef | undefined => DUNGEONS.find((d) => d.region === region);
