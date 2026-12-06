/**
 * The modern HUD (docs/REMAINING_SYSTEMS.md): an optional overlay beside the game canvas with the
 * hero's portrait line (name, tag, level), HP, MP and XP bars, gold, location, party frames and
 * the tracked quest. The canvas game is untouched; this only reads its state twice a second.
 * Turn it on in INTERFACE & STORY.
 */
import type { DwGame } from './DwGame';
import { xpForLevel } from './systems/progression';
import { describeLocation, getRegion } from './systems/world';
import { ZONE_LABEL } from './systems/pvpRules';
import { EFFECTS } from './systems/effects';
import type { HudSection } from './UiSystems';
import type { SkillBarSlot } from './BattleState';

/** One effect badge on the HUD. */
export interface HudEffect {
    name: string;
    short: string;
    kind: 'buff' | 'debuff' | 'condition';
    description: string;
    left: number;
    unit: 'turns' | 'steps';
}

export type HudAbility = SkillBarSlot;

const STATE_TEXT: Record<SkillBarSlot['state'], string> = {
    empty: 'empty', ready: 'ready', used: 'used this battle', nomp: 'not enough MP',
};

const shortName = (name: string): string => {
    const words = name.split(/\s+/).filter(Boolean);
    return (words.length > 1 ? words.map((w) => w[0]).join('') : name).substring(0, 3);
};

/** The hero's effects now: battle effects with turns left, else the walking buffs with steps left. */
export const hudEffects = (g: DwGame): HudEffect[] => {
    const battle = g.state as unknown as { heroEffectList?: () => readonly { id: string; turns: number }[] } | undefined;
    if (typeof battle?.heroEffectList === 'function') {
        return battle.heroEffectList().filter((e) => !!EFFECTS[e.id]).map((e) => {
            const d = EFFECTS[e.id];
            return { name: d.name, short: shortName(d.name), kind: d.kind, description: d.description, left: e.turns, unit: 'turns' };
        });
    }
    const out: HudEffect[] = [];
    const walk = (name: string, description: string, left: number) => {
        if (left > 0) {
            out.push({ name, short: shortName(name), kind: 'buff', description, left, unit: 'steps' });
        }
    };
    if (typeof g.getWardSteps === 'function') {
        walk('WARD', 'Weak monsters keep away.', g.getWardSteps());
    }
    if (typeof g.getGlowSteps === 'function') {
        walk('TORCHLIGHT', 'Lights dark places.', g.getGlowSteps());
    }
    if (typeof g.getGraceSteps === 'function') {
        walk('SPIRIT WARD', 'No random monsters after resurrecting.', g.getGraceSteps());
    }
    return out;
};

/** The SKILL BAR keys: their state in battle, or what they hold while walking. */
export const hudAbilities = (g: DwGame): HudAbility[] => {
    const battle = g.state as unknown as { barSlotStates?: () => SkillBarSlot[] } | undefined;
    if (typeof battle?.barSlotStates === 'function') {
        return battle.barSlotStates();
    }
    const bar = typeof g.combatPlus === 'object' && g.story ? g.combatPlus.state.bar : [];
    return Array.from({ length: 8 }, (u, i): HudAbility => {
        const slot = bar[i];
        return slot ? { key: i + 1, label: g.combatPlus.slotLabel(slot), state: 'ready' } : { key: i + 1, label: '', state: 'empty' };
    });
};

const bar = (label: string, color: string): { row: HTMLDivElement; fill: HTMLDivElement; text: HTMLSpanElement } => {
    const row = document.createElement('div');
    row.style.cssText = 'position:relative;height:14px;background:#222;border:1px solid #555;margin:3px 0;';
    const fill = document.createElement('div');
    fill.style.cssText = `height:100%;width:0;background:${color};transition:width .3s;`;
    fill.className = 'aelmoor-bar-fill';
    const text = document.createElement('span');
    text.style.cssText = 'position:absolute;inset:0;font:10px/14px monospace;color:#fff;text-align:center;text-shadow:0 1px 1px #000;';
    text.textContent = label;
    row.append(fill, text);
    return { row, fill, text };
};

