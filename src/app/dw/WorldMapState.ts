import { ImageUtils, InputManager, TiledLayer } from 'gtp';
import { playSfx } from './AudioDirector';
import { BaseState } from './BaseState';
import { DwGame } from './DwGame';
import { KINGDOMS, REGIONS, ZONES, biomeForLocation, biomeForTile, getBiome, getRegion, kingdomForRegion, landmarkForMap } from './systems/world';
import { hasFlag } from './aelmoor/story';
import {
    AtlasContext, CATEGORY_LABEL, MapPoi, POI_CATEGORIES, PoiCategory, atlasPois, atlasTotals, poiDiscovered, poiDone, poiStatus,
} from './aelmoor/atlas';
import { powerRating, ratingColor, recommendedPower } from './aelmoor/power';
import { AINCRAD_SKY_FORTRESS, getSkyFortressPosition } from './AincradSkyFortress';
import { EXPANSIONS } from './aelmoor/campaignData';
import { actDone, campaign } from './aelmoor/quests';

/** Map colours per biome, and for water / special tiles. */
const BIOME_COLOR: Record<string, string> = {
    grassland: '#5f9640', forest: '#2c6a42', hills: '#86a45a', mountain: '#7c8498', desert: '#dcc48c', badlands: '#b4583a',
    swamp: '#4c6040', coast: '#e6d4a0', volcanic: '#5e5450', tundra: '#e6eef6', jungle: '#2e8a3a', blight: '#5e4e6a',
    crystal: '#9ad6ea', dusk: '#2c2848', lanternwood: '#8fae53', siltsong: '#537b75', mirrorglass: '#cfb9ed',
};
const TILE_COLOR = new Map<number, string>([
    [ 80, '#e66024' ], [ 76, '#c0cad8' ], [ 81, '#3a3230' ], [ 29, '#6a7286' ], [ 41, '#6a7286' ], [ 34, '#8a6440' ], [ 94, '#8c6ebe' ],
    [ 68, '#163a6e' ],
]);
const WATER = '#2a66ac';

/** Marker colour and shape per category. */
const MARKER: Record<PoiCategory, { color: string; shape: 'square' | 'triangle' | 'diamond' | 'tall' | 'cross' | 'circle' | 'ring' }> = {
    town: { color: '#f8d66e', shape: 'square' },
    dungeon: { color: '#ff5a4a', shape: 'triangle' },
    raid: { color: '#ff9a2a', shape: 'diamond' },
    trial: { color: '#7ae0ff', shape: 'diamond' },
    tower: { color: '#c4a8f0', shape: 'tall' },
    boss: { color: '#ff3a8a', shape: 'cross' },
    shrine: { color: '#fff4b0', shape: 'circle' },
    site: { color: '#9ad6a0', shape: 'square' },
    hub: { color: '#d8b8ff', shape: 'ring' },
};

const KINGDOM_TINT = [ 'rgba(216,176,72,0.28)', 'rgba(150,160,190,0.30)', 'rgba(90,140,80,0.30)', 'rgba(80,150,220,0.28)',
    'rgba(230,100,50,0.28)', 'rgba(180,140,240,0.28)' ];

type MapView = 'REGIONS' | 'KINGDOMS' | 'ZONES' | 'BIOMES' | 'WORLDS';
const VIEWS: MapView[] = [ 'REGIONS', 'KINGDOMS', 'ZONES', 'BIOMES', 'WORLDS' ];

/** The base campaign and its nine expansions, for the WORLDS view. */
interface WorldPage {
    id: string;
    name: string;
    synopsis: string;
    biomes: string[];
}

export const WORLD_PAGES: WorldPage[] = [
    { id: 'base', name: 'LANTERNS OF AELMOOR', synopsis: 'The twelve lanterns and the Dusk King.', biomes: [] },
    ...EXPANSIONS.map((e) => ({ id: e.id, name: e.name.toUpperCase(), synopsis: e.synopsis, biomes: e.biomes })),
];

