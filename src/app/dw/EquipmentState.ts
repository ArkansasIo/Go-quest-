import { InputManager } from 'gtp';
import { BaseState } from './BaseState';
import { rarityColor, rarityName } from './aelmoor/rarity';
import { DwGame } from './DwGame';
import { ChoiceBubble } from './ChoiceBubble';
import {
    armorDetailLines, weaponDetailLines, GearPieceData, GearSlot, OwnedGear, SCREEN_SLOTS, SLOT_LABEL, ScreenSlot, describeArmor, describeMods, describeWeapon, gearTable,
    setBonuses,
} from './aelmoor/gearSystem';
import { GearInstance, gearDisplayName, gearMods } from './systems/gear';

interface PickChoice {
    label: string;
    /** Piece from the armory, or a relic/artifact bag index, or 'remove'. */
    owned?: OwnedGear;
    bagIndex?: number;
    remove?: boolean;
}

/**
 * The character's equipment screen: twelve slots (weapon, off-hand, helm, body, gauntlets,
 * greaves, cloak, belt, amulet, ring, relic, artifact), total stats and active set bonuses.
 * Choose a slot to swap in anything the hero owns for it.
 */
export class EquipmentState extends BaseState {

    private readonly returnTo: BaseState;
    private selection = 0;
    private picker?: ChoiceBubble<PickChoice>;
    private message = '';
    private showInfo = false;

    /** Full stat sheet of the selected piece (weapon taxonomy, attributes, substats). */
    private renderInfo(ctx: CanvasRenderingContext2D) {
        const game = this.game;
        const sc = game.scale;
        const slot = SCREEN_SLOTS[this.selection];
        let lines: string[] = [ this.slotDetail(slot) ];
        if (this.isGearSlot(slot)) {
            const data = this.pieceData(slot, game.getWorn(slot));
            if (data && slot === 'weapon') {
                lines = weaponDetailLines(data);
            } else if (data && (data.armorType || data.armorClass)) {
                lines = armorDetailLines(data, game.getEquipment().sets);
            } else if (data) {
                lines = [ SLOT_LABEL[slot], `DEFENSE ${data.defense ?? 0}`, `BONUS ${describeMods(data.mods) || '-'}`, `TIER ${data.tier ?? 0}` ];
            }
        }
        const w = game.getWidth() - 24 * sc;
        const lh = game.stringHeight() + 5 * sc;
        const h = (lines.length + 2) * lh;
        const y0 = 60 * sc;
        ctx.fillStyle = 'rgba(8, 12, 20, 0.95)';
        ctx.fillRect(12 * sc, y0, w, h);
        ctx.strokeStyle = '#d8b048';
        ctx.strokeRect(12 * sc, y0, w, h);
        if (this.isGearSlot(slot)) {
            const key = game.getWorn(slot);
            if (key) {
                lines = [ `${rarityName(game.wornRarityOf(slot))}  ITEM LEVEL ${game.workshop.itemLevelOf({ slot, key })}`, ...lines ];
            }
        }
        const wornColor = this.isGearSlot(slot) && game.getWorn(slot) ? rarityColor(game.wornRarityOf(slot)) : 'blue';
        game.drawString(this.slotItemName(slot).substring(0, 30), 18 * sc, y0 + 6 * sc, wornColor);
        lines.forEach((line, i) => {
            game.drawString(line.substring(0, 31), 18 * sc, y0 + 6 * sc + (i + 1) * lh);
        });
    }

    constructor(game: DwGame, returnTo: BaseState) {
        super(game);
        this.returnTo = returnTo;
    }

    private isGearSlot(slot: ScreenSlot): slot is GearSlot {
        return slot !== 'relic' && slot !== 'artifact';
    }

    private pieceData(slot: GearSlot, key: string | undefined): GearPieceData | undefined {
        return key ? gearTable(this.game.getEquipment(), slot)[key] : undefined;
    }

