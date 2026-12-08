/**
 * The 8-bit MMO interface kit: navy windows with a bevelled gold frame and corner rivets, title
 * bars with an icon and a close button, tabs, slots, buttons, checkboxes and segmented bars.
 *
 * Every primitive draws in whole "pixels" of `px` canvas pixels, so the windows keep the NES look
 * at any scale. Layout functions are pure, for the menus and for tests.
 */

export interface Box {
    x: number;
    y: number;
    w: number;
    h: number;
}

/** The palette, after the gold-on-navy windows of the classic MMO interfaces. */
export const WOW = {
    shadow: '#05060c',
    goldDark: '#6b4a12',
    gold: '#c9962e',
    goldLight: '#f5d77a',
    navy: '#0d1530',
    navyLight: '#16224a',
    navyRow: '#1d2c5e',
    select: '#2c4aa0',
    selectEdge: '#7fa8ff',
    titleBar: '#0a1024',
    tabOff: '#121a38',
    rivet: '#fff1b0',
    red: '#b8261e',
    redLight: '#ff6a4d',
    dim: 'rgba(0, 0, 0, 0.55)',
} as const;

/** Text colours, as variants of the interface font (see LoadingState). */
export const UI_TEXT = {
    gold: 'uiGold',
    white: undefined,
    dim: 'uiDim',
    blue: 'blue',
    green: 'statIncrease',
    red: 'statDecrease',
} as const;

export const contains = (b: Box, x: number, y: number): boolean => x >= b.x && y >= b.y && x < b.x + b.w && y < b.y + b.h;

export const inset = (b: Box, d: number): Box => ({ x: b.x + d, y: b.y + d, w: b.w - 2 * d, h: b.h - 2 * d });

/** Where the menu's windows sit on a screen of the given size (canvas pixels, px per pixel). */
export interface WowMenuLayout {
    unit: Box;
    sidebar: Box;
    main: Box;
    details: Box;
    actionBar: Box;
}

export const wowMenuLayout = (width: number, height: number, px: number): WowMenuLayout => {
    const m = 4 * px;
    const barH = 24 * px;
    const unitH = 34 * px;
    const sideW = Math.round(width * 0.29);
    const detailsW = Math.round(width * 0.27);
    const bottom = height - m - barH - m;
    const main = { x: m + sideW + m, y: m, w: width - sideW - detailsW - 4 * m, h: bottom - m };
    return {
        unit: { x: m, y: m, w: sideW, h: unitH },
        sidebar: { x: m, y: m + unitH + m, w: sideW, h: bottom - unitH - 2 * m },
        main,
        details: { x: main.x + main.w + m, y: m, w: detailsW, h: bottom - m },
        actionBar: { x: m, y: height - m - barH, w: width - 2 * m, h: barH },
    };
};

/** Rows of a list: where each visible row is drawn, and which item it shows. */
export const listRows = (area: Box, rowH: number, count: number, top: number): { index: number; box: Box }[] => {
    const rows = Math.max(1, Math.floor(area.h / rowH));
    const out: { index: number; box: Box }[] = [];
    for (let i = 0; i < rows && top + i < count; i++) {
        out.push({ index: top + i, box: { x: area.x, y: area.y + i * rowH, w: area.w, h: rowH } });
    }
    return out;
};

/** Tabs laid out left to right, each as wide as its label needs; the last ones win if they do not all fit. */
export const tabBoxes = (area: Box, widths: number[], gap: number): Box[] => {
    let first = 0;
    const total = (from: number) => widths.slice(from).reduce((a, w) => a + w + gap, -gap);
    while (first < widths.length - 1 && total(first) > area.w) {
        first++;
    }
    const out: Box[] = widths.map(() => ({ x: 0, y: 0, w: 0, h: 0 }));
    let x = area.x;
    for (let i = first; i < widths.length; i++) {
        out[i] = { x, y: area.y, w: Math.min(widths[i], area.x + area.w - x), h: area.h };
        x += widths[i] + gap;
    }
    return out;
};

// ------------------------------------------------------------------------------ primitives

