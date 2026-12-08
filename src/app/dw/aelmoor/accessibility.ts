/**
 * Accessibility display options: colour-vision correction and display size. These are
 * device settings, so they apply to every save on this browser.
 *
 * Colour correction works on the whole canvas with an SVG colour-matrix filter, so every
 * screen (maps, battles, menus, the atlas) benefits without changing any artwork. Each
 * matrix "daltonizes" the image: it simulates what the viewer loses (Machado et al. 2009,
 * full severity), then moves that lost difference into channels they can still tell apart.
 *
 * Display size enlarges the whole screen, text included. The game draws a fixed 17x15-tile
 * screen and its menus and dialogue boxes are sized in tiles, so scaling the screen is the
 * way to get larger text without text spilling out of its boxes.
 */

type Matrix3 = [ [ number, number, number ], [ number, number, number ], [ number, number, number ] ];

export type ColorMode = 'off' | 'protanopia' | 'deuteranopia' | 'tritanopia' | 'contrast';

export const COLOR_MODES: { id: ColorMode; name: string; help: string }[] = [
    { id: 'off', name: 'OFF', help: 'Original colours.' },
    { id: 'protanopia', name: 'PROTANOPIA', help: 'For red-blind vision: reds and greens are pushed apart.' },
    { id: 'deuteranopia', name: 'DEUTERANOPIA', help: 'For green-blind vision: reds and greens are pushed apart.' },
    { id: 'tritanopia', name: 'TRITANOPIA', help: 'For blue-blind vision: blues and yellows are pushed apart.' },
    { id: 'contrast', name: 'HIGH CONTRAST', help: 'Stronger contrast and brighter colours.' },
];

/** What each type of colour-vision deficiency sees, in linear RGB (Machado 2009, severity 1). */
const SIMULATION: Record<'protanopia' | 'deuteranopia' | 'tritanopia', Matrix3> = {
    protanopia: [ [ 0.152286, 1.052583, -0.204868 ], [ 0.114503, 0.786281, 0.099216 ], [ -0.003882, -0.048116, 1.051998 ] ],
    deuteranopia: [ [ 0.367322, 0.860646, -0.227968 ], [ 0.280085, 0.672501, 0.047413 ], [ -0.011820, 0.042940, 0.968881 ] ],
    tritanopia: [ [ 1.255528, -0.076749, -0.178779 ], [ -0.078411, 0.930809, 0.147602 ], [ 0.004733, 0.691367, 0.303900 ] ],
};

/** Where the lost difference goes: into green and blue for red/green loss, into red and green for blue loss. */
const ERROR_SHIFT: Record<'protanopia' | 'deuteranopia' | 'tritanopia', Matrix3> = {
    protanopia: [ [ 0, 0, 0 ], [ 0.7, 1, 0 ], [ 0.7, 0, 1 ] ],
    deuteranopia: [ [ 0, 0, 0 ], [ 0.7, 1, 0 ], [ 0.7, 0, 1 ] ],
    tritanopia: [ [ 1, 0, 0.7 ], [ 0, 1, 0.7 ], [ 0, 0, 0 ] ],
};

const IDENTITY: Matrix3 = [ [ 1, 0, 0 ], [ 0, 1, 0 ], [ 0, 0, 1 ] ];

const multiply = (a: Matrix3, b: Matrix3): Matrix3 =>
    a.map((row) => [ 0, 1, 2 ].map((c) => row[0] * b[0][c] + row[1] * b[1][c] + row[2] * b[2][c])) as Matrix3;

const add = (a: Matrix3, b: Matrix3): Matrix3 => a.map((row, r) => row.map((v, c) => v + b[r][c])) as Matrix3;

const subtract = (a: Matrix3, b: Matrix3): Matrix3 => a.map((row, r) => row.map((v, c) => v - b[r][c])) as Matrix3;

/** The correction matrix for a mode: I + shift * (I - simulation). Identity for modes without one. */
export const correctionMatrix = (mode: ColorMode): Matrix3 => {
    if (mode !== 'protanopia' && mode !== 'deuteranopia' && mode !== 'tritanopia') {
        return IDENTITY;
    }
    return add(IDENTITY, multiply(ERROR_SHIFT[mode], subtract(IDENTITY, SIMULATION[mode])));
};

