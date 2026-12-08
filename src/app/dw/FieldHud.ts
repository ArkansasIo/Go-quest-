/**
 * The field HUD drawn on the game canvas, laid out like an ARPG's with MMO party frames:
 *
 * - **Top bar:** where the hero is, the day and time, then level, gold, herbs and world tier.
 * - **Bottom bar:** an 8-bit window like the NES games: segmented HP and MP bars with their
 *   numbers on the left, the eight SKILL BAR keys on the right, and a full-width EXP bar under
 *   them. HP blinks when it runs low.
 * - **Left side:** party frames for the open-world party (up to 3 allies), or compact raid
 *   frames in two columns when a bigger group is in an instance run.
 * - Effects (buffs and wards) as badges above the health orb.
 *
 * Each part follows the INTERFACE & STORY > HUD LAYOUT switches (bars, abilities, party,
 * effects). The minimap, compass and quest tracker move to make room.
 */
import type { DwGame } from './DwGame';
import type { GroupMember } from './aelmoor/groups';
import { hudAbilities, hudEffects } from './ModernHud';
import { drawClassicFrame } from './Bubble';
import { timeOfDay } from './aelmoor/features';
import { getJob } from './systems/jobs';
import { describeLocation, getRegion } from './systems/world';
import { xpForLevel } from './systems/progression';

/** Heights and sizes in game pixels (multiply by the scale). */
export const TOP_BAR = 10;
export const BOTTOM_BAR = 36;
/** Width of one bar segment and the gap after it, in game pixels. */
export const SEGMENT = 3;
export const SEGMENT_GAP = 1;
const BAR_H = 6;
const SLOT = 16;
const SLOT_GAP = 2;
const FRAME_W = 72;
const FRAME_H = 17;
const RAID_W = 46;
const RAID_H = 11;

export interface Box {
    x: number;
    y: number;
    w: number;
    h: number;
}

export interface FieldHudLayout {
    top: Box;
    bottom: Box;
    /** The segmented bars (the label sits to the left of each, the numbers to the right). */
    hpBar: Box;
    mpBar: Box;
    xpBar: Box;
    slots: Box[];
    frames: Box[];
    /** Where the left-side text (quest tracker) can start below the frames. */
    leftBelow: number;
}

/** Where every part of the HUD goes on a canvas, for a party of `members` allies. */
export const fieldHudLayout = (width: number, height: number, sc: number, members: number, slots = 8): FieldHudLayout => {
    const top: Box = { x: 0, y: 0, w: width, h: TOP_BAR * sc };
    const bottom: Box = { x: 0, y: height - BOTTOM_BAR * sc, w: width, h: BOTTOM_BAR * sc };
    const pad = 8 * sc;
    const label = 20 * sc;
    const slotW = slots * SLOT * sc + (slots - 1) * SLOT_GAP * sc;
    const slotX = width - pad - slotW;
    // the bars fill the left part, leaving room for the numbers before the skill keys
    const barX = pad + label;
    const barW = segmentWidth(slotX - barX - 44 * sc, sc);
    const hpBar: Box = { x: barX, y: bottom.y + 6 * sc, w: barW, h: BAR_H * sc };
    const mpBar: Box = { x: barX, y: hpBar.y + (BAR_H + 4) * sc, w: barW, h: BAR_H * sc };
    const xpBar: Box = { x: barX, y: bottom.y + bottom.h - 8 * sc, w: segmentWidth(width - barX - pad, sc), h: 3 * sc };
    const slotY = bottom.y + 5 * sc;
    const slotBoxes = Array.from({ length: slots }, (u, i): Box =>
        ({ x: slotX + i * (SLOT + SLOT_GAP) * sc, y: slotY, w: SLOT * sc, h: SLOT * sc }));
    const frames: Box[] = [];
    const fx = 4 * sc;
    const fy = top.h + 4 * sc;
    const raid = members > 4;
    for (let i = 0; i < members; i++) {
        if (raid) {
            const col = i % 2;
            const row = Math.floor(i / 2);
            frames.push({ x: fx + col * (RAID_W + 2) * sc, y: fy + row * (RAID_H + 2) * sc, w: RAID_W * sc, h: RAID_H * sc });
        } else {
            frames.push({ x: fx, y: fy + i * (FRAME_H + 3) * sc, w: FRAME_W * sc, h: FRAME_H * sc });
        }
    }
    const last = frames[frames.length - 1] as Box | undefined;
    return { top, bottom, hpBar, mpBar, xpBar, slots: slotBoxes, frames, leftBelow: last ? last.y + last.h + 6 * sc : fy + 6 * sc };
};

