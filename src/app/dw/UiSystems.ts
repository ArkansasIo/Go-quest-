/**
 * Part 4 of the backlog in the game: the quest tracker and markers, the minimap, item compare
 * and the loot filter, core key remapping and gamepads, save export and import, the tutorial,
 * dialogue choices, cutscenes, the appearance editor, photo mode, the lore codex and menu
 * languages. See aelmoor/interfaceKit.ts.
 */
import { SCENE_FOR_SHOT, drawScene, preloadScenes, sceneImage } from './sceneArt';
import { FieldHud } from './FieldHud';
import {
    COLOR_MODES, ColorMode, DISPLAY_SIZES, DisplaySize, canvasFilterCss, displayWidthCss, ensureColorFilters, isColorMode, isDisplaySize,
} from './aelmoor/accessibility';
import type { DwGame } from './DwGame';
import { AccountState, accountStore } from './AccountState';
import { logout as clearLocalAccountSession } from './aelmoor/accounts';
import { CLOUD_SLOTS, CloudSlot, RealmClient } from './net/realmClient';
import { MenuInfo, MenuItem, MenuNodeFactory, MenuResult } from './ExtMenu';
import { playSfx } from './AudioDirector';
import { StatMods, SUBSTATS } from './systems/stats';
import { biomeForLocation, getLandmarks, getRegion, getWorldData, landmarkForMap } from './systems/world';
import { GearSlot, OwnedGear, gearTable } from './aelmoor/gearSystem';
import { currentMainQuests, getQuest, QuestDef , actDone, campaign } from './aelmoor/quests';
import { sellPrice } from './aelmoor/vendors';
import { rarityName } from './aelmoor/rarity';
import { AdventureLog, encodeSharedStashBackup, getSaveSlots, saveAdventureLog } from './AdventureLog';
import { openSharedStashRestore } from './SharedStashBackup';
import { closePanel, openPanel, panelOpen } from './multiplayer/overlay';
import { keyCodeFromCode } from './aelmoor/keybinds';
import { controllers } from './engine/systems/input/Controllers';
import { PAD_ACTIONS, PAD_LAYOUT, REMAPPABLE_BUTTONS, RIGHT_STICK, buttonName, padAction, swapConfirmCancel } from './engine/systems/input/controllerMaps';
import {
    AURAS, BIOME_COLORS, BLOCKED_COLOR, CORE_CONTROLS, CORE_KEYCODE, CUTSCENES, CoreControl, Cutscene, CutsceneShot, DIALOGUES, HERO_LOOKS, LANGUAGES, LOOT_FILTERS,
    LORE, PHOTO_FILTERS, TUTORIAL, WATER_COLOR, alignmentMods, alignmentName, arrowTo, decodeSave, encodeSave, getUiLanguage, keepLoot,
    keyName, loreUnlocked, modsDiff, remapTable, setUiLanguage,
} from './aelmoor/interfaceKit';
import { CAMPAIGN_CUTSCENES } from './aelmoor/campaignCutscenes';
import { ARRIVED_TILES, CompassCandidate, compassCaption, compassReading, pickCompassQuest } from './aelmoor/questCompass';
import { CutsceneContext, EXPANSION_CUTSCENES, cutsceneDue } from './aelmoor/expansionCutscenes';
import { cutsceneVoiceLine } from './aelmoor/voiceover';

const info = (title: string | undefined, ...lines: string[]): MenuInfo => ({ title, lines });
const item = (label: string, run: () => MenuResult, color?: string): MenuItem => ({ label, run, color });
const pad = (text: string, width: number): string => text.length >= width ? text.substring(0, width) : text + ' '.repeat(width - text.length);
const DEVICE_KEY = 'aelmoor.device';
const REALM_BASE_URL = import.meta.env.VITE_REALM_URL ?? '';

export interface UiState {
    tracker: boolean;
    minimap: boolean;
    lootFilter: number;
    alignment: number;
    dialogues: string[];
    cutscenes: string[];
    tutorial: string[];
    aura: string;
    kills: string[];
    tracked: string[];
    /** Minimap zoom: index into MINIMAP_SPANS. */
    minimapZoom?: number;
    /** A spot the player marked on the minimap; the tracker points to it. */
    waypoint?: { row: number; col: number };
    /** Which parts of the modern HUD are shown, and whether its icons have tooltips. */
    hudLayout?: Partial<Record<HudSection, boolean>>;
    /** The quest the quest compass follows (chosen in the quest log). */
    compassQuest?: string;
}

/** Overworld tiles shown across the minimap at each zoom level. */
export const MINIMAP_SPANS = [ 24, 40, 72 ];

/** Panel and HUD text sizes. */
export const OVERLAY_SCALES = [ 1, 1.25, 1.5 ];

export type HudSection = 'bars' | 'effects' | 'abilities' | 'party' | 'quest' | 'compass' | 'tooltips';
export const HUD_SECTIONS: HudSection[] = [ 'bars', 'effects', 'abilities', 'party', 'quest', 'compass', 'tooltips' ];

/** Turns a click on the minimap into a map tile, or a zoom button. */
export const minimapHit = (rect: { x: number; y: number; size: number; span: number; row: number; col: number; button: number },
    x: number, y: number): { zoom: -1 | 1 } | { row: number; col: number } | undefined => {
    const by = rect.y + rect.size + 2;
    if (y >= by && y <= by + rect.button) {
        if (x >= rect.x && x <= rect.x + rect.button) {
            return { zoom: 1 };
        }
        if (x >= rect.x + rect.size - rect.button && x <= rect.x + rect.size) {
            return { zoom: -1 };
        }
        return undefined;
    }
    if (x < rect.x || x > rect.x + rect.size || y < rect.y || y > rect.y + rect.size) {
        return undefined;
    }
    const scale = rect.span / rect.size;
    return { row: Math.round(rect.row + (y - rect.y - rect.size / 2) * scale), col: Math.round(rect.col + (x - rect.x - rect.size / 2) * scale) };
};

export const createUiState = (): UiState => ({
    tracker: true, minimap: true, lootFilter: 0, alignment: 0, dialogues: [], cutscenes: [], tutorial: [ 'off' ], aura: 'none', kills: [], tracked: [],
});

interface DeviceSettings {
    hud?: boolean;
    language: string;
    remap: Partial<Record<CoreControl, number>>;
    gamepad: boolean;
    colorMode: ColorMode;
    displaySize: DisplaySize;
    /** No screen shake, flashing or sliding bars. */
    reduceMotion?: boolean;
    /** Size of the text in panels, the modern HUD and the chat box (1, 1.25 or 1.5). */
    overlayScale?: number;
}

export class UiSystems {

    /** The on-canvas bars: top bar, health and mana orbs with the skill bar, party frames. */
    readonly fieldHud: FieldHud;

    private device: DeviceSettings = { language: 'en', remap: {}, gamepad: true, colorMode: 'off', displaySize: 'normal' };
    private remap = new Map<number, number>();
    private photo = false;
    private photoFilter = 0;
    private minimapCache?: { map: string; canvas: HTMLCanvasElement };
    /** Where the minimap was last drawn, in canvas pixels, for clicks. */
    private minimapRect?: { x: number; y: number; size: number; span: number; row: number; col: number; button: number };
    private tipCooldown = 0;
    private roamMillis = 0;
    private listening?: CoreControl;
    /** Online accounts and cloud saves on the configured realm API. */
    readonly realm = new RealmClient({ baseUrl: REALM_BASE_URL });
    private cloudSlots?: (CloudSlot | null)[];

    constructor(private readonly game: DwGame) {
        this.fieldHud = new FieldHud(game);
        this.loadDevice();
        if (typeof window !== 'undefined' && typeof document !== 'undefined') {
            window.addEventListener('keydown', (e) => {
                this.onKey(e, true);
            }, true);
            window.addEventListener('keyup', (e) => {
                this.onKey(e, false);
            }, true);
            window.addEventListener('pointerdown', (e) => {
                this.onPointer(e);
            });
        }
    }

    /** Clicks on the minimap: set or clear a waypoint, or zoom. */
    private onPointer(e: PointerEvent) {
        const canvas = (this.game as Partial<DwGame>).canvas;
        const rect = this.minimapRect;
        if (!canvas || !rect || e.target !== canvas || !this.hasStory() || !this.state.minimap) {
            return;
        }
        const box = canvas.getBoundingClientRect();
        if (!box.width || !box.height) {
            return;
        }
        const hit = minimapHit(rect, (e.clientX - box.left) * canvas.width / box.width, (e.clientY - box.top) * canvas.height / box.height);
        if (hit) {
            this.applyMinimapHit(hit);
        }
    }

    /** Zooms the minimap, or sets (clicking it again clears) a waypoint. */
    applyMinimapHit(hit: { zoom: -1 | 1 } | { row: number; col: number }) {
        const s = this.state;
        if ('zoom' in hit) {
            s.minimapZoom = Math.max(0, Math.min(MINIMAP_SPANS.length - 1, (s.minimapZoom ?? 1) - hit.zoom));
            return;
        }
        const w = s.waypoint;
        if (w && Math.abs(w.row - hit.row) <= 2 && Math.abs(w.col - hit.col) <= 2) {
            s.waypoint = undefined;
            this.game.setStatusMessage('Waypoint cleared.');
            return;
        }
        s.waypoint = { row: hit.row, col: hit.col };
        this.game.setStatusMessage('Waypoint set.');
    }

    /** Height of the top bar when the field bars are on, else 0. */
    private hudTop(): number {
        return this.fieldHud.enabled ? this.fieldHud.layout().top.h : 0;
    }

    /** Whether a HUD part is shown (all are by default). */
    hudShows(section: HudSection): boolean {
        return !this.hasStory() || this.state.hudLayout?.[section] !== false;
    }

    private hasStory(): boolean {
        return !!(this.game.story as Partial<typeof this.game.story> | undefined)?.flags;
    }

    get state(): UiState {
        const story = this.game.story;
        story.ui ??= createUiState();
        return story.ui;
    }

    get photoMode(): boolean {
        return this.photo;
    }

    mods(): StatMods {
        return this.hasStory() ? alignmentMods(this.state.alignment) : {};
    }

    // ------------------------------------------------------------------------------ device settings and input