export class ModernHud {
    private root?: HTMLDivElement;
    private timer?: ReturnType<typeof setInterval>;
    private parts?: {
        head: HTMLDivElement; hp: ReturnType<typeof bar>; mp: ReturnType<typeof bar>; xp: ReturnType<typeof bar>;
        info: HTMLDivElement; party: HTMLDivElement; quest: HTMLDivElement; effects: HTMLDivElement; abilities: HTMLDivElement;
    };

    constructor(private readonly game: DwGame) {}

    get enabled(): boolean {
        return !!this.timer;
    }

    setEnabled(on: boolean) {
        if (typeof document === 'undefined') {
            return;
        }
        if (!on) {
            if (this.timer) {
                clearInterval(this.timer);
            }
            this.timer = undefined;
            this.root?.remove();
            this.root = undefined;
            return;
        }
        if (this.timer) {
            return;
        }
        this.build();
        this.update();
        this.timer = setInterval(() => {
            this.update();
        }, 500);
    }

    private build() {
        const root = document.createElement('div');
        root.setAttribute('aria-label', 'Hero status');
        root.style.cssText = 'position:fixed;width:200px;padding:8px;background:rgba(12,10,8,0.9);border:2px solid #8c6a2c;border-radius:6px;' +
            'color:#eee;font:12px/1.3 monospace;z-index:800;pointer-events:none;zoom:var(--aelmoor-ui-zoom,1);';
        const head = document.createElement('div');
        head.style.cssText = 'font-weight:bold;color:#ffd860;';
        const hp = bar('HP', '#c0392b');
        const mp = bar('MP', '#2e6fd8');
        const xp = bar('XP', '#9b59b6');
        const info = document.createElement('div');
        info.style.cssText = 'margin-top:4px;';
        const party = document.createElement('div');
        party.style.cssText = 'margin-top:6px;border-top:1px solid #444;padding-top:4px;';
        const quest = document.createElement('div');
        quest.style.cssText = 'margin-top:6px;border-top:1px solid #444;padding-top:4px;color:#ffd860;';
        // icon rows take the pointer so their tooltips work; the rest of the HUD lets clicks through
        const effects = document.createElement('div');
        effects.setAttribute('aria-label', 'Effects');
        effects.style.cssText = 'margin-top:6px;display:flex;flex-wrap:wrap;gap:3px;pointer-events:auto;';
        const abilities = document.createElement('div');
        abilities.setAttribute('aria-label', 'Skill bar');
        abilities.style.cssText = 'margin-top:6px;display:grid;grid-template-columns:repeat(4,1fr);gap:3px;pointer-events:auto;';
        root.append(head, hp.row, mp.row, xp.row, info, effects, abilities, party, quest);
        document.body.appendChild(root);
        this.root = root;
        this.parts = { head, hp, mp, xp, info, party, quest, effects, abilities };
    }

    private place() {
        const canvas = (this.game as Partial<DwGame>).canvas;
        if (!this.root || !canvas) {
            return;
        }
        const r = canvas.getBoundingClientRect();
        const left = r.right + 10 + 200 < window.innerWidth ? r.right + 10 : Math.max(4, r.left - 214);
        this.root.style.left = `${left}px`;
        this.root.style.top = `${Math.max(4, r.top)}px`;
    }

