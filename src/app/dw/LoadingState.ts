import { BitmapFont, FadeOutInState, Game, Image, ImageAtlas, ImageAtlasInfo, ImageMap, Utils } from 'gtp';
import { BaseState } from './BaseState';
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

    override update(delta: number) {

        this.handleDefaultKeys();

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
            void game.assets.addSound('MUSIC_TITLE_SCREEN', 'res/audio/title.ogg');
            void game.assets.addSound('MUSIC_TANTEGEL', 'res/audio/castle.ogg');
            void game.assets.addSound('MUSIC_TANTEGEL_LOWER', 'res/audio/castle_lower.ogg');
            void game.assets.addSound('MUSIC_TOWN', 'res/audio/town.ogg');
            void game.assets.addSound('MUSIC_OVERWORLD', 'res/audio/overworld.ogg');
            void game.assets.addSound('MUSIC_OVERWORLD_SOUTH', 'res/audio/overworld_south.ogg');
            void game.assets.addSound('MUSIC_OVERWORLD_EAST', 'res/audio/overworld_east.ogg');
            void game.assets.addSound('MUSIC_OVERWORLD_DUSK', 'res/audio/overworld_dusk.ogg');
            void game.assets.addSound('MUSIC_BATTLE', 'res/audio/battle.ogg');
            void game.assets.addSound('MUSIC_BOSS', 'res/audio/boss.ogg');
            void game.assets.addSound('MUSIC_DUNGEON_FLOOR_1', 'res/audio/dungeon.ogg');
            void game.assets.addSound('dead', 'res/audio/dead.ogg');
            void game.assets.addSound('overnight', 'res/audio/overnight.ogg');
            void game.assets.addSound('victory', 'res/audio/victory.ogg', 0, false);
            void game.assets.addSound('special', 'res/audio/special_item.ogg', 0, false);
            void game.assets.addSound('menu', 'res/audio/sfx_menu.ogg');
            void game.assets.addSound('confirmation', 'res/audio/sfx_confirmation.ogg');
            void game.assets.addSound('talk', 'res/audio/sfx_talk.ogg');
            void game.assets.addSound('bump', 'res/audio/sfx_bump.ogg');
            void game.assets.addSound('stairs', 'res/audio/sfx_stairs.ogg');
            void game.assets.addSound('run', 'res/audio/sfx_run.ogg');
            void game.assets.addSound('door', 'res/audio/sfx_door.ogg');
            void game.assets.addSound('openChest', 'res/audio/sfx_openChest.ogg');
            void game.assets.addSound('attack', 'res/audio/sfx_attack.ogg');
            void game.assets.addSound('hit', 'res/audio/sfx_hit.ogg');
            void game.assets.addSound('excellentMove', 'res/audio/sfx_excellentMove.ogg');
            void game.assets.addSound('receiveDamage', 'res/audio/sfx_receiveDamage.ogg');
            void game.assets.addSound('prepareToAttack', 'res/audio/sfx_prepareToAttack.ogg');
            void game.assets.addSound('missed1', 'res/audio/sfx_missed1.ogg');
            void game.assets.addSound('missed2', 'res/audio/sfx_missed2.ogg');
            void game.assets.addSound('castSpell', 'res/audio/sfx_castSpell.ogg');
            void game.assets.addSound('breatheFire', 'res/audio/sfx_breatheFire.ogg');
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
                    const skipTitle: string | null = Utils.getRequestParam('skipTitle');
                    if (skipTitle !== null) { // Allow empty strings
                        game.startNewGame();
                    } else {
                        game.setState(new FadeOutInState(this, new GameStudioAdvertState(this.game)));
                    }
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

    }
}
