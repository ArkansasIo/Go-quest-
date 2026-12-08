/**
 * SKYREACH and the 18 world towers in the game: the sky anchor and tower wardens on the
 * overworld, the floor gate menu, first-clear rewards, and drawing the floating fortress and
 * the tower spires over the overworld. See aelmoor/skyreach.ts and aelmoor/worldTowers.ts.
 */
import type { DwGame } from './DwGame';
import type { BattleOptions } from './BattleState';
import type { OverworldBossNpc } from './Workshop';
import { MenuInfo, MenuItem, MenuNodeFactory, MenuResult } from './ExtMenu';
import { playSfx } from './AudioDirector';
import { heroContentLevel , instanceClearGold } from './systems/instances';
import {
    SKY_ANCHOR, SKY_FLOORS, SKY_NAME, SKY_SPOTS, SKY_UNLOCK_LEVEL, highestSkyFloor, isTierLord, skyCleared, skyFlag, skyLevel, skyMapName, skyReward,
    skyTitle, tierForFloor,
} from './aelmoor/skyreach';
import { WorldTower, towerMapNameFor, worldTowerFlag, worldTowerHeroLevel, worldTowers } from './aelmoor/worldTowers';

const info = (title: string | undefined, ...lines: string[]): MenuInfo => ({ title, lines });
const item = (label: string, run: () => MenuResult, color?: string): MenuItem => ({ label, run, color });

export class Skyreach {

    private fortressArt?: { canvas: HTMLCanvasElement; scale: number };
    private readonly towerArt = new Map<string, HTMLCanvasElement>();

    constructor(private readonly game: DwGame) {}

    // ------------------------------------------------------------------------------ overworld NPCs

    overworldNpcs(): OverworldBossNpc[] {
        const anchor: OverworldBossNpc = {
            spec: { name: 'sky_anchor', type: 'priest', wanders: false },
            place: { kind: 'near', row: SKY_ANCHOR.row, col: SKY_ANCHOR.col },
            talk: (game: DwGame) => {
                const top = highestSkyFloor(game.story.flags);
                if (game.hero.level < SKY_UNLOCK_LEVEL) {
                    return [ { text: `Above us drifts ${SKY_NAME}, the floating fortress. The anchor-light will not lift thee yet. Return at level ${SKY_UNLOCK_LEVEL}.` } ];
                }
                return [
                    { text: `Look up, traveller: ${SKY_NAME}, fifty floors of stone adrift in the sky. Thou hast reached floor ${top}.` },
                    { text: 'Step into the anchor-light and rise!', action: () => {
                        game.queueAfterTalk(() => {
                            playSfx(game, 'portal');
                            game.loadMap(skyMapName(1), SKY_SPOTS.entry.row, SKY_SPOTS.entry.col);
                        });
                    } },
                ];
            },
            visible: () => true,
        };
        const wardens: OverworldBossNpc[] = worldTowers().map((t) => ({
            spec: { name: `wtower_${t.index}`, type: 'soldier_gray', wanders: false },
            place: { kind: 'near' as const, row: t.row + 1, col: t.col },
            talk: (game: DwGame) => {
                const done = game.story.flags.includes(worldTowerFlag(t));
                if (heroContentLevel(game.hero.level) + 20 < t.instance.level) {
                    return [ { text: `${t.instance.name} rises behind me: ${t.floors} floors, level ${t.instance.level}. Come back around level ${worldTowerHeroLevel(t)}.` } ];
                }
                return [
                    { text: `${t.instance.name}: ${t.floors} floors of monsters, and its master on the top floor.${done ? ' Thou hast conquered it before.' : ''}` },
                    { text: 'The door is open. Climb!', action: () => {
                        game.queueAfterTalk(() => {
                            game.loadMapAtEntry(towerMapNameFor(t.index, 1));
                        });
                    } },
                ];
            },
            visible: () => true,
        }));
        return [ anchor, ...wardens ];
    }

    // ------------------------------------------------------------------------------ gate menu

