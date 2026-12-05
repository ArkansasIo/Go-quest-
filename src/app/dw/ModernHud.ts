/**
 * The modern HUD (docs/REMAINING_SYSTEMS.md): an optional overlay beside the game canvas with the
 * hero's portrait line (name, tag, level), HP, MP and XP bars, gold, location, party frames and
 * the tracked quest. The canvas game is untouched; this only reads its state twice a second.
 * Turn it on in INTERFACE & STORY.
 */
import type { DwGame } from './DwGame';
import { xpForLevel } from './systems/progression';
import { describeLocation, getRegion } from './systems/world';

const bar = (label: string, color: string): { row: HTMLDivElement; fill: HTMLDivElement; text: HTMLSpanElement } => {
    const row = document.createElement('div');
    row.style.cssText = 'position:relative;height:16px;background:linear-gradient(180deg,#100f19,#241b25);border:1px solid #8b7048;box-shadow:inset 0 0 0 1px #30263a;margin:4px 0;image-rendering:pixelated;';
    const fill = document.createElement('div');
    fill.style.cssText = `height:100%;width:0;background:linear-gradient(180deg,${color},#241b25);border-right:1px solid #f6d58a;transition:width .3s;`;
    const text = document.createElement('span');
    text.style.cssText = 'position:absolute;inset:0;font:bold 10px/16px monospace;color:#fff4d1;text-align:center;text-shadow:1px 1px #120d18,-1px 0 #120d18;letter-spacing:.3px;';
    text.textContent = label;
    row.append(fill, text);
    return { row, fill, text };
};

export class ModernHud {
    private root?: HTMLDivElement;
    private timer?: ReturnType<typeof setInterval>;
    private parts?: {
        head: HTMLDivElement; hp: ReturnType<typeof bar>; mp: ReturnType<typeof bar>; xp: ReturnType<typeof bar>;
        info: HTMLDivElement; party: HTMLDivElement; quest: HTMLDivElement;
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
        root.style.cssText = 'position:fixed;width:208px;padding:9px;background:linear-gradient(145deg,rgba(18,15,27,.97),rgba(35,24,31,.97));border:3px solid #9c7946;outline:1px solid #2c2232;box-shadow:inset 0 0 0 2px #47364a,0 5px 18px #090713b8;' +
            'color:#f3e5c5;font:12px/1.35 monospace;z-index:800;pointer-events:none;image-rendering:pixelated;';
        const head = document.createElement('div');
        head.style.cssText = 'font-weight:bold;color:#ffe39a;border-bottom:2px solid #7b5a36;padding:0 0 5px;margin-bottom:5px;text-shadow:2px 2px #26152a;letter-spacing:.5px;';
        const hp = bar('HP', '#c0392b');
        const mp = bar('MP', '#2e6fd8');
        const xp = bar('XP', '#9b59b6');
        const info = document.createElement('div');
        info.style.cssText = 'margin-top:5px;color:#d6c8a7;text-shadow:1px 1px #100c16;';
        const party = document.createElement('div');
        party.style.cssText = 'margin-top:7px;border-top:2px solid #69503b;padding-top:5px;color:#b9d6c0;';
        const quest = document.createElement('div');
        quest.style.cssText = 'margin-top:7px;border-top:2px solid #69503b;padding-top:5px;color:#ffe39a;text-shadow:1px 1px #201322;';
        root.append(head, hp.row, mp.row, xp.row, info, party, quest);
        document.body.appendChild(root);
        this.root = root;
        this.parts = { head, hp, mp, xp, info, party, quest };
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
        p.info.textContent = `${g.party.gold} gold  ${where}`.trim();
        const party = typeof g.groups === 'object' ? g.groups.party : [];
        p.party.textContent = party.length ? party.map((m) => `${m.name} ${m.hp}/${m.maxHp}`).join('\n') : 'Solo';
        p.party.style.whiteSpace = 'pre-line';
        const q = typeof g.ui === 'object' ? g.ui.trackedQuests()[0] : undefined;
        p.quest.textContent = q ? q.title : '';
    }
}
