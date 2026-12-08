/**
 * The painted 16:9 illustrations of the prologue and cutscenes (public/res/aelmoor/scenes/*.jpg,
 * from tools/art/apply_dark_assets.py). They load on first use, outside the engine's pixel
 * scaling, and are drawn smoothed with a slow camera drift.
 */

export type SceneArt = 'world' | 'citadel' | 'lantern' | 'wardens' | 'dusk_king' | 'tyrants' | 'tower' | 'army';

/** The illustration for each kind of cutscene shot (CutsceneShot.scene). */
export const SCENE_FOR_SHOT: Record<string, SceneArt> = {
    hills: 'world', castle: 'citadel', tower: 'tower', fire: 'lantern', sea: 'army', stars: 'citadel',
};

const cache = new Map<string, HTMLImageElement>();

/** The picture, once loaded (starts loading on the first call). */
export const sceneImage = (name: string, base = 'res/aelmoor/scenes/'): HTMLImageElement | undefined => {
    if (typeof document === 'undefined') {
        return undefined;
    }
    let img = cache.get(name);
    if (!img) {
        img = document.createElement('img');
        img.src = `${base}${name}.jpg`;
        cache.set(name, img);
    }
    return img.complete && img.naturalWidth > 0 ? img : undefined;
};

/** Starts loading pictures ahead of need. */
export const preloadScenes = (names: string[]) => {
    names.forEach((n) => sceneImage(n));
};

/**
 * Draws a picture covering the box, drifting and slowly zooming in over `t` (0 to 1), darkened at
 * the edges. `drift` picks the direction so consecutive shots move differently.
 */
export const drawScene = (ctx: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, w: number, h: number,
    t: number, drift = 0) => {
    const zoom = 1.04 + 0.08 * t;
    const s = Math.max(w / img.naturalWidth, h / img.naturalHeight) * zoom;
    const dw = img.naturalWidth * s;
    const dh = img.naturalHeight * s;
    const dirs = [ [ -1, -0.4 ], [ 1, -0.3 ], [ -0.6, 0.5 ], [ 0.7, 0.4 ] ];
    const [ ax, ay ] = dirs[(drift % dirs.length + dirs.length) % dirs.length];
    const ox = (dw - w) / 2 * (1 + ax * (t - 0.5));
    const oy = (dh - h) / 2 * (1 + ay * (t - 0.5));
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, x - ox, y - oy, dw, dh);
    const v = ctx.createRadialGradient(x + w / 2, y + h / 2, h * 0.3, x + w / 2, y + h / 2, h * 0.95);
    v.addColorStop(0, 'rgba(4, 3, 8, 0)');
    v.addColorStop(1, 'rgba(4, 3, 8, 0.7)');
    ctx.fillStyle = v;
    ctx.fillRect(x, y, w, h);
    ctx.restore();
};