    private update() {
        const p = this.parts;
        const g = this.game;
        const story = g.story as Partial<typeof g.story> | undefined;
        if (!p || !this.root) {
            return;
        }
        this.root.style.display = story?.flags ? 'block' : 'none';
        if (!story?.flags) {
            return;
        }
        this.place();
        const h = g.hero;
        const set = (b: ReturnType<typeof bar>, label: string, cur: number, max: number) => {
            b.fill.style.width = `${Math.max(0, Math.min(100, max ? cur / max * 100 : 0))}%`;
            b.text.textContent = `${label} ${cur}/${max}`;
        };
        p.head.textContent = `${g.heroTag()}  LV ${h.level}`;
        set(p.hp, 'HP', h.hp, h.maxHp);
        set(p.mp, 'MP', h.mp, h.maxMp);
        const base = xpForLevel(h.level);
        const next = xpForLevel(h.level + 1);
        set(p.xp, 'XP', Math.max(0, h.exp - base), Math.max(1, next - base));
        let where = '';
        try {
            const map = g.getMap();
            const region = map.name === 'overworld' ? g.currentRegion() : undefined;
            where = region ? getRegion(region)?.name ?? '' : describeLocation(map.name, -1, -1, map.getProperty<string>('displayName', map.name)).label;
        } catch {
            where = '';
        }
        const pvp = typeof g.social === 'object' ? this.pvpLine() : '';
        p.info.textContent = `${g.party.gold} gold  ${where}${pvp ? `\n${pvp}` : ''}`.trim();
        p.info.style.whiteSpace = 'pre-line';
        const shows = (sec: HudSection) => typeof g.ui !== 'object' || g.ui.hudShows(sec);
        const tips = shows('tooltips');
        p.effects.style.display = shows('effects') ? 'flex' : 'none';
        p.abilities.style.display = shows('abilities') ? 'grid' : 'none';
        p.party.style.display = shows('party') ? 'block' : 'none';
        p.quest.style.display = shows('quest') ? 'block' : 'none';
        this.renderBadges(p.effects, hudEffects(g), tips);
        this.renderAbilities(p.abilities, hudAbilities(g), tips);
        this.renderParty(p.party);
        const q = typeof g.ui === 'object' ? g.ui.trackedQuests()[0] : undefined;
        p.quest.textContent = q ? q.title : '';
    }

    private renderBadges(el: HTMLDivElement, effects: HudEffect[], tips: boolean) {
        el.replaceChildren(...effects.map((e) => {
            const b = document.createElement('span');
            const color = e.kind === 'buff' ? '#2e7d32' : e.kind === 'debuff' ? '#b23b3b' : '#6a3fa0';
            b.style.cssText = `display:inline-block;min-width:26px;padding:1px 3px;background:${color};border:1px solid #000;border-radius:3px;` +
                'font:9px/12px monospace;color:#fff;text-align:center;';
            b.textContent = `${e.short} ${e.left}`;
            b.setAttribute('aria-label', `${e.name}: ${e.description} (${e.left} ${e.unit} left)`);
            if (tips) {
                b.title = `${e.name}\n${e.description}\n${e.left} ${e.unit} left`;
            }
            return b;
        }));
    }

    private renderAbilities(el: HTMLDivElement, slots: HudAbility[], tips: boolean) {
        el.replaceChildren(...slots.map((a) => {
            const b = document.createElement('span');
            const ready = a.state === 'ready';
            b.style.cssText = `display:block;padding:1px 2px;border:1px solid ${ready ? '#b99a61' : '#444'};background:#1a1612;` +
                `font:9px/11px monospace;color:${ready ? '#fff' : a.state === 'nomp' ? '#6a8fd0' : '#777'};overflow:hidden;white-space:nowrap;`;
            b.textContent = `${a.key} ${a.label ? a.label.substring(0, 6) : '-'}`;
            const detail = a.label ? `${a.label}${a.cost !== undefined ? `, ${a.cost} MP` : ''}: ${STATE_TEXT[a.state]}` : 'Empty. Fill it in COMBAT & PROGRESS > SKILL BAR.';
            b.setAttribute('aria-label', `Key ${a.key}: ${detail}`);
            if (tips) {
                b.title = `Key ${a.key}\n${detail}`;
            }
            return b;
        }));
    }

    private renderParty(el: HTMLDivElement) {
        const g = this.game;
        const party = typeof g.groups === 'object' ? g.groups.party : [];
        if (!party.length) {
            el.textContent = 'Solo';
            return;
        }
        el.replaceChildren(...party.map((m) => {
            const row = bar('', m.hp > 0 ? '#3c9d3c' : '#444');
            row.row.style.height = '12px';
            row.text.style.lineHeight = '12px';
            row.fill.style.width = `${Math.max(0, Math.min(100, m.maxHp ? m.hp / m.maxHp * 100 : 0))}%`;
            row.text.textContent = `${m.name} ${m.hp}/${m.maxHp}`;
            return row.row;
        }));
    }

    /** "WAR MODE - CONTESTED" when the hero can be attacked, so PvP risk is always visible. */
    private pvpLine(): string {
        const zone = this.game.social.currentZone();
        const war = this.game.social.state.warMode;
        if (zone === 'hostile') {
            return 'PVP: HOSTILE ZONE';
        }
        return war ? `WAR MODE: ${ZONE_LABEL[zone]}` : '';
    }
}
