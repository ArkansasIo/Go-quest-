import { SpriteSheet } from 'gtp';
import { BaseState } from './BaseState';
import { DwGame } from './DwGame';
import { EquipmentState } from './EquipmentState';
import { paintGear } from './heroGear';
import { GearSlot, SCREEN_SLOTS, ScreenSlot, SLOT_LABEL, gearTable } from './aelmoor/gearSystem';
import { rarityColor } from './aelmoor/rarity';
import { gearDisplayName, rarityGrade } from './systems/gear';
import { computeAttributes } from './systems/characters';
import { getJob, getRace } from './systems/jobs';
import { levelProgress, MAX_LEVEL, xpToNextLevel } from './systems/progression';

const LEFT_SLOTS: ScreenSlot[] = [ 'helm', 'armor', 'gauntlets', 'greaves', 'cloak', 'belt' ];
const RIGHT_SLOTS: ScreenSlot[] = [ 'weapon', 'shield', 'amulet', 'ring', 'relic', 'artifact' ];
const GOLD = '#d8b048';
const BRIGHT = '#f4d99a';
const PANEL = 'rgba(10, 15, 22, 0.94)';
const MUTED = '#929da5';

/**
 * World-of-Warcraft-inspired character paper doll, built with Aelmoor's existing
 * dark slate, antique-gold and rarity palette. All equipment changes still use
 * the game's existing EquipmentState and inventory logic.
 */
export class CharacterSheetState extends BaseState {

    private selection = 0;
    private time = 0;
    private readonly returnTo: BaseState;

    constructor(game: DwGame, returnTo: BaseState) {
        super(game);
        this.returnTo = returnTo;
    }

    private isGearSlot(slot: ScreenSlot): slot is GearSlot {
        return slot !== 'relic' && slot !== 'artifact';
    }

    private itemName(slot: ScreenSlot): string {
        const game = this.game;
        if (this.isGearSlot(slot)) {
            const key = game.getWorn(slot);
            return key ? gearTable(game.getEquipment(), slot)[key]?.displayName ?? key : 'Empty';
        }
        const item = game.ext.save[slot];
        return item ? gearDisplayName(item) : 'Empty';
    }

    private itemColor(slot: ScreenSlot): string {
        if (this.isGearSlot(slot)) {
            return this.game.getWorn(slot) ? rarityColor(this.game.wornRarityOf(slot)) : MUTED;
        }
        const item = this.game.ext.save[slot];
        return item ? rarityColor(rarityGrade(item.quality)) : MUTED;
    }

    private openEquipment() {
        this.game.audio.playSound('confirmation');
        this.game.setState(new EquipmentState(this.game, this));
    }

    override update(delta: number) {
        this.handleDefaultKeys();
        this.time += delta;
        const im = this.game.inputManager;
        if (im.up(true)) {
            this.selection = (this.selection - 1 + SCREEN_SLOTS.length) % SCREEN_SLOTS.length;
        } else if (im.down(true)) {
            this.selection = (this.selection + 1) % SCREEN_SLOTS.length;
        } else if (im.left(true)) {
            this.selection = (this.selection + 6) % SCREEN_SLOTS.length;
        } else if (im.right(true)) {
            this.selection = (this.selection + 6) % SCREEN_SLOTS.length;
        } else if (this.game.actionKeyPressed() || im.enter(true)) {
            this.openEquipment();
        } else if (this.game.cancelKeyPressed()) {
            this.game.audio.playSound('menu');
            this.game.setState(this.returnTo);
        }
    }

    /** Characters of the game font that fit in a width. */
    private fit(text: string, width: number): string {
        const chars = Math.max(1, Math.floor(width / this.game.stringWidth('M')));
        return text.length > chars ? text.substring(0, chars) : text;
    }

    private panel(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
        ctx.fillStyle = PANEL;
        ctx.fillRect(x, y, w, h);
        ctx.strokeStyle = 'rgba(216, 176, 72, 0.62)';
        ctx.lineWidth = Math.max(1, this.game.scale);
        ctx.strokeRect(x, y, w, h);
    }

    private drawSlot(ctx: CanvasRenderingContext2D, slot: ScreenSlot, x: number, y: number, w: number, h: number, selected: boolean) {
        const sc = this.game.scale;
        const lh = this.game.stringHeight();
        ctx.fillStyle = selected ? 'rgba(216, 176, 72, 0.23)' : 'rgba(30, 39, 48, 0.82)';
        ctx.fillRect(x, y, w, h);
        ctx.strokeStyle = selected ? BRIGHT : 'rgba(216, 176, 72, 0.22)';
        ctx.lineWidth = selected ? 2 * sc : sc;
        ctx.strokeRect(x, y, w, h);
        const pad = 3 * sc;
        this.game.drawString(this.fit(SLOT_LABEL[slot], w - 2 * pad), x + pad, y + 2 * sc, selected ? 'blue' : undefined);
        this.game.drawString(this.fit(this.itemName(slot), w - 2 * pad), x + pad, y + 3 * sc + lh, this.itemColor(slot));
    }

