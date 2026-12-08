import { BitmapFont, Delay } from 'gtp';
import { drawPanel } from './ui/wowTheme';
import { AEL_TEXT, drawAelPanel } from './ui/aelmoorTheme';
import { DwGame } from './DwGame';

export interface BreakApartDelay {
    offs: number;
    millis: number;
}

export interface ColoredTextSpan {
    colorId: string;
    offs: number;
    count: number;
}

export interface BreakApartResult {
    lines: string[];
    delays: BreakApartDelay[];
    lineColorSpans: ColoredTextSpan[][];
}

/**
 * A base class for all bubbles in the game (e.g. white text
 * against a black background).
 */
export class Bubble {

    game: DwGame;
    title?: string;
    x: number;
    y: number;
    w: number;
    h: number;
    /** 'classic' black boxes, 'ff' rounded gradient windows (the battle screen), 'wow' gold-framed navy windows, or 'aelmoor' (the start screens). */
    skin: BubbleSkin = 'classic';

    /**
     * The width of the game's font. Cached for performance.
     */
    private readonly fontWidth: number;

    /**
     * How much to paint vertically of this bubble. Only used when
     * it is animating in.
     */
    private paintH?: number;

    /**
     * Animates the initial rendering of this bubble. Bubbles in Dragon
     * Warrior expand vertically before initially rendering.
     */
    private animator?: Delay;

    /**
     * Toggles the blinking state of the arrow in this bubble, if any.
     */
    private arrowDelay?: Delay;

    /**
     * Whether the arrow in this bubble, if any, should be painted.
     * Toggled by <code>arrowDelay</code>.
     */
    private paintArrow = false;

    static readonly ARROW_MARGIN: number = 14; // 6 * SCALE; TODO

    constructor(game: DwGame, title: string | undefined, x: number, y: number, w: number, h: number) {

        this.game = game;
        this.title = title;
        const scale = 1; //game.scale;
        this.x = x * scale;
        this.y = y * scale;
        this.w = w * scale;
        this.h = h * scale;
        this.init();

        const font: BitmapFont = this.game.assets.get('font'); // Need to split this to appease linter
        this.fontWidth = font.cellW;
        this.setActive(true);
    }

    /**
     * Takes a string of text (say from a segment) and breaks it into multiple lines. Handles
     * both `\n` representing newlines and the string being too wide for the bubble's width.
     * @param text The text to break apart.
     * @param w The maximum width.
     */
    protected breakApart(text: string, w: number): BreakApartResult {

        const result: BreakApartResult = { lines: [], delays: [], lineColorSpans: [] };
        const allColorSpans: ColoredTextSpan[] = [];

        // Newlines are automatic line breaks
        text = Bubble.removeSpecialEscapes(text, result.delays, allColorSpans);
        const lineList: string[] = text.split('\n');

        let globalOffset = 0;
        lineList.forEach((line) => {
            this.breakApartLine(line, w, result, globalOffset, allColorSpans);
            globalOffset += line.length + 1; // +1 for the '\n' separator
        });
        return result;
    }