const rect = (ctx: CanvasRenderingContext2D, color: string, x: number, y: number, w: number, h: number) => {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
};

/** A window: drop shadow, dark outline, bevelled gold frame, rivets and a navy body with a soft sheen. */
export const drawPanel = (ctx: CanvasRenderingContext2D, b: Box, px: number, opts: { rivets?: boolean; fill?: string } = {}) => {
    rect(ctx, 'rgba(0,0,0,0.5)', b.x + 2 * px, b.y + 2 * px, b.w, b.h);
    rect(ctx, WOW.shadow, b.x, b.y, b.w, b.h);
    rect(ctx, WOW.goldDark, b.x + px, b.y + px, b.w - 2 * px, b.h - 2 * px);
    rect(ctx, WOW.gold, b.x + px, b.y + px, b.w - 3 * px, b.h - 3 * px);
    rect(ctx, WOW.goldLight, b.x + px, b.y + px, b.w - 3 * px, px);
    rect(ctx, WOW.goldLight, b.x + px, b.y + px, px, b.h - 3 * px);
    rect(ctx, WOW.goldDark, b.x + 3 * px, b.y + 3 * px, b.w - 6 * px, b.h - 6 * px);
    const body = inset(b, 4 * px);
    rect(ctx, opts.fill ?? WOW.navy, body.x, body.y, body.w, body.h);
    rect(ctx, WOW.navyLight, body.x, body.y, body.w, Math.min(body.h, 2 * px));
    if (opts.rivets !== false) {
        for (const [ rx, ry ] of [ [ b.x, b.y ], [ b.x + b.w - 5 * px, b.y ], [ b.x, b.y + b.h - 5 * px ], [ b.x + b.w - 5 * px, b.y + b.h - 5 * px ] ]) {
            rect(ctx, WOW.goldDark, rx, ry, 5 * px, 5 * px);
            rect(ctx, WOW.goldLight, rx + px, ry + px, 3 * px, 3 * px);
            rect(ctx, WOW.rivet, rx + px, ry + px, px, px);
        }
    }
};

/** The title strip across the top of a window's body; returns the strip. */
export const titleStrip = (b: Box, px: number, h: number): Box => ({ x: b.x + 4 * px, y: b.y + 4 * px, w: b.w - 8 * px, h });

export const drawTitleBar = (ctx: CanvasRenderingContext2D, bar: Box, px: number) => {
    rect(ctx, WOW.titleBar, bar.x, bar.y, bar.w, bar.h);
    rect(ctx, WOW.navyLight, bar.x, bar.y, bar.w, px);
    rect(ctx, WOW.gold, bar.x, bar.y + bar.h - px, bar.w, px);
    rect(ctx, WOW.goldDark, bar.x, bar.y + bar.h, bar.w, px);
};

/** The red square close button with a white X; returns its box. */
export const closeButtonBox = (bar: Box, px: number): Box => {
    const s = Math.min(bar.h - 4 * px, 11 * px);
    return { x: bar.x + bar.w - s - 2 * px, y: bar.y + (bar.h - s) / 2, w: s, h: s };
};

export const drawCloseButton = (ctx: CanvasRenderingContext2D, b: Box, px: number, hot = false) => {
    rect(ctx, WOW.goldLight, b.x, b.y, b.w, b.h);
    rect(ctx, hot ? WOW.redLight : WOW.red, b.x + px, b.y + px, b.w - 2 * px, b.h - 2 * px);
    const n = Math.max(3, Math.floor((b.w - 4 * px) / px));
    for (let i = 0; i < n; i++) {
        rect(ctx, '#fff', b.x + 2 * px + i * px, b.y + 2 * px + i * px, px, px);
        rect(ctx, '#fff', b.x + b.w - 3 * px - i * px, b.y + 2 * px + i * px, px, px);
    }
};

export const drawTab = (ctx: CanvasRenderingContext2D, b: Box, px: number, active: boolean) => {
    rect(ctx, WOW.shadow, b.x, b.y, b.w, b.h);
    rect(ctx, active ? WOW.goldLight : WOW.goldDark, b.x + px, b.y + px, b.w - 2 * px, b.h - 2 * px);
    rect(ctx, active ? WOW.navyRow : WOW.tabOff, b.x + 2 * px, b.y + 2 * px, b.w - 4 * px, b.h - 4 * px);
    if (active) {
        rect(ctx, WOW.gold, b.x + 2 * px, b.y + 2 * px, b.w - 4 * px, px);
    }
};

