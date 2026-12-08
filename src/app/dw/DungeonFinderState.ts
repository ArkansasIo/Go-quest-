import { BaseState } from './BaseState';
import { DwGame } from './DwGame';
import { drawClassicFrame } from './Bubble';
import { InfoBubble } from './InfoBubble';
import {
    FINDER_FILTERS, FINDER_TABS, FinderEntry, FinderFilter, completion, filterEntries, recommended, tabEntries,
} from './aelmoor/dungeonFinder';
import { instanceMapName } from './aelmoor/instanceMaps';
import { GROUP_FORMATS, SIZES_FOR } from './aelmoor/groups';
import { DIFFICULTIES, MAX_DIFFICULTY, MIN_DIFFICULTY, getDifficulty } from './systems/difficulty';
import { worldTierScaling } from './systems/instances';

const TEXT_GOLD = 'r8';
const TEXT_GREY = 'r1';
const KEY_Q = 81;
const KEY_E = 69;
const KEY_F = 70;
const KEY_R = 82;

interface Action {
    label: string;
    run: () => string | undefined;
}

/**
 * The Dungeon Finder screen: tabs for dungeons, raids, trials, towers and capstones with a
 * completion count each, a list on the left, the selected place's details on the right, the
 * difficulty in the title bar, and an action list to walk in, quick-run or go with a group.
 *
 * Keys: Q/E tab, F filter, LEFT/RIGHT difficulty, R recommended, Z choose, X back.
 */
export class DungeonFinderState extends BaseState {

    private tab = 0;
    private filter = 0;
    private index = 0;
    private scroll = 0;
    private actions?: Action[];
    private actionIndex = 0;
    private message = '';
    private messageTime = 0;

    constructor(game: DwGame, private readonly returnTo: BaseState) {
        super(game);
        this.jumpToRecommended(false);
    }

    private get filterId(): FinderFilter {
        return FINDER_FILTERS[this.filter].id;
    }

    private all(): FinderEntry[] {
        const ext = this.game.ext;
        return tabEntries(FINDER_TABS[this.tab].id, { heroLevel: this.game.hero.level, save: ext.save, difficulty: ext.difficulty });
    }

    private entries(): FinderEntry[] {
        return filterEntries(this.all(), this.filterId, this.game.currentRegion());
    }

    private get selected(): FinderEntry | undefined {
        const list = this.entries();
        return list[Math.min(this.index, list.length - 1)];
    }

    private say(text: string) {
        this.message = text;
        this.messageTime = 3000;
    }

    private jumpToRecommended(announce = true) {
        const list = this.entries();
        const rec = recommended(list, this.game.ext.difficulty);
        if (rec) {
            this.index = list.indexOf(rec);
            if (announce) {
                this.say(`Recommended: ${rec.name}.`);
            }
        } else if (announce) {
            this.say('Nothing here is open to thee yet.');
        }
    }

    /** Leaves the finder for the world, then does `then` (a fight or a map). Returns no message. */
    private leaveAnd(then: () => void): string {
        this.game.setState(this.returnTo);
        then();
        return '';
    }

    /** Starts the active run's next fight from the world. */
    private fight(): string {
        const ext = this.game.ext;
        const enc = ext.currentRunEncounter();
        if (!enc || !this.game.getEnemy(enc.enemy)) {
            ext.abandonRun();
            return 'The way is blocked.';
        }
        return this.leaveAnd(() => {
            this.game.startEncounter(enc.enemy, { bossId: enc.bossId, instance: true, ...enc.scale ? { scale: enc.scale } : {} });
        });
    }

    private actionsFor(entry: FinderEntry): Action[] {
        const game = this.game;
        const ext = game.ext;
        const busy = () => ext.save.activeRun && ext.save.activeRun.instanceId !== entry.id ? 'Finish or abandon thy current run first.' : undefined;
        const start = () => {
            if (ext.save.activeRun?.instanceId === entry.id) {
                return undefined;
            }
            const r = ext.startRun(entry.id, game.hero);
            return r.ok ? undefined : r.message;
        };
        const list: Action[] = [];
        if (entry.mapped) {
            list.push({ label: 'WALK IN', run: () => busy() ?? start() ?? this.leaveAnd(() => {
                game.loadMapAtEntry(instanceMapName(entry.id));
            }) });
        }
        list.push({ label: entry.mapped ? 'QUICK RUN' : 'ENTER', run: () => busy() ?? start() ?? this.fight() });
        if (entry.tab !== 'capstone') {
            for (const size of SIZES_FOR[entry.instance.kind]) {
                const f = GROUP_FORMATS[size];
                list.push({
                    label: `GROUP x${size} ${f.tanks}T${f.healers}H${f.dps}D`, run: () => {
                        const blocked = ext.save.activeRun ? 'Finish or abandon thy current run first.' : undefined;
                        if (blocked) {
                            return blocked;
                        }
                        const r = game.groups.startGroupRun(entry.id, size);
                        if (!r.ok) {
                            return r.message;
                        }
                        return entry.mapped ? this.leaveAnd(() => {
                            game.loadMapAtEntry(instanceMapName(entry.id));
                        }) : this.fight();
                    },
                });
            }
        }
        if (ext.save.activeRun) {
            list.push({ label: 'ABANDON CURRENT RUN', run: () => ext.abandonRun() });
        }
        list.push({ label: 'CANCEL', run: () => undefined });
        return list;
    }

