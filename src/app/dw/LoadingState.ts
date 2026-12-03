import { BitmapFont, FadeOutInState, Game, Image, ImageAtlas, ImageAtlasInfo, ImageMap, Sound, Utils } from 'gtp';
import { BaseState } from './BaseState';
import { RARITY_TINT } from './aelmoor/rarity';
import { Weapon,WeaponData } from './Weapon';
import { Armor,ArmorData } from './Armor';
import { Shield,ShieldData } from './Shield';
import { DwGame } from './DwGame';
import { GameStudioAdvertState } from './GameStudioAdvertState';
import { EquipmentMap } from './dw';
import { WorldData, setWorldData, BIOMES } from './systems/world';

export interface EquipmentData {
    weapons: Record<string, WeaponData>;
    armor: Record<string, ArmorData>;
    shields: Record<string, ShieldData>;
}

/** Sounds still loading after this long are not waited for. */
const SOUND_TIMEOUT_MS = 15000;
/** After this long the loading screen lists what it is still waiting for. */
const STALL_REPORT_MS = 10000;

export class LoadingState extends BaseState {

    assetsLoaded: boolean;
    private textX?: number;
    private textY?: number;

    constructor(game: DwGame) {
        super(game);
        this.assetsLoaded = false;
    }

    private static createArmorArray(armors: EquipmentMap<Armor>): Armor[] {

        const armorArray: Armor[] = [];

        for (const armorName in armors) {
            if (Object.prototype.hasOwnProperty.call(armors, armorName)) {
                armorArray.push(armors[ armorName ]);
            }
        }

        armorArray.sort((a: Armor, b: Armor) => {
            return a.defense - b.defense;
        });

        return armorArray;
    }

    private static createArmorMap(armors: Record<string, ArmorData>): EquipmentMap<Armor> {

        const map: EquipmentMap<Armor> = {};

        for (const armorName in armors) {
            if (Object.prototype.hasOwnProperty.call(armors, armorName)) {
                map[ armorName ] = new Armor(armorName, armors[ armorName ]);
            }
        }

        return map;
    }

    private static createShieldArray(shields: EquipmentMap<Shield>): Shield[] {

        const shieldArray: Shield[] = [];

        for (const shieldName in shields) {
            if (Object.prototype.hasOwnProperty.call(shields, shieldName)) {
                shieldArray.push(shields[ shieldName ]);
            }
        }

        shieldArray.sort((a: Shield, b: Shield) => {
            return a.defense - b.defense;
        });

        return shieldArray;
    }

    private static createShieldMap(shields: Record<string, ShieldData>): EquipmentMap<Shield> {

        const map: EquipmentMap<Shield> = {};

        for (const shieldName in shields) {
            if (Object.prototype.hasOwnProperty.call(shields, shieldName)) {
                map[ shieldName ] = new Shield(shieldName, shields[ shieldName ]);
            }
        }
        return map;
    }

    private static createWeaponsArray(weapons: EquipmentMap<Weapon>): Weapon[] {

        const weaponArray: Weapon[] = [];

        for (const weaponName in weapons) {
            if (Object.prototype.hasOwnProperty.call(weapons, weaponName)) {
                weaponArray.push(weapons[ weaponName ]);
            }
        }

        weaponArray.sort((a: Weapon, b: Weapon) => {
            return a.power - b.power;
        });

        return weaponArray;
    }

    private static createWeaponsMap(weapons: Record<string, WeaponData>): EquipmentMap<Weapon> {

        const map: EquipmentMap<Weapon> = {};

        for (const weaponName in weapons) {
            if (Object.prototype.hasOwnProperty.call(weapons, weaponName)) {
                map[ weaponName ] = new Weapon(weaponName, weapons[ weaponName ]);
            }
        }
        return map;
    }

    /** Sounds still loading, and whether the gtp assets are done. */
    private pendingSounds = 0;
    private assetsDone = false;
    private finished = false;
    private elapsed = 0;
    private loadError?: string;

