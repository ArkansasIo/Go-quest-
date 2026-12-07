/**
 * The field HUD drawn on the game canvas, laid out like an ARPG's with MMO party frames:
 *
 * - **Top bar:** where the hero is, the day and time, then level, gold and world tier.
 * - **Bottom bar:** a health orb on the left and a mana orb on the right, the eight SKILL BAR
 *   keys between them, the hero's herbs, and the experience bar along its top edge.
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
import { timeOfDay } from './aelmoor/features';
import { getJob } from './systems/jobs';
import { describeLocation, getRegion } from './systems/world';
import { xpForLevel } from './systems/progression';

/** Heights and sizes in game pixels (multiply by the scale). */
export const TOP_BAR = 10;
export const BOTTOM_BAR = 30;
export const ORB_RADIUS = 22;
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
    hpOrb: { x: number; y: number; r: number };
    mpOrb: { x: number; y: number; r: number };
    slots: Box[];
    frames: Box[];
    /** Where the left-side text (quest tracker) can start below the frames. */
    leftBelow: number;
}

/** Where every part of the HUD goes on a canvas, for a party of `members` allies. */
export const fieldHudLayout = (width: number, height: number, sc: number, members: number, slots = 8): FieldHudLayout => {
    const top: Box = { x: 0, y: 0, w: width, h: TOP_BAR * sc };
    const r = ORB_RADIUS * sc;
    const bottom: Box = { x: 2 * r + 6 * sc, y: height - BOTTOM_BAR * sc, w: width - 2 * (2 * r + 6 * sc), h: BOTTOM_BAR * sc };
    const hpOrb = { x: 3 * sc + r, y: height - 3 * sc - r, r };
    const mpOrb = { x: width - 3 * sc - r, y: height - 3 * sc - r, r };
    const slotW = slots * SLOT * sc + (slots - 1) * SLOT_GAP * sc;
    const slotY = bottom.y + bottom.h - SLOT * sc - 4 * sc;
    const slotBoxes = Array.from({ length: slots }, (u, i): Box =>
        ({ x: bottom.x + (bottom.w - slotW) / 2 + i * (SLOT + SLOT_GAP) * sc, y: slotY, w: SLOT * sc, h: SLOT * sc }));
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
    return { top, bottom, hpOrb, mpOrb, slots: slotBoxes, frames, leftBelow: last ? last.y + last.h + 6 * sc : fy + 6 * sc };
};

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
        this.text(ctx, `LV ${g.hero.level}   ${g.party.gold} G   WT ${tier}`, b.w - 6 * sc, y, '#ffd860', 'right');
    }

    private orb(ctx: CanvasRenderingContext2D, o: { x: number; y: number; r: number }, part: number, color: [ string, string ], label: string) {
        const sc = this.game.scale;
        ctx.save();
        ctx.beginPath();
        ctx.arc(o.x, o.y, o.r, 0, Math.PI * 2);
        ctx.fillStyle = '#0b0a09';
        ctx.fill();
        ctx.clip();
        // the liquid, filled from the bottom
        const top = o.y + o.r - 2 * o.r * part;
        const fill = ctx.createLinearGradient(0, o.y - o.r, 0, o.y + o.r);
        fill.addColorStop(0, color[0]);
        fill.addColorStop(1, color[1]);
        ctx.fillStyle = fill;
        ctx.fillRect(o.x - o.r, top, 2 * o.r, o.y + o.r - top);
        // a glassy highlight
        ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
        ctx.beginPath();
        ctx.ellipse(o.x - o.r * 0.3, o.y - o.r * 0.45, o.r * 0.45, o.r * 0.25, -0.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        ctx.beginPath();
        ctx.arc(o.x, o.y, o.r, 0, Math.PI * 2);
        ctx.lineWidth = 2 * sc;
        ctx.strokeStyle = '#b99a61';
        ctx.stroke();
        this.text(ctx, label, o.x, o.y, '#ffffff', 'center', 5);
    }

    private renderBottom(ctx: CanvasRenderingContext2D, layout: FieldHudLayout) {
        const g = this.game;
        const sc = g.scale;
        const hero = g.hero;
        const b = layout.bottom;
        this.panel(ctx, b, 'top');
        // experience along the top edge of the bar
        const base = xpForLevel(hero.level);
        const next = xpForLevel(hero.level + 1);
        const xp = fraction(hero.exp - base, next - base);
        ctx.fillStyle = '#2a2418';
        ctx.fillRect(b.x, b.y + sc, b.w, 2 * sc);
        ctx.fillStyle = '#d8b04a';
        ctx.fillRect(b.x, b.y + sc, b.w * xp, 2 * sc);
        if (this.shows('abilities')) {
            const slots = hudAbilities(g);
            layout.slots.forEach((s, i) => {
                const a = slots[i] as typeof slots[number] | undefined;
                const ready = a?.state === 'ready';
                ctx.fillStyle = '#16120e';
                ctx.fillRect(s.x, s.y, s.w, s.h);
                ctx.strokeStyle = ready ? '#b99a61' : '#4a4038';
                ctx.lineWidth = sc;
                ctx.strokeRect(s.x + sc / 2, s.y + sc / 2, s.w - sc, s.h - sc);
                this.text(ctx, String(a?.key ?? i + 1), s.x + 3 * sc, s.y + 3.5 * sc, '#e8d3a0', 'left', 4);
                if (a?.label) {
                    this.text(ctx, a.label.substring(0, 4).toUpperCase(), s.x + s.w / 2, s.y + s.h * 0.62, ready ? '#ffffff' : a.state === 'nomp' ? '#6a8fd0' : '#777777', 'center', 4);
                }
            });
        }
        // herbs, by the health orb
        const herbs = g.party.getInventory().getItems().filter((it) => it.name === 'Herb').length;
        this.text(ctx, `HERB x${herbs}`, b.x + 6 * sc, b.y + b.h / 2 + sc, herbs ? '#7fe08a' : '#777777');
        this.text(ctx, `MP ${hero.mp}/${hero.maxMp}`, b.x + b.w - 6 * sc, b.y + b.h / 2 + sc, '#9fc0ff', 'right');
        this.orb(ctx, layout.hpOrb, fraction(hero.hp, hero.maxHp), [ '#e04848', '#6a0c0c' ], `${hero.hp}/${hero.maxHp}`);
        this.orb(ctx, layout.mpOrb, fraction(hero.mp, hero.maxMp), [ '#5a8cff', '#0c1a6a' ], `${hero.mp}/${hero.maxMp}`);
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
        const y = layout.hpOrb.y - layout.hpOrb.r - 8 * sc;
        effects.slice(0, 6).forEach((e, i) => {
            const x = 3 * sc + i * 22 * sc;
            ctx.fillStyle = e.kind === 'buff' ? '#2e7d32' : e.kind === 'debuff' ? '#b23b3b' : '#6a3fa0';
            ctx.fillRect(x, y - 4 * sc, 20 * sc, 8 * sc);
            this.text(ctx, `${e.short} ${e.left}`, x + 10 * sc, y, '#ffffff', 'center', 3.5);
        });
    }
}
