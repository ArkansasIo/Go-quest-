/**
 * 12x12 pixel-art icons for menu entries, in the NES palette, and the keyword rules that pick an
 * icon for any menu label (so every existing menu gets icons without being edited).
 */

const PALETTE: Record<string, string> = {
    k: '#000000', w: '#ffffff', s: '#bcbcbc', g: '#7c7c7c', y: '#f8b800', Y: '#fce0a8', o: '#e45c10',
    n: '#88501c', l: '#c88c48', r: '#d82800', R: '#ff7860', b: '#0058f8', c: '#3cbcfc', G: '#00a800',
    L: '#b8f818', p: '#9878f8', P: '#d800cc', f: '#fcbcb0',
};

export type IconId = keyof typeof ICONS;

export const ICONS = {
    person: [
        '....kkkk....', '...knnnnk...', '...kffffk...', '...kfkfkk...', '....kffk....', '..kkbbbbkk..',
        '.kbbbbbbbbk.', '.kfkbbbbkfk.', '.kfkbbbbkfk.', '...kbkkbk...', '...kgk.kgk..', '..kkk...kkk.',
    ],
    bag: [
        '....kkkk....', '...knkknk...', '....knnk....', '..kkllllkk..', '.kllllllllk.', '.klllyylllk.',
        'kllllyyllllk', 'kllllllllllk', 'knllllllllnk', 'knnllllllnnk', '.knnnnnnnnk.', '..kkkkkkkk..',
    ],
    sword: [
        '..........kk', '.........kwk', '........kwsk', '.......kwsk.', '......kwsk..', '.kk..kwsk...',
        '.kyk.wsk....', '..kyyk......', '...kyk......', '..kynkyk....', '.kynk.kk....', '.kkk........',
    ],
    shield: [
        '.kkkkkkkkkk.', 'kyyyyyyyyyyk', 'kybbbyybbbyk', 'kybbbyybbbyk', 'kyyyyyyyyyyk', 'kybbbyybbbyk',
        'kybbbyybbbyk', '.kybbyybbyk.', '.kybbyybbyk.', '..kyyyyyyk..', '...kyyyyk...', '....kkkk....',
    ],
    book: [
        '.kkkkkkkkkk.', 'krrrrrrrrrwk', 'krryyyyrrrwk', 'krrrrrrrrrwk', 'krrryyrrrrwk', 'krrryyrrrrwk',
        'krrrrrrrrrwk', 'krrrrrrrrrwk', 'krrrrrrrrrwk', 'kkkkkkkkkkwk', 'kwwwwwwwwwwk', '.kkkkkkkkkk.',
    ],
    star: [
        '.....kk.....', '....kyyk....', '....kyyk....', 'kkkkyYyykkkk', 'kyyyyYYyyyyk', '.kyyyYYyyyk.',
        '..kyyyyyyk..', '..kyyyyyyk..', '.kyyykkyyyk.', '.kyyk..kyyk.', 'kyyk....kyyk', 'kkk......kkk',
    ],
    scroll: [
        '..kkkkkkkkk.', '.kYYYYYYYYYk', 'kYkYYYYYYYYk', '.kkYgggggYk.', '..kYYYYYYYk.', '..kYgggggYk.',
        '..kYYYYYYYk.', '..kYggggYYk.', '..kYYYYYYYk.', '.kkkkkkkkYk.', 'kYYYYYYYYYk.', '.kkkkkkkkk..',
    ],
    map: [
        'kkkkkkkkkkkk', 'kYYYkGGGkYYk', 'kYcckGGGkYYk', 'kccckGrGkYYk', 'kcccGGGGkYGk', 'kYccGGGkYGGk',
        'kYYcGGkYYGGk', 'kYYYkGkYGGYk', 'kYrYkGGkGYYk', 'kYYYkGGkYYYk', 'kYYYkGGkYYYk', 'kkkkkkkkkkkk',
    ],
    gate: [
        '..kkkkkkkk..', '.kggggggggk.', 'kgggkkkkgggk', 'kggkkkkkkggk', 'kgkkkkkkkkgk', 'kgkkkkkkkkgk',
        'kgkkkkkkkkgk', 'kgkkkookkkgk', 'kgkkkookkkgk', 'kgkkkkkkkkgk', 'kggggggggggk', 'kkkkkkkkkkkk',
    ],
    skull: [
        '...kkkkkk...', '..kwwwwwwk..', '.kwwwwwwwwk.', 'kwwwwwwwwwwk', 'kwkkwwwwkkwk', 'kwkkwwwwkkwk',
        'kwwwwkkwwwwk', '.kwwwkkwwwk.', '..kwwwwwwk..', '..kwkwkwkk..', '..kwkwkwk...', '...kkkkk....',
    ],
    banner: [
        'kk..........', 'knkkkkkkkkk.', 'knkrrrrrrrrk', 'knkrryyrrrrk', 'knkryyyyrrrk', 'knkrryyrrrrk',
        'knkrrrrrrrrk', 'knkrrrrrrrk.', 'knkrrkkrrk..', 'knkkk..kk...', 'kn..........', 'kk..........',
    ],
    trophy: [
        'kkkkkkkkkkkk', 'kyyYyyyyyyyk', 'kykYyyyyyyky', 'ky.kYyyyyk.y', '.k.kYyyyyk.k', '..kkyyyyykk.',
        '....kyyyk...', '.....kyk....', '.....kyk....', '...kkyyykk..', '...kyyyyyk..', '...kkkkkkk..',
    ],
    chest: [
        '..kkkkkkkk..', '.knnnnnnnnk.', 'knllllllllnk', 'knnnnnnnnnnk', 'kyyyyyyyyyyk', 'knnnnkknnnnk',
        'knllkyykllnk', 'knllkkkkllnk', 'knllllllllnk', 'knllllllllnk', 'knnnnnnnnnnk', 'kkkkkkkkkkkk',
    ],
    cog: [
        '....kkkk....', '.kk.ksgk.kk.', 'ksgkkssskksk', 'kssssssssssk', '.kssskksssk.', 'kssskkkkssk.',
        'kssskkkksssk', '.kssskksssk.', 'kssssssssssk', 'ksgkkssskksk', '.kk.ksgk.kk.', '....kkkk....',
    ],
    door: [
        '..kkkkkkkk..', '..knnnnnnk..', '..knllllnk..', '..knllllnk..', '..knllllnk..', '..knlllynk..',
        '..knllllnk..', '..knllllnk..', '..knllllnk..', '..knllllnk..', 'kkknnnnnnkkk', 'kkkkkkkkkkkk',
    ],
    gem: [
        '...kkkkkk...', '..kcwcccck..', '.kcwccccbbk.', 'kkkkkkkkkkkk', 'kccwcccccbbk', '.kccwcccbbk.',
        '..kccccbbk..', '...kcccbk...', '....kcbk....', '.....kk.....', '............', '............',
    ],
    anvil: [
        '............', '.kkkkkkkkkk.', 'kgssssssssgk', 'kkgssssssgkk', '...kssssk...', '...kggggk...',
        '....kggk....', '...kggggk...', '..kggggggk..', '.kkkkkkkkkk.', '.knnnnnnnnk.', '.kkkkkkkkkk.',
    ],
    potion: [
        '....kkkk....', '....knnk....', '....kkkk....', '....kwck....', '...kwccck...', '..kwrrrrrk..',
        '.kwrrRrrrrk.', '.krrRrrrrrk.', '.krrrrrrrrk.', '.krrrrrrrrk.', '..krrrrrrk..', '...kkkkkk...',
    ],
    coin: [
        '...kkkkkk...', '..kyyyyyyk..', '.kyYYyyyyyk.', 'kyYyykkyyyyk', 'kyyykyykyyyk', 'kyyyykyyyyyk',
        'kyyyyykyyyyk', 'kyyykyykyyyk', 'kyyyykkyyyyk', '.kyyyyyyyyk.', '..kyyyyyyk..', '...kkkkkk...',
    ],
    heart: [
        '............', '.kkk...kkk..', 'krrrk.krrrk.', 'krRrrkrrrrrk', 'kRrrrrrrrrrk', 'krrrrrrrrrrk',
        '.krrrrrrrrk.', '..krrrrrrk..', '...krrrrk...', '....krrk....', '.....kk.....', '............',
    ],
    mail: [
        '............', 'kkkkkkkkkkkk', 'kkwwwwwwwwkk', 'kwkwwwwwwkwk', 'kwwkwwwwkwwk', 'kwwwkkkkwwwk',
        'kwwkwwwwkwwk', 'kwkwwwwwwkwk', 'kkwwwwwwwwkk', 'kkkkkkkkkkkk', '............', '............',
    ],
    chat: [
        '.kkkkkkkkkk.', 'kwwwwwwwwwwk', 'kwkkwkkwkkwk', 'kwwwwwwwwwwk', 'kwkkkwkkkwwk', 'kwwwwwwwwwwk',
        '.kkkwwkkkkk.', '...kwk......', '...kk.......', '............', '............', '............',
    ],
    party: [
        '..kkk..kkk..', '.knnnkknnnk.', '.kfffkkfffk.', '..kfk..kfk..', '.kbbbkkGGGk.', 'kbbbbkkGGGGk',
        'kbbbbkkGGGGk', 'kfbbfkkfGGfk', '.kbbk..kGGk.', '.kgk...kgk..', '.kgk...kgk..', '.kk....kk...',
    ],
    swords: [
        'kk........kk', 'kwk......kwk', '.kwk....kwk.', '..kwk..kwk..', '...kwkkwk...', '....kwwk....',
        '....kwwk....', '...kykkyk...', '..kyk..kyk..', '.knk....knk.', 'knk......knk', 'kk........kk',
    ],
    clock: [
        'kkkkkkkkkkkk', 'knnnnnnnnnnk', '.kYYYYYYYYk.', '..kYyyyyYk..', '...kYyyYk...', '....kyyk....',
        '....kYYk....', '...kYYyYk...', '..kYYyyyYk..', '.kYyyyyyyYk.', 'knnnnnnnnnnk', 'kkkkkkkkkkkk',
    ],
    question: [
        '...kkkkkk...', '..kccccccck.', '.kcckkkkcck.', '.kckk..kcck.', '......kcck..', '.....kcck...',
        '....kcck....', '....kcck....', '....kkkk....', '....kcck....', '....kcck....', '....kkkk....',
    ],
    arrow: [
        '............', '.....kk.....', '.....kyk....', '.....kyyk...', 'kkkkkkyyyk..', 'kyyyyyyyyyk.',
        'kyyyyyyyyyk.', 'kkkkkkyyyk..', '.....kyyk...', '.....kyk....', '.....kk.....', '............',
    ],
    note: [
        '......kkkkkk', '......kppppk', '......kpkkkk', '......kpk...', '......kpk...', '......kpk...',
        '......kpk...', '..kkkkkpk...', '.kpppppk....', '.kpppppk....', '..kkkkk.....', '............',
    ],
    tree: [
        '....kkkk....', '..kkGGGGkk..', '.kGGLGGGGGk.', 'kGLGGGGLGGGk', 'kGGGGLGGGGGk', 'kGGGGGGGLGGk',
        '.kGGLGGGGGk.', '..kkknnkkk..', '....knnk....', '....knnk....', '...knnnnk...', '..kkkkkkkk..',
    ],
    house: [
        '.....kk.....', '....krrk....', '...krrrrk...', '..krrrrrrk..', '.krrrrrrrrk.', 'kkkkkkkkkkkk',
        '.kllllllllk.', '.klcclknnlk.', '.klcclknnlk.', '.kllllknnlk.', '.kllllknnlk.', '.kkkkkkkkkk.',
    ],
    cauldron: [
        '...k.k.k....', '..kGk.kGk...', '...k.k.k....', '.kkkkkkkkkk.', 'kGGLGGGLGGGk', 'kkkkkkkkkkkk',
        'kggggggggggk', 'kggggggggggk', '.kggggggggk.', '..kggggggk..', '.kk.kkkk.kk.', '............',
    ],
    eye: [
        '............', '...kkkkkk...', '..kwwwwwwk..', '.kwwkkkkwwk.', 'kwwkpppPkwwk', 'kwwkpkkpkwwk',
        'kwwkpppPkwwk', '.kwwkkkkwwk.', '..kwwwwwwk..', '...kkkkkk...', '............', '............',
    ],
    globe: [
        '...kkkkkk...', '..kcGGcccck.', '.kcGGGGcccck', 'kccGGGccGGck', 'kcccGcccGGGk', 'kcccccccGGck',
        'kcGGcccccGck', 'kcGGGcccccck', '.kcGGccGGck.', '..kccccGck..', '...kkkkkk...', '............',
    ],
    bullet: [
        '............', '............', '.....kk.....', '....kyyk....', '...kyYyyk...', '..kyYyyyyk..',
        '..kyyyyyyk..', '...kyyyyk...', '....kyyk....', '.....kk.....', '............', '............',
    ],
} satisfies Record<string, string[]>;