    override update(delta: number) {
        this.handleDefaultKeys();
        this.messageTime = Math.max(0, this.messageTime - delta);
        const game = this.game;
        const im = game.inputManager;
        if (this.actions) {
            this.updateActions();
            return;
        }
        const count = this.entries().length;
        if (im.isKeyDown(KEY_Q, true) || im.isKeyDown(KEY_E, true)) {
            this.tab = (this.tab + (im.isKeyDown(KEY_Q) ? FINDER_TABS.length - 1 : 1)) % FINDER_TABS.length;
            this.scroll = 0;
            this.jumpToRecommended(false);
            game.audio.playSound('menu');
        } else if (im.isKeyDown(KEY_F, true)) {
            this.filter = (this.filter + 1) % FINDER_FILTERS.length;
            this.index = 0;
            this.scroll = 0;
            game.audio.playSound('menu');
        } else if (im.isKeyDown(KEY_R, true)) {
            this.jumpToRecommended();
        } else if (im.up(true) && count) {
            this.index = (this.index + count - 1) % count;
        } else if (im.down(true) && count) {
            this.index = (this.index + 1) % count;
        } else if (im.left(true) || im.right(true)) {
            const d = game.ext.difficulty + (im.left() ? -1 : 1);
            if (d >= MIN_DIFFICULTY && d <= MAX_DIFFICULTY) {
                game.ext.setDifficulty(d);
                game.audio.playSound('menu');
            }
        } else if (game.actionKeyPressed() || im.enter(true)) {
            const entry = this.selected;
            if (!entry) {
                game.audio.playSound('bump');
            } else if (entry.block && game.ext.save.activeRun?.instanceId !== entry.id) {
                game.audio.playSound('bump');
                this.say(entry.block);
            } else {
                game.audio.playSound('confirmation');
                this.actions = this.actionsFor(entry);
                this.actionIndex = 0;
            }
        } else if (game.cancelKeyPressed()) {
            game.audio.playSound('menu');
            game.setState(this.returnTo);
        }
    }

    private updateActions() {
        const game = this.game;
        const im = game.inputManager;
        const actions = this.actions!;
        if (im.up(true)) {
            this.actionIndex = (this.actionIndex + actions.length - 1) % actions.length;
        } else if (im.down(true)) {
            this.actionIndex = (this.actionIndex + 1) % actions.length;
        } else if (game.actionKeyPressed() || im.enter(true)) {
            const action = actions[this.actionIndex];
            this.actions = undefined;
            const result = action.run();
            if (result) {
                this.say(result);
            }
        } else if (game.cancelKeyPressed()) {
            game.audio.playSound('menu');
            this.actions = undefined;
        }
    }

    private drawTabs(x: number, y: number, w: number): number {
        const game = this.game;
        const ctx = game.getRenderingContext();
        const sc = game.scale;
        const lh = game.stringHeight();
        const h = lh * 2 + 10 * sc;
        const tw = (w - (FINDER_TABS.length - 1) * 2 * sc) / FINDER_TABS.length;
        const ext = game.ext;
        FINDER_TABS.forEach((tab, i) => {
            const tx = x + i * (tw + 2 * sc);
            const active = i === this.tab;
            ctx.fillStyle = active ? '#1c1c1c' : '#000';
            ctx.fillRect(tx, y, tw, h);
            ctx.strokeStyle = active ? '#fff' : '#555';
            ctx.lineWidth = active ? 2 * sc : sc;
            ctx.strokeRect(tx + sc / 2, y + sc / 2, tw - sc, h - sc);
            const done = completion(tabEntries(tab.id, { heroLevel: game.hero.level, save: ext.save, difficulty: ext.difficulty }));
            const max = Math.floor((tw - 6 * sc) / game.stringWidth('M'));
            const name = tab.name.substring(0, max);
            game.drawString(name, tx + (tw - game.stringWidth(name)) / 2, y + 4 * sc, active ? TEXT_GOLD : undefined);
            const count = `${done.cleared}/${done.total}`.substring(0, max);
            game.drawString(count, tx + (tw - game.stringWidth(count)) / 2, y + 6 * sc + lh, TEXT_GREY);
        });
        return h;
    }

