import { SpriteSheet } from 'gtp';
import { BaseState } from './BaseState';
import { DwGame } from './DwGame';
import { paintGear, WornLook } from './heroGear';
import { ArmorCosmeticSlot, DYES, Dye, LOOK_CHANGE_PRICE, TRANSMOG_WEAPONS, applyOutfit, createOutfitSlots, dyeColor, saveOutfit } from './aelmoor/wardrobe';
import { HERO_LOOKS } from './aelmoor/creation';
import { gearTable } from './aelmoor/gearSystem';
import { playSfx } from './AudioDirector';

const GOLD = '#d8b048';
const BRIGHT = '#f4d99a';
const PANEL = 'rgba(10, 15, 22, 0.95)';
const MUTED = '#929da5';

type WardrobeRow = 'look' | 'armorDye' | 'helmDye' | 'gauntletsDye' | 'greavesDye' | 'cloakDye' | 'beltDye' | 'weaponDye' | 'weaponLook' | 'shield' | 'outfitSlot' | 'saveOutfit' | 'loadOutfit';

const SLOT_DYE_ROWS: Partial<Record<WardrobeRow, ArmorCosmeticSlot>> = {
    helmDye: 'helm', armorDye: 'armor', gauntletsDye: 'gauntlets',
    greavesDye: 'greaves', cloakDye: 'cloak', beltDye: 'belt',
};

const ROWS: { id: WardrobeRow; label: string }[] = [
    { id: 'look', label: 'HERO APPEARANCE' },
    { id: 'helmDye', label: 'HELM DYE' },
    { id: 'armorDye', label: 'CHEST ARMOUR DYE' },
    { id: 'gauntletsDye', label: 'GLOVES / SHOULDERS DYE' },
    { id: 'greavesDye', label: 'GREAVES DYE' },
    { id: 'cloakDye', label: 'CLOAK DYE' },
    { id: 'beltDye', label: 'BELT DYE' },
    { id: 'weaponDye', label: 'WEAPON DYE' },
    { id: 'weaponLook', label: 'WEAPON TRANSMOG' },
    { id: 'shield', label: 'SHIELD VISIBILITY' },
    { id: 'outfitSlot', label: 'OUTFIT PRESET SLOT' },
    { id: 'saveOutfit', label: 'SAVE CURRENT OUTFIT' },
    { id: 'loadOutfit', label: 'LOAD SAVED OUTFIT' },
];

/** Full-screen cosmetic wardrobe. Cosmetic choices never alter gear stats. */
export class WardrobeState extends BaseState {

    private selected = 0;
    private lookIndex: number;
    private armorDyeIndex: number;
    private weaponDyeIndex: number;
    private weaponLookIndex: number;
    private shieldIndex: number;
    private outfitSlotIndex = 0;
    private time = 0;
    private message = 'Choose a style, preview it, then confirm to apply';
    private readonly returnTo: BaseState;

    constructor(game: DwGame, returnTo: BaseState) {
        super(game);
        this.returnTo = returnTo;
        const wardrobe = game.heroSystems.wardrobe;
        wardrobe.outfits ??= createOutfitSlots();
        this.lookIndex = Math.max(0, Math.min(HERO_LOOKS.length - 1, game.heroLook));
        this.armorDyeIndex = Math.max(0, DYES.findIndex((d) => d.id === (wardrobe.armorDye ?? 'none')));
        this.weaponDyeIndex = Math.max(0, DYES.findIndex((d) => d.id === (wardrobe.weaponDye ?? 'none')));
        const weaponLook = wardrobe.weaponLook ?? 'REAL WEAPON';
        this.weaponLookIndex = Math.max(0, [ 'REAL WEAPON', ...TRANSMOG_WEAPONS ].indexOf(weaponLook));
        this.shieldIndex = wardrobe.hideShield ? 1 : 0;
    }

    private options(row: WardrobeRow): string[] {
        switch (row) {
            case 'look': return HERO_LOOKS;
            case 'armorDye':
            case 'helmDye':
            case 'gauntletsDye':
            case 'greavesDye':
            case 'cloakDye':
            case 'beltDye':
            case 'weaponDye': return DYES.map((d) => d.name);
            case 'weaponLook': return [ 'REAL WEAPON', ...TRANSMOG_WEAPONS ];
            case 'shield': return [ 'SHOW SHIELD', 'HIDE SHIELD' ];
            case 'outfitSlot': return [ 'OUTFIT 1', 'OUTFIT 2', 'OUTFIT 3' ];
            case 'saveOutfit': return [ 'SAVE COSMETICS' ];
            case 'loadOutfit': return [ 'LOAD COSMETICS' ];
        }
    }