/** A highlighted list row: a blue bar with a bright gold edge, like the selected entry of a WoW list. */
export const drawRowHighlight = (ctx: CanvasRenderingContext2D, b: Box, px: number) => {
    rect(ctx, WOW.goldLight, b.x, b.y, b.w, b.h);
    rect(ctx, WOW.select, b.x + px, b.y + px, b.w - 2 * px, b.h - 2 * px);
    rect(ctx, WOW.selectEdge, b.x + px, b.y + px, b.w - 2 * px, px);
};

/** An icon slot: dark well with a gold rim. */
export const drawSlot = (ctx: CanvasRenderingContext2D, b: Box, px: number, selected = false) => {
    rect(ctx, WOW.shadow, b.x, b.y, b.w, b.h);
    rect(ctx, selected ? WOW.goldLight : WOW.gold, b.x + px, b.y + px, b.w - 2 * px, b.h - 2 * px);
    rect(ctx, '#070b1a', b.x + 2 * px, b.y + 2 * px, b.w - 4 * px, b.h - 4 * px);
};

export const drawButton = (ctx: CanvasRenderingContext2D, b: Box, px: number, pressed = false) => {
    rect(ctx, WOW.shadow, b.x, b.y, b.w, b.h);
    rect(ctx, WOW.goldLight, b.x + px, b.y + px, b.w - 2 * px, b.h - 2 * px);
    rect(ctx, pressed ? WOW.navy : '#1f3478', b.x + 2 * px, b.y + 2 * px, b.w - 4 * px, b.h - 4 * px);
    rect(ctx, pressed ? WOW.shadow : '#4a6ad0', b.x + 2 * px, b.y + 2 * px, b.w - 4 * px, px);
};

export const drawCheckbox = (ctx: CanvasRenderingContext2D, x: number, y: number, size: number, px: number, checked: boolean) => {
    rect(ctx, WOW.goldLight, x, y, size, size);
    rect(ctx, '#070b1a', x + px, y + px, size - 2 * px, size - 2 * px);
    if (checked) {
        // a chunky green tick
        const c = '#5cff5c';
        const s = (size - 4 * px) / 5;
        rect(ctx, c, x + 2 * px, y + 2 * px + 2 * s, s, s);
        rect(ctx, c, x + 2 * px + s, y + 2 * px + 3 * s, s, s);
        rect(ctx, c, x + 2 * px + 2 * s, y + 2 * px + 2 * s, s, s);
        rect(ctx, c, x + 2 * px + 3 * s, y + 2 * px + s, s, s);
        rect(ctx, c, x + 2 * px + 4 * s, y + 2 * px, s, s);
    }
};

/** An NES bar: white frame, black well, lit segments with a lighter top row. */
export const drawSegBar = (ctx: CanvasRenderingContext2D, b: Box, px: number, part: number, color: string, light: string) => {
    rect(ctx, '#fff', b.x - px, b.y - px, b.w + 2 * px, b.h + 2 * px);
    rect(ctx, '#000', b.x, b.y, b.w, b.h);
    const step = 4 * px;
    const segments = Math.max(1, Math.floor((b.w - px) / step));
    const lit = part <= 0 ? 0 : Math.max(1, Math.round(segments * Math.min(1, part)));
    for (let i = 0; i < segments; i++) {
        const x = b.x + px + i * step;
        rect(ctx, i < lit ? color : '#202020', x, b.y + px, 3 * px, b.h - 2 * px);
        if (i < lit) {
            rect(ctx, light, x, b.y + px, 3 * px, px);
        }
    }
};

/** A thin gold divider line. */
export const drawDivider = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, px: number) => {
    rect(ctx, WOW.goldDark, x, y, w, px);
    rect(ctx, WOW.gold, x + 2 * px, y, w - 4 * px, px);
};