    gateMenu(): MenuNodeFactory {
        return () => {
            const top = highestSkyFloor(this.game.story.flags);
            const floors = Array.from({ length: top }, (u, i) => top - i);
            return {
                title: `${SKY_NAME} GATE`,
                items: [
                    item('RETURN TO THE GROUND', () => {
                        const map = this.game.maps['overworld.json'] as typeof this.game.maps[string] | undefined;
                        const coll = map?.getLayerIfExists('collisionLayer');
                        let spot = { row: SKY_ANCHOR.row + 1, col: SKY_ANCHOR.col };
                        for (let r = 1; r < 6 && coll; r++) {
                            const found = [ [ r, 0 ], [ 0, r ], [ 0, -r ], [ -r, 0 ] ].find(([ dr, dc ]) => coll.getData(SKY_ANCHOR.row + dr, SKY_ANCHOR.col + dc) === 0);
                            if (found) {
                                spot = { row: SKY_ANCHOR.row + found[0], col: SKY_ANCHOR.col + found[1] };
                                break;
                            }
                        }
                        playSfx(this.game, 'portal');
                        this.game.loadMap('overworld', spot.row, spot.col);
                        return 'close';
                    }),
                    ...floors.map((f) => item(`FLOOR ${String(f).padStart(2)} LV${skyLevel(f)} ${tierForFloor(f).name.split(' ')[0]}`, () => {
                        playSfx(this.game, 'portal');
                        this.game.loadMap(skyMapName(f), SKY_SPOTS.entry.row, SKY_SPOTS.entry.col);
                        return 'close';
                    }, isTierLord(f) ? 'blue' : undefined)),
                    item('ABOUT', () => info(SKY_NAME,
                        `${SKY_FLOORS} floors in five tiers of ten: verdant, sunscorched, frozen, crystal and starfall.`,
                        'Each floor: a sky-town, open fields and a labyrinth. Its guardian holds the stairs up.',
                        'Beat a guardian and the next floor opens for good. Every tenth guardian is a tier lord.',
                        `Thou hast reached floor ${top}.${skyCleared(this.game.story.flags) ? ' The fortress is conquered.' : ''}`)),
                ],
            };
        };
    }

    // ------------------------------------------------------------------------------ rewards

    onVictory(options: BattleOptions): string[] {
        const flags = this.game.story.flags;
        const flag = options.flag ?? '';
        const lines: string[] = [];
        const sky = /^sky:(\d+)$/.exec(flag);
        if (sky && !flags.includes(`skyreward:${sky[1]}`)) {
            const floor = parseInt(sky[1], 10);
            flags.push(`skyreward:${floor}`);
            const r = skyReward(floor);
            this.game.ext.addGold(this.game.party, r.gold);
            lines.push(floor === SKY_FLOORS ? `${SKY_NAME} is conquered! The sky is thine.` : `Floor ${floor} is cleared! The stairs to floor ${floor + 1} open.`,
                `Guardian's hoard: ${r.gold} gold.`);
            if (typeof this.game.trading?.addValor === 'function') {
                lines.push(this.game.trading.addValor(r.valor));
            }
            const title = skyTitle(floor);
            if (title && !this.game.ext.save.extraTitles.includes(title)) {
                this.game.ext.save.extraTitles.push(title);
                lines.push(`New title: ${title}.`);
            }
        }
        const tower = flag.startsWith('wtower:') ? worldTowers().find((t) => worldTowerFlag(t) === flag) : undefined;
        if (tower) {
            lines.push(...this.towerCleared(tower));
        }
        return lines;
    }

    private towerCleared(t: WorldTower): string[] {
        const rec = this.game.ext.save.instances[t.instance.id] ??= { clears: 0 };
        const first = rec.clears === 0;
        rec.clears++;
        rec.lastClear = new Date().toISOString();
        rec.best = Math.max(rec.best ?? 0, t.floors);
        const lines = [ `${t.instance.name} is conquered!` ];
        if (first) {
            const gold = instanceClearGold(t.instance);
            this.game.ext.addGold(this.game.party, gold);
            lines.push(`First clear chest: ${gold} gold.`);
        }
        if (typeof this.game.trading?.addValor === 'function') {
            lines.push(this.game.trading.addValor(first ? 20 : 6));
        }
        return lines;
    }

    // ------------------------------------------------------------------------------ overworld art