    /**
     * Locates special escapes in text and removes them, recording their positions in the
     * appropriate output arrays. All offsets are relative to the final cleaned text.
     *
     * Supported escape formats:
     *   Delays: `\d{750}` (750 ms), `\d` (default 500 ms)
     *   Colors: `\c{colorId}text\c` where colorId is letters, digits, underscores, or hyphens
     *
     * @param text The text to scan.
     * @param delays The array to put delays into.
     * @param colorSpans The optional array to put color spans into. Optional, but note color escapes
     *        are still removed even if this is not provided. Only omittable for code that doesn't need
     *        or want color spans.
     * @return The text, with any processed escapes removed.
     */
    static removeSpecialEscapes(text: string, delays: BreakApartDelay[], colorSpans?: ColoredTextSpan[]) {

        // Single-pass scan so that all offsets are relative to the same fully cleaned text,
        // regardless of the order in which delay and color escapes appear.
        let i = 0;
        let pendingColorId: string | null = null;
        let pendingColorStart = 0;

        while (i < text.length) {
            if (text[i] !== '\\') {
                i++;
                continue;
            }

            const next = text[i + 1];

            // Delay escape: \d{N} or \d
            if (next === 'd') {
                if (i + 2 < text.length && text[i + 2] === '{') {
                    const end = text.indexOf('}', i + 3);
                    if (end > -1) {
                        const millis = parseInt(text.substring(i + 3, end), 10);
                        console.log(`Adding a delay of ${millis} ms`);
                        delays.push({ offs: i, millis });
                        text = text.substring(0, i) + text.substring(end + 1);
                        continue; // i is now positioned at the character that followed the escape
                    }
                    console.warn(`Suspicious, apparent unclosed delay at offset ${i}`);
                    i++;
                    continue;
                }
                console.log('Adding the default delay of 500 ms');
                delays.push({ offs: i, millis: 500 });
                text = text.substring(0, i) + text.substring(i + 2);
                continue;
            }

            // Color escape: \c{colorId} (open) or \c (close)
            if (next === 'c') {
                if (i + 2 < text.length && text[i + 2] === '{') {
                    // Opening: \c{colorId}
                    const braceEnd = text.indexOf('}', i + 3);
                    if (braceEnd > -1) {
                        const colorId = text.substring(i + 3, braceEnd);
                        if (pendingColorId !== null) {
                            console.warn(`Nested color span at offset ${i} is not supported; overwriting previous span`);
                        }
                        text = text.substring(0, i) + text.substring(braceEnd + 1);
                        pendingColorId = colorId;
                        pendingColorStart = i;
                        continue;
                    }
                    console.warn(`Malformed color escape at offset ${i}`);
                    i += 3;
                    continue;
                }

                // Closing: \c
                if (pendingColorId !== null) {
                    colorSpans?.push({ colorId: pendingColorId, offs: pendingColorStart, count: i - pendingColorStart });
                    text = text.substring(0, i) + text.substring(i + 2);
                    pendingColorId = null;
                    continue;
                }

                // Stray closing \c with no open span — skip
                i += 2;
                continue;
            }

            i++;
        }

        if (pendingColorId !== null) {
            console.warn(`Missing closing \\c for color span starting at ${pendingColorStart}`);
        }

        return text;
    }

    /**
     * Takes input text that may be longer than the bubble's viewport, and breaks it into
     * multiple lines that fit within the bubble's width. Also adjusts the "colored spans"
     * to accommodate being on multiple lines if necessary.
     */
    private breakApartLine(line: string, w: number, result: BreakApartResult, globalOffset: number,
        allColorSpans: ColoredTextSpan[]) {

        const optimal: number = Math.floor(w / this.fontWidth);

        while (line.length > optimal) {

            let offs: number = optimal - 1;
            let ch: string = line.charAt(offs);
            while (ch !== ' ') {
                ch = line.charAt(--offs);
            }
            result.lineColorSpans.push(Bubble.getColorSpansForLine(globalOffset, offs, allColorSpans));
            result.lines.push(line.substring(0, offs));

            globalOffset += offs + 1; // +1 to skip the space consumed by trim()
            line = line.substring(offs).trim();
        }

        //if (line.length>0) {
        result.lineColorSpans.push(Bubble.getColorSpansForLine(globalOffset, line.length, allColorSpans));
        result.lines.push(line);
        //}
    }

    /**
     * Returns the color spans that apply to a line of text.
     * @param lineStart The start of the line.
     * @param lineLength The length of the line.
     * @param allColorSpans All spans for the segment (could be multiple lines).
     */
    private static getColorSpansForLine(lineStart: number, lineLength: number,
        allColorSpans: ColoredTextSpan[]): ColoredTextSpan[] {
        const lineEnd = lineStart + lineLength;
        return allColorSpans
            .filter((s) => s.offs < lineEnd && s.offs + s.count > lineStart)
            .map((s) => ({
                colorId: s.colorId,
                offs: Math.max(0, s.offs - lineStart),
                count: Math.min(lineEnd, s.offs + s.count) - Math.max(lineStart, s.offs),
            }));
    }

