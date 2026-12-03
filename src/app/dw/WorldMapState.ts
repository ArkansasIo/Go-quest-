import { ImageUtils, InputManager, TiledLayer } from 'gtp';
import { BaseState } from './BaseState';
import { DwGame } from './DwGame';
import { Landmark, REGIONS, biomeForTile, getLandmarks, getRegion, landmarkForMap } from './systems/world';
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
};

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

    constructor(game: DwGame, returnTo: BaseState) {
        super(game);
        this.returnTo = returnTo;
        const story = game.story;
        const visited = (region: string) => hasFlag(story, `visit:${region}`);
        this.known = getLandmarks().filter((l) => visited(l.region));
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
    }

    override update(delta: number) {
        this.handleDefaultKeys();
        this.time += delta;
        const im: InputManager = this.game.inputManager;
        if (im.down(true) || im.right(true)) {
            this.selected = this.known.length ? (this.selected + 1) % this.known.length : -1;
        } else if (im.up(true) || im.left(true)) {
            this.selected = this.known.length ? (this.selected - 1 + this.known.length) % this.known.length : -1;
        } else if (this.game.anyKeyDown()) {
            this.game.setState(this.returnTo);
        }
    }

    override render(ctx: CanvasRenderingContext2D) {
        const game = this.game;
        ctx.fillStyle = '#080c12';
        ctx.fillRect(0, 0, game.getWidth(), game.getHeight());
        const title = 'WORLD MAP OF AELMOOR';
        game.drawString(title, (game.getWidth() - game.stringWidth(title)) / 2, 6);
        if (!this.mapCanvas) {
            game.drawString('No map.', 20, 60);
            return;
        }
        ctx.drawImage(this.mapCanvas, this.ox, this.oy);
        const s = this.scale;
        ctx.save();
        ctx.font = `bold ${Math.max(9, 5 * s)}px sans-serif`;
        ctx.textAlign = 'center';
        for (const rc of this.regionCenters) {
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
            game.drawString(sel.name.substring(0, 30), 10, bottom);
            game.drawString(`${region?.name ?? ''}  LV ${region?.levels.join('-') ?? ''}`, 10, bottom + game.stringHeight() + 4);
        } else {
            game.drawString('ARROWS: LANDMARKS   Z/X: CLOSE', 10, bottom);
            game.drawString(`PAGES ${game.story.pages.length}/12   GOLD TOWN  RED DUNGEON`, 10, bottom + game.stringHeight() + 4);
        }
    }
}