    /** The fortress, drawn once per scale as pixel art (112x96 logical pixels). */
    private fortress(scale: number): HTMLCanvasElement {
        if (this.fortressArt?.scale === scale) {
            return this.fortressArt.canvas;
        }
        const W = 112;
        const H = 96;
        const canvas = document.createElement('canvas');
        canvas.width = W * scale;
        canvas.height = H * scale;
        const ctx = canvas.getContext('2d')!;
        const px = (x: number, y: number, w: number, h: number, c: string) => {
            ctx.fillStyle = c;
            ctx.fillRect(Math.round(x * scale), Math.round(y * scale), Math.ceil(w * scale), Math.ceil(h * scale));
        };
        // the rock: an inverted cone with strata, ragged edges and crystals
        for (let y = 52; y < 94; y++) {
            const t = (y - 52) / 42;
            const half = Math.round(52 * (1 - t) ** 1.25 + (y % 3 === 0 ? 1 : 0));
            const band = Math.floor((y - 52) / 5) % 2 === 0 ? '#7a6a58' : '#66584a';
            px(56 - half, y, half * 2, 1, t > 0.7 ? '#4e4338' : band);
            px(56 - half, y, 2, 1, '#3b332b');
            px(56 + half - 2, y, 2, 1, '#3b332b');
        }
        for (const [ x, y ] of [ [ 34, 60 ], [ 70, 64 ], [ 50, 74 ], [ 62, 80 ], [ 44, 66 ] ]) {
            px(x, y, 2, 3, '#8fe3ff');
            px(x, y, 1, 1, '#e8fbff');
        }
        // grass lip and hanging roots
        px(4, 50, 104, 3, '#4f8f3a');
        px(4, 49, 104, 1, '#6fb24d');
        for (const x of [ 12, 26, 41, 67, 83, 97 ]) {
            px(x, 53, 1, 4 + x % 5, '#3d5a2a');
        }
        // waterfalls pouring off the rim
        for (const x of [ 18, 92 ]) {
            px(x, 52, 3, 30, '#9fd8ff');
            px(x + 1, 52, 1, 34, '#ffffff');
        }
        // the castle: outer wall, three tiers, side towers and the lantern spire
        const stone = '#d8d4c8';
        const shade = '#a9a395';
        px(20, 38, 72, 12, stone);
        for (let x = 20; x < 92; x += 6) {
            px(x, 35, 3, 3, stone);
        }
        px(20, 47, 72, 3, shade);
        px(52, 42, 8, 8, '#4a3a2a'); // the gate
        px(30, 26, 52, 12, stone);
        for (let x = 30; x < 82; x += 6) {
            px(x, 23, 3, 3, stone);
        }
        px(40, 14, 32, 12, stone);
        px(36, 12, 40, 2, '#3d5fa8');
        px(52, 4, 8, 10, stone);
        // roofs: blue cones on the side towers, gold on the spire
        for (const tx of [ 12, 88 ]) {
            px(tx, 30, 12, 20, stone);
            px(tx, 30, 12, 2, shade);
            for (let i = 0; i < 8; i++) {
                px(tx + i * 0.75, 29 - i, 12 - i * 1.5, 1, '#3d5fa8');
            }
        }
        for (let i = 0; i < 6; i++) {
            px(52 + i * 0.66, 3 - i * 0.5, 8 - i * 1.33, 1, '#e8b84a');
        }
        // lit windows
        for (const [ x, y ] of [ [ 26, 41 ], [ 34, 41 ], [ 44, 41 ], [ 66, 41 ], [ 76, 41 ], [ 84, 41 ], [ 36, 30 ], [ 46, 30 ], [ 64, 30 ], [ 74, 30 ],
            [ 46, 18 ], [ 55, 18 ], [ 64, 18 ], [ 55, 7 ], [ 16, 36 ], [ 92, 36 ] ]) {
            px(x, y, 2, 3, '#ffe27a');
        }
        this.fortressArt = { canvas, scale };
        return canvas;
    }

    /** A tower spire in its colours (24x56 logical pixels). */
    private spire(t: WorldTower, scale: number): HTMLCanvasElement {
        const key = `${t.index}:${scale}`;
        const cached = this.towerArt.get(key);
        if (cached) {
            return cached;
        }
        const canvas = document.createElement('canvas');
        canvas.width = 24 * scale;
        canvas.height = 56 * scale;
        const ctx = canvas.getContext('2d')!;
        const px = (x: number, y: number, w: number, h: number, c: string) => {
            ctx.fillStyle = c;
            ctx.fillRect(Math.round(x * scale), Math.round(y * scale), Math.ceil(w * scale), Math.ceil(h * scale));
        };
        px(6, 18, 12, 38, t.stone);
        px(6, 18, 2, 38, 'rgba(0,0,0,0.25)');
        for (let y = 22; y < 56; y += 4) {
            px(6, y, 12, 1, 'rgba(0,0,0,0.18)');
        }
        for (let x = 5; x < 19; x += 3) {
            px(x, 15, 2, 3, t.stone);
        }
        px(5, 17, 14, 1, 'rgba(0,0,0,0.3)');
        for (let i = 0; i < 12; i++) {
            px(5 + i * 0.6, 14 - i, 14 - i * 1.2, 1, t.roof);
        }
        px(11, 0, 1, 4, '#3a3a3a');
        px(12, 0, 4, 2, '#d04040');
        for (const y of [ 24, 33, 42 ]) {
            px(11, y, 2, 3, '#ffe27a');
        }
        px(10, 50, 4, 6, '#3a2a1a');
        this.towerArt.set(key, canvas);
        return canvas;
    }

