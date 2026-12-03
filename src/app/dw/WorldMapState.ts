import { ImageUtils, InputManager, TiledLayer } from 'gtp';
import { BaseState } from './BaseState';
import { DwGame } from './DwGame';
import { KINGDOMS, Landmark, REGIONS, SITES, ZONES, biomeForTile, getLandmarks, getRegion, kingdomForRegion, landmarkForMap } from './systems/world';
import { hasFlag } from './aelmoor/story';

/** Map colours per biome, and for water / special tiles. */
const BIOME_COLOR: Record<string, string> = {
    grassland: '#5f9640', forest: '#2c6a42', hills: '#86a45a', mountain: '#7c8498', desert: '#dcc48c', badlands: '#b4583a',
    swamp: '#4c6040', coast: '#e6d4a0', volcanic: '#5e5450', tundra: '#e6eef6', jungle: '#2e8a3a', blight: '#5e4e6a',
    crystal: '#9ad6ea', dusk: '#2c2848',
};
const TILE_COLOR = new Map<number, string>([
    [ 80, '#e66024' ], [ 76, '#c0cad8' ], [ 81, '#3a3230' ], [ 29, '#6a7286' ], [ 41, '#6a7286' ], [ 34, '#8a6440' ], [ 94, '#8c6ebe' ],
    [ 68, '#163a6e' ],
]);
const WATER = '#2a66ac';

const KIND_COLOR: Record<string, string> = {
    town: '#f8d66e', keep: '#f8d66e', dungeon: '#ff5a4a', shrine: '#fff4b0', tower: '#c4a8f0', gatehall: '#c4a8f0',
    village: '#f0c060', cave: '#ff8a4a', mine: '#ff8a4a', crypt: '#ff8a4a', catacomb: '#ff8a4a', fort: '#9ad6ea', ruin: '#9ad6ea',
    temple: '#9ad6ea', watchtower: '#c4a8f0', lighthouse: '#c4a8f0', farm: '#9ad6ea', camp: '#9ad6ea',
};

const KINGDOM_TINT = [ 'rgba(216,176,72,0.28)', 'rgba(150,160,190,0.30)', 'rgba(90,140,80,0.30)', 'rgba(80,150,220,0.28)',
    'rgba(230,100,50,0.28)', 'rgba(180,140,240,0.28)' ];

type MapView = 'REGIONS' | 'KINGDOMS' | 'ZONES';

/**
 * The world map: the whole overworld at a glance, region names, every landmark the hero
 * has seen, and where the hero is. Up/down cycles through landmarks; any other key closes.
 */
export class WorldMapState extends BaseState {

    private readonly returnTo: BaseState;
    private mapCanvas?: HTMLCanvasElement;
    private scale = 2;
    private ox = 0;
    private oy = 0;
    private time = 0;
    private selected = -1;
    private readonly known: Landmark[];
    private readonly heroPos: { row: number; col: number };
    private readonly regionCenters: { name: string; row: number; col: number; visited: boolean }[] = [];
    private view: MapView = 'REGIONS';
    private kingdomCanvas?: HTMLCanvasElement;
    private zoneCanvas?: HTMLCanvasElement;

    constructor(game: DwGame, returnTo: BaseState) {
        super(game);
        this.returnTo = returnTo;
        const story = game.story;
        const visited = (region: string) => hasFlag(story, `visit:${region}`);
        this.known = [ ...getLandmarks(), ...SITES.map((x): Landmark => ({ name: x.name, kind: x.kind as Landmark['kind'], region: x.region,
            row: x.row, col: x.col, map: x.map })) ].filter((l) => visited(l.region));
        const map = game.getMap();
        if (map.name === 'overworld') {
            this.heroPos = { row: game.hero.mapRow, col: game.hero.mapCol };
        } else {
            const lm = landmarkForMap(map.name) ?? (story.homeward ? landmarkForMap(story.homeward.map) : undefined);
            this.heroPos = lm ? { row: lm.row, col: lm.col } : { row: 51, col: 50 };
        }
        this.buildCanvas(visited);
    }