/** ALL, then each category. */
type Filter = 'ALL' | PoiCategory;
const FILTERS: Filter[] = [ 'ALL', ...POI_CATEGORIES ];

/**
 * The world map: the whole overworld, with region, kingdom, zone and biome views. It marks
 * every place the hero has found (towns, dungeons, raids, trials, towers, bosses, shrines,
 * other sites and the Gatehall), with a legend and each place's status.
 *
 * LEFT/RIGHT picks what to show, UP/DOWN steps through those places, Z changes the view,
 * X closes.
 */
export class WorldMapState extends BaseState {

    private readonly returnTo: BaseState;
    private mapCanvas?: HTMLCanvasElement;
    private scale = 2;
    private ox = 0;
    private oy = 0;
    private time = 0;
    private fortressElapsed = Date.now() % (AINCRAD_SKY_FORTRESS.routeDurationMs + AINCRAD_SKY_FORTRESS.dockingDurationMs);
    private selected = -1;
    private filter = 0;
    private readonly ctx: AtlasContext;
    private readonly pois: MapPoi[];
    private readonly power: number;
    private readonly heroPos: { row: number; col: number };
    private readonly regionCenters: { name: string; row: number; col: number; visited: boolean }[] = [];
    private view: MapView = 'REGIONS';
    private kingdomCanvas?: HTMLCanvasElement;
    private zoneCanvas?: HTMLCanvasElement;
    private biomeCanvas?: HTMLCanvasElement;
    /** Biome of each overworld tile, for the WORLDS view highlight. */
    private biomeGrid?: { w: number; h: number; biomes: (string | undefined)[] };
    private worldPage = 0;
    private readonly worldCanvases = new Map<string, HTMLCanvasElement>();

    constructor(game: DwGame, returnTo: BaseState) {
        super(game);
        this.returnTo = returnTo;
        playSfx(game, 'mapOpen');
        const story = game.story;
        this.ctx = { flags: story.flags, shrines: story.shrines, towerFloor: story.towerFloor, heroLevel: game.hero.level };
        this.power = game.workshop.power().total;
        const visited = (region: string) => hasFlag(story, `visit:${region}`);
        const map = game.getMap();
        if (map.name === 'overworld') {
            this.heroPos = { row: game.hero.mapRow, col: game.hero.mapCol };
        } else {
            const lm = landmarkForMap(map.name) ?? (story.homeward ? landmarkForMap(story.homeward.map) : undefined);
            this.heroPos = lm ? { row: lm.row, col: lm.col } : { row: 51, col: 50 };
        }
        // Build region centres first so the atlas POI and the animated fortress marker share
        // the exact same moving position.
        this.buildCanvas(visited);
        const fortress = getSkyFortressPosition(this.fortressElapsed, this.regionCenters.map((p, i) => ({
            row: p.row, col: p.col, name: p.name, zoneIndex: i,
        })));
        this.pois = atlasPois(fortress).filter((p) => poiDiscovered(p, this.ctx));
    }

    /** Places shown under the current filter, by level then name. */
    private shown(): MapPoi[] {
        const f = FILTERS[this.filter];
        return this.pois.filter((p) => f === 'ALL' || p.category === f)
            .sort((a, b) => (a.level ?? 0) - (b.level ?? 0) || a.name.localeCompare(b.name));
    }

