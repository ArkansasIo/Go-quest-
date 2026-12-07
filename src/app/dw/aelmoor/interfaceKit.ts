/**
 * Interface, platform and story systems from the backlog (docs/BACKLOG_SYSTEMS.md, part 4):
 * the quest tracker and markers, minimap colours, item compare and the loot filter, core key
 * remapping and gamepad buttons, save export and import, the tutorial, dialogue choices,
 * cutscene scripts, the appearance editor, photo-mode filters, the lore codex and menu
 * languages. Pure and testable.
 */
import { StatMods } from '../systems/stats';

// ------------------------------------------------------------------------------ quest markers

/** Direction from the hero to a target as one of eight arrows, plus distance in tiles. */
export const arrowTo = (fromRow: number, fromCol: number, toRow: number, toCol: number): { arrow: string; dist: number } => {
    const dr = toRow - fromRow;
    const dc = toCol - fromCol;
    const dist = Math.round(Math.hypot(dr, dc));
    if (dist === 0) {
        return { arrow: '*', dist };
    }
    const ang = Math.atan2(dr, dc); // 0 = east, pi/2 = south
    const arrows = [ 'E', 'SE', 'S', 'SW', 'W', 'NW', 'N', 'NE' ];
    const i = (Math.round(ang / (Math.PI / 4)) + 8) % 8;
    return { arrow: arrows[i], dist };
};

// ------------------------------------------------------------------------------ minimap

export const BIOME_COLORS: Record<string, string> = {
    grassland: '#5aa848', forest: '#2f7a34', hills: '#8a9a4a', mountain: '#8a8178', desert: '#d8c27a', badlands: '#b5764a',
    swamp: '#4f6b44', coast: '#d9cf9a', volcanic: '#6b2a20', tundra: '#dfe8ee', jungle: '#2e8a52', blight: '#5b4f63',
    crystal: '#9fd0e8', dusk: '#3d2f5a', lanternwood: '#8fae53', siltsong: '#537b75', mirrorglass: '#cfb9ed',
};
export const WATER_COLOR = '#2f62c8';
export const BLOCKED_COLOR = '#444a3c';

// ------------------------------------------------------------------------------ loot filter and compare

export const LOOT_FILTERS = [ 'KEEP ALL', 'HIDE POOR', 'MAGIC+', 'RARE+', 'EPIC+', 'LEGENDARY+' ];
/** Minimum rarity kept for each filter level (lower rarities are sold on the spot). */
export const FILTER_MIN = [ 1, 2, 3, 4, 5, 6 ];

export const keepLoot = (filter: number, rarity: number, setPiece: boolean): boolean =>
    setPiece || rarity >= FILTER_MIN[Math.max(0, Math.min(FILTER_MIN.length - 1, filter))];

/** Per-stat difference of two mod sets (b - a), skipping zeros. */
export const modsDiff = (a: StatMods, b: StatMods): [string, number][] => {
    const keys = new Set([ ...Object.keys(a), ...Object.keys(b) ]);
    return [ ...keys ].map((k) => [ k, (b[k as keyof StatMods] ?? 0) - (a[k as keyof StatMods] ?? 0) ] as [string, number]).filter(([ , v ]) => v !== 0);
};

// ------------------------------------------------------------------------------ controls

export type CoreControl = 'up' | 'down' | 'left' | 'right' | 'confirm' | 'cancel' | 'start';
export const CORE_CONTROLS: CoreControl[] = [ 'up', 'down', 'left', 'right', 'confirm', 'cancel', 'start' ];

/** The game's own key code for each core control. */
export const CORE_KEYCODE: Record<CoreControl, number> = { up: 38, down: 40, left: 37, right: 39, confirm: 90, cancel: 88, start: 13 };

/** Gamepad (standard mapping) button index -> core control. */
export const PAD_BUTTONS = new Map<number, CoreControl>([ [ 12, 'up' ], [ 13, 'down' ], [ 14, 'left' ], [ 15, 'right' ], [ 0, 'confirm' ], [ 1, 'cancel' ], [ 9, 'start' ], [ 3, 'start' ] ]);

/** Turns a remap table (extra key -> control) into keyCode -> game keyCode. */
export const remapTable = (remap: Partial<Record<CoreControl, number>>): Map<number, number> => {
    const m = new Map<number, number>();
    for (const c of CORE_CONTROLS) {
        const k = remap[c];
        if (k !== undefined && k !== CORE_KEYCODE[c]) {
            m.set(k, CORE_KEYCODE[c]);
        }
    }
    return m;
};

/** Left stick to a direction (dead zone 0.5). */
export const stickDirection = (x: number, y: number): CoreControl | undefined => {
    if (Math.abs(x) < 0.5 && Math.abs(y) < 0.5) {
        return undefined;
    }
    return Math.abs(x) > Math.abs(y) ? x > 0 ? 'right' : 'left' : y > 0 ? 'down' : 'up';
};