/** A width rounded down to whole segments, so a bar ends on a segment. */
export const segmentWidth = (width: number, sc: number): number => {
    const step = (SEGMENT + SEGMENT_GAP) * sc;
    return Math.max(step, Math.floor((width + SEGMENT_GAP * sc) / step) * step - SEGMENT_GAP * sc);
};

/** How many of a bar's segments are lit: at least one while the value is above zero. */
export const litSegments = (segments: number, part: number): number => part <= 0 ? 0 : Math.max(1, Math.round(segments * Math.min(1, part)));

/** 0-1 of a bar, safe for zero maximums. */
export const fraction = (value: number, max: number): number => max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;

export class FieldHud {

    constructor(private readonly game: DwGame) {}

    private shows(section: 'bars' | 'abilities' | 'party' | 'effects'): boolean {
        const ui = this.game.ui as Partial<DwGame['ui']> | undefined;
        return typeof ui?.hudShows !== 'function' || ui.hudShows(section);
    }

    /** Allies to show: the instance group during a run, else the open-world party. */
    members(): GroupMember[] {
        const g = this.game;
        if (typeof g.groups !== 'object') {
            return [];
        }
        try {
            return g.groups.battleMembers(!!g.ext.save.activeRun).filter((m) => !m.id.startsWith('peer:'));
        } catch {
            return [];
        }
    }

    /** Whether the bars are drawn (so the classic stat window can stay hidden). */
    get enabled(): boolean {
        return this.shows('bars');
    }

    /** The current layout, for the other HUD parts to move around. */
    layout(): FieldHudLayout {
        const g = this.game;
        return fieldHudLayout(g.getWidth(), g.getHeight(), g.scale, this.shows('party') ? this.members().length : 0);
    }

    private where(): string {
        const g = this.game;
        try {
            const map = g.getMap();
            const region = map.name === 'overworld' ? g.currentRegion() : undefined;
            return (region ? getRegion(region)?.name ?? '' : describeLocation(map.name, -1, -1, map.getProperty<string>('displayName', map.name)).label).toUpperCase();
        } catch {
            return '';
        }
    }

    private text(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, color: string, align: CanvasTextAlign = 'left', size = 5) {
        const sc = this.game.scale;
        ctx.font = `bold ${size * sc}px sans-serif`;
        ctx.textAlign = align;
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#000';
        ctx.strokeText(text, x, y);
        ctx.fillStyle = color;
        ctx.fillText(text, x, y);
    }

    private panel(ctx: CanvasRenderingContext2D, b: Box, edge: 'top' | 'bottom' | 'all') {
        const sc = this.game.scale;
        ctx.fillStyle = 'rgba(12, 10, 8, 0.86)';
        ctx.fillRect(b.x, b.y, b.w, b.h);
        ctx.fillStyle = '#b99a61';
        if (edge === 'all') {
            ctx.strokeStyle = '#b99a61';
            ctx.lineWidth = sc;
            ctx.strokeRect(b.x + sc / 2, b.y + sc / 2, b.w - sc, b.h - sc);
        } else {
            ctx.fillRect(b.x, edge === 'top' ? b.y : b.y + b.h - sc, b.w, sc);
        }
    }

    render(ctx: CanvasRenderingContext2D) {
        if (!this.enabled) {
            return;
        }
        const layout = this.layout();
        ctx.save();
        this.renderTop(ctx, layout.top);
        this.renderBottom(ctx, layout);
        if (this.shows('party')) {
            this.renderFrames(ctx, layout.frames);
        }
        if (this.shows('effects')) {
            this.renderEffects(ctx, layout);
        }
        ctx.restore();
    }