    private slotItemName(slot: ScreenSlot): string {
        if (this.isGearSlot(slot)) {
            const key = this.game.getWorn(slot);
            return key ? this.pieceData(slot, key)?.displayName ?? key : '-';
        }
        const inst: GearInstance | undefined = this.game.ext.save[slot];
        return inst ? gearDisplayName(inst) : '-';
    }

    private slotDetail(slot: ScreenSlot): string {
        if (this.isGearSlot(slot)) {
            const data = this.pieceData(slot, this.game.getWorn(slot));
            if (!data) {
                return 'Empty.';
            }
            return slot === 'weapon' ? describeWeapon(data) + (data.effect ? `  ON HIT: ${data.effect.toUpperCase()}` : '') :
                describeArmor(data, this.game.getEquipment().sets);
        }
        const inst = this.game.ext.save[slot];
        return inst ? `${inst.quality}  ILVL ${inst.itemLevel}  ${describeMods(gearMods(inst))}` : 'Empty.';
    }

    private openPicker() {
        const slot = SCREEN_SLOTS[this.selection];
        const choices: PickChoice[] = [];
        if (this.isGearSlot(slot)) {
            const eq = this.game.getEquipment();
            this.game.armory.filter((g) => g.slot === slot).forEach((g) => {
                const d = gearTable(eq, slot)[g.key];
                const stat = slot === 'weapon' ? `A${d?.power ?? 0}` : d?.mods ? describeMods(d.mods) : `D${d?.defense ?? 0}`;
                choices.push({ label: `${rarityName(this.game.rarityOf(g)).substring(0, 3)} ${(d?.displayName ?? g.key).substring(0, 17)} ${stat}`.substring(0, 28), owned: g });
            });
            if (slot !== 'weapon' && slot !== 'armor' && slot !== 'shield' && this.game.getWorn(slot)) {
                choices.push({ label: 'REMOVE', remove: true });
            }
        } else {
            this.game.ext.save.bag.forEach((g, i) => {
                if (g.slot === slot) {
                    choices.push({ label: gearDisplayName(g).substring(0, 26), bagIndex: i });
                }
            });
            if (this.game.ext.save[slot]) {
                choices.push({ label: 'REMOVE', remove: true });
            }
        }
        if (!choices.length) {
            this.message = `Nothing to equip as ${SLOT_LABEL[slot].toLowerCase()}.`;
            this.game.audio.playSound('bump');
            return;
        }
        const ts = this.game.getTileSize();
        const rows = Math.min(9, choices.length);
        this.picker = new ChoiceBubble<PickChoice>(this.game, ts * 1, ts * 3, this.game.getWidth() - ts * 2,
            (rows + 2) * 18 * this.game.scale, choices.slice(0, 40), (c) => c.label, true, SLOT_LABEL[slot]);
    }

    private applyChoice(choice: PickChoice) {
        const slot = SCREEN_SLOTS[this.selection];
        const game = this.game;
        if (this.isGearSlot(slot)) {
            if (choice.remove) {
                game.unequipGear(slot);
                this.message = 'Removed.';
            } else if (choice.owned) {
                game.equipGear(choice.owned);
                this.message = `Equipped ${this.slotItemName(slot)}.`;
            }
        } else if (choice.remove) {
            this.message = game.ext.unequip(slot, game.hero).message;
        } else if (choice.bagIndex !== undefined) {
            this.message = game.ext.equipFromBag(choice.bagIndex, game.hero).message;
        }
        game.ext.applyDerived(game.hero);
        game.audio.playSound('confirmation');
    }