    /**
     * Loads a sound without ever blocking the game. The engine's own loader waits forever if
     * a browser cannot decode a file (Safari before 18.4 has no OGG), so sounds load here
     * instead: AAC (.m4a) where OGG is unsupported, and a failed sound is simply skipped.
     */
    private loadSound(id: string, base: string, loopStart = 0, loopByDefault = true) {
        const audio = this.game.audio;
        const context = (audio as unknown as { context?: AudioContext }).context;
        if (!audio.isInitialized() || !context) {
            return;
        }
        const ogg = typeof document !== 'undefined' && document.createElement('audio').canPlayType('audio/ogg; codecs="vorbis"') !== '';
        this.pendingSounds++;
        fetch(`${base}.${ogg ? 'ogg' : 'm4a'}`)
            .then((r) => r.ok ? r.arrayBuffer() : Promise.reject(new Error(`${r.status} ${r.url}`)))
            .then((data) => new Promise<AudioBuffer>((resolve, reject) => {
                // the callbacks settle this promise; the returned one (if any) must not go unhandled
                context.decodeAudioData(data, resolve, reject)?.catch(() => undefined);
            }))
            .then((buffer) => {
                const sound = new Sound(id, buffer, loopStart);
                sound.setLoopsByDefaultIfMusic(loopByDefault);
                audio.addSound(sound);
            })
            .catch((e: unknown) => {
                console.warn(`Sound ${id} skipped:`, e);
            })
            .finally(() => {
                this.pendingSounds--;
                this.finishWhenReady();
            });
    }

    /** Moves on once images, data and sounds are in (sounds give up after a while). */
    private finishWhenReady(force = false) {
        if (this.finished || !this.assetsDone || this.pendingSounds > 0 && !force) {
            return;
        }
        this.finished = true;
        const game = this.game;
        try {
            const skipTitle: string | null = Utils.getRequestParam('skipTitle');
            if (skipTitle !== null) { // Allow empty strings
                game.startNewGame();
            } else {
                game.setState(new FadeOutInState(this, new GameStudioAdvertState(this.game)));
            }
        } catch (e) {
            this.loadError = e instanceof Error ? e.message : String(e);
            console.error('Starting the game failed:', e);
        }
    }

    /** Asset ids the engine is still waiting for. */
    private stillLoading(): string[] {
        const loader = this.game.assets as unknown as { loadingAssetData?: Record<string, unknown> };
        return Object.keys(loader.loadingAssetData ?? {});
    }