    private currentIndex(row: WardrobeRow): number {
        switch (row) {
            case 'look': return this.lookIndex;
            case 'armorDye':
            case 'helmDye':
            case 'gauntletsDye':
            case 'greavesDye':
            case 'cloakDye':
            case 'beltDye': return this.armorDyeIndex;
            case 'weaponDye': return this.weaponDyeIndex;
            case 'weaponLook': return this.weaponLookIndex;
            case 'shield': return this.shieldIndex;
            case 'outfitSlot': return this.outfitSlotIndex;
            case 'saveOutfit':
            case 'loadOutfit': return 0;
        }
    }

    private syncDyeSelection() {
        const row = ROWS[this.selected].id;
        const slot = SLOT_DYE_ROWS[row];
        if (slot) {
            const id = this.game.heroSystems.wardrobe.slotDyes?.[slot] ?? (slot === 'armor' ? this.game.heroSystems.wardrobe.armorDye : undefined);
            const index = DYES.findIndex((d) => d.id === id);
            this.armorDyeIndex = Math.max(0, index);
        }
    }

    private setIndex(row: WardrobeRow, value: number) {
        const count = this.options(row).length;
        const next = (value + count) % count;
        switch (row) {
            case 'look': this.lookIndex = next; break;
            case 'armorDye':
            case 'helmDye':
            case 'gauntletsDye':
            case 'greavesDye':
            case 'cloakDye':
            case 'beltDye': this.armorDyeIndex = next; break;
            case 'weaponDye': this.weaponDyeIndex = next; break;
            case 'weaponLook': this.weaponLookIndex = next; break;
            case 'shield': this.shieldIndex = next; break;
            case 'outfitSlot': this.outfitSlotIndex = next; break;
            case 'saveOutfit':
            case 'loadOutfit': break;
        }
    }

    private selectedDye(row: WardrobeRow): Dye {
        return DYES[row === 'weaponDye' ? this.weaponDyeIndex : this.armorDyeIndex];
    }

    private applySelection() {
        const row = ROWS[this.selected].id;
        const wardrobe = this.game.heroSystems.wardrobe;
        switch (row) {
            case 'look':
                if (this.lookIndex === this.game.heroLook) {
                    return 'That appearance is already active.';
                }
                if (this.game.party.gold < LOOK_CHANGE_PRICE) {
                    return `A new appearance costs ${LOOK_CHANGE_PRICE} gold.`;
                }
                this.game.party.gold -= LOOK_CHANGE_PRICE;
                this.game.heroLook = this.lookIndex;
                playSfx(this.game, 'equip');
                return `${HERO_LOOKS[this.lookIndex]} appearance applied.`;
            case 'armorDye':
            case 'helmDye':
            case 'gauntletsDye':
            case 'greavesDye':
            case 'cloakDye':
            case 'beltDye':
            case 'weaponDye': {
                const dye = this.selectedDye(row);
                if (!wardrobe.dyes.includes(dye.id)) {
                    if (this.game.party.gold < dye.price) {
                        return `${dye.name} dye costs ${dye.price} gold.`;
                    }
                    this.game.party.gold -= dye.price;
                    wardrobe.dyes.push(dye.id);
                }
                const slot = SLOT_DYE_ROWS[row];
                if (slot) {
                    wardrobe.slotDyes ??= {};
                    if (dye.id === 'none') wardrobe.slotDyes[slot] = undefined;
                    else wardrobe.slotDyes[slot] = dye.id;
                } else {
                    wardrobe.weaponDye = dye.id === 'none' ? undefined : dye.id;
                }
                playSfx(this.game, 'equip');
                return dye.id === 'none' ? 'Dye removed from this slot.' : `${dye.name} dye applied.`;
            }
            case 'weaponLook': {
                const look = this.options(row)[this.weaponLookIndex];
                if (look === 'REAL WEAPON') {
                    delete wardrobe.weaponLook;
                    return 'Real weapon appearance restored.';
                }
                wardrobe.weaponLook = look;
                playSfx(this.game, 'equip');
                return `Weapon appearance changed to ${look}.`;
            }
            case 'shield':
                wardrobe.hideShield = this.shieldIndex === 1;
                return wardrobe.hideShield ? 'Shield hidden cosmetically.' : 'Shield appearance restored.';
            case 'outfitSlot':
                return `Outfit preset ${this.outfitSlotIndex + 1} selected.`;
            case 'saveOutfit':
                saveOutfit(wardrobe, this.game.heroLook, `OUTFIT ${this.outfitSlotIndex + 1}`, this.outfitSlotIndex);
                playSfx(this.game, 'equip');
                return `Cosmetic outfit saved to preset ${this.outfitSlotIndex + 1}.`;
            case 'loadOutfit': {
                const look = applyOutfit(wardrobe, this.outfitSlotIndex);
                if (look === undefined) return `Preset ${this.outfitSlotIndex + 1} is empty.`;
                this.game.heroLook = look;
                this.lookIndex = look;
                this.armorDyeIndex = Math.max(0, DYES.findIndex((d) => d.id === (wardrobe.slotDyes?.armor ?? wardrobe.armorDye)));
                this.weaponDyeIndex = Math.max(0, DYES.findIndex((d) => d.id === wardrobe.weaponDye));
                this.weaponLookIndex = Math.max(0, [ 'REAL WEAPON', ...TRANSMOG_WEAPONS ].indexOf(wardrobe.weaponLook ?? 'REAL WEAPON'));
                this.shieldIndex = wardrobe.hideShield ? 1 : 0;
                playSfx(this.game, 'equip');
                return `Preset ${this.outfitSlotIndex + 1} applied.`;
            }
        }
    }

