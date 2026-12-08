import { InputManager } from 'gtp';
import { Bubble, ColoredTextSpan } from './Bubble';
import { DwGame } from './DwGame';
import { drawAelSelection } from './ui/aelmoorTheme';

export type ChoiceStringifier<Choice> = (choice: Choice, contentCharWidth: number) => string;

/**
 * A bubble that lets the user choose between several choices. Can optionally be titled
 * and be 2 columns if there are a lot of choices. Note you must provide its bounds and size
 * to accommodate your number of columns (this isn't currently figured out automatically).
 */
export class ChoiceBubble<ChoiceBubbleChoice> extends Bubble {

    private readonly choices: ChoiceBubbleChoice[];
    private readonly choiceStringifier: ChoiceStringifier<ChoiceBubbleChoice>;
    private curChoice: number;
    private readonly cancellable: boolean;
    private readonly columns: number;
    protected yInc: number;
    /** First row shown when a one-column list is taller than the bubble. */
    private top = 0;

    constructor(game: DwGame, x: number, y: number, w: number, h: number,
        choices: ChoiceBubbleChoice[] = [],
        choiceStringifier?: ChoiceStringifier<ChoiceBubbleChoice>,
        cancellable = false,
        title?: string,
        columns = 1) {
        super(game, title, x, y, w, h);
        this.choices = choices;
        this.choiceStringifier = choiceStringifier ?? ((choice: ChoiceBubbleChoice) => choice as unknown as string);
        this.cancellable = cancellable;
        this.columns = columns;
        this.curChoice = 0;
        this.yInc = 18 * this.game.scale;
    }

    /**
     * Returns the index of the item selected, or <code>-1</code> if the
     * user cancelled this dialog.
     */
    getSelectedIndex(): number {
        return this.curChoice;
    }

    /**
     * Returns the item selected, or <code>undefined</code> if the user
     * cancelled this dialog.
     */
    getSelectedItem(): ChoiceBubbleChoice | undefined {
        return this.curChoice > -1 ? this.choices[this.curChoice] : undefined;
    }

    /**
     * Allows this bubble to react to user input.
     *
     * @return Whether a choice was made.
     */
    handleInput(): boolean {

        const im: InputManager = this.game.inputManager;

        if (this.game.cancelKeyPressed()) {
            if (this.cancellable) {
                this.curChoice = -1;
                return true;
            }
            this.curChoice = 0;
            this.resetArrowTimer();
        } else if (this.game.actionKeyPressed() || im.enter(true)) {
            // Z or ENTER confirms
            this.game.audio.playSound('menu');
            return true;
        } else if (im.up(true)) {
            if (this.columns === 2) {
                const leftCount = Math.ceil(this.choices.length / 2);
                const colMin = this.curChoice >= leftCount ? leftCount : 0;
                const colMax = this.curChoice >= leftCount ? this.choices.length - 1 : leftCount - 1;
                this.curChoice = this.curChoice === colMin ? colMax : this.curChoice - 1;
            } else {
                this.curChoice = this.curChoice === 0 ? this.choices.length - 1 : this.curChoice - 1;
            }
            this.resetArrowTimer();
        } else if (im.down(true)) {
            if (this.columns === 2) {
                const leftCount = Math.ceil(this.choices.length / 2);
                const colMin = this.curChoice >= leftCount ? leftCount : 0;
                const colMax = this.curChoice >= leftCount ? this.choices.length - 1 : leftCount - 1;
                this.curChoice = this.curChoice === colMax ? colMin : this.curChoice + 1;
            } else {
                this.curChoice = this.curChoice === this.choices.length - 1 ? 0 : this.curChoice + 1;
            }
            this.resetArrowTimer();
        } else if (this.columns === 2 && im.left(true)) {
            const leftCount = Math.ceil(this.choices.length / 2);
            if (this.curChoice >= leftCount) {
                this.curChoice -= leftCount;
            }
            this.resetArrowTimer();
        } else if (this.columns === 2 && im.right(true)) {
            const leftCount = Math.ceil(this.choices.length / 2);
            if (this.curChoice < leftCount) {
                this.curChoice = Math.min(this.curChoice + leftCount, this.choices.length - 1);
            }
            this.resetArrowTimer();
        }

        return false;
    }