    protected drawArrow(x: number, y: number) {
        if (this.paintArrow) {
            this.game.drawArrow(x, y);
        }
    }

    protected drawDownArrow(x: number, y: number) {
        if (this.paintArrow) {
            this.game.drawDownArrow(x, y);
        }
    }

    private getDefaultTextColor(): string {
        return this.game.hero.isDead() ? 'rgb(255, 0, 0)' : 'rgb(255, 255, 255)';
    }

    getXMargin(): number {

        const scale: number = this.game.scale;

        // Left inset + border thickness + 13 pixels of spacing
        return (1 + 2) * scale + 13 * scale;
    }

    getYMargin(): number {

        if (this.title) {
            return this.game.getTileSize();
        }

        const scale: number = this.game.scale;

        // Top inset + border thickness + 5 pixels of spacing
        return (1 + 2) * scale + 5 * scale;
        //return this.title ? this.game.getTileSize() : (8 * this.game.scale);
    }

    init() {
        this.initAnimation();
    }

    private initAnimation() {
        this.paintH = 0;
        this.animator = new Delay({
            millis: 20, loop: true,
            callback: () => {
                this.paintH = Math.min(this.paintH! + this.game.getTileSize(), this.h);
                //console.log('--- ' + self._paintH);
                if (this.paintH >= this.h) {
                    delete this.animator;
                    delete this.paintH;
                }
            },
        });
    }

    private isAnimating(): boolean {
        return !!this.animator;
    }

    paint(ctx: CanvasRenderingContext2D) {

        if (this.animator) {
            ctx.save();
            ctx.beginPath();
            ctx.rect(this.x, this.y, this.w, this.paintH!);
            //console.log('Setting clip to: ' + this.x + ',' + this.y + ',' + this.w + ',' + this._paintH);
            ctx.clip();
        }

        if (this.skin === 'ff') {
            drawFfWindow(ctx, this.x, this.y, this.w, this.h, this.game.scale);
        } else if (this.skin === 'wow') {
            drawPanel(ctx, { x: this.x, y: this.y, w: this.w, h: this.h }, this.game.scale);
        } else if (this.skin === 'aelmoor') {
            drawAelPanel(ctx, { x: this.x, y: this.y, w: this.w, h: this.h }, this.game.scale);
        } else {
            ctx.fillStyle = 'rgb(0,0,0)';
            ctx.fillRect(this.x, this.y, this.w, this.h);
            this.paintBorder(ctx);
        }

        const paintText = () => {
            if (this.title) {
                this.paintTitle(ctx);
            }
            if (!this.isAnimating()) {
                this.paintContent(ctx, this.x + this.getXMargin(), this.y + this.getYMargin());
            }
        };
        if (this.skin !== 'classic' && typeof this.game.withClearText === 'function') {
            this.game.withClearText(paintText);
        } else {
            paintText();
        }

        if (this.animator) {
            ctx.restore();
        }
    }