    private loadDevice() {
        try {
            const raw = typeof localStorage === 'undefined' ? null : localStorage.getItem(DEVICE_KEY);
            if (raw) {
                this.device = { ...this.device, ...JSON.parse(raw) as Partial<DeviceSettings> };
            }
        } catch {
            // defaults
        }
        if (!isColorMode(this.device.colorMode)) {
            this.device.colorMode = 'off';
        }
        if (!isDisplaySize(this.device.displaySize)) {
            this.device.displaySize = 'normal';
        }
        setUiLanguage(this.device.language);
        this.remap = remapTable(this.device.remap);
        this.applyDisplay();
        if (this.device.hud) {
            setTimeout(() => {
                this.game.hud.setEnabled(true);
            }, 0);
        }
    }

    private saveDevice() {
        try {
            localStorage.setItem(DEVICE_KEY, JSON.stringify(this.device));
        } catch {
            // storage may be unavailable
        }
        this.remap = remapTable(this.device.remap);
    }

    private inject(code: number, down: boolean) {
        const im = this.game.inputManager as unknown as { keyDown(e: { keyCode: number; preventDefault(): void }): void; keyUp(e: { keyCode: number; preventDefault(): void }): void };
        const e = { keyCode: code, preventDefault: () => undefined };
        if (down) {
            im.keyDown(e);
        } else {
            im.keyUp(e);
        }
    }

    /** Captures keys before the game: binding a control, and translating remapped keys. */
    private onKey(e: KeyboardEvent, down: boolean) {
        const target = e.target as HTMLElement | null;
        if (panelOpen() || target && /INPUT|TEXTAREA/.test(target.tagName)) {
            return;
        }
        const code = keyCodeFromCode(e.code);
        if (code === undefined) {
            return;
        }
        if (this.listening && down) {
            this.device.remap[this.listening] = code;
            this.game.setStatusMessage(`${this.listening.toUpperCase()} is now ${keyName(code)}.`);
            this.listening = undefined;
            this.saveDevice();
            e.preventDefault();
            e.stopImmediatePropagation();
            return;
        }
        const to = this.remap.get(code);
        if (to !== undefined) {
            e.preventDefault();
            e.stopImmediatePropagation();
            this.inject(to, down);
        }
    }

    /** Reads the gamepad. The shared controller layer also polls it every animation frame. */
    pollGamepad() {
        controllers.pollPad();
    }

    // ------------------------------------------------------------------------------ field

    /** Field keys: N minimap, Y quest tracker, O photo mode. Returns whether one fired. */
    fieldKeys(): boolean {
        if (!this.hasStory()) {
            return false;
        }
        const im = this.game.inputManager;
        if (im.isKeyDown(78, true)) {
            this.state.minimap = !this.state.minimap;
            return true;
        }
        if (im.isKeyDown(89, true)) {
            this.state.tracker = !this.state.tracker;
            return true;
        }
        if (im.isKeyDown(79, true)) {
            this.togglePhoto();
            return true;
        }
        return false;
    }

    togglePhoto() {
        this.photo = !this.photo;
        this.applyPhotoFilter();
        this.game.setStatusMessage(this.photo ? 'PHOTO MODE (O to leave)' : '');
    }

    private applyPhotoFilter() {
        this.applyDisplay();
    }

    /** Applies the colour mode, photo-mode filter and display size to the game canvas. */
    private applyDisplay() {
        const canvas = (this.game as Partial<DwGame>).canvas;
        if (!canvas) {
            return;
        }
        if (this.device.colorMode !== 'off' && typeof document !== 'undefined') {
            ensureColorFilters(document);
        }
        canvas.style.filter = canvasFilterCss(this.device.colorMode, this.photo ? PHOTO_FILTERS[this.photoFilter].css : '');
        canvas.style.width = displayWidthCss(this.device.displaySize);
        if (typeof document !== 'undefined') {
            // panels, the modern HUD and the chat box read these
            document.documentElement.style.setProperty('--aelmoor-ui-zoom', String(this.overlayScale));
            document.documentElement.classList.toggle('aelmoor-reduce-motion', this.reduceMotion);
            if (!document.getElementById('aelmoor-a11y-style')) {
                const style = document.createElement('style');
                style.id = 'aelmoor-a11y-style';
                style.textContent = '.aelmoor-reduce-motion *{transition:none!important;animation:none!important;}';
                document.head.appendChild(style);
            }
        }
    }

    /** No screen shake, flashing or sliding bars (accessibility). */
    get reduceMotion(): boolean {
        return !!this.device.reduceMotion;
    }

    /** Text size of the HTML panels, modern HUD and chat box. */
    get overlayScale(): number {
        return OVERLAY_SCALES.includes(this.device.overlayScale ?? 1) ? this.device.overlayScale ?? 1 : 1;
    }

    setReduceMotion(on: boolean) {
        this.device.reduceMotion = on;
        this.saveDevice();
        this.applyDisplay();
    }

    setOverlayScale(scale: number) {
        this.device.overlayScale = OVERLAY_SCALES.includes(scale) ? scale : 1;
        this.saveDevice();
        this.applyDisplay();
    }

    get colorMode(): ColorMode {
        return this.device.colorMode;
    }

    get displaySize(): DisplaySize {
        return this.device.displaySize;
    }

    setColorMode(mode: ColorMode) {
        this.device.colorMode = mode;
        this.saveDevice();
        this.applyDisplay();
    }

    setDisplaySize(size: DisplaySize) {
        this.device.displaySize = size;
        this.saveDevice();
        this.applyDisplay();
    }

    /** Called each roaming frame. */
    tick(delta: number) {
        if (!this.hasStory()) {
            return;
        }
        this.pollGamepad();
        this.roamMillis += delta;
        this.tipCooldown -= delta;
        if (this.tipCooldown <= 0 && !panelOpen()) {
            this.tutorialTick();
            this.cutsceneTick();
        }
    }

    // ------------------------------------------------------------------------------ tutorial

    private tutorialTick() {
        const s = this.state;
        if (s.tutorial.includes('off')) {
            return;
        }
        const g = this.game;
        const cond: Record<string, () => boolean> = {
            move: () => true,
            menu: () => this.roamMillis > 15_000,
            loot: () => g.armory.length > 0,
            level: () => g.hero.level >= 2,
            quest: () => this.trackedQuests().length > 0 && this.roamMillis > 30_000,
            map: () => this.roamMillis > 60_000,
            town: () => g.workshop.atSettlement(),
            endgame: () => g.hero.level >= 15,
            friends: () => g.hero.level >= 5,
        };
        const step = TUTORIAL.find((t) => !s.tutorial.includes(t.id) && (cond[t.id] as (() => boolean) | undefined)?.());
        if (step) {
            this.showTip(step.id);
        }
    }

    /** Shows a tutorial tip once (also called from battle for the battle tip). */
    showTip(id: string) {
        if (!this.hasStory() || this.state.tutorial.includes(id) || this.state.tutorial.includes('off') || panelOpen()) {
            return;
        }
        const step = TUTORIAL.find((t) => t.id === id);
        if (!step) {
            return;
        }
        this.state.tutorial.push(id);
        this.tipCooldown = 8000;
        openPanel({ title: `TIP: ${step.title}`, lines: [ step.text, `(${this.state.tutorial.length}/${TUTORIAL.length}) Close with the X. Turn tips off in INTERFACE.` ] });
    }

    // ------------------------------------------------------------------------------ cutscenes

    /** Where the hero is in the story, for cutscene triggers. */
    private cutsceneContext(): CutsceneContext {
        const quests = this.game.quests as Partial<DwGame['quests']> | undefined;
        const acts = (id: string) => campaign().acts.filter((a) => a.campaign === id);
        return {
            level: this.game.hero.level,
            campaignOpen: (id) => typeof quests?.actOpen === 'function' && acts(id).some((a) => quests.actOpen!(a)),
            campaignDone: (id) => {
                const list = acts(id);
                const done = quests?.log?.done ?? [];
                return list.length > 0 && list.every((a) => actDone(a, done));
            },
        };
    }

    private cutsceneTick() {
        const s = this.state;
        const ctx = this.cutsceneContext();
        const due = [ ...CUTSCENES, ...CAMPAIGN_CUTSCENES, ...EXPANSION_CUTSCENES ].find((c) => !s.cutscenes.includes(c.id) && cutsceneDue(c.trigger, ctx));
        if (due) {
            s.cutscenes.push(due.id);
            this.playCutscene(due);
        }
    }

    /** Replay cutscenes already seen; unseen ones show as '?'. */
    private cutsceneGallery(title: string, list: Cutscene[]): MenuNodeFactory {
        const s = this.state;
        return () => ({
            title: `${title} ${list.filter((c) => s.cutscenes.includes(c.id)).length}/${list.length}`,
            items: list.map((c) => item(`${s.cutscenes.includes(c.id) ? ' ' : '?'}${c.title}`.substring(0, 28), () => {
                if (!s.cutscenes.includes(c.id)) {
                    return info(undefined, 'Not yet seen.');
                }
                this.playCutscene(c);
                return 'close';
            })),
        });
    }