export const keyName = (code: number): string => code === 38 ? 'UP' : code === 40 ? 'DOWN' : code === 37 ? 'LEFT' : code === 39 ? 'RIGHT' :
    code === 13 ? 'ENTER' : code === 32 ? 'SPACE' : code >= 48 && code <= 90 ? String.fromCharCode(code) : `KEY ${code}`;

// ------------------------------------------------------------------------------ save export / import

export const SAVE_CODE_PREFIX = 'AELSAVE1.';

/** A save as a portable text code (base64 of the JSON). */
export const encodeSave = (json: string): string => {
    const bytes = new TextEncoder().encode(json);
    let s = '';
    bytes.forEach((b) => {
        s += String.fromCharCode(b);
    });
    return SAVE_CODE_PREFIX + btoa(s);
};

/** Reads a save code (or raw JSON). Returns the parsed save, or an error message. */
export const decodeSave = (code: string): { ok: true; save: Record<string, unknown> } | { ok: false; error: string } => {
    const text = code.trim();
    let json = text;
    try {
        if (text.startsWith(SAVE_CODE_PREFIX)) {
            const bin = atob(text.substring(SAVE_CODE_PREFIX.length));
            json = new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
        }
        const save = JSON.parse(json) as unknown;
        if (typeof save !== 'object' || save === null || Array.isArray(save)) {
            return { ok: false, error: 'That is not a save.' };
        }
        const s = save as Record<string, unknown>;
        const hero = s.hero as Record<string, unknown> | undefined;
        if (typeof hero !== 'object' || typeof hero.name !== 'string' || typeof hero.level !== 'number') {
            return { ok: false, error: 'The save has no hero.' };
        }
        return { ok: true, save: s };
    } catch {
        return { ok: false, error: 'The code is damaged or incomplete.' };
    }
};

// ------------------------------------------------------------------------------ tutorial

export interface TutorialStep {
    id: string;
    title: string;
    text: string;
}

export const TUTORIAL: TutorialStep[] = [
    { id: 'move', title: 'WELCOME TO AELMOOR', text: 'Walk with the ARROW KEYS (or a gamepad). Press Z to talk, search and act; X goes back.' },
    { id: 'menu', title: 'THE MENU', text: 'Press ENTER for the Adventurer menu: thy character, gear, quests, crafting and every system.' },
    { id: 'battle', title: 'BATTLE', text: 'Choose FIGHT, SPELL, SKILL or ITEM. Keys 1-8 fire thy skill bar; Q swaps weapons; F shifts form; E invokes a world item.' },
    { id: 'loot', title: 'LOOT', text: 'Gear drops in colours by rarity. Compare it in GEAR & INVENTORY; set a LOOT FILTER in INTERFACE to sell junk.' },
    { id: 'level', title: 'LEVEL UP', text: 'Spend talent points in CHARACTER > TALENTS, and past level 60 fill thy PARAGON board.' },
    { id: 'quest', title: 'QUESTS', text: 'Thy tracked quests show at the top left, with an arrow to the goal. Press Y to hide them.' },
    { id: 'map', title: 'MAP', text: 'The minimap shows the land around thee (N toggles it). M opens the world map.' },
    { id: 'town', title: 'TOWNS', text: 'Inns heal, shops trade, flight masters fly thee to towns thou hast visited.' },
    { id: 'endgame', title: 'ENDGAME', text: 'At level 15 and up try keystone dungeons, the raid, the Gauntlet and the weekly vault (ENDGAME & WORLD).' },
    { id: 'friends', title: 'FRIENDS', text: 'MULTIPLAYER connects thee to friends with no server: party, trade, chat, duel and fight together.' },
];

// ------------------------------------------------------------------------------ dialogue choices

export interface DialogueChoice {
    label: string;
    outcome: string;
    alignment: number;
    gold?: number;
    xp?: number;
    flag?: string;
}

export interface Dialogue {
    id: string;
    title: string;
    speaker: string;
    lines: string[];
    minLevel: number;
    choices: DialogueChoice[];
}