    /** Shadows and spires drawn on the ground (before the hero and NPCs). */
    renderGround(ctx: CanvasRenderingContext2D) {
        const game = this.game;
        if (game.getMap().name !== 'overworld') {
            return;
        }
        const ts = game.getTileSize();
        const sc = game.scale;
        const ox = game.getMapXOffs();
        const oy = game.getMapYOffs();
        const W = game.getWidth();
        const H = game.getHeight();
        // the fortress's shadow
        const anchor = game.getMap().npcs.find((n) => n.name === 'sky_anchor');
        if (anchor) {
            const x = anchor.mapCol * ts - ox + ts / 2;
            const y = anchor.mapRow * ts - oy + ts / 2;
            if (x > -8 * ts && x < W + 8 * ts && y > -6 * ts && y < H + 6 * ts) {
                ctx.save();
                ctx.fillStyle = 'rgba(0, 0, 20, 0.22)';
                ctx.beginPath();
                ctx.ellipse(x, y, 4.5 * ts, 1.6 * ts, 0, 0, Math.PI * 2);
                ctx.fill();
                ctx.restore();
            }
        }
        // the spires stand just north of their wardens
        for (const t of worldTowers()) {
            const warden = game.getMap().npcs.find((n) => n.name === `wtower_${t.index}`);
            if (!warden) {
                continue;
            }
            const x = warden.mapCol * ts - ox + ts / 2 - 12 * sc;
            const y = warden.mapRow * ts - oy - 56 * sc;
            if (x > -2 * ts && x < W + ts && y > -4 * ts && y < H + ts) {
                ctx.drawImage(this.spire(t, sc), x, y);
            }
        }
    }

    /** The floating fortress, drawn high above its anchor (after everything else). */
    renderSky(ctx: CanvasRenderingContext2D, timeMs: number) {
        const game = this.game;
        if (game.getMap().name !== 'overworld') {
            return;
        }
        const anchor = game.getMap().npcs.find((n) => n.name === 'sky_anchor');
        if (!anchor) {
            return;
        }
        const ts = game.getTileSize();
        const sc = game.scale;
        const bob = Math.sin(timeMs / 900) * 2 * sc;
        const art = this.fortress(sc);
        const x = anchor.mapCol * ts - game.getMapXOffs() + ts / 2 - art.width / 2;
        // the rock's tip floats just above the anchor
        const y = anchor.mapRow * ts - game.getMapYOffs() - 0.5 * ts - art.height + bob;
        if (x > game.getWidth() || x + art.width < 0 || y > game.getHeight() || y + art.height < 0) {
            return;
        }
        ctx.save();
        // drifting clouds behind and in front of the rock
        ctx.fillStyle = 'rgba(255,255,255,0.55)';
        const drift = timeMs / 120 % (40 * sc);
        for (const [ cx, cy, r ] of [ [ 10, 78, 9 ], [ 24, 84, 11 ], [ 90, 80, 10 ], [ 104, 74, 8 ], [ 58, 92, 12 ] ]) {
            ctx.beginPath();
            ctx.ellipse(x + cx * sc + drift - 20 * sc, y + cy * sc, r * 1.6 * sc, r * 0.7 * sc, 0, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.drawImage(art, x, y);
        // the lantern at the top of the spire, glowing
        const glow = 0.55 + Math.sin(timeMs / 400) * 0.25;
        ctx.fillStyle = `rgba(255, 220, 120, ${glow})`;
        ctx.beginPath();
        ctx.arc(x + 56 * sc, y + 1 * sc, 3.5 * sc, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }

    /** Is floor guardian beaten (for tests and menus). */
    floorCleared(floor: number): boolean {
        return this.game.story.flags.includes(skyFlag(floor));
    }
}
