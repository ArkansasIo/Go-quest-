import { Image, ImageUtils } from 'gtp';
import type { DwGame } from './DwGame';

/**
 * The painted foes (public/res/foes_hd.webp + foes_hd.json, from tools/art/apply_dark_assets.py).
 *
 * The engine scales every image it loads by the game's pixel scale, which suits pixel art but
 * would blow a painted sheet up to tens of megabytes. These load at their real size instead, then
 * replace the pixel-art foes of the same names. Each hit flash is made here, not downloaded.
 */

/** Painted foe pictures, drawn smoothed rather than as hard pixels. */
const HD = new WeakSet<Image>();

export const isHdFoe = (img: Image): boolean => HD.has(img);

interface EnemyRef {
    image: string;
    damagedImage: string;
}

let loaded: Record<string, Image> | undefined;

const loadImage = (src: string): Promise<HTMLImageElement> => new Promise((resolve, reject) => {
    const img = document.createElement('img');
    img.onload = () => {
        resolve(img);
    };
    img.onerror = () => {
        reject(new Error(`Could not load ${src}`));
    };
    img.src = src;
});

/** A copy of a picture blazing white, for the moment it is hit. */
const flashOf = (canvas: HTMLCanvasElement, x: number, y: number, w: number, h: number): Image => {
    const out = ImageUtils.createCanvas(w, h);
    const ctx = out.getContext('2d');
    if (ctx) {
        ctx.drawImage(canvas, x, y, w, h, 0, 0, w, h);
        ctx.globalCompositeOperation = 'source-atop';
        ctx.fillStyle = 'rgba(255, 250, 235, 0.68)';
        ctx.fillRect(0, 0, w, h);
    }
    const img = new Image(out);
    HD.add(img);
    return img;
};

/** Loads the painted sheet. Resolves even when it fails, so the pixel foes simply stay. */
export const loadHdFoes = async(base = 'res/'): Promise<void> => {
    if (typeof document === 'undefined') {
        return;
    }
    try {
        const [ atlas, sheet ] = await Promise.all([
            fetch(`${base}foes_hd.json`).then((r) => r.json() as Promise<Record<string, [ number, number, number, number ]>>),
            loadImage(`${base}foes_hd.webp`),
        ]);
        const canvas = ImageUtils.createCanvas(sheet.naturalWidth, sheet.naturalHeight);
        canvas.getContext('2d')?.drawImage(sheet, 0, 0);
        const out: Record<string, Image> = {};
        for (const [ id, [ x, y, w, h ] ] of Object.entries(atlas)) {
            const img = new Image(canvas, x, y, w, h);
            HD.add(img);
            out[id] = img;
            out[`${id}__flash`] = flashOf(canvas, x, y, w, h);
        }
        loaded = out;
    } catch (e) {
        console.warn('Painted foes unavailable; using the pixel-art ones.', e);
    }
};

/** Puts the painted foes in place of the pixel-art ones (call once the enemy data has loaded). */
export const applyHdFoes = (game: DwGame): number => {
    if (!loaded) {
        return 0;
    }
    let enemies: Record<string, EnemyRef>;
    try {
        enemies = game.assets.get('enemies');
    } catch {
        return 0;
    }
    let n = 0;
    for (const e of Object.values(enemies)) {
        const img = loaded[e.image];
        const hit = loaded[`${e.image}__flash`];
        if (img && hit) {
            game.assets.set(e.image, img);
            game.assets.set(e.damagedImage, hit);
            n++;
        }
    }
    return n;
};