    private drawAvatar(ctx: CanvasRenderingContext2D, x: number, y: number, size: number) {
        const game = this.game;
        const eq = game.getEquipment();
        const weaponKey = game.getWorn('weapon');
        const armorKey = game.getWorn('armor');
        const shieldKey = game.getWorn('shield');
        const weapon = weaponKey ? gearTable(eq, 'weapon')[weaponKey] : undefined;
        const armor = armorKey ? gearTable(eq, 'armor')[armorKey] : undefined;
        const shield = shieldKey ? gearTable(eq, 'shield')[shieldKey] : undefined;
        const look = {
            weaponClass: weapon?.class ?? weapon?.subclass,
            weaponRarity: game.wornRarityOf('weapon'),
            armorTier: armor?.tier,
            armorRarity: game.wornRarityOf('armor'),
            shield: !!shield,
            shieldRarity: game.wornRarityOf('shield'),
        };
        const sprite: SpriteSheet = game.assets.get('hero');
        const tile = game.getTileSize();
        const scale = size / tile;
        const frame = Math.floor(this.time / 300) % 2;
        ctx.save();
        ctx.fillStyle = 'rgba(32, 58, 67, 0.45)';
        ctx.beginPath();
        ctx.ellipse(x + size / 2, y + size * 0.95, size * 0.45, size * 0.12, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.imageSmoothingEnabled = false;
        ctx.translate(x, y);
        ctx.scale(scale, scale);
        paintGear(ctx, 0, 0, tile, look, 'south', frame, true);
        sprite.drawSprite(ctx, 0, 0, game.heroLook, 0);
        paintGear(ctx, 0, 0, tile, look, 'south', frame, false);
        ctx.restore();
    }

    override render(ctx: CanvasRenderingContext2D) {
        const game = this.game;
        const sc = game.scale;
        const w = game.getWidth();
        const h = game.getHeight();
        const lh = game.stringHeight();
        const hero = game.hero;
        const save = game.ext.save;
        const race = getRace(save.race);
        const job = getJob(save.job);
        const attributes = computeAttributes(save.race, save.job);

        game.clearScreen('#080c12');
        ctx.strokeStyle = GOLD;
        ctx.lineWidth = sc;
        ctx.strokeRect(2 * sc, 2 * sc, w - 4 * sc, h - 4 * sc);

        const m = 6 * sc;
        game.drawString(this.fit(`${hero.name.toUpperCase()}  LV ${hero.level}  ${job.name.toUpperCase()}`, w - 2 * m), m, m, 'blue');
        game.drawString(this.fit(`${race.name.toUpperCase()}  ${save.title ?? 'ADVENTURER'}`, w - 2 * m), m, m + lh + sc);

        // two slot columns with the hero between them
        const top = m + 2 * lh + 5 * sc;
        const stats = 6 * (lh + 2 * sc);
        const colW = Math.floor(w * 0.36);
        const midX = m + colW + 3 * sc;
        const midW = w - 2 * (m + colW + 3 * sc);
        const areaH = h - top - stats - 3 * m;
        const gap = 2 * sc;
        const slotH = Math.floor((areaH - gap * (LEFT_SLOTS.length - 1)) / LEFT_SLOTS.length);
        LEFT_SLOTS.forEach((slot, i) => {
            this.drawSlot(ctx, slot, m, top + i * (slotH + gap), colW, slotH, SCREEN_SLOTS[this.selection] === slot);
        });
        RIGHT_SLOTS.forEach((slot, i) => {
            this.drawSlot(ctx, slot, w - m - colW, top + i * (slotH + gap), colW, slotH, SCREEN_SLOTS[this.selection] === slot);
        });

        this.panel(ctx, midX, top, midW, areaH - gap);
        const size = Math.min(midW - 8 * sc, game.getTileSize() * 3);
        this.drawAvatar(ctx, midX + (midW - size) / 2, top + (areaH - gap - size) / 2 - lh, size);
        const role = this.fit(job.role.toUpperCase(), midW - 4 * sc);
        game.drawString(role, midX + (midW - game.stringWidth(role)) / 2, top + (areaH - gap + size) / 2, 'blue');

        // stats along the bottom
        const xp = levelProgress(hero.level, hero.exp);
        let y = top + areaH + m;
        const barW = w - 2 * m;
        ctx.fillStyle = '#151d27';
        ctx.fillRect(m, y - 3 * sc, barW, 2 * sc);
        ctx.fillStyle = '#9d78d0';
        ctx.fillRect(m, y - 3 * sc, barW * Math.max(0, Math.min(1, xp)), 2 * sc);
        const line = (text: string, color?: string) => {
            game.drawString(this.fit(text, barW), m, y, color);
            y += lh + 2 * sc;
        };
        line(`HP ${hero.hp}/${hero.maxHp} MP ${hero.mp}/${hero.maxMp} ATK ${hero.getStrength()} DEF ${hero.getDefense()}`, 'statIncrease');
        line(`ILV ${game.workshop.heroItemLevel()} POWER ${game.workshop.power().total} ${hero.level >= MAX_LEVEL ? 'MAX LEVEL' : `NEXT ${xpToNextLevel(hero.level, hero.exp)}XP`}`, 'blue');
        // D20 ability scores
        const attrs = [ 'STR', 'DEX', 'CON', 'INT', 'WIS', 'CHA', 'LCK', 'WIL', 'SPD' ] as const;
        line(attrs.slice(0, 5).map((k) => `${k}${attributes[k]}`).join(' '));
        line(attrs.slice(5).map((k) => `${k}${attributes[k]}`).join(' '));
        const selected = SCREEN_SLOTS[this.selection];
        line(`${SLOT_LABEL[selected]}: ${this.itemName(selected)}`, this.itemColor(selected));
        line('ARROWS SELECT  Z EQUIP  X BACK');
    }
}