    private previewLook(): WornLook {
        const game = this.game;
        const wardrobe = game.heroSystems.wardrobe;
        const weaponKey = game.getWorn('weapon');
        const armorKey = game.getWorn('armor');
        const shieldKey = game.getWorn('shield');
        const weapon = weaponKey ? gearTable(game.getEquipment(), 'weapon')[weaponKey] : undefined;
        const armor = armorKey ? gearTable(game.getEquipment(), 'armor')[armorKey] : undefined;
        const shield = shieldKey ? gearTable(game.getEquipment(), 'shield')[shieldKey] : undefined;
        const armorDye = DYES[this.armorDyeIndex];
        const weaponDye = DYES[this.weaponDyeIndex];
        const selectedRow = ROWS[this.selected].id;
        return {
            weaponClass: weapon ? this.weaponLookIndex === 0 ? wardrobe.weaponLook ?? weapon.class ?? weapon.subclass :
                this.options('weaponLook')[this.weaponLookIndex] : undefined,
            weaponRarity: game.wornRarityOf('weapon'),
            armorTier: armor?.tier,
            armorRarity: game.wornRarityOf('armor'),
            shield: !!shield && (selectedRow === 'shield' ? this.currentIndex('shield') === 0 : !wardrobe.hideShield),
            shieldRarity: game.wornRarityOf('shield'),
            plateColor: dyeColor(wardrobe.slotDyes?.armor ?? wardrobe.armorDye),
            glowColor: selectedRow === 'weaponDye' ? dyeColor(weaponDye.id) : game.heroSystems.glowColor(),
            slotColors: {
                helm: selectedRow === 'helmDye' ? dyeColor(armorDye.id) : dyeColor(wardrobe.slotDyes?.helm),
                armor: selectedRow === 'armorDye' ? dyeColor(armorDye.id) : dyeColor(wardrobe.slotDyes?.armor ?? wardrobe.armorDye),
                gauntlets: selectedRow === 'gauntletsDye' ? dyeColor(armorDye.id) : dyeColor(wardrobe.slotDyes?.gauntlets),
                greaves: selectedRow === 'greavesDye' ? dyeColor(armorDye.id) : dyeColor(wardrobe.slotDyes?.greaves),
                cloak: selectedRow === 'cloakDye' ? dyeColor(armorDye.id) : dyeColor(wardrobe.slotDyes?.cloak),
                belt: selectedRow === 'beltDye' ? dyeColor(armorDye.id) : dyeColor(wardrobe.slotDyes?.belt),
            },
        };
    }