    private buildCanvas(visited: (region: string) => boolean) {
        const game = this.game;
        const ow = game.maps['overworld.json'];
        if (!ow) {
            return;
        }
        const tiles: TiledLayer = ow.getLayer('tileLayer');
        const zones: TiledLayer | undefined = ow.getLayerIfExists('zoneLayer');
        const areas: TiledLayer | undefined = ow.getLayerIfExists('areaLayer');
        const w = ow.width;
        const h = ow.height;
        const availW = game.getWidth() - 16;
        const availH = game.getHeight() - 70 * game.scale / 2;
        this.scale = Math.max(1, Math.floor(Math.min(availW / w, availH / h)));
        this.ox = Math.floor((game.getWidth() - w * this.scale) / 2);
        this.oy = 26;
        const canvas = ImageUtils.createCanvas(w * this.scale, h * this.scale);
        const ctx = canvas.getContext('2d')!;
        const bc = ImageUtils.createCanvas(w * this.scale, h * this.scale);
        const bctx = bc.getContext('2d')!;
        const sums = new Map<number, { r: number; c: number; n: number }>();
        const grid: (string | undefined)[] = [];
        for (let r = 0; r < h; r++) {
            for (let c = 0; c < w; c++) {
                const t = tiles.getData(r, c) - 1;
                const z = zones ? zones.getData(r, c) : 0;
                const regionIdx = z > 0 ? z - 434 : -1;
                const area = areas?.getData(r, c) ?? 0;
                const biome = biomeForLocation(t, area > 0 ? area - 446 : -1);
                grid.push(biomeForTile(t));
                let color = TILE_COLOR.get(t) ?? (t >= 48 && t <= 71 ? WATER : BIOME_COLOR[biome ?? ''] ?? WATER);
                const region = REGIONS[regionIdx];
                const hidden = !!region && !visited(region.id);
                if (hidden) {
                    color = '#1a1c28';
                }
                ctx.fillStyle = color;
                ctx.fillRect(c * this.scale, r * this.scale, this.scale, this.scale);
                // biome view: flat biome colours, no terrain detail
                bctx.fillStyle = hidden ? '#1a1c28' : biome ? BIOME_COLOR[biome] : t >= 48 && t <= 71 ? WATER : color;
                bctx.fillRect(c * this.scale, r * this.scale, this.scale, this.scale);
                if (regionIdx >= 0) {
                    const sum = sums.get(regionIdx) ?? { r: 0, c: 0, n: 0 };
                    sum.r += r;
                    sum.c += c;
                    sum.n++;
                    sums.set(regionIdx, sum);
                }
            }
        }
        for (const [ idx, sum ] of sums) {
            const region = REGIONS[idx];
            if (region) {
                this.regionCenters.push({ name: region.name, row: sum.r / sum.n, col: sum.c / sum.n, visited: visited(region.id) });
            }
        }
        this.mapCanvas = canvas;
        this.biomeCanvas = bc;
        this.biomeGrid = { w, h, biomes: grid };
        // kingdom tint overlay and zone border overlay
        const kc = ImageUtils.createCanvas(w * this.scale, h * this.scale);
        const kctx = kc.getContext('2d')!;
        const zc = ImageUtils.createCanvas(w * this.scale, h * this.scale);
        const zctx = zc.getContext('2d')!;
        const zoneAt = (r: number, c: number) => {
            const v = areas ? areas.getData(r, c) : 0;
            return v > 0 ? Math.floor((v - 446) / 3) : -1;
        };
        zctx.fillStyle = 'rgba(255,255,255,0.55)';
        for (let r = 0; r < h; r++) {
            for (let c = 0; c < w; c++) {
                const z = zones ? zones.getData(r, c) : 0;
                const region = z > 0 ? REGIONS[z - 434] : undefined;
                const kingdom = region ? kingdomForRegion(region.id) : undefined;
                if (kingdom && visited(region!.id)) {
                    kctx.fillStyle = KINGDOM_TINT[KINGDOMS.indexOf(kingdom)];
                    kctx.fillRect(c * this.scale, r * this.scale, this.scale, this.scale);
                }
                const zi = zoneAt(r, c);
                if (zi >= 0 && (c + 1 < w && zoneAt(r, c + 1) !== zi || r + 1 < h && zoneAt(r + 1, c) !== zi)) {
                    zctx.fillRect(c * this.scale, r * this.scale, Math.max(1, this.scale / 2), Math.max(1, this.scale / 2));
                }
            }
        }
        this.kingdomCanvas = kc;
        this.zoneCanvas = zc;
    }