export const DIALOGUES: Dialogue[] = [
    { id: 'thief', title: 'THE HUNGRY THIEF', speaker: 'A ragged boy', minLevel: 1, lines: [ 'A boy is caught stealing bread. The baker wants him flogged.' ],
        choices: [ { label: 'PAY FOR THE BREAD', outcome: 'Thou payest; the boy thanks thee with shining eyes.', alignment: 2, gold: -20, xp: 30 },
            { label: 'LET THE LAW DECIDE', outcome: 'The watch takes him. Justice is cold.', alignment: 0, xp: 15 },
            { label: 'TAKE A CUT', outcome: 'Thou sharest the loaf... and his purse.', alignment: -2, gold: 25 } ] },
    { id: 'wounded', title: 'THE WOUNDED KNIGHT', speaker: 'Sir Edric', minLevel: 4, lines: [ 'A knight lies bleeding, his sword of rare make beside him.' ],
        choices: [ { label: 'TEND HIS WOUNDS', outcome: 'He lives, and swears to remember thee.', alignment: 2, xp: 80, flag: 'ally:edric' },
            { label: 'TAKE THE SWORD', outcome: 'The blade is thine. His eyes follow thee.', alignment: -3, gold: 200 } ] },
    { id: 'cult', title: 'THE LANTERN CULT', speaker: 'A hooded voice', minLevel: 8, lines: [ 'Hooded folk offer thee power, if thou wilt snuff a shrine lantern.' ],
        choices: [ { label: 'REFUSE THEM', outcome: 'They melt into the dark, muttering.', alignment: 2, xp: 120 },
            { label: 'FEIGN AGREEMENT', outcome: 'Thou learnest their meeting place.', alignment: 0, xp: 160, flag: 'intel:cult' },
            { label: 'SNUFF THE LANTERN', outcome: 'Power floods thee. Somewhere, a village goes dark.', alignment: -4, xp: 250 } ] },
    { id: 'dragon_egg', title: 'THE DRAGON EGG', speaker: 'A trader', minLevel: 12, lines: [ 'A trader sells a warm egg, stolen from a sleeping wyrm.' ],
        choices: [ { label: 'RETURN IT TO THE NEST', outcome: 'The wyrm watches thee leave... and lets thee.', alignment: 3, xp: 300 },
            { label: 'BUY IT', outcome: 'It is warm in thy pack. Something follows thy scent.', alignment: -1, gold: -500, flag: 'egg:dragon' } ] },
    { id: 'plague', title: 'THE PLAGUE VILLAGE', speaker: 'Elder Maren', minLevel: 16, lines: [ 'A village burns its sick. The elder begs thee for a cure.' ],
        choices: [ { label: 'SEEK A CURE', outcome: 'Days of toil; the fever breaks.', alignment: 3, xp: 500, gold: -100 },
            { label: 'BURN THE SICK', outcome: 'The plague stops. So does the singing.', alignment: -3, xp: 300 } ] },
    { id: 'rival', title: 'THE FALLEN RIVAL', speaker: 'Korvath', minLevel: 22, lines: [ 'Thy old rival kneels, beaten, and asks for mercy.' ],
        choices: [ { label: 'SPARE HIM', outcome: 'He rides off. Perhaps a friend one day.', alignment: 2, xp: 700 },
            { label: 'END HIM', outcome: 'No more rival. No more mercy.', alignment: -2, xp: 700, gold: 300 } ] },
    { id: 'crown', title: 'THE EMPTY THRONE', speaker: 'The Council', minLevel: 28, lines: [ 'The council offers thee the crown of a leaderless city.' ],
        choices: [ { label: 'DECLINE, NAME A STEWARD', outcome: 'A wise steward rules; the city loves thee.', alignment: 2, xp: 1200 },
            { label: 'TAKE THE CROWN', outcome: 'Thou art king. Taxes flow to thee.', alignment: -1, gold: 2000, flag: 'crown:taken' } ] },
];

export const alignmentName = (a: number): string => a >= 10 ? 'PARAGON OF LIGHT' : a >= 4 ? 'GOOD' : a > -4 ? 'NEUTRAL' : a > -10 ? 'SHADOWED' : 'HEART OF DUSK';

export const alignmentMods = (a: number): StatMods => a >= 10 ? { radiant: 15, heal: 10 } : a >= 4 ? { heal: 5 } : a <= -10 ? { necrotic: 15, leech: 2 } : a <= -4 ? { necrotic: 5 } : {};

// ------------------------------------------------------------------------------ cutscenes

export interface CutsceneShot {
    text: string;
    sky: [string, string];
    /** Silhouette drawn at the bottom. */
    scene: 'hills' | 'castle' | 'tower' | 'fire' | 'sea' | 'stars';
}

export interface Cutscene {
    id: string;
    title: string;
    trigger: string;
    shots: CutsceneShot[];
}