    private renderTop(ctx: CanvasRenderingContext2D, b: Box) {
        const g = this.game;
        const sc = g.scale;
        this.panel(ctx, b, 'bottom');
        const y = b.y + b.h / 2;
        this.text(ctx, this.where(), 6 * sc, y, '#e8d3a0');
        const story = g.story as Partial<typeof g.story> | undefined;
        if (typeof story?.clock === 'number') {
            const t = timeOfDay(story.clock);
            this.text(ctx, `DAY ${t.day}  ${String(t.hour).padStart(2, '0')}:${String(t.minute).padStart(2, '0')}  ${t.phase.toUpperCase()}`, b.w / 2, y, '#ffffff', 'center');
        }
        const tier = typeof g.ext === 'object' ? g.ext.save.worldTier : 1;
        const herbs = g.party.getInventory().getItems().filter((it) => it.name === 'Herb').length;
        this.text(ctx, `LV ${g.hero.level}   ${g.party.gold} G   HERB ${herbs}   WT ${tier}`, b.w - 6 * sc, y, '#ffd860', 'right');
    }

    /**
     * An 8-bit bar: a white frame around a black well, lit segments in the bar's colour with a
     * lighter top row, like the NES games drew them.
     */
    private segBar(ctx: CanvasRenderingContext2D, bar: Box, part: number, color: string, light: string) {
        const sc = this.game.scale;
        const step = (SEGMENT + SEGMENT_GAP) * sc;
        const segments = Math.round((bar.w + SEGMENT_GAP * sc) / step);
        const lit = litSegments(segments, part);
        ctx.fillStyle = '#fff';
        ctx.fillRect(bar.x - 2 * sc, bar.y - 2 * sc, bar.w + 4 * sc, bar.h + 4 * sc);
        ctx.fillStyle = '#000';
        ctx.fillRect(bar.x - sc, bar.y - sc, bar.w + 2 * sc, bar.h + 2 * sc);
        for (let i = 0; i < segments; i++) {
            const x = bar.x + i * step;
            ctx.fillStyle = i < lit ? color : '#202020';
            ctx.fillRect(x, bar.y, SEGMENT * sc, bar.h);
            if (i < lit && bar.h > 3 * sc) {
                ctx.fillStyle = light;
                ctx.fillRect(x, bar.y, SEGMENT * sc, sc);
            }
        }
    }

    private renderBottom(ctx: CanvasRenderingContext2D, layout: FieldHudLayout) {
        const g = this.game;
        const sc = g.scale;
        const hero = g.hero;
        const b = layout.bottom;
        // the window: black with the double white border of the game's text boxes
        drawClassicFrame(ctx, b.x, b.y, b.w, b.h, sc);
        const lh = g.stringHeight();
        const label = (text: string, bar: Box, color?: string) => {
            g.drawString(text, 8 * sc, bar.y + (bar.h - lh) / 2, color);
        };
        const number = (text: string, bar: Box, color?: string) => {
            g.drawString(text, bar.x + bar.w + 5 * sc, bar.y + (bar.h - lh) / 2, color);
        };
        const hp = fraction(hero.hp, hero.maxHp);
        // low health blinks red, as the old games warned
        const low = hp > 0 && hp <= 0.25;
        const blink = low && Math.floor((typeof performance === 'undefined' ? 0 : performance.now()) / 300) % 2 === 0;
        label('HP', layout.hpBar, low ? 'statDecrease' : undefined);
        this.segBar(ctx, layout.hpBar, hp, blink ? '#f8f8f8' : '#d82800', blink ? '#ffffff' : '#fc7460');
        number(`${hero.hp}/${hero.maxHp}`, layout.hpBar, low ? 'statDecrease' : undefined);
        label('MP', layout.mpBar);
        this.segBar(ctx, layout.mpBar, fraction(hero.mp, hero.maxMp), '#0058f8', '#6888fc');
        number(`${hero.mp}/${hero.maxMp}`, layout.mpBar);
        const base = xpForLevel(hero.level);
        const next = xpForLevel(hero.level + 1);
        label('XP', { ...layout.xpBar, y: layout.xpBar.y - 1 * sc, h: layout.xpBar.h + 2 * sc }, 'r8');
        this.segBar(ctx, layout.xpBar, fraction(hero.exp - base, next - base), '#f8b800', '#fce0a8');
        if (this.shows('abilities')) {
            const slots = hudAbilities(g);
            layout.slots.forEach((s, i) => {
                const a = slots[i] as typeof slots[number] | undefined;
                const ready = a?.state === 'ready';
                ctx.fillStyle = '#000';
                ctx.fillRect(s.x, s.y, s.w, s.h);
                ctx.strokeStyle = ready ? '#fff' : '#555';
                ctx.lineWidth = sc;
                ctx.strokeRect(s.x + sc / 2, s.y + sc / 2, s.w - sc, s.h - sc);
                this.text(ctx, String(a?.key ?? i + 1), s.x + 3 * sc, s.y + 3.5 * sc, '#f8b800', 'left', 4);
                if (a?.label) {
                    this.text(ctx, a.label.substring(0, 4).toUpperCase(), s.x + s.w / 2, s.y + s.h * 0.62, ready ? '#ffffff' : a.state === 'nomp' ? '#6888fc' : '#777777', 'center', 4);
                }
            });
        }
    }