    private buildCanvas(visited: (region: string) => boolean) {
        const game = this.game;
        const ow = game.maps['overworld.json'];
        if (!ow) {
            return;
        }
        const tiles: TiledLayer = ow.getLayer('tileLayer');
        const zones: TiledLayer | undefined = ow.getLayerIfExists('zoneLayer');
        const w = ow.width;
        const h = ow.height;
        const availW = game.getWidth() - 16;
        const availH = game.getHeight() - 70 * game.scale / 2;
        this.scale = Math.max(1, Math.floor(Math.min(availW / w, availH / h)));
        this.ox = Math.floor((game.getWidth() - w * this.scale) / 2);
        this.oy = 26;
        const canvas = ImageUtils.createCanvas(w * this.scale, h * this.scale);
        const ctx = canvas.getContext('2d')!;
        const sums = new Map<number, { r: number; c: number; n: number }>();
        for (let r = 0; r < h; r++) {
            for (let c = 0; c < w; c++) {
                const t = tiles.getData(r, c) - 1;
                const z = zones ? zones.getData(r, c) : 0;
                const regionIdx = z > 0 ? z - 434 : -1;
                let color = TILE_COLOR.get(t) ?? (t >= 48 && t <= 71 ? WATER : BIOME_COLOR[biomeForTile(t) ?? ''] ?? WATER);
                const region = REGIONS[regionIdx];
                if (region && !visited(region.id)) {
                    color = '#1a1c28';
                }
                ctx.fillStyle = color;
                ctx.fillRect(c * this.scale, r * this.scale, this.scale, this.scale);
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
        // kingdom tint overlay and zone border overlay
        const kc = ImageUtils.createCanvas(w * this.scale, h * this.scale);
        const kctx = kc.getContext('2d')!;
        const zc = ImageUtils.createCanvas(w * this.scale, h * this.scale);
        const zctx = zc.getContext('2d')!;
        const areas: TiledLayer | undefined = ow.getLayerIfExists('areaLayer');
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
        const im: InputManager = this.game.inputManager;
        if (this.game.actionKeyPressed()) {
            this.view = this.view === 'REGIONS' ? 'KINGDOMS' : this.view === 'KINGDOMS' ? 'ZONES' : 'REGIONS';
            return;
        }
        if (im.down(true) || im.right(true)) {
            this.selected = this.known.length ? (this.selected + 1) % this.known.length : -1;
        } else if (im.up(true) || im.left(true)) {
            this.selected = this.known.length ? (this.selected - 1 + this.known.length) % this.known.length : -1;
        } else if (this.game.cancelKeyPressed() || im.enter(true)) {
            this.game.setState(this.returnTo);
        }
    }

    override render(ctx: CanvasRenderingContext2D) {
        const game = this.game;
        ctx.fillStyle = '#080c12';
        ctx.fillRect(0, 0, game.getWidth(), game.getHeight());
        const title = `WORLD MAP - ${this.view}`;
        game.drawString(title, (game.getWidth() - game.stringWidth(title)) / 2, 6);
        if (!this.mapCanvas) {
            game.drawString('No map.', 20, 60);
            return;
        }
        ctx.drawImage(this.mapCanvas, this.ox, this.oy);
        const s = this.scale;
        if (this.view === 'KINGDOMS' && this.kingdomCanvas) {
            ctx.drawImage(this.kingdomCanvas, this.ox, this.oy);
        } else if (this.view === 'ZONES' && this.zoneCanvas) {
            ctx.drawImage(this.zoneCanvas, this.ox, this.oy);
        }
        ctx.save();
        ctx.font = `bold ${Math.max(9, 5 * s)}px sans-serif`;
        ctx.textAlign = 'center';
        const labels = this.view === 'ZONES' ?
            ZONES.filter((z) => z.row !== undefined).map((z) => ({ name: z.name, row: z.row!, col: z.col!,
                visited: this.game.story.flags.includes(`zone:${z.index}`) })) :
            this.view === 'KINGDOMS' ? KINGDOMS.map((k) => {
                const centers = this.regionCenters.filter((rc) => k.regions.some((r) => getRegion(r)?.name === rc.name));
                return { name: k.name.replace(/^(KINGDOM|PRINCIPALITY) OF /, '').replace('FREE PORTS OF ', ''),
                    row: centers.reduce((a, c) => a + c.row, 0) / Math.max(1, centers.length),
                    col: centers.reduce((a, c) => a + c.col, 0) / Math.max(1, centers.length), visited: centers.some((c) => c.visited) };
            }) : this.regionCenters;
        if (this.view === 'ZONES') {
            ctx.font = `bold ${Math.max(7, 3 * s)}px sans-serif`;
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
        this.known.forEach((lm, i) => {
            const x = this.ox + lm.col * s;
            const y = this.oy + lm.row * s;
            const size = i === this.selected ? s * 3 : s * 2;
            ctx.fillStyle = '#000';
            ctx.fillRect(x - size / 2 - 1, y - size / 2 - 1, size + 2, size + 2);
            ctx.fillStyle = KIND_COLOR[lm.kind] ?? '#fff';
            ctx.fillRect(x - size / 2, y - size / 2, size, size);
        });
        // the hero blinks
        if (Math.floor(this.time / 300) % 2 === 0) {
            const x = this.ox + this.heroPos.col * s;
            const y = this.oy + this.heroPos.row * s;
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 2;
            ctx.strokeRect(x - s * 2, y - s * 2, s * 4, s * 4);
        }
        const bottom = this.oy + this.mapCanvas.height + 6;
        const sel = this.known[this.selected];
        if (sel) {
            const region = getRegion(sel.region);
            game.drawString(`${sel.name.substring(0, 22)} (${sel.kind.toUpperCase()})`.substring(0, 33), 10, bottom);
            game.drawString(`${region?.name ?? ''}  LV ${region?.levels.join('-') ?? ''}`, 10, bottom + game.stringHeight() + 4);
        } else {
            game.drawString('ARROWS: PLACES  Z: VIEW  X: CLOSE', 10, bottom);
            const zonesSeen = game.story.flags.filter((f) => f.startsWith('zone:')).length;
            game.drawString(`PAGES ${game.story.pages.length}/12  ZONES ${zonesSeen}/${ZONES.length}`, 10, bottom + game.stringHeight() + 4);
        }
    }
}