    private paintBorder(ctx: CanvasRenderingContext2D) {

        ctx.fillStyle = 'rgb(255,255,255)';
        const scale: number = this.game.scale;
        const insets: number = scale;
        const lineSize: number = 2 * scale;

        // top
        let x: number = this.x + insets + lineSize / 2;
        let y: number = this.y + insets;
        ctx.fillRect(x, y, this.w - 2 * lineSize, lineSize);

        // bottom
        y = this.y + this.h - insets - lineSize;
        ctx.fillRect(x, y, this.w - 2 * lineSize, lineSize);

        // right
        x = this.x + this.w - insets - lineSize;
        y = this.y + lineSize;
        ctx.fillRect(x, y, lineSize, this.h - 2 * lineSize);

        // left
        x = this.x + insets;
        ctx.fillRect(x, y, lineSize, this.h - 2 * lineSize);

        // Four dots in inner corners
        ctx.fillRect(this.x + insets + lineSize, this.y + insets + lineSize,
            scale, scale); // top-left
        ctx.fillRect(this.x + this.w - insets - lineSize - scale, this.y + insets + lineSize,
            scale, scale); // top-right
        ctx.fillRect(this.x + this.w - insets - lineSize - scale, this.y + this.h - insets - lineSize - scale,
            scale, scale); // bottom-right
        ctx.fillRect(this.x + insets + lineSize, this.y + this.h - insets - lineSize - scale,
            scale, scale); // bottom-left
    }

    /**
     * Paints the content of this bubble. Subclasses should override.
     *
     * @param ctx The context to paint into.
     * @param x The x-offset at which text should be painted. Selection arrows can be
     *        to the left of this.
     * @param y The y-offset at which to start painting.
     */
    paintContent(ctx: CanvasRenderingContext2D, x: number, y: number) {
        // Should be overridden
    }

    private paintTitle(ctx: CanvasRenderingContext2D) {

        const scale: number = this.game.scale;
        const fontHeight: number = this.game.stringHeight();

        let stringW: number = this.game.stringWidth(this.title);
        stringW += 4 * scale;
        const x: number = this.x + Math.floor((this.w - stringW) / 2);
        if (this.skin === 'ff') {
            // a small tab on the top edge, in the window's own blue
            drawFfWindow(ctx, x - 2 * scale, this.y - fontHeight / 2 - scale, stringW + 4 * scale, fontHeight + 4 * scale, scale);
            ctx.fillStyle = this.getDefaultTextColor();
            this.game.drawString(this.title!, x + 2 * scale, this.y - fontHeight / 2 + scale);
            return;
        }
        if (this.skin === 'wow') {
            // a gold-framed tab on the top edge
            drawPanel(ctx, { x: x - 4 * scale, y: this.y - fontHeight / 2 - 3 * scale, w: stringW + 8 * scale, h: fontHeight + 8 * scale }, scale, { rivets: false });
            this.game.drawString(this.title!, x + 2 * scale, this.y - fontHeight / 2 + scale, 'r8');
            return;
        }
        if (this.skin === 'aelmoor') {
            // a small gilded plate riding the top edge
            drawAelPanel(ctx, { x: x - 6 * scale, y: this.y - fontHeight / 2 - 3 * scale, w: stringW + 12 * scale, h: fontHeight + 7 * scale },
                scale, { studs: false });
            this.game.drawString(this.title!, x + 2 * scale, this.y - fontHeight / 2 + scale, AEL_TEXT.gold);
            return;
        }
        ctx.fillStyle = 'rgb(0,0,0)';
        ctx.fillRect(x, this.y, stringW, fontHeight);

        ctx.fillStyle = this.getDefaultTextColor();
        this.game.drawString(this.title!, x + 2 * scale, this.y);
    }

    protected resetArrowTimer() {
        this.paintArrow = true;
        this.arrowDelay?.reset();
    }

    setActive(active: boolean) {
        if (active !== !!this.arrowDelay) {
            if (active) {
                this.paintArrow = true;
                this.arrowDelay = new Delay({
                    millis: [ 500, 300 ],
                    loop: true,
                    callback: () => {
                        this.paintArrow = !this.paintArrow;
                    },
                });
            } else {
                this.paintArrow = true;
                this.arrowDelay = undefined;
            }
        }
    }

    /**
     * Updates this bubble.  This method should not be overridden; subclasses
     * should override <code>updateImpl()</code> instead.
     *
     * @param delta The amount of time that elapsed since the last call
     *        to this method.
     * @see updateImpl()
     */
    update(delta: number) {
        if (this.animator) {
            //console.log(this.title + ' - updating animator with delta === ' + delta);
            this.animator.update(delta);
        } else {
            this.arrowDelay?.update(delta);
            this.updateImpl(delta);
        }
    }

