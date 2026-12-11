import { BitmapFont, FadeOutInState, Game, Image, ImageAtlas, ImageAtlasInfo, ImageMap, Utils } from 'gtp';
import { ITEM_ICON_IDS, iconAsset } from './aelmoor/itemIcons';
import { HERO_LOOKS, STARTING_CLASSES, classArtAsset, portraitAsset } from './aelmoor/creation';
import { loadSoundInto } from './AudioDirector';
import { applyHdFoes, loadHdFoes } from './hdFoes';
import { isMemoryConstrainedDevice } from './deviceBudget';
import { drawScene } from './sceneArt';
import { RARITY_FRAME_TIERS, rarityFrameAsset } from './bagView';
import { AEL, AEL_CREST_ASSET, AEL_FRAME_ASSET, drawAelCaption, drawAelHeading, usePaintedFrame } from './ui/aelmoorTheme';
import { JINGLES, SFX_IDS, TRACKS } from './aelmoor/soundtrack';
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

    /**
     * A copy of an image loaded at one scale, redrawn at another: down to one pixel per pixel,
     * then up, so every pixel stays square.
     */
    static rescaled(image: Image, from: number, to: number): Image {
        if (from === to || typeof document === 'undefined') {
            return image;
        }
        const w = Math.round(image.width / from);
        const h = Math.round(image.height / from);
        const one = document.createElement('canvas');
        one.width = w;
        one.height = h;
        const c1 = one.getContext('2d')!;
        c1.imageSmoothingEnabled = false;
        image.drawScaled(c1, 0, 0, w, h);
        const out = document.createElement('canvas');
        out.width = w * to;
        out.height = h * to;
        const c2 = out.getContext('2d')!;
        c2.imageSmoothingEnabled = false;
        c2.drawImage(one, 0, 0, w * to, h * to);
        return new Image(out);
    }

    /** The named colours every copy of the font knows. */
    static addFontVariants(font: BitmapFont) {
        font.addVariant('blue', { fromR: 0xff, fromG: 0xff, fromB: 0xff, toR: 0xa0, toG: 0xff, toB: 0xff });
        font.addVariant('statIncrease', { fromR: 0xff, fromG: 0xff, fromB: 0xff, toR: 0xa0, toG: 0xff, toB: 0xa0 });
        font.addVariant('statDecrease', { fromR: 0xff, fromG: 0xff, fromB: 0xff, toR: 0xff, toG: 0xa0, toB: 0xa0 });
        // the start screens' lantern gold and parchment grey
        font.addVariant('aelGold', { fromR: 0xff, fromG: 0xff, fromB: 0xff, toR: 0xf6, toG: 0xd0, toB: 0x7a });
        font.addVariant('aelDim', { fromR: 0xff, fromG: 0xff, fromB: 0xff, toR: 0xc8, toG: 0xba, toB: 0x9c });
        // rarity colours r1-r9 (Poor to Divine)
        RARITY_TINT.forEach(([ r, g, bl ], i) => {
            font.addVariant(`r${i + 1}`, { fromR: 0xff, fromG: 0xff, fromB: 0xff, toR: r, toG: g, toB: bl });
        });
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
        if (!this.game.audio.isInitialized()) {
            return;
        }
        this.pendingSounds++;
        void loadSoundInto(this.game.audio, id, base, loopStart, loopByDefault).finally(() => {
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
        // Optional high-definition art and streamed music must never block the playable game.
        try {
            applyHdFoes(game);
        } catch (e) {
            console.warn('Optional high-definition foes could not be applied:', e);
        }
        try {
            game.director.startStreaming();
        } catch (e) {
            console.warn('Optional streamed music could not be started:', e);
        }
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
            game.assets.addImage('aelmoorTitleScreen', 'res/aelmoor/title_screen.png');
            game.assets.addImage('aelmoorMenuBg', 'res/aelmoor/menu_bg.png');
            // the painted window frame and crest
            game.assets.addImage(AEL_FRAME_ASSET, 'res/aelmoor/ui/window_frame.png');
            game.assets.addImage(AEL_CREST_ASSET, 'res/aelmoor/ui/window_crest.png');
            usePaintedFrame(game);
            // the painted rarity frames around bag items
            for (const tier of RARITY_FRAME_TIERS) {
                game.assets.addImage(rarityFrameAsset(tier), `res/aelmoor/ui/rarity_${tier}.png`);
            }
            // the painted foes load at full size, outside the engine's pixel scaling (see hdFoes.ts)
            // The painted atlas and its per-monster hit-flash canvases are optional.
            // Avoid allocating them on phones/tablets, where the browser may evict the tab.
            if (!isMemoryConstrainedDevice()) {
                this.pendingSounds++;
                void loadHdFoes().finally(() => {
                    this.pendingSounds--;
                    if (this.finished) {
                        // loading moved on without them (slow connection): swap them in now
                        applyHdFoes(this.game);
                    }
                    this.finishWhenReady();
                });
            }
            // portraits of the eight hero looks (tools/art/apply_art_pack.py)
            for (let i = 0; i < HERO_LOOKS.length; i++) {
                game.assets.addImage(portraitAsset(i), `res/aelmoor/portraits/look_${i}.png`);
            }
            // a painted figure for each starting class, shown in hero creation
            for (const job of STARTING_CLASSES) {
                game.assets.addImage(classArtAsset(job.id), `res/aelmoor/classes/${job.id}.jpg`);
            }
            game.assets.addImage('aelmoorCodex', 'res/aelmoor/codex.png');
            game.assets.addSpriteSheet('hero', 'res/hero.png', 16, 16, 1, 1, true);
            game.assets.addSpriteSheet('npcs', 'res/npcs.png', 16, 16, 1, 1, true);
            // Supplemental portrait and world-prop atlas; keep the animated walk-cycle sheet above intact.
            game.assets.addImage('npcWorldSprites', 'res/aelmoor/npc_world_sprites.svg');
            void game.assets.addJson('npcWorldSpriteAtlas', 'res/aelmoor/npc_world_sprites.json');
            game.assets.addImage('battleBG', 'res/battle_backgrounds.png');
            for (const id of [ ...new Set([ ...BIOMES.map((b) => b.backdrop), 'dungeon', 'cave', 'tower' ]) ]) {
                game.assets.addImage(`backdrop_${id}`, `res/backdrops/${id}.png`);
            }
            void game.assets.addJson('world', 'res/world.json');
            void game.assets.addJson('zone_tiles.json', 'res/maps/zone_tiles.json');
            void game.assets.addJson('area_tiles.json', 'res/maps/area_tiles.json');
            game.assets.addImage('font', 'res/font_8x9.png');
            // item pictures for the bag grid
            for (const id of ITEM_ICON_IDS) {
                game.assets.addImage(iconAsset(id), `res/items/${id}.png`);
            }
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
            this.game.director.install();
            TRACKS.filter((t) => t.core).forEach((t) => {
                this.loadSound(t.id, `res/audio/${t.file}`);
            });
            Object.entries(JINGLES).forEach(([ id, file ]) => {
                this.loadSound(id, `res/audio/${file}`, 0, id === 'dead' || id === 'overnight');
            });
            SFX_IDS.forEach((id) => {
                this.loadSound(id, `res/audio/sfx_${id}`);
            });
            game.assets.onLoad(() => {
                try {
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
                    LoadingState.addFontVariants(bitmapFont);
                    // A copy without the black behind each glyph, for the battle windows.
                    const clearImage = font.createRecoloredCopy();
                    clearImage.makeColorTranslucent(0, 0);
                    const clearFont = new BitmapFont(clearImage, 8, 9, 1, 1, game.scale);
                    LoadingState.addFontVariants(clearFont);
                    clearFont.addVariant('shadow', { fromR: 0xff, fromG: 0xff, fromB: 0xff, toR: 0x00, toG: 0x00, toB: 0x00 });
                    game.clearFont = clearFont;
                    // A smaller copy for the windowed menus (two canvas pixels per font pixel).
                    const uiFont = new BitmapFont(LoadingState.rescaled(clearImage, game.scale, Math.max(1, game.scale - 1)), 8, 9, 1, 1,
                        Math.max(1, game.scale - 1));
                    LoadingState.addFontVariants(uiFont);
                    uiFont.addVariant('shadow', { fromR: 0xff, fromG: 0xff, fromB: 0xff, toR: 0x00, toG: 0x00, toB: 0x00 });
                    uiFont.addVariant('uiGold', { fromR: 0xff, fromG: 0xff, fromB: 0xff, toR: 0xff, toG: 0xd8, toB: 0x60 });
                    uiFont.addVariant('uiDim', { fromR: 0xff, fromG: 0xff, fromB: 0xff, toR: 0x98, toG: 0xa8, toB: 0xc8 });
                    game.uiFont = uiFont;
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
                } catch (e) {
                    this.loadError = e instanceof Error ? e.message : String(e);
                    console.error('Preparing game assets failed:', e);
                }
            });

        }

    }

    /** The painted loading picture, loaded first and outside the engine's scaling. */
    private background?: HTMLImageElement;
    /** The most assets seen waiting at once, for the progress bar. */
    private mostPending = 1;

    private loadingBackground(): HTMLImageElement | undefined {
        if (!this.background && typeof document !== 'undefined') {
            this.background = document.createElement('img');
            this.background.src = 'res/aelmoor/loading_bg.jpg';
        }
        return this.background?.complete && this.background.naturalWidth ? this.background : undefined;
    }

    override render(ctx: CanvasRenderingContext2D) {

        const game: Game = this.game;
        const w = game.getWidth();
        const h = game.getHeight();
        ctx.fillStyle = '#06050a';
        ctx.fillRect(0, 0, w, h);
        // the six heroes, painted (art_source/dark/classes.jpg), drifting slowly into view
        const bg = this.loadingBackground();
        if (bg) {
            drawScene(ctx, bg, 0, 0, w, h, Math.min(1, this.elapsed / 12000), 1);
        }
        const shade = ctx.createLinearGradient(0, h * 0.55, 0, h);
        shade.addColorStop(0, 'rgba(6, 5, 10, 0)');
        shade.addColorStop(1, 'rgba(6, 5, 10, 0.92)');
        ctx.fillStyle = shade;
        ctx.fillRect(0, h * 0.55, w, h * 0.45);
        drawAelHeading(ctx, 'Lanterns of Aelmoor', w / 2, h - 190, 46, 'Six paths of darkness. One last light.');
        // progress: how much of what has been asked for has arrived
        const pending = this.stillLoading().length + this.pendingSounds;
        this.mostPending = Math.max(this.mostPending, pending);
        const done = this.assetsDone && pending === 0 ? 1 : this.assetsLoaded ? 1 - pending / this.mostPending : 0;
        const barW = Math.min(560, w * 0.6);
        const bx = (w - barW) / 2;
        const by = h - 92;
        ctx.save();
        ctx.fillStyle = 'rgba(8, 6, 12, 0.85)';
        ctx.fillRect(bx - 3, by - 3, barW + 6, 14);
        const fill = ctx.createLinearGradient(bx, 0, bx + barW, 0);
        fill.addColorStop(0, '#8c6424');
        fill.addColorStop(1, AEL.goldLight);
        ctx.fillStyle = fill;
        ctx.fillRect(bx, by, Math.max(2, barW * done), 8);
        ctx.strokeStyle = AEL.gold;
        ctx.lineWidth = 1;
        ctx.strokeRect(bx - 3.5, by - 3.5, barW + 7, 15);
        ctx.restore();
        drawAelCaption(ctx, done >= 1 ? 'The lantern is lit' : `Kindling the lanterns...  ${Math.round(done * 100)}%`, w / 2, by + 34, 16);
        this.textY ??= by + 40;
        ctx.font = '12px sans-serif';

        // if loading stalls, say what it is waiting for (and any error) instead of hanging silently
        if (this.loadError || this.elapsed > STALL_REPORT_MS) {
            ctx.font = '12px sans-serif';
            ctx.fillStyle = 'rgb(255, 255, 255)';
            const waiting = this.stillLoading();
            const lines = this.loadError ? [ 'Something went wrong starting the game:', this.loadError, 'Try a hard refresh (Ctrl+Shift+R).' ] :
                [ `Still waiting for: ${waiting.slice(0, 4).join(', ') || (this.pendingSounds ? `${this.pendingSounds} sound(s)` : 'nothing')}`,
                    'If this does not finish, try a hard refresh (Ctrl+Shift+R).' ];
            lines.forEach((line, i) => {
                ctx.fillText(line.substring(0, 60), 10, this.textY! + 30 + i * 16);
            });
        }

    }
}