    override update(delta: number) {

        this.handleDefaultKeys();
        this.elapsed += delta;
        // sounds that take too long are left to finish in the background
        if (this.assetsDone && !this.finished && this.elapsed > SOUND_TIMEOUT_MS) {
            this.finishWhenReady(true);
        }

        if (!this.assetsLoaded) {

            this.assetsLoaded = true;
            const game: DwGame = this.game;

            game.assets.addImage('title', 'res/title.png');
            game.assets.addImage('aelmoorTitleBg', 'res/aelmoor/title_bg.png');
            game.assets.addImage('aelmoorHero', 'res/aelmoor/hero.png');
            game.assets.addImage('aelmoorCodex', 'res/aelmoor/codex.png');
            game.assets.addImage('aelmoorDuskKing', 'res/aelmoor/dusk_king.png');
            game.assets.addSpriteSheet('hero', 'res/hero.png', 16, 16, 1, 1, true);
            game.assets.addSpriteSheet('npcs', 'res/npcs.png', 16, 16, 1, 1, true);
            game.assets.addImage('battleBG', 'res/battle_backgrounds.png');
            for (const id of [ ...new Set([ ...BIOMES.map((b) => b.backdrop), 'dungeon', 'cave', 'tower' ]) ]) {
                game.assets.addImage(`backdrop_${id}`, `res/backdrops/${id}.png`);
            }
            void game.assets.addJson('world', 'res/world.json');
            void game.assets.addJson('zone_tiles.json', 'res/maps/zone_tiles.json');
            void game.assets.addJson('area_tiles.json', 'res/maps/area_tiles.json');
            game.assets.addImage('font', 'res/font_8x9.png');
            game.assets.addImage('arklightLogo', 'res/branding/arklight_logo.png');
            void game.assets.addJson('enemies', 'res/enemies.json');
            void game.assets.addJson('enemyTerritories', 'res/enemyTerritories.json');
            game.assets.addCanvas('enemiesImage', 'res/monsters.png');
            void game.assets.addJson('enemyAtlas', 'res/enemyAtlas.json');
            void game.assets.addJson('tileset_tiles.json', 'res/maps/tileset_tiles.json');
            void game.assets.addJson('enemy_territory_tiles.json', 'res/maps/enemy_territory_tiles.json');
            void game.assets.addJson('collision_tiles.json', 'res/maps/collision_tiles.json');
            void game.assets.addJson('overworld.json', 'res/maps/overworld.json');
            void game.assets.addJson('equipment', 'res/equipment.json');
            void game.assets.addJson('brecconary.json', 'res/maps/brecconary.json');
            void game.assets.addJson('tantegelCastle.json', 'res/maps/tantegelCastle.json');
            void game.assets.addJson('tantegelCastleUpstairs.json', 'res/maps/tantegelCastleUpstairs.json');
            void game.assets.addJson('erdricksCave1.json', 'res/maps/erdricksCave1.json');
            void game.assets.addJson('erdricksCave2.json', 'res/maps/erdricksCave2.json');
            void game.assets.addJson('garinham.json', 'res/maps/garinham.json');
            void game.assets.addJson('kol.json', 'res/maps/kol.json');
            // Original soundtrack and sound effects (tools/audio/gen_audio.py)
            this.loadSound('MUSIC_TITLE_SCREEN', 'res/audio/title');
            this.loadSound('MUSIC_TANTEGEL', 'res/audio/castle');
            this.loadSound('MUSIC_TANTEGEL_LOWER', 'res/audio/castle_lower');
            this.loadSound('MUSIC_TOWN', 'res/audio/town');
            this.loadSound('MUSIC_OVERWORLD', 'res/audio/overworld');
            this.loadSound('MUSIC_OVERWORLD_SOUTH', 'res/audio/overworld_south');
            this.loadSound('MUSIC_OVERWORLD_EAST', 'res/audio/overworld_east');
            this.loadSound('MUSIC_OVERWORLD_DUSK', 'res/audio/overworld_dusk');
            this.loadSound('MUSIC_BATTLE', 'res/audio/battle');
            this.loadSound('MUSIC_BOSS', 'res/audio/boss');
            this.loadSound('MUSIC_DUNGEON_FLOOR_1', 'res/audio/dungeon');
            this.loadSound('dead', 'res/audio/dead');
            this.loadSound('overnight', 'res/audio/overnight');
            this.loadSound('victory', 'res/audio/victory', 0, false);
            this.loadSound('special', 'res/audio/special_item', 0, false);
            this.loadSound('menu', 'res/audio/sfx_menu');
            this.loadSound('confirmation', 'res/audio/sfx_confirmation');
            this.loadSound('talk', 'res/audio/sfx_talk');
            this.loadSound('bump', 'res/audio/sfx_bump');
            this.loadSound('stairs', 'res/audio/sfx_stairs');
            this.loadSound('run', 'res/audio/sfx_run');
            this.loadSound('door', 'res/audio/sfx_door');
            this.loadSound('openChest', 'res/audio/sfx_openChest');
            this.loadSound('attack', 'res/audio/sfx_attack');
            this.loadSound('hit', 'res/audio/sfx_hit');
            this.loadSound('excellentMove', 'res/audio/sfx_excellentMove');
            this.loadSound('receiveDamage', 'res/audio/sfx_receiveDamage');
            this.loadSound('prepareToAttack', 'res/audio/sfx_prepareToAttack');
            this.loadSound('missed1', 'res/audio/sfx_missed1');
            this.loadSound('missed2', 'res/audio/sfx_missed2');
            this.loadSound('castSpell', 'res/audio/sfx_castSpell');
            this.loadSound('breatheFire', 'res/audio/sfx_breatheFire');
            game.assets.onLoad(() => {

                // TODO: This could be done much, much more cleanly
                const enemyJson: ImageAtlasInfo = game.assets.get('enemyAtlas');
                const atlas: ImageAtlas = new ImageAtlas(game.assets.get('enemiesImage'), enemyJson);
                // delete game.assets.get('monsters');
                const images: ImageMap = atlas.parse(game.scale);
                for (const id in images) {
                    if (Object.prototype.hasOwnProperty.call(images, id)) {
                        game.assets.set(id, images[ id ]);
                    }
                }

                setWorldData(game.assets.get<WorldData>('world'));

                const equipment: EquipmentData = game.assets.get('equipment');
                const weaponsMap: EquipmentMap<Weapon> = LoadingState.createWeaponsMap(equipment.weapons);
                game.assets.set('weapons', weaponsMap);
                game.assets.set('weaponsArray', LoadingState.createWeaponsArray(weaponsMap));
                const armorMap: EquipmentMap<Armor> = LoadingState.createArmorMap(equipment.armor);
                game.assets.set('armor', armorMap);
                game.assets.set('armorArray', LoadingState.createArmorArray(armorMap));
                const shieldMap: EquipmentMap<Shield> = LoadingState.createShieldMap(equipment.shields);
                game.assets.set('shields', shieldMap);
                game.assets.set('shieldArray', LoadingState.createShieldArray(shieldMap));

                const font: Image = game.assets.get('font');
                const bitmapFont = new BitmapFont(font, 8, 9, 1, 1, game.scale);
                bitmapFont.addVariant('blue',
                    { fromR: 0xff, fromG: 0xff, fromB: 0xff, toR: 0xa0, toG: 0xff, toB: 0xff },
                );
                bitmapFont.addVariant('statIncrease',
                    { fromR: 0xff, fromG: 0xff, fromB: 0xff, toR: 0xa0, toG: 0xff, toB: 0xa0 },
                );
                bitmapFont.addVariant('statDecrease',
                    { fromR: 0xff, fromG: 0xff, fromB: 0xff, toR: 0xff, toG: 0xa0, toB: 0xa0 },
                );
                // rarity colours r1-r9 (Poor to Divine)
                RARITY_TINT.forEach(([ r, g, bl ], i) => {
                    bitmapFont.addVariant(`r${i + 1}`, { fromR: 0xff, fromG: 0xff, fromB: 0xff, toR: r, toG: g, toB: bl });
                });
                game.assets.set('font', bitmapFont);

                game.assets.addTmxMap(game.initLoadedMap('overworld.json'));
                game.assets.addTmxMap(game.initLoadedMap('brecconary.json'));
                game.assets.addTmxMap(game.initLoadedMap('tantegelCastle.json'));
                game.assets.addTmxMap(game.initLoadedMap('tantegelCastleUpstairs.json'));
                game.assets.addTmxMap(game.initLoadedMap('erdricksCave1.json'));
                game.assets.addTmxMap(game.initLoadedMap('erdricksCave2.json'));
                game.assets.addTmxMap(game.initLoadedMap('garinham.json'));
                game.assets.addTmxMap(game.initLoadedMap('kol.json'));
                game.assets.onLoad(() => {
                    this.assetsDone = true;
                    this.finishWhenReady();
                });
            });

        }

    }