    /**
     * Updates this bubble.  Subclasses should override this method to perform
     * any custom logic.
     *
     * @param delta The amount of time that elapsed since the last call
     *        to this method.
     * @see update()
     */
    updateImpl(delta: number) {
        // Should be overridden
    }
}

/** 'aelmoor' is the smoky, gilded window of the start screens (see ui/aelmoorTheme). */
export type BubbleSkin = 'classic' | 'ff' | 'wow' | 'aelmoor';

/**
 * A Final Fantasy style window: a black vertical gradient with rounded corners and a bright
 * silver double border.
 */
export const drawFfWindow = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, scale: number): void => {
    const r = 3 * scale;
    const path = (inset: number) => {
        const ix = x + inset, iy = y + inset, iw = w - 2 * inset, ih = h - 2 * inset, ir = Math.max(1, r - inset / 2);
        ctx.beginPath();
        ctx.moveTo(ix + ir, iy);
        ctx.lineTo(ix + iw - ir, iy);
        ctx.quadraticCurveTo(ix + iw, iy, ix + iw, iy + ir);
        ctx.lineTo(ix + iw, iy + ih - ir);
        ctx.quadraticCurveTo(ix + iw, iy + ih, ix + iw - ir, iy + ih);
        ctx.lineTo(ix + ir, iy + ih);
        ctx.quadraticCurveTo(ix, iy + ih, ix, iy + ih - ir);
        ctx.lineTo(ix, iy + ir);
        ctx.quadraticCurveTo(ix, iy, ix + ir, iy);
        ctx.closePath();
    };
    ctx.save();
    const grad = ctx.createLinearGradient(0, y, 0, y + h);
    grad.addColorStop(0, '#2b2b2f');
    grad.addColorStop(0.55, '#111114');
    grad.addColorStop(1, '#000000');
    path(scale);
    ctx.fillStyle = grad;
    ctx.fill();
    // outer dark rim, bright silver border, faint inner line
    ctx.lineWidth = scale;
    path(scale / 2);
    ctx.strokeStyle = '#000000';
    ctx.stroke();
    ctx.lineWidth = 1.5 * scale;
    path(1.75 * scale);
    ctx.strokeStyle = '#e8ecf8';
    ctx.stroke();
    ctx.lineWidth = Math.max(1, scale / 2);
    path(3.25 * scale);
    ctx.strokeStyle = 'rgba(150,150,160,0.5)';
    ctx.stroke();
    ctx.restore();
};

/**
 * The game's classic text-box frame: black inside, a white border inset by one scaled pixel,
 * and a dot in each inner corner. The same look as every Bubble's default skin.
 */
export const drawClassicFrame = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, scale: number, fill = true): void => {
    if (fill) {
        ctx.fillStyle = 'rgb(0,0,0)';
        ctx.fillRect(x, y, w, h);
    }
    ctx.fillStyle = 'rgb(255,255,255)';
    const inset = scale;
    const line = 2 * scale;
    ctx.fillRect(x + inset + line / 2, y + inset, w - 2 * line, line);
    ctx.fillRect(x + inset + line / 2, y + h - inset - line, w - 2 * line, line);
    ctx.fillRect(x + w - inset - line, y + line, line, h - 2 * line);
    ctx.fillRect(x + inset, y + line, line, h - 2 * line);
    ctx.fillRect(x + inset + line, y + inset + line, scale, scale);
    ctx.fillRect(x + w - inset - line - scale, y + inset + line, scale, scale);
    ctx.fillRect(x + w - inset - line - scale, y + h - inset - line - scale, scale, scale);
    ctx.fillRect(x + inset + line, y + h - inset - line - scale, scale, scale);
};