export const CUTSCENES: Cutscene[] = [
    { id: 'intro', title: 'THE LAST LANTERN', trigger: 'start', shots: [
        { text: 'Once, twelve lanterns kept the night at bay across Aelmoor.', sky: [ '#0b1030', '#3a2a60' ], scene: 'hills' },
        { text: 'One by one, the Dusk King snuffed them out, and tyrants rose in the dark.', sky: [ '#140a1a', '#4a1020' ], scene: 'castle' },
        { text: 'Only one light remains. It burns in thy hand.', sky: [ '#1a1206', '#c08020' ], scene: 'fire' } ] },
    { id: 'level10', title: 'A NAME ON THE WIND', trigger: 'level:10', shots: [
        { text: 'Bards in far taverns begin to sing of a lantern-bearer.', sky: [ '#20304a', '#7090c0' ], scene: 'hills' },
        { text: 'In his tower, the Dusk King turns his head.', sky: [ '#0a0610', '#401040' ], scene: 'tower' } ] },
    { id: 'skyreach', title: 'THE CITADEL IN THE SKY', trigger: 'level:20', shots: [
        { text: 'Above the clouds hangs SKYREACH, fifty floors of stone and storm.', sky: [ '#3060a0', '#a0d0ff' ], scene: 'stars' },
        { text: 'Its stairs will open only to the strongest.', sky: [ '#203060', '#6080c0' ], scene: 'tower' } ] },
    { id: 'level30', title: 'THE LANTERN BLAZES', trigger: 'level:30', shots: [
        { text: 'Thy lantern now burns like a small sun.', sky: [ '#402008', '#ffb040' ], scene: 'fire' },
        { text: 'Beyond the sea, the last tyrants gather their armies.', sky: [ '#081828', '#204060' ], scene: 'sea' } ] },
    { id: 'raid', title: 'THE SUNDERED CITADEL', trigger: 'raid', shots: [
        { text: 'A broken fortress where a god was torn in two.', sky: [ '#200808', '#602020' ], scene: 'castle' },
        { text: 'Five guardians remain. Bring friends.', sky: [ '#100410', '#401040' ], scene: 'stars' } ] },
];

// ------------------------------------------------------------------------------ appearance

export const AURAS: { id: string; name: string; color: string }[] = [
    { id: 'none', name: 'NONE', color: '' }, { id: 'ember', name: 'EMBER', color: 'rgba(255,140,40,0.45)' },
    { id: 'frost', name: 'FROST', color: 'rgba(120,200,255,0.45)' }, { id: 'verdant', name: 'VERDANT', color: 'rgba(90,230,120,0.45)' },
    { id: 'shadow', name: 'SHADOW', color: 'rgba(90,40,140,0.5)' }, { id: 'holy', name: 'HOLY', color: 'rgba(255,240,150,0.5)' },
    { id: 'blood', name: 'BLOOD', color: 'rgba(200,20,40,0.45)' },
];

export const HERO_LOOKS = 8;

// ------------------------------------------------------------------------------ photo mode

export const PHOTO_FILTERS: { id: string; name: string; css: string }[] = [
    { id: 'none', name: 'NONE', css: '' }, { id: 'sepia', name: 'SEPIA', css: 'sepia(0.8)' }, { id: 'noir', name: 'NOIR', css: 'grayscale(1) contrast(1.3)' },
    { id: 'vivid', name: 'VIVID', css: 'saturate(1.8) contrast(1.1)' }, { id: 'dream', name: 'DREAM', css: 'blur(1px) brightness(1.15) saturate(1.3)' },
    { id: 'dusk', name: 'DUSK', css: 'hue-rotate(-20deg) saturate(1.4) brightness(0.85)' },
];

// ------------------------------------------------------------------------------ lore codex

export interface LoreEntry {
    id: string;
    category: 'WORLD' | 'REGIONS' | 'FACTIONS' | 'BESTIARY' | 'LEGENDS';
    title: string;
    text: string;
    /** 'always', 'level:N', 'visit:<place>', 'kill:<enemy>' or 'flag:<flag>'. */
    unlock: string;
}

const L = (id: string, category: LoreEntry['category'], title: string, unlock: string, text: string): LoreEntry => ({ id, category, title, text, unlock });