    override update(delta: number) {
        this.handleDefaultKeys();
        this.time += delta;
        this.fortressElapsed += delta;
        const im: InputManager = this.game.inputManager;
        if (this.game.actionKeyPressed()) {
            this.view = VIEWS[(VIEWS.indexOf(this.view) + 1) % VIEWS.length];
            return;
        }
        if (this.view === 'WORLDS') {
            if (im.right(true)) {
                this.worldPage = (this.worldPage + 1) % WORLD_PAGES.length;
            } else if (im.left(true)) {
                this.worldPage = (this.worldPage - 1 + WORLD_PAGES.length) % WORLD_PAGES.length;
            } else if (this.game.cancelKeyPressed() || im.enter(true)) {
                this.game.setState(this.returnTo);
            }
            return;
        }
        const count = this.shown().length;
        if (im.right(true)) {
            this.filter = (this.filter + 1) % FILTERS.length;
            this.selected = -1;
        } else if (im.left(true)) {
            this.filter = (this.filter - 1 + FILTERS.length) % FILTERS.length;
            this.selected = -1;
        } else if (im.down(true)) {
            this.selected = count ? (this.selected + 1) % count : -1;
        } else if (im.up(true)) {
            this.selected = count ? (this.selected - 1 + count) % count : -1;
        } else if (this.game.cancelKeyPressed() || im.enter(true)) {
            this.game.setState(this.returnTo);
        }
    }

    private drawMarker(ctx: CanvasRenderingContext2D, poi: MapPoi, x: number, y: number, size: number) {
        const m = MARKER[poi.category];
        const big = poi.kind === 'ARCH-BOSS' || poi.category === 'raid' ? size * 1.3 : size;
        const h = big / 2;
        ctx.fillStyle = m.color;
        ctx.strokeStyle = poiDone(poi, this.ctx) ? '#7dff7d' : '#000';
        ctx.lineWidth = Math.max(1, size / 4);
        ctx.beginPath();
        switch (m.shape) {
            case 'triangle':
                ctx.moveTo(x, y - h);
                ctx.lineTo(x + h, y + h);
                ctx.lineTo(x - h, y + h);
                break;
            case 'diamond':
                ctx.moveTo(x, y - h);
                ctx.lineTo(x + h, y);
                ctx.lineTo(x, y + h);
                ctx.lineTo(x - h, y);
                break;
            case 'tall':
                ctx.rect(x - h / 2, y - h * 1.2, h, h * 2.4);
                break;
            case 'circle':
            case 'ring':
                ctx.arc(x, y, h, 0, Math.PI * 2);
                break;
            case 'cross':
                ctx.moveTo(x - h, y - h);
                ctx.lineTo(x + h, y + h);
                ctx.moveTo(x + h, y - h);
                ctx.lineTo(x - h, y + h);
                ctx.lineWidth = Math.max(2, size / 2.5);
                ctx.strokeStyle = '#000';
                ctx.stroke();
                ctx.lineWidth = Math.max(1, size / 4);
                ctx.strokeStyle = poiDone(poi, this.ctx) ? '#7dff7d' : m.color;
                ctx.stroke();
                return;
            default:
                ctx.rect(x - h, y - h, big, big);
        }
        ctx.closePath();
        if (m.shape === 'ring') {
            ctx.lineWidth = Math.max(2, size / 3);
            ctx.strokeStyle = m.color;
            ctx.stroke();
            return;
        }
        ctx.fill();
        ctx.stroke();
    }

    private drawLegend(ctx: CanvasRenderingContext2D) {
        const s = this.scale;
        const margin = this.ox - 4;
        if (margin < 50) {
            return;
        }
        const x = this.ox + (this.mapCanvas?.width ?? 0) + 6;
        ctx.save();
        ctx.font = `bold ${Math.max(8, 4 * s)}px sans-serif`;
        ctx.textBaseline = 'middle';
        POI_CATEGORIES.forEach((c, i) => {
            const y = this.oy + 10 + i * Math.max(16, 7 * s);
            const active = FILTERS[this.filter] === 'ALL' || FILTERS[this.filter] === c;
            ctx.globalAlpha = active ? 1 : 0.35;
            this.drawMarker(ctx, { id: '', name: '', category: c, kind: '', row: 0, col: 0 }, x + 5, y, Math.max(6, 3 * s));
            ctx.fillStyle = '#e8e2d0';
            ctx.fillText(CATEGORY_LABEL[c].replace('OTHER SITES', 'OTHER'), x + 13, y);
        });
        ctx.restore();
    }

