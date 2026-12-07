import { afterEach, describe, expect, it } from 'vitest';
import {
    COLOR_FILTER_ID_PREFIX, COLOR_MODES, DISPLAY_SIZES, canvasFilterCss, colorModeCss, correctionMatrix, displayWidthCss, ensureColorFilters,
    feColorMatrixValues, isColorMode, isDisplaySize,
} from './accessibility';

/** Applies a 3x3 matrix to an RGB triple. */
const apply = (m: number[][], rgb: number[]) => m.map((row) => row[0] * rgb[0] + row[1] * rgb[1] + row[2] * rgb[2]);

describe('accessibility', () => {
    afterEach(() => {
        document.getElementById(`${COLOR_FILTER_ID_PREFIX}defs`)?.remove();
    });

    it('leaves colours alone when correction is off', () => {
        expect(correctionMatrix('off')).toEqual([ [ 1, 0, 0 ], [ 0, 1, 0 ], [ 0, 0, 1 ] ]);
        expect(correctionMatrix('contrast')).toEqual([ [ 1, 0, 0 ], [ 0, 1, 0 ], [ 0, 0, 1 ] ]);
        expect(colorModeCss('off')).toBe('');
    });

    it('keeps neutral greys neutral under every correction', () => {
        for (const mode of [ 'protanopia', 'deuteranopia', 'tritanopia' ] as const) {
            const grey = apply(correctionMatrix(mode), [ 0.5, 0.5, 0.5 ]);
            for (const channel of grey) {
                expect(channel).toBeCloseTo(0.5, 2);
            }
        }
    });

    it('moves red-green differences into blue for red- and green-blind modes', () => {
        for (const mode of [ 'protanopia', 'deuteranopia' ] as const) {
            const m = correctionMatrix(mode);
            const red = apply(m, [ 1, 0, 0 ]);
            const green = apply(m, [ 0, 1, 0 ]);
            // Uncorrected, pure red and green carry no blue at all; corrected, they differ in blue.
            expect(Math.abs(red[2] - green[2])).toBeGreaterThan(0.3);
        }
    });

    it('moves blue-yellow differences into red for blue-blind mode', () => {
        const m = correctionMatrix('tritanopia');
        const blue = apply(m, [ 0, 0, 1 ]);
        const yellow = apply(m, [ 1, 1, 0 ]);
        expect(Math.abs(blue[0] - yellow[0])).toBeGreaterThan(0.3);
    });

    it('writes 20 feColorMatrix values with alpha untouched', () => {
        const values = feColorMatrixValues(correctionMatrix('off')).split(' ').map(Number);
        expect(values).toHaveLength(20);
        expect(values).toEqual([ 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0 ]);
    });

    it('combines the photo filter with colour correction, correction last', () => {
        expect(canvasFilterCss('off')).toBe('');
        expect(canvasFilterCss('off', 'sepia(0.8)')).toBe('sepia(0.8)');
        expect(canvasFilterCss('deuteranopia')).toBe(`url(#${COLOR_FILTER_ID_PREFIX}deuteranopia)`);
        expect(canvasFilterCss('contrast', 'sepia(0.8)')).toBe('sepia(0.8) contrast(1.35) saturate(1.25)');
    });

    it('adds the SVG filters to the page once', () => {
        ensureColorFilters(document);
        ensureColorFilters(document);
        expect(document.querySelectorAll(`#${COLOR_FILTER_ID_PREFIX}defs`)).toHaveLength(1);
        for (const mode of [ 'protanopia', 'deuteranopia', 'tritanopia' ]) {
            const filter = document.getElementById(`${COLOR_FILTER_ID_PREFIX}${mode}`);
            expect(filter?.getAttribute('color-interpolation-filters')).toBe('linearRGB');
            expect(filter?.querySelector('feColorMatrix')?.getAttribute('values')?.split(' ')).toHaveLength(20);
        }
    });

    it('sizes the canvas without ever overflowing its container', () => {
        expect(displayWidthCss('normal')).toBe('');
        expect(displayWidthCss('large')).toBe('min(100%, 1800px)');
        expect(displayWidthCss('huge')).toBe('min(100%, 2400px)');
        expect(displayWidthCss('fit')).toMatch(/^min\(100%, calc\(/);
    });

    it('recognizes saved values and rejects unknown ones', () => {
        expect(COLOR_MODES.every((m) => isColorMode(m.id))).toBe(true);
        expect(DISPLAY_SIZES.every((s) => isDisplaySize(s.id))).toBe(true);
        expect(isColorMode('sepia')).toBe(false);
        expect(isDisplaySize(undefined)).toBe(false);
    });
});