    playCutscene(c: Cutscene) {
        if (typeof document === 'undefined') {
            return;
        }
        closePanel();
        const box = document.createElement('div');
        box.setAttribute('role', 'dialog');
        box.style.cssText = 'position:fixed;inset:0;z-index:1001;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;cursor:pointer;';
        const canvas = document.createElement('canvas');
        canvas.width = 1280;
        canvas.height = 720;
        canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:cover;background:#05040a;';
        const text = document.createElement('div');
        text.style.cssText = 'position:relative;margin:0 0 8vh;max-width:min(90vw,820px);color:#f6e6c0;font:italic 26px Georgia,"Palatino Linotype",serif;'
            + 'text-align:center;text-shadow:0 2px 6px #000,0 0 14px rgba(255,180,80,0.35);';
        const hint = document.createElement('div');
        hint.style.cssText = 'position:relative;margin-bottom:3vh;color:rgba(240,222,182,0.75);font:13px Georgia,serif;letter-spacing:1px;';
        hint.textContent = `${c.title}  -  click or press any key`;
        box.append(canvas, text, hint);
        document.body.appendChild(box);
        let i = 0;
        let typer = 0;
        let shownAt = 0;
        let frame = 0;
        preloadScenes(c.shots.map((sh) => SCENE_FOR_SHOT[sh.scene]));
        // each shot: its painted scene drifting slowly, tinted by the shot's sky; silhouettes until it loads
        const paint = () => {
            const shot = c.shots[i] as CutsceneShot | undefined;
            const ctx = canvas.getContext('2d');
            if (!shot || !ctx) {
                return;
            }
            const img = sceneImage(SCENE_FOR_SHOT[shot.scene]);
            if (img) {
                const t = Math.min(1, (performance.now() - shownAt) / 7000);
                drawScene(ctx, img, 0, 0, 1280, 720, t, i);
                ctx.save();
                ctx.globalCompositeOperation = 'soft-light';
                const tint = ctx.createLinearGradient(0, 0, 0, 720);
                tint.addColorStop(0, shot.sky[0]);
                tint.addColorStop(1, shot.sky[1]);
                ctx.fillStyle = tint;
                ctx.fillRect(0, 0, 1280, 720);
                ctx.restore();
                const shade = ctx.createLinearGradient(0, 430, 0, 720);
                shade.addColorStop(0, 'rgba(5, 4, 10, 0)');
                shade.addColorStop(1, 'rgba(5, 4, 10, 0.85)');
                ctx.fillStyle = shade;
                ctx.fillRect(0, 430, 1280, 290);
            } else {
                ctx.save();
                ctx.scale(2, 2);
                const g = ctx.createLinearGradient(0, 0, 0, 360);
                g.addColorStop(0, shot.sky[0]);
                g.addColorStop(1, shot.sky[1]);
                ctx.fillStyle = g;
                ctx.fillRect(0, 0, 640, 360);
                ctx.fillStyle = '#000';
                paintSilhouette(ctx, shot.scene);
                ctx.restore();
            }
            frame = requestAnimationFrame(paint);
        };
        const draw = () => {
            const shot = c.shots[i];
            const voiceLine = cutsceneVoiceLine(c.id, i);
            if (voiceLine) this.game.voiceOver.speak(voiceLine);
            else this.game.voiceOver.stop();
            shownAt = performance.now();
            cancelAnimationFrame(frame);
            paint();
            let n = 0;
            clearInterval(typer);
            typer = window.setInterval(() => {
                n++;
                text.textContent = shot.text.substring(0, n);
                if (n >= shot.text.length) {
                    clearInterval(typer);
                }
            }, 30);
        };
        const next = (e?: Event) => {
            e?.preventDefault();
            e?.stopPropagation();
            i++;
            if (i >= c.shots.length) {
                clearInterval(typer);
                cancelAnimationFrame(frame);
                this.game.voiceOver.stop();
                box.remove();
                window.removeEventListener('keydown', next, true);
                return;
            }
            draw();
        };
        box.addEventListener('click', next);
        window.addEventListener('keydown', next, true);
        draw();
    }

    // ------------------------------------------------------------------------------ quest tracker and minimap

    trackedQuests(): QuestDef[] {
        const quests = (this.game as Partial<DwGame>).quests;
        if (!quests) {
            return [];
        }
        const log = quests.log;
        const main = currentMainQuests(log.done);
        const side = log.active.map((p) => getQuest(p.id)).filter((q): q is QuestDef => !!q && !main.includes(q));
        const pinned = this.state.tracked.map((id) => getQuest(id)).filter((q): q is QuestDef => !!q && !log.done.includes(q.id));
        return [ ...new Set([ ...pinned, ...main, ...side ]) ].slice(0, 3);
    }

    /** Where on the overworld the next objective of a quest is, if it has a place. */
    questTarget(q: QuestDef): { row: number; col: number } | undefined {
        const quests = this.game.quests;
        const p = quests.progressOf(q.id);
        const idx = q.objectives.findIndex((o, i) => !quests.objectiveLine(q, i).startsWith('*') && !(p?.counts[i] && o.type !== 'kill'));
        const o = q.objectives[Math.max(0, idx)] as QuestDef['objectives'][number] | undefined;
        if (!o) {
            return undefined;
        }
        const zones = getWorldData().zones as { index: number; region: string; row: number; col: number }[] | undefined;
        if (o.type === 'enter') {
            const lm = landmarkForMap(o.map);
            return lm ? { row: lm.row, col: lm.col } : undefined;
        }
        if (o.type === 'visit') {
            const z = zones?.find((x) => x.index === o.zone);
            return z ? { row: z.row, col: z.col } : undefined;
        }
        if (o.type === 'shrine') {
            const lm = getLandmarks().find((l) => l.kind === 'shrine' && l.region === o.region);
            return lm ? { row: lm.row, col: lm.col } : undefined;
        }
        if (o.type === 'kill' && o.region) {
            const z = zones?.find((x) => x.region === o.region);
            return z ? { row: z.row, col: z.col } : undefined;
        }
        return undefined;
    }