    override paintContent(ctx: CanvasRenderingContext2D, x: number, y: number) {

        ctx.fillStyle = 'rgb(255,255,255)';

        const charWidth = this.game.stringWidth('x');
        const contentCharWidth = Math.floor((this.w - 2 * this.getXMargin()) / charWidth);

        if (this.columns === 2) {
            const leftCount = Math.ceil(this.choices.length / 2);
            const colGap = this.game.getTileSize();
            const contentWidth = this.w - 2 * this.getXMargin();
            const colWidth = (contentWidth - colGap) / 2;

            this.choices.forEach((choice, index) => {
                const inRight = index >= leftCount;
                const row = inRight ? index - leftCount : index;
                const textX = inRight ? x + colWidth + colGap : x;
                const textY = y + row * this.yInc;

                if (this.curChoice === index) {
                    const arrowX = inRight
                        ? this.x + Bubble.ARROW_MARGIN + colWidth + colGap
                        : this.x + Bubble.ARROW_MARGIN;
                    this.drawArrow(arrowX, textY);
                }
                const rawText = this.choiceStringifier(choice, contentCharWidth);
                const spans: ColoredTextSpan[] = [];
                const text = Bubble.removeSpecialEscapes(rawText, [], spans);
                this.game.drawStringWithColor(text, spans, textX, textY);
            });
        } else {
            // a list taller than the bubble scrolls to keep the selection in view
            const rows = ChoiceBubble.visibleRows(this.y + this.h - y, this.game.stringHeight(), this.yInc);
            this.top = ChoiceBubble.scrollTop(this.top, Math.max(0, this.curChoice), rows, this.choices.length);
            const first = this.top;
            this.choices.slice(first, first + rows).forEach((choice, i) => {
                const index = first + i;
                if (this.curChoice === index) {
                    if (this.skin === 'aelmoor') {
                        this.paintAelSelection(ctx, y);
                    }
                    this.drawArrow(this.x + Bubble.ARROW_MARGIN, y);
                }
                const rawText = this.choiceStringifier(choice, contentCharWidth);
                const spans: ColoredTextSpan[] = [];
                const text = Bubble.removeSpecialEscapes(rawText, [], spans);
                this.game.drawStringWithColor(text, spans, x, y);
                y += this.yInc;
            });
            const right = this.x + this.w - this.getXMargin();
            if (first > 0) {
                this.game.drawString('^', right - this.game.stringWidth('^'), y - rows * this.yInc);
            }
            if (first + rows < this.choices.length) {
                this.game.drawString('v', right - this.game.stringWidth('v'), y - this.yInc);
            }
        }
    }

    /** The gold band behind the chosen row, in the start screens' skin. */
    private paintAelSelection(ctx: CanvasRenderingContext2D, y: number) {
        const sc = this.game.scale;
        const fh = this.game.stringHeight();
        const h = Math.min(this.yInc, fh + 6 * sc);
        drawAelSelection(ctx, { x: this.x + 5 * sc, y: y + (fh - h) / 2 - sc, w: this.w - 10 * sc, h }, sc);
    }

    reset() {
        this.curChoice = 0;
        this.top = 0;
    }

    /** How many rows fit in a height (at least one). */
    static visibleRows(height: number, lineHeight: number, yInc: number): number {
        return Math.max(1, Math.floor((height - lineHeight) / yInc) + 1);
    }

    /** The first row to show so the selected row stays in view. */
    static scrollTop(top: number, selected: number, rows: number, count: number): number {
        let t = top;
        if (selected < t) {
            t = selected;
        } else if (selected >= t + rows) {
            t = selected - rows + 1;
        }
        return Math.max(0, Math.min(t, Math.max(0, count - rows)));
    }

    /**
     * Selects a choice by index (clamped to the valid range).
     */
    setSelectedIndex(index: number) {
        this.curChoice = Math.max(0, Math.min(index, this.choices.length - 1));
    }

    setYInc(yInc: number) {
        this.yInc = yInc * this.game.scale;
    }
}