    private renderFrames(ctx: CanvasRenderingContext2D, frames: Box[]) {
        const members = this.members();
        const sc = this.game.scale;
        const raid = members.length > 4;
        members.forEach((m, i) => {
            const f = frames[i] as Box | undefined;
            if (!f) {
                return;
            }
            this.panel(ctx, f, 'all');
            const roleColor = m.role === 'tank' ? '#7fb2ff' : m.role === 'healer' ? '#7fe08a' : '#ff8a6a';
            const pad = 2 * sc;
            const barH = raid ? 3 * sc : 4 * sc;
            const barY = f.y + f.h - pad - barH;
            const alive = m.hp > 0;
            ctx.fillStyle = '#2a0c0c';
            ctx.fillRect(f.x + pad, barY, f.w - 2 * pad, barH);
            ctx.fillStyle = alive ? '#3c9d3c' : '#444';
            ctx.fillRect(f.x + pad, barY, (f.w - 2 * pad) * fraction(m.hp, m.maxHp), barH);
            const tag = m.role === 'tank' ? 'T' : m.role === 'healer' ? 'H' : 'D';
            if (raid) {
                this.text(ctx, `${tag} ${m.name.substring(0, 7).toUpperCase()}`, f.x + pad, f.y + 3.5 * sc, alive ? roleColor : '#777777', 'left', 4);
            } else {
                this.text(ctx, `${tag} ${m.name.substring(0, 9).toUpperCase()}`, f.x + pad, f.y + 4 * sc, alive ? roleColor : '#777777', 'left', 5);
                this.text(ctx, `${getJob(m.job).name.substring(0, 7).toUpperCase()} ${m.level}`, f.x + f.w - pad, f.y + 4 * sc, '#cfc6b0', 'right', 4);
                this.text(ctx, alive ? `${m.hp}/${m.maxHp}` : 'DOWN', f.x + f.w / 2, barY + barH / 2, '#ffffff', 'center', 3.5);
            }
        });
    }

    private renderEffects(ctx: CanvasRenderingContext2D, layout: FieldHudLayout) {
        const sc = this.game.scale;
        const effects = hudEffects(this.game);
        const y = layout.bottom.y - 6 * sc;
        effects.slice(0, 6).forEach((e, i) => {
            const x = 3 * sc + i * 22 * sc;
            ctx.fillStyle = e.kind === 'buff' ? '#2e7d32' : e.kind === 'debuff' ? '#b23b3b' : '#6a3fa0';
            ctx.fillRect(x, y - 4 * sc, 20 * sc, 8 * sc);
            this.text(ctx, `${e.short} ${e.left}`, x + 10 * sc, y, '#ffffff', 'center', 3.5);
        });
    }
}