    /** Draws the aura under the hero (before the hero sprite). */
    renderAura(ctx: CanvasRenderingContext2D) {
        if (!this.hasStory()) {
            return;
        }
        const aura = AURAS.find((a) => a.id === this.state.aura);
        if (!aura?.color) {
            return;
        }
        const ts = this.game.getTileSize();
        const x = this.game.getWidth() / 2;
        const y = this.game.getHeight() / 2 + ts * 0.45;
        const t = typeof performance === 'undefined' ? 0 : performance.now() / 400;
        ctx.save();
        ctx.fillStyle = aura.color;
        ctx.beginPath();
        ctx.ellipse(x, y, ts * (0.62 + Math.sin(t) * 0.05), ts * 0.26, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }

    /** The HUD: quest tracker, objective arrow and minimap. */
    renderHud(ctx: CanvasRenderingContext2D) {
        if (!this.hasStory() || this.photo) {
            return;
        }
        const g = this.game;
        const sc = g.scale;
        const s = this.state;
        const onOverworld = g.getMap().name === 'overworld';
        const bars = this.fieldHud.enabled;
        const hudLayout = bars ? this.fieldHud.layout() : undefined;
        if (bars) {
            this.fieldHud.render(ctx);
        }
        /** Where the left-side text starts: under the party frames when the bars are on. */
        const leftTop = hudLayout ? hudLayout.leftBelow + 4 * sc : 10 * sc;
        ctx.save();
        ctx.font = `bold ${5 * sc}px sans-serif`;
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#000';
        const label = (text: string, x: number, y: number, color: string) => {
            ctx.fillStyle = color;
            ctx.strokeText(text, x, y);
            ctx.fillText(text, x, y);
        };
        if (s.waypoint && onOverworld) {
            const dir = arrowTo(g.hero.mapRow, g.hero.mapCol, s.waypoint.row, s.waypoint.col);
            if (dir.dist <= 1) {
                s.waypoint = undefined;
                g.setStatusMessage('Thou hast reached thy waypoint.');
            } else {
                label(`WAYPOINT  ${dir.arrow} ${dir.dist}`, 6 * sc, leftTop + (s.tracker ? this.trackedQuests().length * 16 * sc : 0), '#7fe8ff');
            }
        }
        if (s.tracker) {
            const quests = this.trackedQuests();
            quests.forEach((q, i) => {
                const y = leftTop + i * 16 * sc;
                const target = onOverworld ? this.questTarget(q) : undefined;
                const dir = target ? arrowTo(g.hero.mapRow, g.hero.mapCol, target.row, target.col) : undefined;
                label(`${q.title.toUpperCase().substring(0, 26)}${dir ? `  ${dir.arrow} ${dir.dist}` : ''}`, 6 * sc, y, '#ffd860');
                const line = q.objectives.map((o, j) => g.quests.objectiveLine(q, j)).find((l) => !l.startsWith('*')) ?? 'Return to claim';
                label(line.substring(0, 34), 9 * sc, y + 6 * sc, '#ffffff');
            });
        }
        this.minimapRect = undefined;
        if (s.minimap && onOverworld) {
            this.renderMinimap(ctx);
        }
        ctx.restore();
        if (this.hudShows('compass')) {
            this.renderCompass(ctx, onOverworld, s.minimap && onOverworld);
        }
    }

    // ------------------------------------------------------------------------------ quest compass

    /** Follows a quest with the compass, or stops (undefined). */
    followWithCompass(questId: string | undefined) {
        this.state.compassQuest = questId;
    }

    /** The quest the compass follows now, with where its next objective is. */
    compassTarget(): CompassCandidate | undefined {
        if (!this.hasStory() || typeof this.game.quests !== 'object') {
            return undefined;
        }
        const followed = this.state.compassQuest;
        const done = this.game.quests.log.done;
        const followedQuest = followed && !done.includes(followed) ? getQuest(followed) : undefined;
        const quests = [ ...followedQuest ? [ followedQuest ] : [], ...this.trackedQuests() ];
        return pickCompassQuest(followed, [ ...new Map(quests.map((q) => [ q.id, q ])).values() ]
            .map((q) => ({ id: q.id, title: q.title, target: this.questTarget(q) })));
    }

    /** A compass rose whose needle points at the followed quest's next objective. */
    private renderCompass(ctx: CanvasRenderingContext2D, onOverworld: boolean, belowMinimap: boolean) {
        const target = this.compassTarget();
        if (!target) {
            return;
        }
        const g = this.game;
        const sc = g.scale;
        const r = 17 * sc;
        const cx = g.getWidth() - 6 * sc - 28 * sc;
        const cy = (belowMinimap ? 6 + 56 + 2 + 7 + 6 : 6) * sc + r + this.hudTop();
        const reading = onOverworld && target.target ? compassReading(g.hero.mapRow, g.hero.mapCol, target.target.row, target.target.col) : undefined;
        ctx.save();
        // the dial: dark glass with a gold rim and tick marks
        const dial = ctx.createRadialGradient(cx, cy - r * 0.3, r * 0.1, cx, cy, r);
        dial.addColorStop(0, '#2c2a26');
        dial.addColorStop(1, '#0b0a09');
        ctx.fillStyle = dial;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = 1.5 * sc;
        ctx.strokeStyle = '#c9a25a';
        ctx.stroke();
        ctx.lineWidth = Math.max(1, sc / 2);
        for (let i = 0; i < 16; i++) {
            const a = i * Math.PI / 8;
            const len = i % 4 === 0 ? 4 * sc : i % 2 === 0 ? 2.5 * sc : 1.5 * sc;
            ctx.strokeStyle = i % 4 === 0 ? '#e8d3a0' : '#7a6a4a';
            ctx.beginPath();
            ctx.moveTo(cx + Math.sin(a) * (r - 1.5 * sc), cy - Math.cos(a) * (r - 1.5 * sc));
            ctx.lineTo(cx + Math.sin(a) * (r - 1.5 * sc - len), cy - Math.cos(a) * (r - 1.5 * sc - len));
            ctx.stroke();
        }
        ctx.font = `bold ${5 * sc}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        [ [ 'N', 0 ], [ 'E', 90 ], [ 'S', 180 ], [ 'W', 270 ] ].forEach(([ letter, deg ]) => {
            const a = (deg as number) * Math.PI / 180;
            ctx.fillStyle = letter === 'N' ? '#ff6a5a' : '#e8d3a0';
            ctx.fillText(letter as string, cx + Math.sin(a) * (r - 9 * sc), cy - Math.cos(a) * (r - 9 * sc));
        });
        // the needle: gold toward the objective, dark behind; it pulses when the hero arrives
        if (reading) {
            const arrived = reading.dist <= ARRIVED_TILES;
            const a = reading.bearing * Math.PI / 180;
            const len = r - 6 * sc;
            const w = 2.5 * sc;
            const tipX = cx + Math.sin(a) * len;
            const tipY = cy - Math.cos(a) * len;
            const tailX = cx - Math.sin(a) * len * 0.6;
            const tailY = cy + Math.cos(a) * len * 0.6;
            const px = Math.cos(a) * w;
            const py = Math.sin(a) * w;
            ctx.fillStyle = '#3a3a44';
            ctx.beginPath();
            ctx.moveTo(tailX, tailY);
            ctx.lineTo(cx + px, cy + py);
            ctx.lineTo(cx - px, cy - py);
            ctx.closePath();
            ctx.fill();
            const pulse = arrived && !this.reduceMotion ? 0.6 + 0.4 * Math.sin((typeof performance === 'undefined' ? 0 : performance.now()) / 180) : 1;
            ctx.globalAlpha = pulse;
            ctx.fillStyle = arrived ? '#7dff7d' : '#ffd860';
            ctx.beginPath();
            ctx.moveTo(tipX, tipY);
            ctx.lineTo(cx + px, cy + py);
            ctx.lineTo(cx - px, cy - py);
            ctx.closePath();
            ctx.fill();
            ctx.globalAlpha = 1;
        }
        ctx.fillStyle = '#c9a25a';
        ctx.beginPath();
        ctx.arc(cx, cy, 1.5 * sc, 0, Math.PI * 2);
        ctx.fill();
        // quest name and distance under the dial
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#000';
        const caption = (text: string, y: number, color: string) => {
            ctx.fillStyle = color;
            ctx.strokeText(text, cx, y);
            ctx.fillText(text, cx, y);
        };
        ctx.font = `bold ${4.5 * sc}px sans-serif`;
        caption(target.title.toUpperCase().substring(0, 18), cy + r + 5 * sc, this.state.compassQuest === target.id ? '#ffd860' : '#e8d3a0');
        caption(compassCaption(reading, onOverworld), cy + r + 10 * sc, reading && reading.dist <= ARRIVED_TILES ? '#7dff7d' : '#ffffff');
        ctx.restore();
    }

    private minimapCanvas(): HTMLCanvasElement | undefined {
        const map = this.game.getMap();
        if (this.minimapCache?.map === map.name) {
            return this.minimapCache.canvas;
        }
        if (typeof document === 'undefined') {
            return undefined;
        }
        const layer = map.getLayer('tileLayer');
        const coll = map.getLayerIfExists('collisionLayer');
        const areas = map.getLayerIfExists('areaLayer');
        const rows = map.height;
        const cols = map.width;
        const canvas = document.createElement('canvas');
        canvas.width = cols;
        canvas.height = rows;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
            return undefined;
        }
        for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
                const tile = layer.getData(r, c) - 1;
                const area = areas?.getData(r, c) ?? 0;
                const biome = biomeForLocation(tile, area > 0 ? area - 446 : -1);
                const blocked = (coll?.getData(r, c) ?? 0) !== 0;
                ctx.fillStyle = biome ? BIOME_COLORS[biome] ?? '#5aa848' : blocked ? WATER_COLOR : BLOCKED_COLOR;
                if (biome && blocked) {
                    ctx.fillStyle = BLOCKED_COLOR;
                }
                ctx.fillRect(c, r, 1, 1);
            }
        }
        for (const lm of getLandmarks()) {
            ctx.fillStyle = lm.kind === 'town' ? '#ffffff' : lm.kind === 'dungeon' ? '#ff6060' : '#ffd860';
            ctx.fillRect(lm.col - 1, lm.row - 1, 3, 3);
        }
        this.minimapCache = { map: map.name, canvas };
        return canvas;
    }

    private renderMinimap(ctx: CanvasRenderingContext2D) {
        const mm = this.minimapCanvas();
        if (!mm) {
            return;
        }
        const g = this.game;
        const sc = g.scale;
        const size = 56 * sc;
        const span = MINIMAP_SPANS[this.state.minimapZoom ?? 1] ?? 40; // tiles shown across
        const x0 = g.getWidth() - size - 6 * sc;
        const y0 = 6 * sc + this.hudTop();
        const hr = g.hero.mapRow;
        const hc = g.hero.mapCol;
        ctx.save();
        ctx.fillStyle = '#000';
        ctx.fillRect(x0 - 2, y0 - 2, size + 4, size + 4);
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(mm, hc - span / 2, hr - span / 2, span, span, x0, y0, size, size);
        ctx.fillStyle = '#ff3030';
        ctx.fillRect(x0 + size / 2 - 2 * sc, y0 + size / 2 - 2 * sc, 4 * sc, 4 * sc);
        // objective markers on the minimap
        for (const q of this.state.tracker ? this.trackedQuests() : []) {
            const t = this.questTarget(q);
            if (!t) {
                continue;
            }
            const dx = Math.max(-span / 2, Math.min(span / 2, t.col - hc));
            const dy = Math.max(-span / 2, Math.min(span / 2, t.row - hr));
            ctx.fillStyle = '#ffd860';
            ctx.fillRect(x0 + size / 2 + dx * size / span - 2 * sc, y0 + size / 2 + dy * size / span - 2 * sc, 4 * sc, 4 * sc);
        }
        const wp = this.state.waypoint;
        if (wp) {
            const dx = Math.max(-span / 2, Math.min(span / 2, wp.col - hc));
            const dy = Math.max(-span / 2, Math.min(span / 2, wp.row - hr));
            ctx.fillStyle = '#7fe8ff';
            ctx.fillRect(x0 + size / 2 + dx * size / span - 2 * sc, y0 + size / 2 + dy * size / span - 2 * sc, 4 * sc, 4 * sc);
        }
        // zoom buttons under the map
        const button = 7 * sc;
        const by = y0 + size + 2;
        ctx.fillStyle = 'rgba(0,0,0,0.75)';
        ctx.fillRect(x0, by, button, button);
        ctx.fillRect(x0 + size - button, by, button, button);
        ctx.fillStyle = '#fff';
        ctx.font = `bold ${6 * sc}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText('+', x0 + button / 2, by + button * 0.8);
        ctx.fillText('-', x0 + size - button / 2, by + button * 0.8);
        ctx.restore();
        this.minimapRect = { x: x0, y: y0, size, span, row: hr, col: hc, button };
    }

    // ------------------------------------------------------------------------------ loot and compare

    /** A loot drop: kept, or sold on the spot by the loot filter. Returns the line to show. */
    lootDrop(key: string, rarity: number): string | undefined {
        const filter = this.hasStory() ? this.state.lootFilter : 0;
        let piece;
        let slot: GearSlot | undefined;
        try {
            const eq = this.game.getEquipment();
            for (const sl of [ 'weapon', 'armor', 'shield', 'helm', 'gauntlets', 'greaves', 'ring', 'amulet', 'cloak', 'belt' ] as GearSlot[]) {
                const p = gearTable(eq, sl)[key];
                if (p) {
                    piece = p;
                    slot = sl;
                    break;
                }
            }
        } catch {
            // no tables in tests
        }
        if (piece && slot && !keepLoot(filter, rarity, !!(piece as { set?: string }).set)) {
            const gold = sellPrice(piece, rarity);
            this.game.ext.addGold(this.game.party, gold);
            return `Loot filter sold ${rarityName(rarity)} ${piece.displayName ?? key} for ${gold} gold.`;
        }
        const name = this.game.grantGear(key, rarity);
        return name ? `Thou foundest ${name}!` : undefined;
    }

    /** Lines comparing a piece with what is worn in its slot. */
    compareLines(g: OwnedGear): string[] {
        try {
            const eq = this.game.getEquipment();
            const table = gearTable(eq, g.slot);
            const piece = table[g.key];
            const wornKey = this.game.getWorn(g.slot);
            const worn = wornKey ? table[wornKey] : undefined;
            if (!piece) {
                return [];
            }
            const ilvl = this.game.workshop.itemLevelOf({ ...g, rarity: this.game.rarityOf(g) });
            const wornIlvl = wornKey ? this.game.workshop.itemLevelOf({ slot: g.slot, key: wornKey, rarity: this.game.wornRarityOf(g.slot) }) : 0;
            const out = [ `VS WORN ${worn?.displayName ?? 'NOTHING'}:`, `Item level ${ilvl - wornIlvl >= 0 ? '+' : ''}${ilvl - wornIlvl}` ];
            const pw = (piece.power ?? 0) - (worn?.power ?? 0);
            const df = (piece.defense ?? 0) - (worn?.defense ?? 0);
            if (pw) {
                out.push(`Attack ${pw > 0 ? '+' : ''}${pw}`);
            }
            if (df) {
                out.push(`Defense ${df > 0 ? '+' : ''}${df}`);
            }
            for (const [ k, v ] of modsDiff(worn?.mods ?? {}, piece.mods ?? {})) {
                out.push(`${SUBSTATS[k as keyof typeof SUBSTATS].name} ${v > 0 ? '+' : ''}${v}`);
            }
            return out;
        } catch {
            return [];
        }
    }

    onVictory(enemyName: string) {
        if (!this.hasStory()) {
            return;
        }
        const k = this.state.kills;
        if (!k.includes(enemyName)) {
            k.push(enemyName);
            k.length = Math.min(k.length, 300);
        }
    }

    // ------------------------------------------------------------------------------ menus

    root(): MenuNodeFactory {
        return () => {
            const s = this.state;
            if (this.realm.status === 'unknown') {
                void this.checkRealm();
            }
            return {
                title: 'INTERFACE & STORY',
                items: [
                    item(`QUEST TRACKER: ${s.tracker ? 'ON' : 'OFF'} (Y)`, () => this.trackerMenu()),
                    item(`MODERN HUD: ${this.game.hud.enabled ? 'ON' : 'OFF'}`, () => {
                        this.device.hud = !this.game.hud.enabled;
                        this.game.hud.setEnabled(this.device.hud);
                        this.saveDevice();
                        return undefined;
                    }),
                    item(`CHAT BOX: ${this.game.chatBox.visible ? 'SHOWN' : 'HIDDEN'} (/)`, () => {
                        this.game.chatBox.toggle();
                        return undefined;
                    }),
                    item(`HERO TAG: ${this.game.heroTag()}`.substring(0, 28), () => info('HERO TAG', `Thy hero is ${this.game.heroTag()}.`,
                        'The number keeps heroes of the same name apart across thy saves.')),
                    item(`MINIMAP: ${s.minimap ? 'ON' : 'OFF'} (N)`, () => {
                        s.minimap = !s.minimap;
                        return undefined;
                    }),
                    item(`MINIMAP ZOOM: ${MINIMAP_SPANS[s.minimapZoom ?? 1]} TILES`, () => {
                        s.minimapZoom = ((s.minimapZoom ?? 1) + 1) % MINIMAP_SPANS.length;
                        return undefined;
                    }),
                    item('HUD LAYOUT', () => () => ({
                        title: 'HUD LAYOUT',
                        items: HUD_SECTIONS.map((sec) => item(`${sec.toUpperCase()}: ${this.hudShows(sec) ? 'ON' : 'OFF'}`, () => {
                            s.hudLayout = { ...s.hudLayout, [sec]: !this.hudShows(sec) };
                            return undefined;
                        })),
                    })),
                    item(`LOOT FILTER: ${LOOT_FILTERS[s.lootFilter]}`, () => {
                        s.lootFilter = (s.lootFilter + 1) % LOOT_FILTERS.length;
                        return undefined;
                    }),
                    item('SETTINGS & SYSTEM', () => () => ({
                        title: 'SETTINGS & SYSTEM',
                        items: [
                            item('GAMEPLAY & HUD', () => () => ({
                                title: 'GAMEPLAY & HUD',
                                items: [
                                    item(`QUEST TRACKER: ${s.tracker ? 'ON' : 'OFF'}`, () => {
                                        s.tracker = !s.tracker;
                                        return info(undefined, `Quest tracker ${s.tracker ? 'enabled' : 'hidden'}.`);
                                    }),
                                    item(`MINIMAP: ${s.minimap ? 'ON' : 'OFF'}`, () => {
                                        s.minimap = !s.minimap;
                                        return info(undefined, `Minimap ${s.minimap ? 'enabled' : 'hidden'}.`);
                                    }),
                                    item('HUD LAYOUT', () => () => ({
                                        title: 'HUD LAYOUT',
                                        items: HUD_SECTIONS.map((sec) => item(`${sec.toUpperCase()}: ${this.hudShows(sec) ? 'ON' : 'OFF'}`, () => {
                                            s.hudLayout = { ...s.hudLayout, [sec]: !this.hudShows(sec) };
                                            return info(undefined, `${sec.toUpperCase()} ${this.hudShows(sec) ? 'shown' : 'hidden'}.`);
                                        })),
                                    })),
                                    item(`MODERN HUD: ${this.game.hud.enabled ? 'ON' : 'OFF'}`, () => {
                                        this.device.hud = !this.game.hud.enabled;
                                        this.game.hud.setEnabled(this.device.hud);
                                        this.saveDevice();
                                        return info(undefined, `Modern HUD ${this.device.hud ? 'enabled' : 'disabled'}.`);
                                    }),
                                ],
                            })),
                            item('AUDIO & SOUND', () => () => ({
                                title: 'AUDIO & SOUND',
                                items: [
                                    item(`MASTER VOLUME: ${Math.round(this.game.director.settings.master * 100)}%`, () => {
                                        const next = (Math.round(this.game.director.settings.master * 10) + 1) % 11 / 10;
                                        this.game.director.setVolume('master', next);
                                        return info(undefined, `Master volume: ${Math.round(next * 100)}%.`);
                                    }),
                                    item(`MUSIC VOLUME: ${Math.round(this.game.director.settings.music * 100)}%`, () => {
                                        const next = (Math.round(this.game.director.settings.music * 10) + 1) % 11 / 10;
                                        this.game.director.setVolume('music', next);
                                        return info(undefined, `Music volume: ${Math.round(next * 100)}%.`);
                                    }),
                                    item(`SOUND EFFECTS: ${Math.round(this.game.director.settings.sfx * 100)}%`, () => {
                                        const next = (Math.round(this.game.director.settings.sfx * 10) + 1) % 11 / 10;
                                        this.game.director.setVolume('sfx', next);
                                        return info(undefined, `Sound effects volume: ${Math.round(next * 100)}%.`);
                                    }),
                                    item(`MUTE ALL: ${this.game.director.settings.muted ? 'ON' : 'OFF'}`, () => {
                                        const muted = !this.game.director.settings.muted;
                                        this.game.director.syncMuted(muted);
                                        return info(undefined, muted ? 'All game audio muted.' : 'Game audio restored.');
                                    }),
                                ],
                            })),
                            item('ACCESSIBILITY & DISPLAY', () => this.accessibilityMenu()),
                            item('SYSTEM', () => () => ({
                                title: 'SYSTEM',
                                items: [
                                    item('SAVE & BACKUP', () => this.saveMenu()),
                                    item('REALM & ACCOUNT', () => this.realmMenu()),
                                    item('SYSTEM DIAGNOSTICS', () => () => ({
                                        title: 'SYSTEM DIAGNOSTICS',
                                        items: [
                                            item('VIEW RUNTIME STATUS', () => {
                                                const audio = this.game.director.streamedCount();
                                                const padName = controllers.connectedPad?.id.split('(')[0].trim() ?? 'NONE';
                                                const online = typeof navigator !== 'undefined' ? navigator.onLine : undefined;
                                                let mapName = 'NOT LOADED';
                                                try {
                                                    mapName = this.game.getMap().name;
                                                } catch {
                                                    // The diagnostics page is also available before a world is loaded.
                                                }
                                                return info('RUNTIME STATUS',
                                                    `MAP: ${mapName}`,
                                                    `REALM: ${this.realm.status.toUpperCase()} (${this.realmLabel()})`,
                                                    `NETWORK: ${online === undefined ? 'UNKNOWN' : online ? 'ONLINE' : 'OFFLINE'}`,
                                                    `GAMEPAD: ${padName}`,
                                                    `MUSIC STREAMS: ${audio.loaded}/${audio.total}`,
                                                    `AUDIO: ${this.game.director.settings.muted ? 'MUTED' : 'ENABLED'}`);
                                            }),
                                            item('CHECK REALM CONNECTION', () => {
                                                void this.checkRealm();
                                                return info('REALM CHECK', 'Connection check started. Reopen this page to view the updated server status.');
                                            }),
                                        ],
                                    })),
                                    item('LOG OUT TO ACCOUNT', () => {
                                        openPanel({
                                            title: 'LOG OUT',
                                            lines: [ 'Save thy current adventure and return to the account screen?', 'Your character save will be kept. Online sessions will be signed out on this device.' ],
                                            actions: [
                                                { label: 'CANCEL', run: () => undefined },
                                                { label: 'LOG OUT', run: () => {
                                                    this.game.saveAdventureLog();
                                                    void (async() => {
                                                        await this.realm.logout();
                                                        clearLocalAccountSession(accountStore());
                                                        this.cloudSlots = undefined;
                                                        closePanel();
                                                        this.game.setState(new AccountState(this.game));
                                                    })();
                                                } },
                                            ],
                                        });
                                        return 'close';
                                    }),
                                ],
                            })),
                        ],
                    })),
                    item('CONTROLS & GAMEPAD', () => this.controlsMenu()),
                    item('SAVE EXPORT & IMPORT', () => this.saveMenu()),
                    item(`REALM SERVER: ${this.realmLabel()}`, () => this.realmMenu()),

                    item(`TUTORIAL TIPS: ${s.tutorial.includes('off') ? 'OFF' : 'ON'}`, () => this.tutorialMenu()),
                    item(`STORIES & CHOICES (${alignmentName(s.alignment)})`.substring(0, 28), () => this.dialogueMenu()),
                    item('CUTSCENES', () => () => ({
                        title: 'CUTSCENES',
                        items: [
                            item('PROLOGUE', () => this.cutsceneGallery('PROLOGUE', CUTSCENES)),
                            item('CAMPAIGN', () => this.cutsceneGallery('CAMPAIGN', CAMPAIGN_CUTSCENES)),
                            item('EXPANSIONS', () => this.cutsceneGallery('EXPANSIONS', EXPANSION_CUTSCENES)),
                        ],
                    })),
                    item('APPEARANCE', () => this.appearanceMenu()),
                    item('ACCESSIBILITY', () => this.accessibilityMenu()),
                    item('PHOTO MODE (O)', () => this.photoMenu()),
                    item(`LORE CODEX ${this.loreCount()}/${LORE.length}`, () => this.loreMenu()),
                    item(`LANGUAGE: ${LANGUAGES.find((l) => l.id === getUiLanguage())?.name ?? 'ENGLISH'}`, () => () => ({
                        title: 'LANGUAGE',
                        items: LANGUAGES.map((l) => item(l.name, () => {
                            this.device.language = l.id;
                            setUiLanguage(l.id);
                            this.saveDevice();
                            return info(undefined, l.id === 'en' ? 'Menus in English.' : 'Menus translated (story text stays in English).');
                        })),
                    })),
                ],
            };
        };
    }

    accessibilityMenu(): MenuNodeFactory {
        return () => ({
            title: 'ACCESSIBILITY',
            items: [
                item(`COLOURS: ${COLOR_MODES.find((m) => m.id === this.device.colorMode)?.name ?? 'OFF'}`, () => () => ({
                    title: 'COLOUR VISION',
                    items: COLOR_MODES.map((m) => item(`${m.id === this.device.colorMode ? '*' : ' '}${m.name}`, () => {
                        this.setColorMode(m.id);
                        return info(undefined, m.help);
                    })),
                })),
                item(`MENU TEXT SIZE: ${Math.round(this.overlayScale * 100)}%`, () => {
                    const next = OVERLAY_SCALES[(OVERLAY_SCALES.indexOf(this.overlayScale) + 1) % OVERLAY_SCALES.length];
                    this.setOverlayScale(next);
                    return info(undefined, `Panels, the modern HUD and the chat box are now ${Math.round(next * 100)}% size.`,
                        'For bigger game text, use SCREEN SIZE.');
                }),
                item(`REDUCE MOTION: ${this.reduceMotion ? 'ON' : 'OFF'}`, () => {
                    this.setReduceMotion(!this.reduceMotion);
                    return info(undefined, this.reduceMotion ? 'No screen shake, flashing foes or sliding bars.' : 'Motion effects back on.');
                }),
                item(`SCREEN SIZE: ${DISPLAY_SIZES.find((d) => d.id === this.device.displaySize)?.name ?? 'NORMAL'}`, () => () => ({
                    title: 'SCREEN SIZE',
                    items: DISPLAY_SIZES.map((d) => item(`${d.id === this.device.displaySize ? '*' : ' '}${d.name}`, () => {
                        this.setDisplaySize(d.id);
                        return info(undefined, `${d.help} Text grows with the screen.`);
                    })),
                })),
            ],
        });
    }

    trackerMenu(): MenuNodeFactory {
        return () => {
            const s = this.state;
            const log = this.game.quests.log;
            return {
                title: 'QUEST TRACKER',
                items: [
                    item(s.tracker ? 'HIDE TRACKER' : 'SHOW TRACKER', () => {
                        s.tracker = !s.tracker;
                        return undefined;
                    }),
                    ...log.active.map((p) => getQuest(p.id)).filter((q): q is QuestDef => !!q).map((q) => item(`${s.tracked.includes(q.id) ? '*' : ' '}PIN ${q.title}`.substring(0, 28), () => {
                        s.tracked = s.tracked.includes(q.id) ? s.tracked.filter((x) => x !== q.id) : [ q.id, ...s.tracked ].slice(0, 3);
                        return undefined;
                    })),
                ],
            };
        };
    }

    /** Reassign pad buttons: each choice cycles the button to the next action. */
    padRemapMenu(): MenuNodeFactory {
        return () => {
            const family = controllers.connectedPad?.family === 'xbox' ? 'xbox' : 'playstation';
            const remap = controllers.current.padRemap ?? {};
            return {
                title: 'PAD BUTTONS',
                items: [
                    ...PAD_LAYOUT.filter((b) => REMAPPABLE_BUTTONS.includes(b.index)).map((b) => {
                        const action = padAction(b, remap);
                        return item(`${pad(buttonName(b, family), 9)} ${action.toUpperCase()}`, () => {
                            const next = PAD_ACTIONS[(PAD_ACTIONS.indexOf(action) + 1) % PAD_ACTIONS.length];
                            controllers.set('padRemap', { ...remap, [b.index]: next === b.action ? undefined : next });
                            return undefined;
                        }, remap[b.index] ? 'blue' : undefined);
                    }),
                    item('SWAP CONFIRM / CANCEL', () => {
                        controllers.set('padRemap', swapConfirmCancel(remap));
                        return info(undefined, `${buttonName(PAD_LAYOUT[0], family)} and ${buttonName(PAD_LAYOUT[1], family)} swapped.`);
                    }),
                    item('RESET PAD BUTTONS', () => {
                        controllers.set('padRemap', {});
                        return info(undefined, 'Pad buttons back to the default layout.');
                    }),
                ],
            };
        };
    }

    controlsMenu(): MenuNodeFactory {
        return () => ({
            title: 'CONTROLS',
            items: [
                ...CORE_CONTROLS.map((c) => item(`${pad(c.toUpperCase(), 8)} ${keyName(CORE_KEYCODE[c])}${this.device.remap[c] ? ` + ${keyName(this.device.remap[c] ?? 0)}` : ''}`, () => {
                    this.listening = c;
                    return info(undefined, `Press the key for ${c.toUpperCase()} now (it is added beside the default).`);
                })),
                item('RESET CORE KEYS', () => {
                    this.device.remap = {};
                    this.saveDevice();
                    return info(undefined, 'Core keys reset.');
                }),
                item(`GAMEPAD / PS5: ${controllers.current.gamepad ? 'ON' : 'OFF'}`, () => {
                    this.device.gamepad = !controllers.current.gamepad;
                    controllers.set('gamepad', this.device.gamepad);
                    this.saveDevice();
                    const pad = controllers.connectedPad;
                    return info(undefined, `Gamepad ${this.device.gamepad ? 'on' : 'off'}.`,
                        pad ? `Connected: ${pad.dualSense ? 'PS5 DualSense' : pad.id.split('(')[0].trim()}` : 'No controller connected: press a button on it.');
                }),
                item('PAD BUTTONS (REMAP)', () => this.padRemapMenu()),
                item('PS5 CONTROLLER LAYOUT', () => {
                    const family = controllers.connectedPad?.family === 'xbox' ? 'xbox' : 'playstation';
                    return info('PS5 CONTROLLER',
                        'D-PAD / LEFT STICK: MOVE',
                        ...PAD_LAYOUT.filter((b) => b.index < 12 || b.index > 15).map((b) => `${buttonName(b, family)}: ${b.label}`),
                        ...(Object.keys(RIGHT_STICK) as (keyof typeof RIGHT_STICK)[]).map((d) => `R-STICK ${d.toUpperCase()}: ${RIGHT_STICK[d].label}`));
                }),
                item(`TOUCH CONTROLS: ${controllers.current.touch.toUpperCase()}`, () => {
                    const next = controllers.current.touch === 'auto' ? 'on' : controllers.current.touch === 'on' ? 'off' : 'auto';
                    controllers.set('touch', next);
                    return info(undefined, `Touch controls: ${next.toUpperCase()}.`, 'AUTO shows them on phones and tablets.',
                        'D-pad moves. CROSS confirms, CIRCLE cancels,', 'TRIANGLE opens the command menu, SQUARE talks.');
                }),
                item(`MOUSE: ${controllers.current.mouse ? 'ON' : 'OFF'}`, () => {
                    controllers.set('mouse', !controllers.current.mouse);
                    return info('MOUSE', `Mouse ${controllers.current.mouse ? 'on' : 'off'}.`, 'LEFT CLICK: CONFIRM', 'HOLD LEFT: WALK TOWARD POINTER',
                        'RIGHT CLICK: CANCEL', 'MIDDLE CLICK: COMMAND MENU', 'WHEEL: MENU UP / DOWN', 'BACK / FORWARD: CANCEL / MAP');
                }),
                item('KEYBOARD', () => info('KEYBOARD', 'ARROWS or NUMPAD 8/4/6/2: MOVE', 'Z or ENTER: CONFIRM', 'X or ESC: CANCEL',
                    'Field hotkeys can be rebound on the CONTROLS screen (K).')),
                item('FIELD HOTKEYS (K)', () => info('HOTKEYS', 'Field hotkeys are rebound on the CONTROLS screen (K).', 'New: N minimap, Y quest tracker, O photo mode.',
                    'In battle: 1-8 skill bar, Q weapon swap, F shapeshift.')),
            ],
        });
    }

    saveMenu(): MenuNodeFactory {
        return () => ({
            title: 'SAVE EXPORT & IMPORT',
            items: [
                item('EXPORT THIS SAVE', () => {
                    const saved = this.game.saveAdventureLog();
                    const log = this.game.getCurrentAdventureLogSnapshot();
                    const code = encodeSave(JSON.stringify(log));
                    openPanel({ title: 'SAVE CODE', lines: [ `${log.hero.name} LV${log.hero.level}. Copy this code to back up or move thy save.`, ...saved ? [] : [ 'Storage write failed; this export contains the latest in-memory progress.' ] ], code });
                    try {
                        const a = document.createElement('a');
                        a.href = URL.createObjectURL(new Blob([ code ], { type: 'text/plain' }));
                        a.download = `aelmoor-${log.hero.name}-lv${log.hero.level}.txt`;
                        a.textContent = 'DOWNLOAD';
                        a.style.cssText = 'color:#ffd860;display:block;margin-top:8px;';
                        document.querySelector('[role=dialog]')?.appendChild(a);
                    } catch {
                        // no download in this browser
                    }
                    return 'close';
                }),
                item('IMPORT A SAVE CODE', () => {
                    openPanel({ title: 'IMPORT SAVE', lines: [ 'Paste a save code. It goes into a free save slot.' ], input: { label: 'Code:', multiline: true, submit: 'IMPORT', onSubmit: (text) => {
                        const r = decodeSave(text);
                        if (!r.ok) {
                            openPanel({ title: 'IMPORT FAILED', lines: [ r.error ] });
                            return;
                        }
                        const free = getSaveSlots(5).findIndex((x) => !x);
                        if (free < 0) {
                            openPanel({ title: 'IMPORT FAILED', lines: [ 'All five slots are full. Delete one from the title screen.' ] });
                            return;
                        }
                        const log = { ...r.save, id: crypto.randomUUID(), slot: free + 1 } as unknown as AdventureLog;
                        try {
                            saveAdventureLog(log);
                            openPanel({ title: 'IMPORTED', lines: [ `${log.hero.name} is in slot ${free + 1}. Load it from the title screen.` ] });
                        } catch (error) {
                            openPanel({ title: 'IMPORT FAILED', lines: [ error instanceof Error ? error.message : 'The save could not be written.' ] });
                        }
                    } } });
                    return 'close';
                }),
                item('EXPORT SHARED STASH', () => {
                    try {
                        const log = this.game.getCurrentAdventureLogSnapshot();
                        const code = encodeSharedStashBackup(log);
                        openPanel({ title: 'SHARED STASH BACKUP', lines: [
                            'Copy this separate stash backup. Character save codes do not include it.',
                        ], code });
                    } catch (error) {
                        openPanel({ title: 'EXPORT FAILED', lines: [ error instanceof Error ? error.message : 'The stash could not be exported.' ] });
                    }
                    return 'close';
                }),
                item('RESTORE SHARED STASH', () => {
                    openSharedStashRestore(() => this.game.getAdventureLog());
                    return 'close';
                }),
            ],
        });
    }

    // ------------------------------------------------------------------------------ realm server

    private realmLabel(): string {
        if (this.realm.status === 'online') {
            return this.realm.signedIn ? 'ONLINE' : 'SIGN IN';
        }
        return this.realm.status === 'offline' ? 'OFF' : '...';
    }

    /** Looks for a realm server, then confirms the saved session and lists cloud saves. */
    private async checkRealm(): Promise<void> {
        if (!await this.realm.checkHealth()) {
            return;
        }
        if (this.realm.token) {
            await this.realm.refresh();
        }
        await this.refreshCloudSlots();
    }

    private async refreshCloudSlots(): Promise<void> {
        if (!this.realm.signedIn) {
            this.cloudSlots = undefined;
            return;
        }
        const r = await this.realm.listSaves();
        this.cloudSlots = r.ok ? r.value : undefined;
    }

    realmMenu(): MenuNodeFactory {
        return () => {
            const realm = this.realm;
            if (realm.status === 'unknown' || realm.status === 'checking') {
                if (realm.status === 'unknown') {
                    void this.checkRealm();
                }
                return { title: 'REALM SERVER', items: [ item('LOOKING FOR A SERVER...', () => undefined) ] };
            }
            if (realm.status === 'offline') {
                return {
                    title: 'REALM SERVER',
                    items: [
                        item('NO SERVER: ABOUT', () => info('REALM SERVER', 'The configured realm API did not answer. Offline play remains available.',
                            'For a hosted game, set VITE_REALM_URL to the public HTTPS realm API and allow this site in ALLOWED_ORIGINS.',
                            'For local testing, run npm run server and open http://127.0.0.1:8787.')),
                        item('CHECK AGAIN', () => {
                            void this.checkRealm();
                            return undefined;
                        }),
                    ],
                };
            }
            const name = realm.health?.realm ?? 'REALM';
            if (!realm.signedIn) {
                return {
                    title: name.substring(0, 24),
                    items: [
                        item('LOG IN', () => this.askRealmLogin(false)),
                        item('CREATE ONLINE ACCOUNT', () => this.askRealmLogin(true)),
                        item('ABOUT ONLINE ACCOUNTS', () => info('ONLINE ACCOUNTS', 'Online accounts live on the realm server and are separate from the accounts kept in this browser.',
                            'They hold 3 cloud save slots, so thy heroes can follow thee to another computer.')),
                    ],
                };
            }
            return {
                title: name.substring(0, 24),
                items: [
                    item('CLOUD SAVES', () => this.cloudMenu()),
                    item(`LOG OUT ${realm.account?.name.toUpperCase() ?? ''}`.trim().substring(0, 28), () => {
                        void realm.logout().then(() => {
                            this.cloudSlots = undefined;
                            openPanel({ title: 'REALM SERVER', lines: [ 'Logged out of the realm server.' ] });
                        });
                        return 'close';
                    }),
                ],
            };
        };
    }

    private askRealmLogin(create: boolean): MenuResult {
        const title = create ? 'CREATE ONLINE ACCOUNT' : 'REALM LOG IN';
        openPanel({
            title, lines: [ create ? 'Pick an account name (3-16 letters, digits or _).' : 'Thy online account name:' ],
            input: { label: 'Account:', submit: 'NEXT', onSubmit: (user) => {
                openPanel({
                    title, lines: [ create ? 'Pick a password (8-72 characters). The realm server stores it hashed.' : `Password for ${user}:` ],
                    input: { label: 'Password:', secret: true, submit: create ? 'CREATE' : 'LOG IN', onSubmit: (pw) => {
                        openPanel({ title, lines: [ create ? 'Creating account...' : 'Logging in...' ] });
                        void (async() => {
                            const r = create ? await this.realm.register(user, pw) : await this.realm.login(user, pw);
                            if (!r.ok) {
                                openPanel({ title, lines: [ r.error ] });
                                return;
                            }
                            await this.refreshCloudSlots();
                            openPanel({ title, lines: [ `Signed in as ${r.value.name}. Cloud saves are under REALM SERVER > CLOUD SAVES.` ] });
                        })();
                    } },
                });
            } },
        });
        return 'close';
    }

    cloudMenu(): MenuNodeFactory {
        return () => {
            const slots = this.cloudSlots;
            if (!slots) {
                void this.refreshCloudSlots();
                return { title: 'CLOUD SAVES', items: [ item('LOADING... (CHOOSE TO RETRY)', () => undefined) ] };
            }
            return {
                title: 'CLOUD SAVES',
                items: Array.from({ length: CLOUD_SLOTS }, (unused, i) => {
                    const s = slots[i];
                    const label = s ? `SLOT ${i + 1}: ${s.name.toUpperCase()} LV${s.lvl}` : `SLOT ${i + 1}: EMPTY`;
                    return item(label.substring(0, 28), () => this.cloudSlotMenu(i));
                }),
            };
        };
    }

    private cloudSlotMenu(slot: number): MenuNodeFactory {
        return () => {
            const filled = !!this.cloudSlots?.[slot];
            const done = (title: string, line: string) => {
                void this.refreshCloudSlots().then(() => {
                    openPanel({ title, lines: [ line ] });
                });
            };
            return {
                title: `CLOUD SLOT ${slot + 1}`,
                items: [
                    item(filled ? 'REPLACE WITH THIS SAVE' : 'UPLOAD THIS SAVE', () => {
                        this.game.saveAdventureLog();
                        const log = this.game.getCurrentAdventureLogSnapshot();
                        void this.realm.uploadSave(slot, log).then((r) => {
                            done('CLOUD SAVES', r.ok ? `${log.hero.name} LV${log.hero.level} is in cloud slot ${slot + 1}.` : r.error);
                        });
                        return 'close';
                    }),
                    ...filled ? [
                        item('DOWNLOAD TO THIS BROWSER', () => {
                            void this.realm.downloadSave(slot).then((r) => {
                                if (!r.ok) {
                                    openPanel({ title: 'DOWNLOAD FAILED', lines: [ r.error ] });
                                    return;
                                }
                                const free = getSaveSlots(5).findIndex((x) => !x);
                                if (free < 0) {
                                    openPanel({ title: 'DOWNLOAD FAILED', lines: [ 'All five save slots are full. Delete one from the title screen.' ] });
                                    return;
                                }
                                const log: AdventureLog = { ...r.value, id: crypto.randomUUID(), slot: free + 1 };
                                saveAdventureLog(log);
                                openPanel({ title: 'DOWNLOADED', lines: [ `${log.hero.name} is in slot ${free + 1}. Load it from the title screen.` ] });
                            });
                            return 'close';
                        }),
                        item('DELETE CLOUD SAVE', () => {
                            void this.realm.deleteSave(slot).then((r) => {
                                done('CLOUD SAVES', r.ok ? `Cloud slot ${slot + 1} is empty.` : r.error);
                            });
                            return 'close';
                        }),
                    ] : [],
                ],
            };
        };
    }

    tutorialMenu(): MenuNodeFactory {
        return () => {
            const s = this.state;
            return {
                title: 'TUTORIAL',
                items: [
                    item(s.tutorial.includes('off') ? 'TURN TIPS ON' : 'TURN TIPS OFF', () => {
                        s.tutorial = s.tutorial.includes('off') ? s.tutorial.filter((x) => x !== 'off') : [ ...s.tutorial, 'off' ];
                        return undefined;
                    }),
                    item('REPLAY ALL TIPS', () => {
                        s.tutorial = [];
                        return info(undefined, 'Tips will show again as thou playest.');
                    }),
                    ...TUTORIAL.map((t) => item(`${s.tutorial.includes(t.id) ? '*' : ' '}${t.title}`, () => info(t.title, t.text))),
                ],
            };
        };
    }

    dialogueMenu(): MenuNodeFactory {
        return () => {
            const s = this.state;
            return {
                title: `ALIGNMENT ${s.alignment > 0 ? '+' : ''}${s.alignment}`,
                items: [
                    ...DIALOGUES.map((d) => item(`${s.dialogues.includes(d.id) ? '*' : ' '}${pad(d.title, 20)} LV${d.minLevel}`, () => {
                        if (s.dialogues.includes(d.id)) {
                            return info(d.title, 'That story is told. Thy choice stands.');
                        }
                        if (this.game.hero.level < d.minLevel) {
                            return info(undefined, `This tale finds thee at level ${d.minLevel}.`);
                        }
                        return () => ({
                            title: d.title,
                            items: [
                                item(`${d.speaker.toUpperCase()}...`.substring(0, 28), () => {
                                    this.game.voiceOver.speak(`dialogue_${d.id}`);
                                    return info(d.speaker.toUpperCase(), ...d.lines);
                                }),
                                ...d.choices.map((c) => item(c.label, () => {
                                    if (c.gold && c.gold < 0 && this.game.party.gold < -c.gold) {
                                        return info(undefined, `That needs ${-c.gold} gold.`);
                                    }
                                    s.dialogues.push(d.id);
                                    s.alignment += c.alignment;
                                    const lines = [ c.outcome ];
                                    if (c.gold) {
                                        if (c.gold > 0) {
                                            this.game.ext.addGold(this.game.party, c.gold);
                                        } else {
                                            this.game.party.gold += c.gold;
                                        }
                                        lines.push(`${c.gold > 0 ? '+' : ''}${c.gold} gold.`);
                                    }
                                    if (c.xp) {
                                        lines.push(...this.game.ext.gainExperience(this.game.hero, c.xp));
                                    }
                                    if (c.flag && !this.game.story.flags.includes(c.flag)) {
                                        this.game.story.flags.push(c.flag);
                                    }
                                    lines.push(`Alignment: ${alignmentName(s.alignment)} (${s.alignment > 0 ? '+' : ''}${s.alignment}).`);
                                    playSfx(this.game, 'questComplete');
                                    return info(d.title, ...lines);
                                })),
                            ],
                        });
                    })),
                    item('ABOUT', () => info('STORIES & CHOICES', 'Tales find thee as thou growest. Each choice moves thy alignment.',
                        'GOOD heals better; a PARAGON OF LIGHT gains radiant power. SHADOWED and HEART OF DUSK gain necrotic power and life-steal.')),
                ],
            };
        };
    }

    appearanceMenu(): MenuNodeFactory {
        return () => ({
            title: 'APPEARANCE',
            items: [
                item(`LOOK ${this.game.heroLook + 1}/${HERO_LOOKS}`, () => {
                    this.game.heroLook = (this.game.heroLook + 1) % HERO_LOOKS;
                    return undefined;
                }),
                item(`AURA: ${AURAS.find((a) => a.id === this.state.aura)?.name ?? 'NONE'}`, () => {
                    const i = AURAS.findIndex((a) => a.id === this.state.aura);
                    this.state.aura = AURAS[(i + 1) % AURAS.length].id;
                    return undefined;
                }),
                item('RENAME HERO', () => {
                    openPanel({ title: 'RENAME', lines: [ 'Up to 8 letters.' ], input: { label: 'Name:', submit: 'RENAME', onSubmit: (text) => {
                        const name = text.replace(/[^A-Za-z]/g, '').substring(0, 8);
                        if (name) {
                            this.game.hero.name = name.charAt(0).toUpperCase() + name.substring(1).toLowerCase();
                        }
                        closePanel();
                    } } });
                    return 'close';
                }),
                item('WARDROBE & DYES', () => this.game.heroSystems.wardrobeRoot()),
            ],
        });
    }

    photoMenu(): MenuNodeFactory {
        return () => ({
            title: 'PHOTO MODE',
            items: [
                item(this.photo ? 'LEAVE PHOTO MODE' : 'ENTER PHOTO MODE', () => {
                    this.togglePhoto();
                    return 'close';
                }),
                item(`FILTER: ${PHOTO_FILTERS[this.photoFilter].name}`, () => {
                    this.photoFilter = (this.photoFilter + 1) % PHOTO_FILTERS.length;
                    this.applyPhotoFilter();
                    return undefined;
                }),
                item('CAPTURE SCREENSHOT', () => {
                    try {
                        const canvas = this.game.canvas;
                        const shot = document.createElement('canvas');
                        shot.width = canvas.width;
                        shot.height = canvas.height;
                        const ctx = shot.getContext('2d');
                        if (ctx) {
                            ctx.filter = PHOTO_FILTERS[this.photoFilter].css || 'none';
                            ctx.drawImage(canvas, 0, 0);
                        }
                        const a = document.createElement('a');
                        a.href = shot.toDataURL('image/png');
                        a.download = `aelmoor-${Date.now()}.png`;
                        a.click();
                        return info(undefined, 'Screenshot saved.');
                    } catch {
                        return info(undefined, 'This browser cannot save screenshots.');
                    }
                }),
            ],
        });
    }

    private loreWorld() {
        return { level: this.game.hero.level, visited: this.game.ext.save.zonesVisited, kills: this.state.kills, flags: this.game.story.flags };
    }

    private loreCount(): number {
        const w = this.loreWorld();
        return LORE.filter((e) => loreUnlocked(e, w)).length;
    }

    loreMenu(): MenuNodeFactory {
        return () => {
            const w = this.loreWorld();
            const cats = [ ...new Set(LORE.map((e) => e.category)) ];
            return {
                title: 'LORE CODEX',
                items: cats.map((cat) => {
                    const entries = LORE.filter((e) => e.category === cat);
                    const open = entries.filter((e) => loreUnlocked(e, w));
                    return item(`${pad(cat, 10)} ${open.length}/${entries.length}`, () => () => ({
                        title: cat,
                        items: entries.map((e) => loreUnlocked(e, w) ? item(e.title, () => info(e.title, e.text)) : item('? ? ?', () => info(undefined, hintFor(e.unlock)), 'blue')),
                    }));
                }),
            };
        };
    }

    regionName(id: string): string {
        return getRegion(id)?.name ?? id;
    }
}

const hintFor = (unlock: string): string => {
    const [ kind, arg ] = unlock.split(':');
    return kind === 'level' ? `Unlocks at level ${arg}.` : kind === 'visit' ? 'Explore more of the world.' : kind === 'kill' ? 'Defeat a certain creature.' : 'A choice or deed unlocks this.';
};

/** Original 8-bit campaign illustration painter. Uses hard-edged pixel blocks and no external assets. */
const paintSilhouette = (ctx: CanvasRenderingContext2D, scene: string) => {
    const rect = (x: number, y: number, w: number, h: number, color: string) => {
        ctx.fillStyle = color;
        ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
    };
    // Star field and distant mountain layers.
    for (let i = 0; i < 42; i++) {
        const x = (i * 97 + 23) % 640;
        const y = (i * 53 + 17) % 205;
        rect(x, y, i % 5 === 0 ? 3 : 2, i % 5 === 0 ? 3 : 2, i % 3 === 0 ? '#ffe9a6' : '#d5e5f2');
    }
    rect(0, 250, 640, 110, '#263b42');
    rect(0, 282, 640, 78, '#172a32');
    // Aelmoor's horizon: pixelated hills, firs and a winding road.
    for (let x = 0; x < 640; x += 64) {
        rect(x, 232 + x % 3 * 8, 70, 100, x % 2 ? '#31523d' : '#3d6045');
        rect(x + 12, 218 + x % 4 * 6, 10, 30, '#183c2e');
        rect(x + 5, 226 + x % 4 * 6, 24, 8, '#214b34');
    }
    rect(0, 320, 640, 40, '#17251f');
    if (scene === 'castle' || scene === 'tower') {
        // ShadowBane's fortress: crenellated walls, lit windows and dark spires.
        rect(168, 204, 304, 156, '#211b31');
        rect(194, 174, 42, 186, '#30243e');
        rect(404, 174, 42, 186, '#30243e');
        rect(276, 126, 88, 234, '#24182f');
        rect(288, 102, 64, 28, '#35223f');
        rect(304, 70, 32, 34, '#21152e');
        rect(184, 158, 62, 18, '#382742');
        rect(394, 158, 62, 18, '#382742');
        for (let x = 208; x < 440; x += 38) rect(x, 248, 12, 20, '#f2a34b');
        rect(306, 278, 28, 82, '#090b18');
        rect(318, 146, 4, 76, '#b33c58');
        rect(302, 190, 36, 8, '#b33c58');
    }
    if (scene === 'fire') {
        // The last lantern, rendered as a bright pixel-art relic.
        rect(0, 316, 640, 44, '#3a2119');
        rect(282, 210, 76, 100, '#6e4428');
        rect(294, 190, 52, 24, '#d28a37');
        rect(302, 154, 36, 36, '#ffe58a');
        rect(310, 126, 20, 28, '#fff4c4');
        rect(294, 176, 52, 8, '#fff2a0');
        rect(304, 116, 32, 10, '#ffc65d');
        rect(272, 220, 96, 8, '#e5a64a');
        rect(312, 86, 16, 30, '#fff1ad');
    }
    if (scene === 'sea') {
        rect(0, 270, 640, 90, '#173b59');
        for (let x = 0; x < 640; x += 48) {
            rect(x, 286 + x % 3 * 8, 34, 5, '#5c9db4');
            rect(x + 14, 310 + x % 4 * 5, 26, 4, '#2e718d');
        }
        rect(82, 224, 116, 12, '#4b3329');
        rect(118, 154, 8, 70, '#68432c');
        rect(128, 164, 54, 48, '#d6d0b7');
        rect(140, 142, 30, 22, '#38283b');
        rect(416, 236, 118, 12, '#4b3329');
        rect(454, 164, 8, 72, '#68432c');
        rect(462, 176, 54, 50, '#c6c0aa');
    }
    if (scene === 'stars') {
        // Floating islands and an ancient sky citadel.
        rect(78, 250, 132, 24, '#5b657e');
        rect(100, 274, 88, 18, '#39445f');
        rect(410, 224, 150, 28, '#65718a');
        rect(438, 252, 96, 20, '#3d4a68');
        rect(264, 164, 112, 18, '#9ba8ba');
        rect(278, 118, 84, 46, '#677b9a');
        rect(296, 92, 48, 26, '#c2c9d2');
        rect(314, 54, 12, 38, '#e4d8a1');
        rect(308, 44, 24, 10, '#fff0b2');
    }
    if (scene === 'hills') {
        // Aelmoor's bright capital and the road leading to its gates.
        rect(248, 198, 144, 130, '#9c7650');
        rect(230, 188, 180, 20, '#c5a06b');
        rect(270, 156, 28, 42, '#d5b77e');
        rect(342, 156, 28, 42, '#d5b77e');
        rect(296, 232, 48, 96, '#4b3440');
        rect(0, 330, 640, 30, '#8b704b');
        rect(300, 330, 40, 30, '#c9a46b');
    }
    // Four travelling heroes, their cloaks and weapons.
    const hero = (x: number, color: string, weapon: string) => {
        rect(x, 270, 18, 34, color);
        rect(x + 3, 256, 12, 14, '#e5bd8b');
        rect(x + 1, 250, 16, 7, '#47313b');
        rect(x + 2, 304, 6, 18, '#302b38');
        rect(x + 11, 304, 6, 18, '#302b38');
        rect(x + 18, 270, 4, 36, weapon);
        rect(x - 3, 278, 5, 20, '#d2b36e');
    };
    hero(224, '#426ca1', '#c7d7e5');
    hero(252, '#8b4b52', '#d7c28d');
    hero(380, '#4f7b56', '#d4e5a4');
    hero(408, '#805b9b', '#e2c3f0');
    if (scene === 'tower') {
        // The Dusk King on the citadel balcony.
        rect(306, 190, 28, 58, '#100d1c');
        rect(300, 176, 40, 18, '#24152d');
        rect(306, 160, 28, 16, '#d4b25e');
        rect(310, 146, 20, 14, '#17101f');
        rect(300, 140, 8, 12, '#d4b25e');
        rect(332, 140, 8, 12, '#d4b25e');
        rect(316, 198, 8, 16, '#b83a58');
    }
    // Foreground grass and cinematic letterbox.
    for (let x = 0; x < 640; x += 24) rect(x, 350 - x % 3 * 2, 10, 4, '#64814b');
    rect(0, 0, 640, 8, '#080812');
    rect(0, 352, 640, 8, '#080812');
};