    override render(ctx: CanvasRenderingContext2D) {
        const game = this.game;
        ctx.fillStyle = '#080c12';
        ctx.fillRect(0, 0, game.getWidth(), game.getHeight());
        const title = this.view === 'WORLDS' ? 'WORLD MAP - WORLDS' : `WORLD MAP - ${this.view}`;
        game.drawString(title, (game.getWidth() - game.stringWidth(title)) / 2, 6);
        if (!this.mapCanvas) {
            game.drawString('No map.', 20, 60);
            return;
        }
        if (this.view === 'WORLDS') {
            this.renderWorlds(ctx);
            return;
        }
        ctx.drawImage(this.view === 'BIOMES' && this.biomeCanvas ? this.biomeCanvas : this.mapCanvas, this.ox, this.oy);
        const s = this.scale;
        if (this.view === 'KINGDOMS' && this.kingdomCanvas) {
            ctx.drawImage(this.kingdomCanvas, this.ox, this.oy);
        } else if (this.view === 'ZONES' && this.zoneCanvas) {
            ctx.drawImage(this.zoneCanvas, this.ox, this.oy);
        }
        this.drawLabels(ctx);
        // The roaming 100-floor sky fortress is a persistent world landmark, independent of map filters.
        const fortress = getSkyFortressPosition(this.fortressElapsed, this.regionCenters.map((p, i) => ({
            row: p.row, col: p.col, name: p.name, zoneIndex: i,
        })));
        if (fortress) {
            const fx = this.ox + fortress.col * s;
            const fy = this.oy + fortress.row * s;
            const pulse = 1 + Math.sin(this.time / 260) * 0.12;
            ctx.save();
            ctx.translate(fx, fy);
            ctx.scale(pulse, pulse);
            ctx.fillStyle = 'rgba(8,12,24,0.88)';
            ctx.strokeStyle = '#f5d77a';
            ctx.lineWidth = Math.max(2, s * 0.65);
            ctx.beginPath();
            ctx.ellipse(0, 0, Math.max(7, s * 4.5), Math.max(4, s * 2.2), 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#f5d77a';
            ctx.fillRect(-s * 2.4, -s * 1.2, s * 4.8, s * 1.4);
            ctx.fillRect(-s * 1.5, -s * 2.4, s * 3, s * 1.3);
            ctx.fillRect(-s * 0.55, -s * 3.3, s * 1.1, s);
            ctx.restore();
            ctx.save();
            ctx.font = `bold ${Math.max(8, 4 * s)}px sans-serif`;
            ctx.textAlign = 'center';
            ctx.lineWidth = 3;
            ctx.strokeStyle = '#090b12';
            ctx.fillStyle = '#ffe7a0';
            ctx.strokeText('AINCRAD SKY FORTRESS', fx, fy - s * 4.5);
            ctx.fillText('AINCRAD SKY FORTRESS', fx, fy - s * 4.5);
            ctx.restore();
        }
        const shown = this.shown();
        shown.forEach((poi, i) => {
            if (i !== this.selected) {
                this.drawMarker(ctx, poi, this.ox + poi.col * s, this.oy + poi.row * s, Math.max(5, s * 2));
            }
        });
        const sel = shown[this.selected];
        if (sel) {
            const x = this.ox + sel.col * s;
            const y = this.oy + sel.row * s;
            this.drawMarker(ctx, sel, x, y, Math.max(8, s * 4));
            if (Math.floor(this.time / 250) % 2 === 0) {
                ctx.strokeStyle = '#ffffff';
                ctx.lineWidth = 2;
                ctx.strokeRect(x - s * 4, y - s * 4, s * 8, s * 8);
            }
        }
        // the hero blinks
        if (Math.floor(this.time / 300) % 2 === 0) {
            const x = this.ox + this.heroPos.col * s;
            const y = this.oy + this.heroPos.row * s;
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 2;
            ctx.strokeRect(x - s * 2, y - s * 2, s * 4, s * 4);
        }
        this.drawLegend(ctx);
        this.drawPanel(shown, sel);
    }

    /** Progress through a campaign: acts finished, whether it has opened, and its levels. */
    private worldProgress(page: WorldPage): { done: number; total: number; open: boolean; minLevel: number; maxLevel: number } {
        const acts = campaign().acts.filter((a) => a.campaign === page.id);
        const done = this.game.quests.log.done;
        return {
            done: acts.filter((a) => actDone(a, done)).length,
            total: acts.length,
            open: acts.some((a) => this.game.quests.actOpen(a)),
            minLevel: acts[0]?.minLevel ?? 1,
            maxLevel: acts[acts.length - 1]?.maxLevel ?? 1,
        };
    }

    /** The map with the selected world's lands lit and the rest darkened. */
    private worldCanvas(page: WorldPage): HTMLCanvasElement | undefined {
        const cached = this.worldCanvases.get(page.id);
        if (cached || !this.biomeGrid || !this.mapCanvas) {
            return cached;
        }
        const { w, h, biomes } = this.biomeGrid;
        const s = this.scale;
        const canvas = ImageUtils.createCanvas(w * s, h * s);
        const ctx = canvas.getContext('2d')!;
        ctx.drawImage(this.mapCanvas, 0, 0);
        if (page.biomes.length) {
            ctx.fillStyle = 'rgba(6, 8, 14, 0.85)';
            for (let r = 0; r < h; r++) {
                for (let c = 0; c < w; c++) {
                    const b = biomes[r * w + c];
                    if (!b || !page.biomes.includes(b)) {
                        ctx.fillRect(c * s, r * s, s, s);
                    }
                }
            }
        }
        this.worldCanvases.set(page.id, canvas);
        return canvas;
    }

    private renderWorlds(ctx: CanvasRenderingContext2D) {
        const game = this.game;
        const page = WORLD_PAGES[this.worldPage];
        const canvas = this.worldCanvas(page);
        if (canvas) {
            ctx.drawImage(canvas, this.ox, this.oy);
        }
        const p = this.worldProgress(page);
        const lh = game.stringHeight() + 4;
        let y = this.oy + (this.mapCanvas?.height ?? 0) + 6;
        const put = (text: string, color?: string) => {
            let t = text;
            while (t.length > 1 && game.stringWidth(t) > game.getWidth() - 20) {
                t = t.substring(0, t.length - 1);
            }
            game.drawString(t, 10, y, color);
            y += lh;
        };
        put(`<${this.worldPage + 1}/${WORLD_PAGES.length}> ${page.name}`, 'blue');
        put(`LV ${p.minLevel}-${p.maxLevel} ACTS ${p.done}/${p.total} ${p.done === p.total && p.total ? 'COMPLETE' : p.open ? 'OPEN' : 'LOCKED'}`,
            p.done === p.total && p.total ? 'statIncrease' : p.open ? undefined : 'statDecrease');
        put(page.biomes.length ? page.biomes.map((b) => getBiome(b)?.name ?? b).join(', ') : 'ALL OF AELMOOR');
        put('LEFT/RIGHT WORLD Z VIEW X CLOSE');
    }

    private drawLabels(ctx: CanvasRenderingContext2D) {
        const s = this.scale;
        ctx.save();
        ctx.font = `bold ${Math.max(9, 5 * s)}px sans-serif`;
        ctx.textAlign = 'center';
        let labels: { name: string; row: number; col: number; visited: boolean }[];
        if (this.view === 'ZONES') {
            ctx.font = `bold ${Math.max(7, 3 * s)}px sans-serif`;
            labels = ZONES.filter((z) => z.row !== undefined).map((z) => ({ name: z.name, row: z.row!, col: z.col!,
                visited: this.game.story.flags.includes(`zone:${z.index}`) }));
        } else if (this.view === 'KINGDOMS') {
            labels = KINGDOMS.map((k) => {
                const centers = this.regionCenters.filter((rc) => k.regions.some((r) => getRegion(r)?.name === rc.name));
                return { name: k.name.replace(/^(KINGDOM|PRINCIPALITY) OF /, '').replace('FREE PORTS OF ', ''),
                    row: centers.reduce((a, c) => a + c.row, 0) / Math.max(1, centers.length),
                    col: centers.reduce((a, c) => a + c.col, 0) / Math.max(1, centers.length), visited: centers.some((c) => c.visited) };
            });
        } else if (this.view === 'BIOMES') {
            ctx.font = `bold ${Math.max(7, 3.5 * s)}px sans-serif`;
            const byBiome = new Map<string, { r: number; c: number; n: number; visited: boolean }>();
            for (const z of ZONES.filter((zz) => zz.row !== undefined)) {
                const b = byBiome.get(z.biome) ?? { r: 0, c: 0, n: 0, visited: false };
                b.r += z.row!;
                b.c += z.col!;
                b.n++;
                b.visited ||= this.game.story.flags.includes(`zone:${z.index}`);
                byBiome.set(z.biome, b);
            }
            labels = [ ...byBiome.entries() ].map(([ id, b ]) => ({ name: getBiome(id)?.name ?? id, row: b.r / b.n, col: b.c / b.n, visited: b.visited }));
        } else {
            labels = this.regionCenters;
        }
        for (const rc of labels) {
            const x = this.ox + rc.col * s;
            const y = this.oy + rc.row * s;
            ctx.lineWidth = 3;
            ctx.strokeStyle = 'rgba(0,0,0,0.8)';
            ctx.fillStyle = rc.visited ? '#f4e6c0' : '#6a6c80';
            const label = rc.visited ? rc.name : '???';
            ctx.strokeText(label, x, y);
            ctx.fillText(label, x, y);
        }
        ctx.restore();
    }

    private drawPanel(shown: MapPoi[], sel: MapPoi | undefined) {
        const game = this.game;
        const lh = game.stringHeight() + 4;
        let y = this.oy + (this.mapCanvas?.height ?? 0) + 6;
        const f = FILTERS[this.filter];
        if (f === 'ALL') {
            const totals = atlasTotals(atlasPois(), this.ctx);
            game.drawString(`<ALL PLACES> ${shown.length} FOUND`, 10, y);
            y += lh;
            if (!sel) {
                game.drawString(`DUNG ${totals.dungeon.found}/${totals.dungeon.total} RAID ${totals.raid.found}/${totals.raid.total} BOSS ${totals.boss.done}/${totals.boss.total}`.substring(0, 34), 10, y);
            }
        } else {
            const all = atlasPois().filter((p) => p.category === f);
            const done = shown.filter((p) => poiDone(p, this.ctx)).length;
            game.drawString(`<${CATEGORY_LABEL[f]}> ${shown.length}/${all.length} FOUND${done ? ` ${done} DONE` : ''}`.substring(0, 34), 10, y);
            y += lh;
        }
        if (sel) {
            game.drawString(sel.name.substring(0, 34), 10, y);
            y += lh;
            const region = sel.region ? getRegion(sel.region)?.name ?? '' : '';
            const status = poiStatus(sel, this.ctx);
            game.drawString(`${sel.kind}${sel.level ? ` LV${sel.level}` : ''}${status ? `  ${status}` : ''}`.substring(0, 34), 10, y);
            y += lh;
            const rating = sel.level ? powerRating(this.power, recommendedPower(sel.level)) : undefined;
            game.drawString((sel.zone ? sel.zone.name : region).substring(0, 22), 10, y);
            if (rating) {
                game.drawString(rating, game.getWidth() - 10 - game.stringWidth(rating), y, ratingColor(rating));
            }
        } else {
            y += f === 'ALL' ? lh : 0;
            game.drawString('LEFT/RIGHT SHOW  UP/DOWN PLACE', 10, y);
            y += lh;
            game.drawString(`Z VIEW  X CLOSE  PAGES ${game.story.pages.length}/12`, 10, y);
        }
    }
}