    override update(delta: number) {
        this.handleDefaultKeys();
        this.time += delta;
        const im = this.game.inputManager;
        if (im.up(true)) {
            this.selected = (this.selected - 1 + ROWS.length) % ROWS.length;
            this.syncDyeSelection();
        } else if (im.down(true)) {
            this.selected = (this.selected + 1) % ROWS.length;
            this.syncDyeSelection();
        } else if (im.left(true)) {
            const row = ROWS[this.selected].id;
            this.setIndex(row, this.currentIndex(row) - 1);
        } else if (im.right(true)) {
            const row = ROWS[this.selected].id;
            this.setIndex(row, this.currentIndex(row) + 1);
        } else if (this.game.actionKeyPressed() || im.enter(true)) {
            this.message = this.applySelection();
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
        ctx.fillRect(x + 1, y + 1, w - 2, 22 * this.game.scale);
        this.game.drawString(title, x + 8 * this.game.scale, y + 5 * this.game.scale, 'blue');
    }

    private drawPreview(ctx: CanvasRenderingContext2D, x: number, y: number) {
        const game = this.game;
        const sc = game.scale;
        const sprite: SpriteSheet = game.assets.get('hero');
        const look = this.previewLook();
        const pulse = 0.9 + Math.sin(this.time / 450) * 0.04;
        ctx.save();
        ctx.globalAlpha = pulse;
        ctx.fillStyle = 'rgba(32, 58, 67, 0.34)';
        ctx.beginPath();
        ctx.ellipse(x + 64 * sc, y + 122 * sc, 48 * sc, 13 * sc, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        paintGear(ctx, x + 16 * sc, y + 18 * sc, 96 * sc, look, 'south', Math.floor(this.time / 300) % 2, true);
        sprite.drawSprite(ctx, x + 16 * sc, y + 18 * sc, this.lookIndex, 0);
        paintGear(ctx, x + 16 * sc, y + 18 * sc, 96 * sc, look, 'south', Math.floor(this.time / 300) % 2, false);
        ctx.restore();
        game.drawString(game.hero.name.toUpperCase().substring(0, 20), x + 6 * sc, y + 140 * sc, 'blue');
    }

    override render(ctx: CanvasRenderingContext2D) {
        const game = this.game;
        const sc = game.scale;
        const w = game.getWidth();
        const h = game.getHeight();
        const wardrobe = game.heroSystems.wardrobe;
        game.clearScreen('#080c12');
        ctx.fillStyle = 'rgba(24, 34, 43, 0.36)';
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = GOLD;
        ctx.lineWidth = 2 * sc;
        ctx.strokeRect(4 * sc, 4 * sc, w - 8 * sc, h - 8 * sc);
        game.drawString('WARDROBE & APPEARANCE', 12 * sc, 10 * sc, 'blue');
        game.drawString('COSMETIC CHANGES NEVER ALTER COMBAT STATS', 12 * sc, 29 * sc, 'gold');

        const listX = 12 * sc;
        const listY = 62 * sc;
        const listW = Math.min(228 * sc, w * 0.48);
        this.panel(ctx, listX, 52 * sc, listW, 314 * sc, 'CUSTOMIZATION');
        ROWS.forEach((row, i) => {
            const y = listY + i * 23 * sc;
            const active = i === this.selected;
            ctx.fillStyle = active ? 'rgba(216, 176, 72, 0.22)' : 'rgba(30, 39, 48, 0.82)';
            ctx.fillRect(listX + 4 * sc, y, listW - 8 * sc, 21 * sc);
            ctx.strokeStyle = active ? BRIGHT : 'rgba(216, 176, 72, 0.24)';
            ctx.strokeRect(listX + 4 * sc, y, listW - 8 * sc, 26 * sc);
            game.drawString(row.label, listX + 12 * sc, y + 0 * sc, active ? 'blue' : undefined);
            const value = this.options(row.id)[this.currentIndex(row.id)];
            game.drawString(`< ${value.toUpperCase().substring(0, 22)} >`, listX + 12 * sc, y + 11 * sc, active ? 'gold' : MUTED);
        });

        const previewX = listX + listW + 12 * sc;
        const previewW = w - previewX - 12 * sc;
        this.panel(ctx, previewX, 52 * sc, previewW, 314 * sc, 'LIVE PREVIEW');
        const avatarX = previewX + (previewW - 128 * sc) / 2;
        this.drawPreview(ctx, avatarX, 84 * sc);
        const activeRow = ROWS[this.selected].id;
        let cost = 0;
        if (activeRow === 'look' && this.lookIndex !== game.heroLook) cost = LOOK_CHANGE_PRICE;
        if (activeRow !== 'look' && activeRow !== 'weaponLook' && activeRow !== 'shield' && activeRow !== 'outfitSlot' && activeRow !== 'saveOutfit' && activeRow !== 'loadOutfit') {
            const dye = this.selectedDye(activeRow);
            cost = wardrobe.dyes.includes(dye.id) ? 0 : dye.price;
        }
        game.drawString(`GOLD: ${game.party.gold}   APPLY COST: ${cost}`, previewX + 10 * sc, 318 * sc, 'gold');
        game.drawString('LEFT / RIGHT: PREVIEW   CONFIRM: APPLY   CANCEL: BACK', 12 * sc, h - 32 * sc);
        game.drawString(this.message.substring(0, 58), 12 * sc, h - 15 * sc, MUTED);
    }
}
