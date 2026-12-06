import { SpriteSheet } from 'gtp';
import { BaseState } from './BaseState';
import { DwGame } from './DwGame';
import { EquipmentState } from './EquipmentState';
import { paintGear, weaponShapeFor } from './heroGear';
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

    private panel(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, title: string) {
        ctx.fillStyle = PANEL;
        ctx.fillRect(x, y, w, h);
        ctx.strokeStyle = 'rgba(216, 176, 72, 0.62)';
        ctx.lineWidth = Math.max(1, this.game.scale);
        ctx.strokeRect(x, y, w, h);
        ctx.fillStyle = 'rgba(216, 176, 72, 0.12)';
        ctx.fillRect(x + 1, y + 1, w - 2, 20);
        this.game.drawString(title, x + 7, y + 5, 'blue');
    }

    private drawSlot(ctx: CanvasRenderingContext2D, slot: ScreenSlot, x: number, y: number, selected: boolean) {
        const sc = this.game.scale;
        const w = 150 * sc;
        const h = 42 * sc;
        ctx.fillStyle = selected ? 'rgba(216, 176, 72, 0.23)' : 'rgba(30, 39, 48, 0.82)';
        ctx.fillRect(x, y, w, h);
        ctx.strokeStyle = selected ? BRIGHT : 'rgba(216, 176, 72, 0.22)';
        ctx.lineWidth = selected ? 2 * sc : sc;
        ctx.strokeRect(x, y, w, h);
        if (selected) {
            this.game.drawArrow(x + 4 * sc, y + 5 * sc);
        }
        const label = SLOT_LABEL[slot];
        const name = this.itemName(slot);
        this.game.drawString(label, x + 9 * sc, y + 5 * sc, selected ? 'blue' : undefined);
        this.game.drawString(name.substring(0, 18), x + 9 * sc, y + 21 * sc, this.itemColor(slot));
    }

    private drawAvatar(ctx: CanvasRenderingContext2D, x: number, y: number) {
        const game = this.game;
        const hero = game.hero;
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
        const pulse = 0.82 + Math.sin(this.time / 420) * 0.05;
        ctx.save();
        ctx.globalAlpha = pulse;
        ctx.fillStyle = 'rgba(32, 58, 67, 0.32)';
        ctx.beginPath();
        ctx.ellipse(x + 48, y + 91, 42, 12, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        paintGear(ctx, x + 16, y + 16, 64, look, 'south', Math.floor(this.time / 300) % 2, true);
        sprite.drawSprite(ctx, x + 16, y + 16, game.heroLook, 0);
        paintGear(ctx, x + 16, y + 16, 64, look, 'south', Math.floor(this.time / 300) % 2, false);
        ctx.restore();
        const cls = weaponShapeFor(look.weaponClass);
        game.drawString(hero.name.toUpperCase().substring(0, 22), x + 6, y + 104, 'blue');
        game.drawString(cls ? `WEAPON: ${String(look.weaponClass).toUpperCase().substring(0, 13)}` : 'UNARMED', x + 6, y + 121);
    }

    override render(ctx: CanvasRenderingContext2D) {
        const game = this.game;
        const sc = game.scale;
        const w = game.getWidth();
        const h = game.getHeight();
        const hero = game.hero;
        const save = game.ext.save;
        const race = getRace(save.race);
        const job = getJob(save.job);
        const attributes = computeAttributes(save.race, save.job);
        const power = game.workshop.power().total;
        const itemLevel = game.workshop.heroItemLevel();

        game.clearScreen('#080c12');
        ctx.fillStyle = 'rgba(24, 34, 43, 0.36)';
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = GOLD;
        ctx.lineWidth = 2 * sc;
        ctx.strokeRect(4 * sc, 4 * sc, w - 8 * sc, h - 8 * sc);

        game.drawString('CHARACTER', 12 * sc, 9 * sc, 'blue');
        game.drawString(`LEVEL ${hero.level}/${MAX_LEVEL}  ${job.name.toUpperCase()}`, 12 * sc, 27 * sc);
        game.drawString(`${race.name.toUpperCase()}  •  ${save.title ?? 'ADVENTURER'}`, 12 * sc, 43 * sc);

        const leftX = 10 * sc;
        const rightX = w - 160 * sc;
        const slotY = 74 * sc;
        this.panel(ctx, leftX, 63 * sc, 154 * sc, 333 * sc, 'ARMOUR');
        this.panel(ctx, rightX, 63 * sc, 154 * sc, 333 * sc, 'WEAPONS & ACCESSORIES');
        LEFT_SLOTS.forEach((slot, i) => {
            this.drawSlot(ctx, slot, leftX + 2 * sc, slotY + i * 51 * sc, SCREEN_SLOTS[this.selection] === slot);
        });
        RIGHT_SLOTS.forEach((slot, i) => {
            this.drawSlot(ctx, slot, rightX + 2 * sc, slotY + i * 51 * sc, SCREEN_SLOTS[this.selection] === slot);
        });

        const centerX = 174 * sc;
        const centerW = w - 348 * sc;
        this.panel(ctx, centerX, 63 * sc, centerW, 333 * sc, 'HERO');
        const avatarX = centerX + (centerW - 96 * sc) / 2;
        this.drawAvatar(ctx, avatarX, 105 * sc);

        const xp = levelProgress(hero.level, hero.exp);
        const barX = centerX + 10 * sc;
        const barY = 252 * sc;
        const barW = centerW - 20 * sc;
        ctx.fillStyle = '#151d27';
        ctx.fillRect(barX, barY, barW, 8 * sc);
        ctx.fillStyle = '#9d78d0';
        ctx.fillRect(barX, barY, barW * Math.max(0, Math.min(1, xp)), 8 * sc);
        ctx.strokeStyle = 'rgba(216, 176, 72, 0.55)';
        ctx.strokeRect(barX, barY, barW, 8 * sc);
        game.drawString(`XP TO NEXT: ${xpToNextLevel(hero.level, hero.exp)}`, barX, barY + 13 * sc);

        const statsY = 287 * sc;
        game.drawString(`HP ${hero.hp}/${hero.maxHp}   MP ${hero.mp}/${hero.maxMp}`, barX, statsY, 'statIncrease');
        game.drawString(`ATK ${hero.getStrength()}  DEF ${hero.getDefense()}`, barX, statsY + 17 * sc);
        game.drawString(`ITEM LV ${itemLevel}  POWER ${power}`, barX, statsY + 34 * sc, 'blue');

        const attrs = [ 'STR', 'DEX', 'CON', 'INT', 'WIS', 'CHA', 'LCK', 'WIL', 'SPD' ] as const;
        const attrY = 350 * sc;
        attrs.forEach((key, i) => {
            const col = i % 3;
            const row = Math.floor(i / 3);
            game.drawString(`${key} ${attributes[key]}`, centerX + 12 * sc + col * 54 * sc, attrY + row * 13 * sc);
        });

        const selected = SCREEN_SLOTS[this.selection];
        const detail = `${SLOT_LABEL[selected]}: ${this.itemName(selected)}`;
        game.drawString(detail.substring(0, 30), 12 * sc, h - 31 * sc, this.itemColor(selected));
        game.drawString('ARROWS: SELECT   Z / CROSS: EQUIP   X / CIRCLE: BACK', 12 * sc, h - 15 * sc);
    }
}
