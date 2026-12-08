/**
 * The look of the start screens (title, account, realm, start menu, options and hero creation),
 * taken from the Lanterns of Aelmoor key art: smoky plum-black windows with a thin gilded frame,
 * diamond corner studs, lantern-gold highlights and embers drifting up through the fog.
 *
 * Everything here is plain canvas drawing so it works with any state; layout helpers are pure.
 */
import type { Image } from 'gtp';
import type { DwGame } from '../DwGame';

export interface AelBox {
    x: number;
    y: number;
    w: number;
    h: number;
}

/** The key art's palette. */
export const AEL = {
    ink: '#07050a',
    body: 'rgba(22, 15, 24, 0.9)',
    bodyTop: 'rgba(43, 31, 42, 0.92)',
    bodyBottom: 'rgba(14, 10, 16, 0.92)',
    goldDeep: '#5c3d18',
    gold: '#c79a48',
    goldLight: '#f3d491',
    lantern: '#ffcf6b',
    ember: '#ffb347',
    crimson: '#a3222b',
    leaf: '#c2303a',
    fog: 'rgba(160, 150, 190, 0.18)',
    select: 'rgba(255, 196, 92, 0.16)',
    selectEdge: 'rgba(255, 214, 128, 0.75)',
    text: '#f6e6c0',
    textDim: 'rgba(240, 222, 182, 0.72)',
} as const;

/** The serif used for headings and the title buttons, close to the logo's lettering. */
export const AEL_SERIF = '"Cinzel", "Trajan Pro", "Palatino Linotype", "Book Antiqua", Palatino, Georgia, serif';

/** Font-colour variants added to every bitmap font (see LoadingState.addFontVariants). */
export const AEL_TEXT = { gold: 'aelGold', dim: 'aelDim' } as const;

const snap = (v: number) => Math.round(v);

/** Draws a framed picture stretched to a box, keeping its corners square (corner = the corners' size in the box). */
export const drawNineSlice = (ctx: CanvasRenderingContext2D, img: Image, x: number, y: number, w: number, h: number, corner: number,
    sourceCorner = 0.24) => {
    const sw = img.width;
    const sh = img.height;
    const c = Math.round(sw * sourceCorner);
    const d = Math.min(corner, w / 2, h / 2);
    const xs = [ 0, c, sw - c, sw ];
    const ys = [ 0, c, sh - c, sh ];
    const dx = [ x, x + d, x + w - d, x + w ];
    const dy = [ y, y + d, y + h - d, y + h ];
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    for (let j = 0; j < 3; j++) {
        for (let i = 0; i < 3; i++) {
            img.drawScaled2(ctx, xs[i], ys[j], xs[i + 1] - xs[i], ys[j + 1] - ys[j], dx[i], dy[j], dx[i + 1] - dx[i], dy[j + 1] - dy[j]);
        }
    }
    ctx.restore();
};

/** The painted window frame and crest (public/res/aelmoor/ui/, from tools/art/apply_dark_assets.py), once loaded. */
let paintedFrame: (() => { frame?: Image; crest?: Image }) | undefined;

export const AEL_FRAME_ASSET = 'aelWindowFrame';
export const AEL_CREST_ASSET = 'aelWindowCrest';

/** Lets every window use the painted frame from this game's assets. */
export const usePaintedFrame = (game: DwGame) => {
    const get = (id: string): Image | undefined => {
        try {
            return game.assets.get(id);
        } catch {
            return undefined;
        }
    };
    paintedFrame = () => ({ frame: get(AEL_FRAME_ASSET), crest: get(AEL_CREST_ASSET) });
};

/** A small gold diamond (corner studs, ornaments). */
const diamond = (ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, fill: string, edge?: string) => {
    ctx.beginPath();
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx + r, cy);
    ctx.lineTo(cx, cy + r);
    ctx.lineTo(cx - r, cy);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (edge) {
        ctx.strokeStyle = edge;
        ctx.lineWidth = 1;
        ctx.stroke();
    }
};

/**
 * A window: soft drop shadow, translucent smoky body, a dark outline, a gilded frame with a fine
 * inner rule and a diamond stud on each corner.
 */