export const LORE: LoreEntry[] = [
    L('aelmoor', 'WORLD', 'AELMOOR', 'always', 'A land of twelve kingdoms once lit by twelve lanterns, each kept by a warden sworn to the light.'),
    L('lanterns', 'WORLD', 'THE TWELVE LANTERNS', 'always', 'Forged from a fallen star, the lanterns burned without fuel as long as their wardens lived.'),
    L('dusk', 'WORLD', 'THE LONG DUSK', 'level:5', 'When the Dusk King rose, night lengthened by an hour each year. Now the dark rules half the day.'),
    L('pact', 'WORLD', 'THE LANTERN PACT', 'level:10', 'An oath between wardens: should one lantern fall, the others lend it light. The pact broke on a single night.'),
    L('skyreach', 'WORLD', 'SKYREACH', 'level:20', 'A fifty-floor citadel raised into the sky by mages who feared the earth itself.'),
    L('elderwood', 'REGIONS', 'ELDERWOOD', 'visit:elderwood', 'Gentle hills and old oaks. Every hero of Aelmoor took their first steps here.'),
    L('hollowmere', 'REGIONS', 'HOLLOWMERE', 'visit:hollowmere', 'A fen of drowned shrines where the mist remembers the names of the dead.'),
    L('thornwood', 'REGIONS', 'THORNWOOD', 'visit:thornwood', 'Briars grow a foot a night here, and swallow careless roads whole.'),
    L('greypeak', 'REGIONS', 'GREYPEAK', 'visit:greypeak', 'Mountain halls of the old dwarf-kings, now haunted by goblins and worse.'),
    L('sandspire', 'REGIONS', 'SANDSPIRE', 'visit:sandspire', 'Desert towers built over buried cities. The sand gives back what it takes, eventually.'),
    L('saltreach', 'REGIONS', 'SALTREACH', 'visit:saltreach', 'Wrecker coasts where lanterns on the cliffs lure ships to the rocks.'),
    L('emberwaste', 'REGIONS', 'EMBERWASTE', 'visit:emberwaste', 'Ash plains around a forge that has burned since the world was young.'),
    L('frostmarch', 'REGIONS', 'FROSTMARCH', 'visit:frostmarch', 'The north, where breath freezes and serpents swim beneath the snow.'),
    L('ashenbarrows', 'REGIONS', 'ASHEN BARROWS', 'visit:ashenbarrows', 'Kings lie in barrows here, and not all of them lie still.'),
    L('duskmoor', 'REGIONS', 'DUSKMOOR', 'visit:duskmoor', 'The heart of the dark, where the Dusk King keeps his court.'),
    L('wardens', 'FACTIONS', 'THE LANTERN WARDENS', 'level:3', 'The order sworn to the lanterns. Few remain; those who do are tired but unbowed.'),
    L('guilds', 'FACTIONS', 'THE ADVENTURER GUILDS', 'level:6', 'Bands of heroes for hire. The best of them besiege castles for glory and tax.'),
    L('cult', 'FACTIONS', 'THE CULT OF THE SNUFFED FLAME', 'flag:intel:cult', 'They believe darkness is rest, and that the world deserves to sleep.'),
    L('slime', 'BESTIARY', 'SLIMES', 'kill:Slime', 'Born where lantern light pools and cools. Mostly harmless. Mostly.'),
    L('ghost', 'BESTIARY', 'GHOSTS', 'kill:Ghost', 'Echoes of those who died in the dark, looking for a light to follow.'),
    L('skeleton', 'BESTIARY', 'SKELETONS', 'kill:Skeleton', 'The Dusk King\'s soldiers do not stop serving when they die.'),
    L('wolf', 'BESTIARY', 'MOOR WOLVES', 'kill:Wolf', 'They hunt in the long dusk and fear only fire.'),
    L('dragon', 'BESTIARY', 'DRAGONS', 'kill:RedDragon', 'Old as the lanterns, and just as proud. A dragon\'s hoard is mostly memories.'),
    L('golem', 'BESTIARY', 'GOLEMS', 'kill:Golem', 'Guardians shaped by the mages of Skyreach, still keeping orders no one remembers.'),
    L('duskking', 'LEGENDS', 'THE DUSK KING', 'level:15', 'Once the thirteenth warden, he asked his lantern for more light. It gave him none, and he hated it.'),
    L('lastlight', 'LEGENDS', 'THE LAST LIGHT', 'level:25', 'It is said the final lantern chooses its bearer. It chose thee.'),
    L('edric', 'LEGENDS', 'SIR EDRIC', 'flag:ally:edric', 'A knight thou savedst. He tells everyone, at length.'),
];

export const loreUnlocked = (e: LoreEntry, w: { level: number; visited: string[]; kills: string[]; flags: string[] }): boolean => {
    const [ kind, ...rest ] = e.unlock.split(':');
    const arg = rest.join(':');
    switch (kind) {
        case 'always':
            return true;
        case 'level':
            return w.level >= parseInt(arg, 10);
        case 'visit':
            return w.visited.some((v) => v === arg || v.startsWith(arg));
        case 'kill':
            return w.kills.includes(arg);
        case 'flag':
            return w.flags.includes(arg);
        default:
            return false;
    }
};

// ------------------------------------------------------------------------------ languages

export const LANGUAGES: { id: string; name: string }[] = [
    { id: 'en', name: 'ENGLISH' }, { id: 'es', name: 'ESPANOL' }, { id: 'fr', name: 'FRANCAIS' }, { id: 'de', name: 'DEUTSCH' }, { id: 'pt', name: 'PORTUGUES' },
];