/** The 20 values of an SVG feColorMatrix for a 3x3 matrix (alpha untouched). */
export const feColorMatrixValues = (m: Matrix3): string =>
    [ ...m.map((row) => [ ...row, 0, 0 ]), [ 0, 0, 0, 1, 0 ] ].flat().map((v) => +v.toFixed(6)).join(' ');

export const COLOR_FILTER_ID_PREFIX = 'aelmoor-cvd-';

/** The CSS `filter` for a colour mode, on its own. */
export const colorModeCss = (mode: ColorMode): string => {
    switch (mode) {
        case 'off':
            return '';
        case 'contrast':
            return 'contrast(1.35) saturate(1.25)';
        default:
            return `url(#${COLOR_FILTER_ID_PREFIX}${mode})`;
    }
};

/** The canvas filter for a colour mode and an optional photo-mode filter; colour correction runs last. */
export const canvasFilterCss = (mode: ColorMode, photoCss = ''): string =>
    [ photoCss, colorModeCss(mode) ].filter((s) => s).join(' ');

/** Adds the hidden SVG that holds the colour-correction filters to the page, once. */
export const ensureColorFilters = (doc: Document): void => {
    const id = `${COLOR_FILTER_ID_PREFIX}defs`;
    if (doc.getElementById(id)) {
        return;
    }
    const ns = 'http://www.w3.org/2000/svg';
    const svg = doc.createElementNS(ns, 'svg');
    svg.setAttribute('id', id);
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('width', '0');
    svg.setAttribute('height', '0');
    svg.setAttribute('style', 'position:absolute;width:0;height:0;overflow:hidden');
    const defs = doc.createElementNS(ns, 'defs');
    for (const mode of [ 'protanopia', 'deuteranopia', 'tritanopia' ] as const) {
        const filter = doc.createElementNS(ns, 'filter');
        filter.setAttribute('id', `${COLOR_FILTER_ID_PREFIX}${mode}`);
        filter.setAttribute('color-interpolation-filters', 'linearRGB');
        const matrix = doc.createElementNS(ns, 'feColorMatrix');
        matrix.setAttribute('type', 'matrix');
        matrix.setAttribute('values', feColorMatrixValues(correctionMatrix(mode)));
        filter.appendChild(matrix);
        defs.appendChild(filter);
    }
    svg.appendChild(defs);
    doc.body.appendChild(svg);
};

export type DisplaySize = 'normal' | 'large' | 'huge' | 'fit';

/** The game's native canvas width and height, in CSS pixels, at the normal size. */
export const BASE_WIDTH = 1200;
export const BASE_HEIGHT = 800;

export const DISPLAY_SIZES: { id: DisplaySize; name: string; help: string }[] = [
    { id: 'normal', name: 'NORMAL', help: 'The standard size.' },
    { id: 'large', name: 'LARGE (1.5X)', help: 'Screen and text half again as large.' },
    { id: 'huge', name: 'HUGE (2X)', help: 'Screen and text twice as large.' },
    { id: 'fit', name: 'FIT WINDOW', help: 'As large as the window allows.' },
];

/** The CSS width for the canvas at a display size. It never overflows its container. */
export const displayWidthCss = (size: DisplaySize): string => {
    switch (size) {
        case 'large':
            return `min(100%, ${BASE_WIDTH * 1.5}px)`;
        case 'huge':
            return `min(100%, ${BASE_WIDTH * 2}px)`;
        case 'fit':
            return `min(100%, calc((100vh - 48px) * ${BASE_WIDTH} / ${BASE_HEIGHT}))`;
        default:
            return '';
    }
};

export const isColorMode = (v: unknown): v is ColorMode => COLOR_MODES.some((m) => m.id === v);

export const isDisplaySize = (v: unknown): v is DisplaySize => DISPLAY_SIZES.some((s) => s.id === v);