    private drawList(x: number, y: number, w: number, h: number) {
        const game = this.game;
        const ctx = game.getRenderingContext();
        const sc = game.scale;
        const lh = game.stringHeight();
        drawClassicFrame(ctx, x, y, w, h, sc);
        const list = this.entries();
        const rowH = lh + 6 * sc;
        const top = y + 8 * sc;
        const header = `FILTER: ${FINDER_FILTERS[this.filter].name}  (${list.length})`;
        game.drawString(header, x + 8 * sc, top, 'blue');
        const listTop = top + lh + 8 * sc;
        const visible = Math.max(1, Math.floor((y + h - 8 * sc - listTop) / rowH));
        if (this.index < this.scroll) {
            this.scroll = this.index;
        } else if (this.index >= this.scroll + visible) {
            this.scroll = this.index - visible + 1;
        }
        if (!list.length) {
            game.drawString('NOTHING HERE.', x + 8 * sc, listTop, TEXT_GREY);
            return;
        }
        const rec = recommended(list, game.ext.difficulty);
        const cols = Math.floor((w - 16 * sc) / game.stringWidth('M'));
        list.slice(this.scroll, this.scroll + visible).forEach((e, i) => {
            const row = this.scroll + i;
            const ry = listTop + i * rowH;
            if (row === this.index) {
                ctx.fillStyle = '#2a2a2a';
                ctx.fillRect(x + 4 * sc, ry - 3 * sc, w - 8 * sc, rowH);
            }
            const mark = e === rec ? '>' : e.block ? '-' : e.clears ? '*' : '+';
            const level = `${e.level}`;
            const nameWidth = cols - 3 - level.length;
            const name = e.name.length > nameWidth ? e.name.substring(0, nameWidth) : e.name.padEnd(nameWidth);
            const color = e === rec ? TEXT_GOLD : e.block ? TEXT_GREY : row === this.index ? undefined : e.clears ? undefined : 'blue';
            game.drawString(`${mark} ${name} ${level}`, x + 8 * sc, ry, color);
        });
        if (list.length > visible) {
            // a scroll bar down the right edge
            const barTop = listTop;
            const barH = visible * rowH;
            ctx.fillStyle = '#333';
            ctx.fillRect(x + w - 6 * sc, barTop, 2 * sc, barH);
            ctx.fillStyle = '#fff';
            ctx.fillRect(x + w - 6 * sc, barTop + barH * this.scroll / list.length, 2 * sc, Math.max(4 * sc, barH * visible / list.length));
        }
    }