/** Menu words (upper case, ASCII so the bitmap font can draw them). */
const DICT: Record<string, Record<string, string>> = {
    es: {
        CHARACTER: 'PERSONAJE', GEAR: 'EQUIPO', INVENTORY: 'INVENTARIO', WORLD: 'MUNDO', TRAVEL: 'VIAJE', QUESTS: 'MISIONES', JOURNAL: 'DIARIO', CRAFTING: 'ARTESANIA',
        MULTIPLAYER: 'MULTIJUGADOR', DAILY: 'DIARIO', REWARDS: 'PREMIOS', RANKS: 'RANGOS', PARTY: 'GRUPO', GROUPS: 'GRUPOS', GUILD: 'GREMIO', HOME: 'HOGAR', MAIL: 'CORREO',
        SETTINGS: 'AJUSTES', SAVE: 'GUARDAR', LOAD: 'CARGAR', QUIT: 'SALIR', CLOSE: 'CERRAR', BACK: 'VOLVER', NEXT: 'SIGUIENTE', ABOUT: 'ACERCA', LEVEL: 'NIVEL',
        POWER: 'PODER', TALENTS: 'TALENTOS', PETS: 'MASCOTAS', SKILL: 'HABILIDAD', SKILLS: 'HABILIDADES', BAR: 'BARRA', SPELL: 'HECHIZO', SPELLS: 'HECHIZOS', SCHOOLS: 'ESCUELAS',
        COMBAT: 'COMBATE', PROGRESS: 'PROGRESO', ENDGAME: 'FINAL', SOCIAL: 'SOCIAL', ECONOMY: 'ECONOMIA', INTERFACE: 'INTERFAZ', WEAPON: 'ARMA', ARMOR: 'ARMADURA',
        SHIELD: 'ESCUDO', GOLD: 'ORO', BUY: 'COMPRAR', SELL: 'VENDER', TRADE: 'COMERCIO', CHAT: 'CHAT', PLAYERS: 'JUGADORES', INVITE: 'INVITAR', JOIN: 'UNIRSE',
        WEEKLY: 'SEMANAL', VAULT: 'BOVEDA', RAID: 'BANDA', DUNGEONS: 'MAZMORRAS', DIFFICULTY: 'DIFICULTAD', MOUNTS: 'MONTURAS', ATLAS: 'ATLAS', LOG: 'REGISTRO',
        ON: 'SI', OFF: 'NO', NONE: 'NADA', START: 'EMPEZAR', CANCEL: 'CANCELAR', CLAIM: 'RECLAMAR', HELP: 'AYUDA', MAP: 'MAPA', LANGUAGE: 'IDIOMA', LORE: 'SABER',
        CODEX: 'CODICE', CONTROLS: 'CONTROLES', FILTER: 'FILTRO', LOOT: 'BOTIN', TUTORIAL: 'TUTORIAL', PHOTO: 'FOTO', MODE: 'MODO', APPEARANCE: 'APARIENCIA',
        STORIES: 'HISTORIAS', CHOICES: 'DECISIONES', CUTSCENES: 'ESCENAS', ACCOUNT: 'CUENTA', MERCENARIES: 'MERCENARIOS', AUCTION: 'SUBASTA', HOUSE: 'CASA',
        FIGHT: 'LUCHAR', RUN: 'HUIR', ITEM: 'OBJETO', GUARD: 'DEFENDER', COMMAND: 'ORDEN', PROFILE: 'PERFIL', ATTRIBUTES: 'ATRIBUTOS', CLASS: 'CLASE', JOBS: 'OFICIOS',
    },
    fr: {
        CHARACTER: 'PERSONNAGE', GEAR: 'EQUIPEMENT', INVENTORY: 'INVENTAIRE', WORLD: 'MONDE', TRAVEL: 'VOYAGE', QUESTS: 'QUETES', JOURNAL: 'JOURNAL', CRAFTING: 'ARTISANAT',
        MULTIPLAYER: 'MULTIJOUEUR', DAILY: 'QUOTIDIEN', REWARDS: 'RECOMPENSES', RANKS: 'RANGS', PARTY: 'GROUPE', GROUPS: 'GROUPES', GUILD: 'GUILDE', HOME: 'MAISON', MAIL: 'COURRIER',
        SETTINGS: 'OPTIONS', SAVE: 'SAUVER', LOAD: 'CHARGER', QUIT: 'QUITTER', CLOSE: 'FERMER', BACK: 'RETOUR', NEXT: 'SUIVANT', ABOUT: 'INFOS', LEVEL: 'NIVEAU',
        POWER: 'PUISSANCE', TALENTS: 'TALENTS', PETS: 'FAMILIERS', SKILL: 'COMPETENCE', SKILLS: 'COMPETENCES', BAR: 'BARRE', SPELL: 'SORT', SPELLS: 'SORTS', SCHOOLS: 'ECOLES',
        COMBAT: 'COMBAT', PROGRESS: 'PROGRES', ENDGAME: 'FIN DE JEU', SOCIAL: 'SOCIAL', ECONOMY: 'ECONOMIE', INTERFACE: 'INTERFACE', WEAPON: 'ARME', ARMOR: 'ARMURE',
        SHIELD: 'BOUCLIER', GOLD: 'OR', BUY: 'ACHETER', SELL: 'VENDRE', TRADE: 'ECHANGE', CHAT: 'DISCUSSION', PLAYERS: 'JOUEURS', INVITE: 'INVITER', JOIN: 'REJOINDRE',
        WEEKLY: 'HEBDO', VAULT: 'COFFRE', RAID: 'RAID', DUNGEONS: 'DONJONS', DIFFICULTY: 'DIFFICULTE', MOUNTS: 'MONTURES', ATLAS: 'ATLAS', LOG: 'JOURNAL',
        ON: 'OUI', OFF: 'NON', NONE: 'AUCUN', START: 'COMMENCER', CANCEL: 'ANNULER', CLAIM: 'RECLAMER', HELP: 'AIDE', MAP: 'CARTE', LANGUAGE: 'LANGUE', LORE: 'SAVOIR',
        CODEX: 'CODEX', CONTROLS: 'COMMANDES', FILTER: 'FILTRE', LOOT: 'BUTIN', TUTORIAL: 'TUTORIEL', PHOTO: 'PHOTO', MODE: 'MODE', APPEARANCE: 'APPARENCE',
        STORIES: 'HISTOIRES', CHOICES: 'CHOIX', CUTSCENES: 'CINEMATIQUES', ACCOUNT: 'COMPTE', MERCENARIES: 'MERCENAIRES', AUCTION: 'ENCHERES', HOUSE: 'HOTEL',
        FIGHT: 'ATTAQUER', RUN: 'FUIR', ITEM: 'OBJET', GUARD: 'GARDE', COMMAND: 'ORDRE', PROFILE: 'PROFIL', ATTRIBUTES: 'ATTRIBUTS', CLASS: 'CLASSE', JOBS: 'METIERS',
    },
    de: {
        CHARACTER: 'CHARAKTER', GEAR: 'AUSRUESTUNG', INVENTORY: 'INVENTAR', WORLD: 'WELT', TRAVEL: 'REISE', QUESTS: 'QUESTS', JOURNAL: 'TAGEBUCH', CRAFTING: 'HANDWERK',
        MULTIPLAYER: 'MEHRSPIELER', DAILY: 'TAEGLICH', REWARDS: 'BELOHNUNGEN', RANKS: 'RAENGE', PARTY: 'GRUPPE', GROUPS: 'GRUPPEN', GUILD: 'GILDE', HOME: 'HEIM', MAIL: 'POST',
        SETTINGS: 'OPTIONEN', SAVE: 'SPEICHERN', LOAD: 'LADEN', QUIT: 'BEENDEN', CLOSE: 'SCHLIESSEN', BACK: 'ZURUECK', NEXT: 'WEITER', ABOUT: 'INFO', LEVEL: 'STUFE',
        POWER: 'MACHT', TALENTS: 'TALENTE', PETS: 'BEGLEITER', SKILL: 'FERTIGKEIT', SKILLS: 'FERTIGKEITEN', BAR: 'LEISTE', SPELL: 'ZAUBER', SPELLS: 'ZAUBER', SCHOOLS: 'SCHULEN',
        COMBAT: 'KAMPF', PROGRESS: 'FORTSCHRITT', ENDGAME: 'ENDSPIEL', SOCIAL: 'SOZIAL', ECONOMY: 'WIRTSCHAFT', INTERFACE: 'OBERFLAECHE', WEAPON: 'WAFFE', ARMOR: 'RUESTUNG',
        SHIELD: 'SCHILD', GOLD: 'GOLD', BUY: 'KAUFEN', SELL: 'VERKAUFEN', TRADE: 'HANDEL', CHAT: 'CHAT', PLAYERS: 'SPIELER', INVITE: 'EINLADEN', JOIN: 'BEITRETEN',
        WEEKLY: 'WOECHENTLICH', VAULT: 'TRUHE', RAID: 'SCHLACHTZUG', DUNGEONS: 'VERLIESE', DIFFICULTY: 'SCHWIERIGKEIT', MOUNTS: 'REITTIERE', ATLAS: 'ATLAS', LOG: 'PROTOKOLL',
        ON: 'AN', OFF: 'AUS', NONE: 'KEINE', START: 'START', CANCEL: 'ABBRECHEN', CLAIM: 'ABHOLEN', HELP: 'HILFE', MAP: 'KARTE', LANGUAGE: 'SPRACHE', LORE: 'WISSEN',
        CODEX: 'KODEX', CONTROLS: 'STEUERUNG', FILTER: 'FILTER', LOOT: 'BEUTE', TUTORIAL: 'ANLEITUNG', PHOTO: 'FOTO', MODE: 'MODUS', APPEARANCE: 'AUSSEHEN',
        STORIES: 'GESCHICHTEN', CHOICES: 'ENTSCHEIDUNGEN', CUTSCENES: 'ZWISCHENSZENEN', ACCOUNT: 'KONTO', MERCENARIES: 'SOELDNER', AUCTION: 'AUKTIONS', HOUSE: 'HAUS',
        FIGHT: 'KAEMPFEN', RUN: 'FLIEHEN', ITEM: 'GEGENSTAND', GUARD: 'ABWEHR', COMMAND: 'BEFEHL', PROFILE: 'PROFIL', ATTRIBUTES: 'ATTRIBUTE', CLASS: 'KLASSE', JOBS: 'BERUFE',
    },
    pt: {
        CHARACTER: 'PERSONAGEM', GEAR: 'EQUIPAMENTO', INVENTORY: 'INVENTARIO', WORLD: 'MUNDO', TRAVEL: 'VIAGEM', QUESTS: 'MISSOES', JOURNAL: 'DIARIO', CRAFTING: 'CRIACAO',
        MULTIPLAYER: 'MULTIJOGADOR', DAILY: 'DIARIO', REWARDS: 'PREMIOS', RANKS: 'RANKING', PARTY: 'GRUPO', GROUPS: 'GRUPOS', GUILD: 'GUILDA', HOME: 'LAR', MAIL: 'CORREIO',
        SETTINGS: 'OPCOES', SAVE: 'SALVAR', LOAD: 'CARREGAR', QUIT: 'SAIR', CLOSE: 'FECHAR', BACK: 'VOLTAR', NEXT: 'PROXIMO', ABOUT: 'SOBRE', LEVEL: 'NIVEL',
        POWER: 'PODER', TALENTS: 'TALENTOS', PETS: 'MASCOTES', SKILL: 'HABILIDADE', SKILLS: 'HABILIDADES', BAR: 'BARRA', SPELL: 'MAGIA', SPELLS: 'MAGIAS', SCHOOLS: 'ESCOLAS',
        COMBAT: 'COMBATE', PROGRESS: 'PROGRESSO', ENDGAME: 'FIM DE JOGO', SOCIAL: 'SOCIAL', ECONOMY: 'ECONOMIA', INTERFACE: 'INTERFACE', WEAPON: 'ARMA', ARMOR: 'ARMADURA',
        SHIELD: 'ESCUDO', GOLD: 'OURO', BUY: 'COMPRAR', SELL: 'VENDER', TRADE: 'TROCA', CHAT: 'CHAT', PLAYERS: 'JOGADORES', INVITE: 'CONVIDAR', JOIN: 'ENTRAR',
        WEEKLY: 'SEMANAL', VAULT: 'COFRE', RAID: 'RAIDE', DUNGEONS: 'MASMORRAS', DIFFICULTY: 'DIFICULDADE', MOUNTS: 'MONTARIAS', ATLAS: 'ATLAS', LOG: 'REGISTRO',
        ON: 'SIM', OFF: 'NAO', NONE: 'NADA', START: 'INICIAR', CANCEL: 'CANCELAR', CLAIM: 'RESGATAR', HELP: 'AJUDA', MAP: 'MAPA', LANGUAGE: 'IDIOMA', LORE: 'SABER',
        CODEX: 'CODICE', CONTROLS: 'CONTROLES', FILTER: 'FILTRO', LOOT: 'SAQUE', TUTORIAL: 'TUTORIAL', PHOTO: 'FOTO', MODE: 'MODO', APPEARANCE: 'APARENCIA',
        STORIES: 'HISTORIAS', CHOICES: 'ESCOLHAS', CUTSCENES: 'CENAS', ACCOUNT: 'CONTA', MERCENARIES: 'MERCENARIOS', AUCTION: 'LEILAO', HOUSE: 'CASA',
        FIGHT: 'LUTAR', RUN: 'FUGIR', ITEM: 'ITEM', GUARD: 'DEFENDER', COMMAND: 'COMANDO', PROFILE: 'PERFIL', ATTRIBUTES: 'ATRIBUTOS', CLASS: 'CLASSE', JOBS: 'OFICIOS',
    },
};

/** Translates the known words of a menu label, keeping numbers, punctuation and unknown words. */
export const translate = (text: string, lang: string): string => {
    const dict = DICT[lang] as Record<string, string> | undefined;
    if (!dict) {
        return text;
    }
    return text.replace(/[A-Z]{2,}/g, (w) => dict[w] ?? w);
};

export const dictionarySize = (lang: string): number => Object.keys(DICT[lang] ?? {}).length;

let uiLanguage = 'en';

/** The language menus are drawn in (set from the INTERFACE menu, kept per device). */
export const setUiLanguage = (lang: string) => {
    uiLanguage = LANGUAGES.some((l) => l.id === lang) ? lang : 'en';
};

export const getUiLanguage = (): string => uiLanguage;

/** Translates a menu string into the current language. */
export const tr = (text: string): string => uiLanguage === 'en' ? text : translate(text, uiLanguage);