/** Keyword rules, first match wins. */
const RULES: [RegExp, IconId][] = [
    [ /\bNEXT\b|\bMORE\b/, 'arrow' ],
    [ /\?|GUIDE|HELP|ABOUT|TUTORIAL|HOW TO/, 'question' ],
    [ /LOGOUT|LOG OUT|QUIT|EXIT|LEAVE/, 'door' ],
    [ /CASKET|TRANSMUT|CAULDRON|ALCHEM/, 'cauldron' ],
    [ /OCCULT|ENCHANT|ARCANE|SCRY/, 'eye' ],
    [ /SETTING|INTERFACE|OPTION|SYSTEM|CONTROL|KEY ?BIND|ACCESSIB|HUD|GRAPHIC|DEVELOPER/, 'cog' ],
    [ /AUDIO|MUSIC|SOUND|SONG/, 'note' ],
    [ /CHARACTER|HERO|PROFILE|APPEARANCE|BARBER|STATS|ATTRIBUTE/, 'person' ],
    [ /INVENTORY|BAG|PACK|BACKPACK/, 'bag' ],
    [ /TALENT|SKILL TREE|PERK|PARAGON|MASTERY|STAR/, 'star' ],
    [ /SPELL|SKILL|ABILIT|SCHOOL|CODEX|LORE|BOOK|TOME|LIBRARY/, 'book' ],
    [ /QUEST|JOURNAL|MISSION|BOUNTY|WANTED|STORY|CONTRACT/, 'scroll' ],
    [ /\bMAP\b|ATLAS|TRAVEL|FLIGHT|WAYPOINT|MOUNT/, 'map' ],
    [ /RAID|BOSS|NEMESIS|ELITE|NIGHTMARE/, 'skull' ],
    [ /DUNGEON|RIFT|GATE|TOWER|DELVE|INSTANCE|KEYSTONE|CRYPT/, 'gate' ],
    [ /GUILD|FACTION|REPUTATION|CLAN|BANNER/, 'banner' ],
    [ /ACHIEVE|LEADERBOARD|RANK|TROPHY|TITLE|HONOR/, 'trophy' ],
    [ /COLLECTION|BANK|VAULT|STASH|TREASURE|LOOT|CHEST|REWARD|DAILY/, 'chest' ],
    [ /ARENA|PVP|DUEL|BATTLEGROUND|BATTLE|COMBAT/, 'swords' ],
    [ /GEAR|EQUIP|WEAPON|ARMOU?R|ARSENAL|TRANSMOG|WARDROBE/, 'sword' ],
    [ /DEFEN|GUARD|SHIELD|PROTECT|DIFFICULTY/, 'shield' ],
    [ /GEM|RUNE|JEWEL|SOCKET|CRYSTAL|BOONSTONE|TALISMAN|RELIC|ARTIFACT/, 'gem' ],
    [ /CRAFT|FORGE|SMITH|PROFESSION|REPAIR|SALVAGE|TEMPER|WORKSHOP|MATERIAL/, 'anvil' ],
    [ /POTION|SUPPL|HERB|FOOD|COOK|FISH|ELIXIR|CONSUM/, 'potion' ],
    [ /GOLD|SHOP|VENDOR|MERCHANT|AUCTION|TRADE|ECONOMY|MARKET|CURRENC|BUY|SELL|PRICE/, 'coin' ],
    [ /MAIL|LETTER|INBOX/, 'mail' ],
    [ /CHAT|WHISPER|MESSAGE|MULTIPLAYER|ONLINE|SERVER|REALM/, 'chat' ],
    [ /PARTY|GROUP|FRIEND|FOLLOWER|MERCENAR|PLAYERS/, 'party' ],
    [ /SOCIAL|COMPANION|PET|ROMANCE|EMOTE/, 'heart' ],
    [ /SEASON|EVENT|HOLIDAY|FESTIVAL|CALENDAR|TIME|CLOCK|WEEKLY/, 'clock' ],
    [ /HOUS|HOME|GARDEN|INN/, 'house' ],
    [ /YGGDRASIL|WORLD ITEM|TREE/, 'tree' ],
    [ /WORLD|ADVENTURE|REGION|ZONE|EXPLOR/, 'globe' ],
];

/** The icon for a menu label, by keyword (colour escapes and counts are ignored). */
export const iconFor = (label: string): IconId => {
    const text = label.replace(/\\c(\{[^}]*\})?/g, '').toUpperCase();
    return RULES.find(([ re ]) => re.test(text))?.[1] ?? 'bullet';
};

/** Draws an icon with its top-left at (x, y), each icon pixel `px` canvas pixels square. */
export const drawIcon = (ctx: CanvasRenderingContext2D, id: IconId, x: number, y: number, px: number) => {
    const rows = ICONS[id];
    for (let r = 0; r < rows.length; r++) {
        const row = rows[r];
        for (let c = 0; c < row.length && c < 12; c++) {
            const color = PALETTE[row[c]];
            if (color) {
                ctx.fillStyle = color;
                ctx.fillRect(Math.round(x + c * px), Math.round(y + r * px), Math.ceil(px), Math.ceil(px));
            }
        }
    }
};