    override render(ctx: CanvasRenderingContext2D) {

        const game: Game = this.game;
        game.clearScreen('rgb(0,0,255)');

        const str = 'Loading...';
        ctx.font = 'bold 30px Sans Serif';

        if (!this.textX || !this.textY) { // appease tsc
            const textMetrics: TextMetrics = ctx.measureText(str);
            this.textX = (game.getWidth() - textMetrics.width) / 2;
            const fontDescentGuess = 4;
            this.textY = (game.getHeight() - fontDescentGuess) / 2;
        }

        ctx.fillStyle = 'rgb(0, 0, 0)';
        ctx.fillText(str, this.textX, this.textY);

        // if loading stalls, say what it is waiting for (and any error) instead of hanging silently
        if (this.loadError || this.elapsed > STALL_REPORT_MS) {
            ctx.font = '12px sans-serif';
            ctx.fillStyle = 'rgb(255, 255, 255)';
            const pending = this.stillLoading();
            const lines = this.loadError ? [ 'Something went wrong starting the game:', this.loadError, 'Try a hard refresh (Ctrl+Shift+R).' ] :
                [ `Still waiting for: ${pending.slice(0, 4).join(', ') || (this.pendingSounds ? `${this.pendingSounds} sound(s)` : 'nothing')}`,
                    'If this does not finish, try a hard refresh (Ctrl+Shift+R).' ];
            lines.forEach((line, i) => {
                ctx.fillText(line.substring(0, 60), 10, this.textY! + 30 + i * 16);
            });
        }

    }
}
