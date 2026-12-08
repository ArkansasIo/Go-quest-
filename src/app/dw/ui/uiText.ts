/**
 * Text in the windowed menus: the smaller see-through pixel font with a one-pixel drop shadow,
 * falling back to the main font before assets load (and in tests).
 */
import type { DwGame } from '../DwGame';

export const uiCellW = (game: DwGame): number => game.uiFont?.cellW ?? game.stringWidth('M');

export const uiCellH = (game: DwGame): number => game.uiFont?.cellH ?? game.stringHeight();

export const uiWidth = (game: DwGame, text: string): number => text.length * uiCellW(game);

/** One font pixel, in canvas pixels. */
export const uiPx = (game: DwGame): number => Math.max(1, game.scale - 1);

/** Strips the colour escapes (\c{color}...\c) a label may carry, returning its text and first colour. */
export const plainLabel = (label: string): { text: string; color?: string } => {
    const m = /\\c\{([^}]*)\}/.exec(label);
    return { text: label.replace(/\\c(\{[^}]*\})?/g, ''), color: m?.[1] };
};

/** Clips text to a number of characters, ending in '..' when cut. */
export const clip = (text: string, cols: number): string =>
    text.length <= cols ? text : cols <= 2 ? text.substring(0, Math.max(0, cols)) : `${text.substring(0, cols - 2)}..`;

export const drawUiText = (game: DwGame, ctx: CanvasRenderingContext2D, text: string, x: number, y: number, color?: string) => {
    const font = game.uiFont;
    if (!font) {
        game.drawString(text, x, y, color);
        return;
    }
    const px = uiPx(game);
    font.drawString(ctx, text, Math.round(x + px), Math.round(y + px), 'shadow');
    font.drawString(ctx, text, Math.round(x), Math.round(y), color);
};

/** Word-wraps text to lines of at most `cols` characters. */
export const wrapText = (text: string, cols: number): string[] => {
    const out: string[] = [];
    for (const para of text.split('\n')) {
        let line = '';
        for (const word of para.split(/\s+/).filter(Boolean)) {
            if (!line) {
                line = word;
            } else if (line.length + 1 + word.length <= cols) {
                line += ` ${word}`;
            } else {
                out.push(line);
                line = word;
            }
            while (line.length > cols) {
                out.push(line.substring(0, cols));
                line = line.substring(cols);
            }
        }
        out.push(line);
    }
    return out;
};

/**
 * A label that shows an on/off setting ("MINIMAP: ON", "SHOW HELMET [X]") as its text and state,
 * so the menu can draw a checkbox instead of the words.
 */
export const parseToggle = (label: string): { text: string; on: boolean } | undefined => {
    const trimmed = label.trim();
    // a trailing key hint, e.g. "MINIMAP: ON (N)", stays with the name
    const hint = /\s*(\([^)]{1,6}\))$/.exec(trimmed);
    const body = hint ? trimmed.substring(0, hint.index) : trimmed;
    const m = /^(.*?)\s*(?::|=|-)\s*(ON|OFF|YES|NO|SHOWN|HIDDEN|ENABLED|DISABLED)$/i.exec(body) ??
        /^(.*?)\s*\[( |X|ON|OFF)\]$/i.exec(body);
    if (!m?.[1]) {
        return undefined;
    }
    const v = m[2].toUpperCase();
    return { text: hint ? `${m[1]} ${hint[1]}` : m[1], on: [ 'ON', 'YES', 'SHOWN', 'ENABLED', 'X' ].includes(v) };
};