    private drawDetails(x: number, y: number, w: number, h: number) {
        const game = this.game;
        const ctx = game.getRenderingContext();
        const sc = game.scale;
        const lh = game.stringHeight();
        drawClassicFrame(ctx, x, y, w, h, sc);
        const e = this.selected;
        const cols = Math.max(8, Math.floor((w - 16 * sc) / game.stringWidth('M')));
        const bottom = y + h - 8 * sc;
        let cy = y + 8 * sc;
        const put = (text: string, color?: string) => {
            for (const part of InfoBubble.wrap(text, cols)) {
                if (cy + lh > bottom) {
                    return;
                }
                game.drawString(part, x + 8 * sc, cy, color);
                cy += lh + 3 * sc;
            }
        };
        if (!e) {
            put('NOTHING MATCHES THIS FILTER.', TEXT_GREY);
            return;
        }
        const ext = game.ext;
        const diff = getDifficulty(ext.difficulty);
        const rec = recommended(this.entries(), ext.difficulty);
        if (e === rec) {
            put('RECOMMENDED', TEXT_GOLD);
        }
        put(e.name);
        put(`${FINDER_TABS[this.tab].name.replace(/S$/, '')}  LEVEL ${e.level}`, TEXT_GREY);
        put(e.regionName, 'blue');
        cy += 3 * sc;
        const boss = e.bossName.toUpperCase();
        put(e.tab === 'tower' ? `${e.stages} FLOORS, THEN ${boss}` : e.stages ? `${e.stages} GUARDIANS, THEN ${boss}` : `ONE FIGHT: ${boss}`);
        if (e.tab === 'capstone') {
            put(e.clears ? 'CLEARED: ITS WORLD TIER IS OPEN.' : 'FIRST CLEAR OPENS THE NEXT WORLD TIER.', e.clears ? 'statIncrease' : undefined);
        } else {
            const gold = Math.round(e.chest * diff.reward * worldTierScaling(ext.save.worldTier).rewardMult);
            put(e.clearedOn.includes(diff.level) ? `${diff.name} CHEST TAKEN` : `${diff.name} FIRST CLEAR: ${gold} GOLD`, e.clearedOn.includes(diff.level) ? TEXT_GREY : 'statIncrease');
            if (diff.dropRarity) {
                put('GEAR DROP ON EVERY CLEAR', 'statIncrease');
            }
            cy += 3 * sc;
            put(`CLEARS ${e.clears}   BEST ${e.best ? getDifficulty(e.best).name : 'NONE'}`);
            // a box for each difficulty, filled once cleared on it
            const box = 8 * sc;
            if (cy + box + lh <= bottom) {
                DIFFICULTIES.forEach((d, i) => {
                    const bx = x + 8 * sc + i * (box + 4 * sc);
                    ctx.strokeStyle = d.level === diff.level ? '#f8d878' : '#888';
                    ctx.lineWidth = sc;
                    ctx.strokeRect(bx + sc / 2, cy + sc / 2, box - sc, box - sc);
                    if (e.clearedOn.includes(d.level)) {
                        ctx.fillStyle = '#fff';
                        ctx.fillRect(bx + 2 * sc, cy + 2 * sc, box - 4 * sc, box - 4 * sc);
                    }
                });
                game.drawString('1-5', x + 8 * sc + 5 * (box + 4 * sc) + 2 * sc, cy + (box - lh) / 2, TEXT_GREY);
                cy += box + 6 * sc;
            }
        }
        cy += 3 * sc;
        const run = ext.save.activeRun;
        if (run?.instanceId === e.id) {
            put('THY RUN IS HERE: Z TO CONTINUE.', TEXT_GOLD);
        } else if (e.block) {
            put(e.block.toUpperCase(), 'statDecrease');
        } else {
            put('Z: ENTER', 'statIncrease');
        }
        if (this.actions) {
            this.drawActions(x + 6 * sc, y + h - 6 * sc, w - 12 * sc);
        }
    }

    /** The action list, framed, at the bottom of the details panel. */
    private drawActions(x: number, bottomY: number, w: number) {
        const game = this.game;
        const ctx = game.getRenderingContext();
        const sc = game.scale;
        const lh = game.stringHeight();
        const actions = this.actions!;
        const rowH = lh + 5 * sc;
        const h = actions.length * rowH + 12 * sc;
        const y = bottomY - h;
        drawClassicFrame(ctx, x, y, w, h, sc);
        actions.forEach((a, i) => {
            const label = `${i === this.actionIndex ? '>' : ' '}${a.label}`.substring(0, Math.floor((w - 12 * sc) / game.stringWidth('M')));
            game.drawString(label, x + 6 * sc, y + 6 * sc + i * rowH, i === this.actionIndex ? TEXT_GOLD : undefined);
        });
    }

    override render(ctx: CanvasRenderingContext2D) {
        const game = this.game;
        const sc = game.scale;
        const w = game.getWidth();
        const h = game.getHeight();
        const lh = game.stringHeight();
        const m = 4 * sc;
        const barH = lh + 10 * sc;
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, w, h);

        drawClassicFrame(ctx, m, m, w - 2 * m, barH, sc);
        const ty = m + (barH - lh) / 2;
        game.drawString('DUNGEON FINDER', m + 10 * sc, ty, 'blue');
        const diff = getDifficulty(game.ext.difficulty);
        const right = `< ${diff.level} ${diff.name} >  WORLD TIER ${game.ext.save.worldTier}`;
        game.drawString(right, w - m - 10 * sc - game.stringWidth(right), ty, TEXT_GOLD);

        const top = m + barH + m;
        const tabH = this.drawTabs(m, top, w - 2 * m);
        const panelTop = top + tabH + m;
        const panelBottom = h - m - barH - m;
        const listW = Math.round((w - 3 * m) * 0.55);
        this.drawList(m, panelTop, listW, panelBottom - panelTop);
        this.drawDetails(2 * m + listW, panelTop, w - 3 * m - listW, panelBottom - panelTop);

        drawClassicFrame(ctx, m, h - m - barH, w - 2 * m, barH, sc);
        const by = h - m - barH + (barH - lh) / 2;
        const help = this.actions ? 'UP/DOWN CHOOSE  Z OK  X BACK' : 'Q/E TAB F FILTER </> DIFF R BEST Z GO X BACK';
        const text = this.messageTime > 0 ? this.message.toUpperCase() : help;
        game.drawString(text.substring(0, Math.floor((w - 2 * m - 20 * sc) / game.stringWidth('M'))), m + 10 * sc, by,
            this.messageTime > 0 ? TEXT_GOLD : undefined);
    }
}