export const drawAelPanel = (ctx: CanvasRenderingContext2D, b: AelBox, px: number, opts: { studs?: boolean; glow?: boolean; crest?: boolean } = {}) => {
    const x = snap(b.x), y = snap(b.y), w = snap(b.w), h = snap(b.h);
    const painted = paintedFrame?.();
    if (painted?.frame?.width) {
        // the ornate painted frame: shadow, then the frame stretched by its edges
        ctx.save();
        ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
        ctx.fillRect(x + 2 * px, y + 3 * px, w, h);
        if (opts.glow) {
            ctx.shadowColor = 'rgba(255, 190, 90, 0.5)';
            ctx.shadowBlur = 10 * px;
        }
        drawNineSlice(ctx, painted.frame, x, y, w, h, Math.min(15 * px, h / 2.4), 48 / 136);
        ctx.restore();
        const crest = painted.crest;
        if (opts.crest && crest?.width && w > 120 * px) {
            const ch = 13 * px;
            const cw = crest.width * ch / crest.height;
            ctx.save();
            ctx.imageSmoothingEnabled = true;
            crest.drawScaled(ctx, x + (w - cw) / 2, y - ch * 0.45, cw, ch);
            ctx.restore();
        }
        return;
    }
    ctx.save();
    // shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.fillRect(x + 2 * px, y + 3 * px, w, h);
    // body
    const grad = ctx.createLinearGradient(0, y, 0, y + h);
    grad.addColorStop(0, AEL.bodyTop);
    grad.addColorStop(0.35, AEL.body);
    grad.addColorStop(1, AEL.bodyBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, w, h);
    // a lantern-warm sheen along the top
    const sheen = ctx.createLinearGradient(0, y, 0, y + 18 * px);
    sheen.addColorStop(0, 'rgba(255, 196, 110, 0.10)');
    sheen.addColorStop(1, 'rgba(255, 196, 110, 0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(x, y, w, Math.min(h, 18 * px));
    // outline and frame
    ctx.lineWidth = px;
    ctx.strokeStyle = AEL.ink;
    ctx.strokeRect(x + px / 2, y + px / 2, w - px, h - px);
    if (opts.glow) {
        ctx.shadowColor = 'rgba(255, 190, 90, 0.55)';
        ctx.shadowBlur = 8 * px;
    }
    ctx.strokeStyle = AEL.gold;
    ctx.strokeRect(x + 1.5 * px, y + 1.5 * px, w - 3 * px, h - 3 * px);
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(243, 212, 145, 0.35)';
    ctx.lineWidth = Math.max(1, px / 3);
    ctx.strokeRect(x + 3.5 * px, y + 3.5 * px, w - 7 * px, h - 7 * px);
    if (opts.studs !== false) {
        const r = 2.5 * px;
        for (const [ cx, cy ] of [ [ x + 1.5 * px, y + 1.5 * px ], [ x + w - 1.5 * px, y + 1.5 * px ],
            [ x + 1.5 * px, y + h - 1.5 * px ], [ x + w - 1.5 * px, y + h - 1.5 * px ] ]) {
            diamond(ctx, cx, cy, r, AEL.goldLight, AEL.goldDeep);
        }
    }
    ctx.restore();
};

/** The highlight band behind the chosen row of a list. */
export const drawAelSelection = (ctx: CanvasRenderingContext2D, b: AelBox, px: number) => {
    const x = snap(b.x), y = snap(b.y), w = snap(b.w), h = snap(b.h);
    ctx.save();
    const grad = ctx.createLinearGradient(x, 0, x + w, 0);
    grad.addColorStop(0, 'rgba(255, 196, 92, 0.30)');
    grad.addColorStop(0.6, 'rgba(255, 196, 92, 0.12)');
    grad.addColorStop(1, 'rgba(255, 196, 92, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = AEL.selectEdge;
    ctx.fillRect(x, y, px, h);
    ctx.fillStyle = 'rgba(255, 214, 128, 0.35)';
    ctx.fillRect(x, y, Math.round(w * 0.7), Math.max(1, px / 3));
    ctx.fillRect(x, y + h - Math.max(1, px / 3), Math.round(w * 0.7), Math.max(1, px / 3));
    ctx.restore();
};

/** A centred, gilded heading with a thin rule and a stud beneath it. */
export const drawAelHeading = (ctx: CanvasRenderingContext2D, text: string, cx: number, y: number, size: number,
    sub?: string) => {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.font = `600 ${size}px ${AEL_SERIF}`;
    ctx.letterSpacing = `${Math.round(size * 0.06)}px`;
    ctx.lineWidth = Math.max(3, size / 7);
    ctx.strokeStyle = 'rgba(8, 5, 10, 0.85)';
    ctx.strokeText(text, cx, y);
    const grad = ctx.createLinearGradient(0, y - size / 2, 0, y + size / 2);
    grad.addColorStop(0, '#fff0c4');
    grad.addColorStop(0.55, AEL.goldLight);
    grad.addColorStop(1, '#b8813a');
    ctx.fillStyle = grad;
    ctx.shadowColor = 'rgba(255, 176, 70, 0.55)';
    ctx.shadowBlur = size / 2;
    ctx.fillText(text, cx, y);
    ctx.shadowBlur = 0;
    const tw = ctx.measureText(text).width;
    const ry = y + size * 0.72;
    const rule = ctx.createLinearGradient(cx - tw / 2, 0, cx + tw / 2, 0);
    rule.addColorStop(0, 'rgba(199, 154, 72, 0)');
    rule.addColorStop(0.5, 'rgba(243, 212, 145, 0.9)');
    rule.addColorStop(1, 'rgba(199, 154, 72, 0)');
    ctx.fillStyle = rule;
    ctx.fillRect(cx - tw / 2, ry, tw, 2);
    diamond(ctx, cx, ry + 1, 4, AEL.goldLight, AEL.goldDeep);
    if (sub) {
        ctx.font = `italic ${Math.round(size * 0.48)}px ${AEL_SERIF}`;
        ctx.letterSpacing = '1px';
        ctx.lineWidth = 3;
        ctx.strokeText(sub, cx, ry + size * 0.62);
        ctx.fillStyle = AEL.textDim;
        ctx.fillText(sub, cx, ry + size * 0.62);
    }
    ctx.restore();
};

/** Small serif text with a dark halo, for hints and footers over the painting. */
export const drawAelCaption = (ctx: CanvasRenderingContext2D, text: string, x: number, y: number, size: number,
    align: CanvasTextAlign = 'center', color: string = AEL.textDim) => {
    ctx.save();
    ctx.font = `${size}px ${AEL_SERIF}`;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(6, 4, 8, 0.85)';
    ctx.strokeText(text, x, y);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
    ctx.restore();
};

// ------------------------------------------------------------------------------ title buttons

/** The outline of a title button: a long plate with pointed end caps, like the key art's. */
const platePath = (ctx: CanvasRenderingContext2D, b: AelBox, inset: number) => {
    const cap = b.h * 0.42;
    const x = b.x + inset, y = b.y + inset, w = b.w - 2 * inset, h = b.h - 2 * inset;
    ctx.beginPath();
    ctx.moveTo(x, y + h / 2);
    ctx.lineTo(x + cap, y);
    ctx.lineTo(x + w - cap, y);
    ctx.lineTo(x + w, y + h / 2);
    ctx.lineTo(x + w - cap, y + h);
    ctx.lineTo(x + cap, y + h);
    ctx.closePath();
};

/**
 * One title-screen button. `glow` (0-1) is how lit it is: the chosen button warms and brightens,
 * and the lantern pulse makes it breathe.
 */
export const drawAelPlate = (ctx: CanvasRenderingContext2D, b: AelBox, label: string, selected: boolean, glow: number,
    disabled = false) => {
    ctx.save();
    // body
    platePath(ctx, b, 0);
    const grad = ctx.createLinearGradient(0, b.y, 0, b.y + b.h);
    if (selected) {
        grad.addColorStop(0, '#4a3326');
        grad.addColorStop(0.5, '#2c1d18');
        grad.addColorStop(1, '#1a110f');
    } else {
        grad.addColorStop(0, '#2c2329');
        grad.addColorStop(0.5, '#1b151b');
        grad.addColorStop(1, '#110c11');
    }
    ctx.fillStyle = grad;
    ctx.shadowColor = 'rgba(0, 0, 0, 0.6)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 3;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    // frame
    if (selected) {
        ctx.shadowColor = `rgba(255, 180, 70, ${0.55 + 0.35 * glow})`;
        ctx.shadowBlur = 12 + 8 * glow;
    }
    platePath(ctx, b, 1.5);
    ctx.lineWidth = selected ? 2.5 : 2;
    ctx.strokeStyle = selected ? AEL.goldLight : '#9c763c';
    ctx.stroke();
    ctx.shadowBlur = 0;
    platePath(ctx, b, 5);
    ctx.lineWidth = 1;
    ctx.strokeStyle = selected ? 'rgba(255, 220, 150, 0.55)' : 'rgba(199, 154, 72, 0.35)';
    ctx.stroke();
    // end studs and the little stud under the label
    const cy = b.y + b.h / 2;
    const stud = selected ? AEL.goldLight : AEL.gold;
    diamond(ctx, b.x + 13, cy, 4, stud, AEL.goldDeep);
    diamond(ctx, b.x + b.w - 13, cy, 4, stud, AEL.goldDeep);
    diamond(ctx, b.x + b.w / 2, b.y + b.h - 1.5, 3, stud, AEL.goldDeep);
    if (selected) {
        diamond(ctx, b.x + b.w / 2, b.y + 1.5, 3, stud, AEL.goldDeep);
    }
    // label
    ctx.font = `${Math.round(b.h * 0.58)}px ${AEL_SERIF}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.letterSpacing = '0.5px';
    ctx.fillStyle = disabled ? 'rgba(220, 205, 175, 0.42)' : selected ? '#fff4d6' : '#efe0bf';
    if (selected) {
        ctx.shadowColor = 'rgba(255, 190, 90, 0.8)';
        ctx.shadowBlur = 8;
    }
    ctx.fillText(label, b.x + b.w / 2, cy + 1);
    ctx.restore();
};

/** The gilded spear-and-star cursor pointing at the chosen title button. */
export const drawAelCursor = (ctx: CanvasRenderingContext2D, tipX: number, cy: number, glow: number) => {
    ctx.save();
    ctx.shadowColor = `rgba(255, 190, 80, ${0.7 + 0.3 * glow})`;
    ctx.shadowBlur = 10 + 6 * glow;
    const shaft = ctx.createLinearGradient(tipX - 58, 0, tipX, 0);
    shaft.addColorStop(0, 'rgba(255, 210, 120, 0)');
    shaft.addColorStop(1, AEL.goldLight);
    ctx.fillStyle = shaft;
    ctx.fillRect(tipX - 58, cy - 1, 50, 2);
    // head
    ctx.beginPath();
    ctx.moveTo(tipX, cy);
    ctx.lineTo(tipX - 12, cy - 6);
    ctx.lineTo(tipX - 9, cy);
    ctx.lineTo(tipX - 12, cy + 6);
    ctx.closePath();
    ctx.fillStyle = '#fff1c8';
    ctx.fill();
    // star where the shaft meets the fletching
    const sx = tipX - 30;
    const r = 7 + 2 * glow;
    ctx.beginPath();
    ctx.moveTo(sx, cy - r);
    ctx.lineTo(sx + 2, cy - 2);
    ctx.lineTo(sx + r, cy);
    ctx.lineTo(sx + 2, cy + 2);
    ctx.lineTo(sx, cy + r);
    ctx.lineTo(sx - 2, cy + 2);
    ctx.lineTo(sx - r, cy);
    ctx.lineTo(sx - 2, cy - 2);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
};

/** Where the title buttons sit: stacked and centred on (cx, top), `pitch` apart. Pure, for tests. */
export const titlePlateBoxes = (count: number, cx: number, top: number, w: number, h: number, pitch: number): AelBox[] =>
    Array.from({ length: count }, (unused, i) => ({ x: cx - w / 2, y: top + i * pitch, w, h }));

/** Which box holds a point, or -1. */
export const boxAt = (boxes: AelBox[], x: number, y: number): number =>
    boxes.findIndex((b) => x >= b.x && y >= b.y && x < b.x + b.w && y < b.y + b.h);

// ------------------------------------------------------------------------------ atmosphere

/** A repeatable 0-1 hash, so particles need no stored state. */
const hash = (n: number): number => {
    const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return s - Math.floor(s);
};

/** Milliseconds since the page loaded; the start screens animate from it. */
export const aelNow = (): number => typeof performance !== 'undefined' ? performance.now() : Date.now();

/**
 * Embers rising through the fog and crimson leaves drifting down, drawn as whole "pixels" so they
 * sit with the painting. `t` is in milliseconds.
 */
export const drawAelAtmosphere = (ctx: CanvasRenderingContext2D, w: number, h: number, t: number, px: number,
    amount = 1) => {
    ctx.save();
    const s = t / 1000;
    const embers = Math.round(34 * amount);
    for (let i = 0; i < embers; i++) {
        const speed = 14 + hash(i) * 26;
        const life = h + 60;
        const y = h + 20 - (s * speed + hash(i + 7) * life) % life;
        const x = hash(i + 3) * w + Math.sin(s * (0.4 + hash(i + 5)) + i) * 18;
        const twinkle = 0.45 + 0.55 * Math.abs(Math.sin(s * (1.5 + hash(i + 11) * 2) + i));
        const size = hash(i + 13) > 0.75 ? 2 * px / 3 * 2 : px * 2 / 3;
        ctx.globalAlpha = twinkle * Math.min(1, (h - y) / 120 + 0.2);
        ctx.fillStyle = hash(i + 17) > 0.3 ? AEL.ember : '#fff0b0';
        ctx.fillRect(Math.round(x), Math.round(y), Math.ceil(size), Math.ceil(size));
    }
    const leaves = Math.round(9 * amount);
    for (let i = 0; i < leaves; i++) {
        const k = i + 100;
        const life = h + 80;
        const fall = 20 + hash(k) * 22;
        const y = (s * fall + hash(k + 1) * life) % life - 40;
        const x = (hash(k + 2) * (w + 200) + s * (16 + hash(k + 3) * 18)) % (w + 200) - 100 + Math.sin(s * 1.3 + k) * 22;
        const flip = Math.sin(s * (2 + hash(k + 4) * 2) + k);
        ctx.globalAlpha = 0.85;
        ctx.fillStyle = hash(k + 5) > 0.5 ? AEL.leaf : AEL.crimson;
        const lw = Math.max(1, Math.round(Math.abs(flip) * 2 * px));
        ctx.fillRect(Math.round(x), Math.round(y), lw, Math.round(px * 1.3));
    }
    ctx.restore();
};

/** A pulsing warm glow, for the knight's lantern and lit windows. */
export const drawAelLanternGlow = (ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, t: number) => {
    const s = t / 1000;
    const flicker = 0.75 + 0.15 * Math.sin(s * 7.3) + 0.1 * Math.sin(s * 13.1 + 1.7);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const r = radius * (0.92 + 0.08 * flicker);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(255, 200, 110, ${0.32 * flicker})`);
    g.addColorStop(0.35, `rgba(255, 160, 60, ${0.14 * flicker})`);
    g.addColorStop(1, 'rgba(255, 140, 40, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
    ctx.restore();
    return flicker;
};

/**
 * The backdrop of every start screen after the title: the key art with its logo frosted over,
 * a vignette, the lantern's glow and drifting embers.
 */
export const drawAelBackdrop = (ctx: CanvasRenderingContext2D, game: DwGame, dim = 0) => {
    const w = game.getWidth();
    const h = game.getHeight();
    const t = aelNow();
    let bg: Image | undefined;
    try {
        bg = game.assets.get('aelmoorMenuBg');
    } catch {
        bg = undefined;
    }
    if (bg) {
        bg.drawScaled(ctx, 0, 0, w, h);
    } else {
        ctx.fillStyle = '#120d16';
        ctx.fillRect(0, 0, w, h);
    }
    ctx.save();
    const v = ctx.createRadialGradient(w * 0.42, h * 0.55, h * 0.25, w * 0.5, h * 0.5, h * 0.95);
    v.addColorStop(0, 'rgba(5, 3, 8, 0)');
    v.addColorStop(1, 'rgba(5, 3, 8, 0.62)');
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, w, h);
    if (dim > 0) {
        ctx.fillStyle = `rgba(5, 3, 8, ${dim})`;
        ctx.fillRect(0, 0, w, h);
    }
    ctx.restore();
    drawAelLanternGlow(ctx, w * LANTERN.x, h * LANTERN.y, h * 0.16, t);
    drawAelAtmosphere(ctx, w, h, t, game.scale, 0.8);
};

/** Where the knight's lantern hangs in the key art, as fractions of the screen. */
export const LANTERN = { x: 0.2915, y: 0.684 } as const;

/** Paints `paint` with the see-through bitmap font, so text sits on the painting without black boxes. */
export const clearText = (game: DwGame, paint: () => void) => {
    if (typeof game.withClearText === 'function') {
        game.withClearText(paint);
    } else {
        paint();
    }
};