    override update(delta: number) {
        this.handleDefaultKeys();
        if (this.picker) {
            this.picker.update(delta);
            if (this.picker.handleInput()) {
                const choice = this.picker.getSelectedItem();
                delete this.picker;
                if (choice) {
                    this.applyChoice(choice);
                }
            }
            return;
        }
        const im: InputManager = this.game.inputManager;
        const half = SCREEN_SLOTS.length / 2;
        if (im.isKeyDown(73, true)) { // I
            this.showInfo = !this.showInfo;
            return;
        }
        if (this.showInfo && this.game.anyKeyDown()) {
            this.showInfo = false;
            return;
        }
        if (im.up(true)) {
            this.selection = (this.selection - 1 + SCREEN_SLOTS.length) % SCREEN_SLOTS.length;
        } else if (im.down(true)) {
            this.selection = (this.selection + 1) % SCREEN_SLOTS.length;
        } else if (im.left(true) || im.right(true)) {
            this.selection = (this.selection + half) % SCREEN_SLOTS.length;
        } else if (this.game.actionKeyPressed()) {
            this.message = '';
            this.openPicker();
        } else if (this.game.cancelKeyPressed()) {
            this.game.setState(this.returnTo);
        }
    }

    override render(ctx: CanvasRenderingContext2D) {
        const game = this.game;
        const W = game.getWidth();
        const H = game.getHeight();
        const sc = game.scale;
        ctx.fillStyle = '#0b0f18';
        ctx.fillRect(0, 0, W, H);
        ctx.strokeStyle = '#d8b048';
        ctx.lineWidth = sc;
        ctx.strokeRect(4 * sc, 4 * sc, W - 8 * sc, H - 8 * sc);
        const hero = game.hero;
        game.drawString(`${hero.name.toUpperCase()}  LV ${hero.level}  EQUIPMENT`, 10 * sc, 10 * sc);

        // 12 slots plus 5 stat lines must fit the screen: tighten the spacing when needed
        const lh = Math.min(game.stringHeight() + 4 * sc, Math.floor((H - 34 * sc) / (SCREEN_SLOTS.length + 5)));
        const cols = Math.max(10, Math.floor((W - 24 * sc) / game.stringWidth('M')));
        SCREEN_SLOTS.forEach((slot, i) => {
            const y = 24 * sc + i * lh;
            if (i === this.selection) {
                ctx.fillStyle = 'rgba(216, 176, 72, 0.2)';
                ctx.fillRect(8 * sc, y - 2 * sc, W - 16 * sc, lh);
                game.drawArrow(9 * sc, y);
            }
            game.drawString(SLOT_LABEL[slot], 18 * sc, y, 'blue');
            const color = this.isGearSlot(slot) && game.getWorn(slot) ? rarityColor(game.wornRarityOf(slot)) : undefined;
            game.drawString(this.slotItemName(slot).substring(0, 20), 18 * sc + game.stringWidth('GAUNTLETS '), y, color);
        });

        // stats panel
        let y = 24 * sc + SCREEN_SLOTS.length * lh + 3 * sc;
        ctx.fillStyle = 'rgba(216, 176, 72, 0.5)';
        ctx.fillRect(10 * sc, y - 4 * sc, W - 20 * sc, sc);
        const mods = game.getExtMods();
        game.drawString(`ATK ${hero.getStrength()}  DEF ${hero.getDefense()}  HP ${hero.maxHp}  MP ${hero.maxMp}`.substring(0, cols), 12 * sc, y);
        y += lh;
        game.drawString(`ITEM LV ${game.workshop.heroItemLevel()}  POWER ${game.workshop.power().total}`.substring(0, cols), 12 * sc, y, 'blue');
        y += lh;
        const sets = setBonuses(game.getEquipment(), game.equippedGear());
        const setLine = sets.map((b) => `${b.name.toUpperCase()} ${b.count}PC`).join(' ');
        game.drawString((setLine ? `SET: ${setLine}` : describeMods(mods) || 'NO SET BONUS').substring(0, cols), 12 * sc, y, setLine ? 'statIncrease' : undefined);
        y += lh;
        game.drawString(this.slotDetail(SCREEN_SLOTS[this.selection]).substring(0, cols), 12 * sc, y);
        y += lh;
        game.drawString((this.message || 'Z: CHANGE  X: BACK  I: INFO').substring(0, cols), 12 * sc, y);
        if (this.showInfo) {
            this.renderInfo(ctx);
        }

        this.picker?.paint(ctx);
    }
}
