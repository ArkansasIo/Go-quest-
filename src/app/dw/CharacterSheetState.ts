import { Image, Keys, SpriteSheet } from 'gtp';
import { BaseState } from './BaseState';
import { DwGame } from './DwGame';
import { EquipmentState } from './EquipmentState';
import { paintGear } from './heroGear';
import { GearSlot, ScreenSlot, SLOT_LABEL, gearTable } from './aelmoor/gearSystem';
import { RARITY_TINT, clampRarity, rarityColor } from './aelmoor/rarity';
import { gearIcon, iconAsset } from './aelmoor/itemIcons';
import { drawClassicFrame } from './Bubble';
import { InfoBubble } from './InfoBubble';
import { gearDisplayName, rarityGrade } from './systems/gear';
import { computeAttributes } from './systems/characters';
import { getJob, getRace } from './systems/jobs';
import { levelProgress, MAX_LEVEL, xpToNextLevel } from './systems/progression';
import { TALISMAN_SLOTS, describeTalisman, talismanDisplay } from './systems/talismans';

const LEFT_SLOTS: ScreenSlot[] = [ 'helm', 'armor', 'gauntlets', 'greaves', 'cloak', 'belt' ];
/** What an empty box says. */
const SLOT_SHORT: Record<ScreenSlot, string> = {
    helm: 'HED', armor: 'BDY', gauntlets: 'HND', greaves: 'FT', cloak: 'BCK', belt: 'BLT',
    weapon: 'WPN', shield: 'OFF', amulet: 'NCK', ring: 'RNG', relic: 'REL', artifact: 'ART',
};
const RIGHT_SLOTS: ScreenSlot[] = [ 'weapon', 'shield', 'amulet', 'ring', 'relic', 'artifact' ];
const MUTED = '#929da5';

/**
 * The character screen, laid out like an ARPG paper doll: the hero in the middle with six gear
 * boxes on each side, and the stats panel on the right. Drawn in the game's black-and-white
 * frames with the item pictures. Choosing a box opens the EquipmentState to change it.
 */
export class CharacterSheetState extends BaseState {

    private selection = 0;
    private talismanPage = false;
    private talismanChoosing = false;
    private talismanChoice = 0;
    private info?: InfoBubble;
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
        if (this.info) {
            this.info.update(delta);
            if (this.info.handleInput()) delete this.info;
            return;
        }
        // T toggles the twelve-slot paper doll and dedicated nine-slot talisman loadout.
        if (im.isKeyDown(Keys.KEY_T, true)) {
            this.talismanPage = !this.talismanPage;
            this.talismanChoosing = false;
            this.selection = 0;
            this.game.audio.playSound('menu');
            return;
        }
        if (this.talismanPage) {
            if (this.talismanChoosing) {
                const slot = TALISMAN_SLOTS[this.selection];
                const equippedId = this.game.ext.save.talismans.equipped[slot];
                const choices = this.game.ext.save.talismans.inventory.length + (equippedId ? 1 : 0);
                if (im.up(true)) this.talismanChoice = (this.talismanChoice + Math.max(1, choices) - 1) % Math.max(1, choices);
                else if (im.down(true)) this.talismanChoice = (this.talismanChoice + 1) % Math.max(1, choices);
                else if (this.game.actionKeyPressed() || im.enter(true)) {
                    const offset = equippedId ? 1 : 0;
                    if (equippedId && this.talismanChoice === 0) {
                        const result = this.game.ext.unequipTalisman(slot, this.game.hero);
                        this.info = new InfoBubble(this.game, 'TALISMAN SLOT', [ result.message ]);
                    } else {
                        const candidate = this.game.ext.save.talismans.inventory[this.talismanChoice - offset];
                        if (candidate) {
                            const result = this.game.ext.equipTalisman(slot, candidate.id, this.game.hero);
                            this.info = new InfoBubble(this.game, 'TALISMAN SLOT', [ result.message ]);
                        }
                    }
                    this.talismanChoosing = false;
                } else if (this.game.cancelKeyPressed()) {
                    this.talismanChoosing = false;
                }
                return;
            }
            const col = this.selection % 3;
            const row = Math.floor(this.selection / 3);
            if (im.up(true)) this.selection = ((row + 2) % 3) * 3 + col;
            else if (im.down(true)) this.selection = ((row + 1) % 3) * 3 + col;
            else if (im.left(true)) this.selection = row * 3 + (col + 2) % 3;
            else if (im.right(true)) this.selection = row * 3 + (col + 1) % 3;
            else if (this.game.actionKeyPressed() || im.enter(true)) {
                this.talismanChoosing = true;
                this.talismanChoice = 0;
            } else if (this.game.cancelKeyPressed()) {
                this.talismanPage = false;
                this.selection = 0;
            }
            return;
        }
        const col = Math.floor(this.selection / 6);
        const row = this.selection % 6;
        if (im.up(true)) this.selection = col * 6 + (row + 5) % 6;
        else if (im.down(true)) this.selection = col * 6 + (row + 1) % 6;
        else if (im.left(true) || im.right(true)) this.selection = (1 - col) * 6 + row;
        else if (this.game.actionKeyPressed() || im.enter(true)) this.openEquipment();
        else if (this.game.cancelKeyPressed()) {
            this.game.audio.playSound('menu');
            this.game.setState(this.returnTo);
        }
    }
    /** Characters of the game font that fit in a width. */
    private fit(text: string, width: number): string {
        const max = Math.max(1, Math.floor(width / this.game.stringWidth('M')));
        return text.length > max ? text.substring(0, max) : text;
    }

    /** The slot shown at a place on the screen (left column, then right). */
    private slotAt(index: number): ScreenSlot {
        return index < 6 ? LEFT_SLOTS[index] : RIGHT_SLOTS[index - 6];
    }

    /** The picture of what is worn in a slot, if any. */
    private slotIcon(slot: ScreenSlot): Image | undefined {
        const game = this.game;
        let id: string | undefined;
        if (this.isGearSlot(slot)) {
            const key = game.getWorn(slot);
            if (!key) {
                return undefined;
            }
            id = gearIcon(slot, gearTable(game.getEquipment(), slot)[key]);
        } else if (game.ext.save[slot]) {
            id = slot === 'relic' ? 'boonstone' : 'gem';
        }
        try {
            return id ? game.assets.get(iconAsset(id)) : undefined;
        } catch {
            return undefined;
        }
    }

    /** One square gear box: picture (or the slot's name when empty), rarity border, white when selected. */
    private drawSlotBox(ctx: CanvasRenderingContext2D, slot: ScreenSlot, x: number, y: number, size: number, selected: boolean) {
        const game = this.game;
        const sc = game.scale;
        ctx.fillStyle = '#000';
        ctx.fillRect(x, y, size, size);
        const worn = this.isGearSlot(slot) ? !!game.getWorn(slot) : !!game.ext.save[slot];
        const grade = this.isGearSlot(slot) ? game.wornRarityOf(slot) : rarityGrade(game.ext.save[slot]?.quality ?? 'Common');
        const [ r, g, b ] = RARITY_TINT[clampRarity(grade) - 1];
        ctx.strokeStyle = selected ? '#fff' : worn ? `rgb(${r}, ${g}, ${b})` : '#555';
        ctx.lineWidth = selected ? 2 * sc : sc;
        ctx.strokeRect(x + sc / 2, y + sc / 2, size - sc, size - sc);
        const icon = this.slotIcon(slot);
        if (icon) {
            ctx.save();
            ctx.imageSmoothingEnabled = false;
            const pad = 6 * sc;
            const s = Math.min((size - 2 * pad) / icon.width, (size - 2 * pad) / icon.height);
            icon.drawScaled(ctx, x + (size - icon.width * s) / 2, y + (size - icon.height * s) / 2, icon.width * s, icon.height * s);
            ctx.restore();
        } else {
            const label = this.fit(SLOT_SHORT[slot], size - 4 * sc);
            game.drawString(label, x + (size - game.stringWidth(label)) / 2, y + (size - game.stringHeight()) / 2, worn ? undefined : 'r1');
        }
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
        if (this.talismanPage) {
            this.renderTalismanPage(ctx);
            this.info?.paint(ctx);
            return;
        }
        const save = game.ext.save;
        const race = getRace(save.race);
        const job = getJob(save.job);
        const attributes = computeAttributes(save.race, save.job);
        const m = 4 * sc;
        const barH = lh + 10 * sc;
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, w, h);

        // title bar: who, and how strong
        drawClassicFrame(ctx, m, m, w - 2 * m, barH, sc);
        const ty = m + (barH - lh) / 2;
        game.drawString(this.fit(`${hero.name.toUpperCase()}  LV ${hero.level} ${job.name.toUpperCase()}`, w * 0.6), m + 10 * sc, ty, 'blue');
        const power = `ILV ${game.workshop.heroItemLevel()}  PWR ${game.workshop.power().total}`;
        game.drawString(power, w - m - 10 * sc - game.stringWidth(power), ty);

        // paper doll: the hero framed by six gear boxes on each side
        const top = m + barH + m;
        const bottom = h - m - barH - m;
        const dollW = Math.round((w - 3 * m) * 0.58);
        drawClassicFrame(ctx, m, top, dollW, bottom - top, sc);
        const pad = 8 * sc;
        const gap = 3 * sc;
        const box = Math.floor(Math.min((bottom - top - 2 * pad - 5 * gap) / 6, dollW * 0.17));
        for (let i = 0; i < 12; i++) {
            const right = i >= 6;
            const bx = right ? m + dollW - pad - box : m + pad;
            const by = top + pad + i % 6 * (box + gap);
            this.drawSlotBox(ctx, this.slotAt(i), bx, by, box, i === this.selection);
        }
        const innerX = m + pad + box + pad;
        const innerW = dollW - 2 * (pad + box + pad);
        const size = Math.min(innerW, (bottom - top) * 0.62);
        const ay = top + (bottom - top - size) / 2 - lh;
        this.drawAvatar(ctx, innerX + (innerW - size) / 2, ay, size);
        const role = this.fit(`${race.name} ${job.role}`.toUpperCase(), innerW);
        game.drawString(role, innerX + (innerW - game.stringWidth(role)) / 2, ay + size + 4 * sc, 'blue');

        // stats panel
        const sx = 2 * m + dollW;
        const sw = w - 3 * m - dollW;
        drawClassicFrame(ctx, sx, top, sw, bottom - top, sc);
        const cols = Math.floor((sw - 16 * sc) / game.stringWidth('M'));
        let y = top + 7 * sc;
        const put = (text: string, color?: string) => {
            if (y + lh > bottom - 4 * sc) {
                return;
            }
            game.drawString(text.substring(0, cols), sx + 8 * sc, y, color);
            y += lh + 4 * sc;
        };
        const selected = this.slotAt(this.selection);
        put(SLOT_LABEL[selected]);
        for (const part of InfoBubble.wrap(this.itemName(selected).toUpperCase(), cols).slice(0, 2)) {
            put(part, this.itemColor(selected));
        }
        y += 4 * sc;
        put('CORE STATS', 'blue');
        put(`HP  ${hero.hp}/${hero.maxHp}`, 'statIncrease');
        put(`MP  ${hero.mp}/${hero.maxMp}`, 'blue');
        put(`ATK ${hero.getStrength()}   DEF ${hero.getDefense()}`);
        y += 4 * sc;
        put('ATTRIBUTES', 'blue');
        const attrs = [ 'STR', 'DEX', 'CON', 'INT', 'WIS', 'CHA', 'LCK', 'WIL', 'SPD' ] as const;
        for (let i = 0; i < attrs.length; i += 3) {
            put(attrs.slice(i, i + 3).map((k) => `${k}${String(attributes[k]).padStart(2, ' ')}`).join(' '));
        }
        y += 4 * sc;
        put(hero.level >= MAX_LEVEL ? 'MAX LEVEL' : `NEXT LV ${xpToNextLevel(hero.level, hero.exp)} XP`);
        // XP bar
        if (y + 6 * sc < bottom - 4 * sc) {
            const xp = levelProgress(hero.level, hero.exp);
            ctx.fillStyle = '#333';
            ctx.fillRect(sx + 8 * sc, y, sw - 16 * sc, 4 * sc);
            ctx.fillStyle = '#fff';
            ctx.fillRect(sx + 8 * sc, y, (sw - 16 * sc) * Math.max(0, Math.min(1, xp)), 4 * sc);
        }

        // controls bar
        drawClassicFrame(ctx, m, h - m - barH, w - 2 * m, barH, sc);
        game.drawString('ARROWS SELECT  Z CHANGE  X BACK', m + 10 * sc, h - m - barH + (barH - lh) / 2);
    }
    /** Nine-slot talisman loadout page navigable with keyboard, PS5 or Xbox D-pad/stick. */
    private renderTalismanPage(ctx: CanvasRenderingContext2D) {
        const game = this.game;
        const sc = game.scale;
        const w = game.getWidth();
        const h = game.getHeight();
        const lh = game.stringHeight();
        const m = 4 * sc;
        const barH = lh + 10 * sc;
        const save = game.ext.save.talismans;
        const power = game.ext.talismanPower();
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, w, h);
        drawClassicFrame(ctx, m, m, w - 2 * m, barH, sc);
        game.drawString('TALISMAN LOADOUT · NINE-SLOT RESONANCE', m + 10 * sc, m + (barH - lh) / 2, 'blue');
        const top = m + barH + m;
        const bottom = h - m - barH - m;
        const gridW = Math.round((w - 3 * m) * 0.62);
        const sideX = 2 * m + gridW;
        const sideW = w - 3 * m - gridW;
        drawClassicFrame(ctx, m, top, gridW, bottom - top, sc);
        drawClassicFrame(ctx, sideX, top, sideW, bottom - top, sc);
        const pad = 10 * sc;
        const gap = 7 * sc;
        const cell = Math.floor(Math.min((gridW - 2 * pad - 2 * gap) / 3, (bottom - top - 2 * pad - 2 * gap) / 3));
        const totalW = cell * 3 + gap * 2;
        const x0 = m + (gridW - totalW) / 2;
        const y0 = top + (bottom - top - totalW) / 2;
        for (let i = 0; i < TALISMAN_SLOTS.length; i++) {
            const slot = TALISMAN_SLOTS[i];
            const charmId = save.equipped[slot];
            const charm = save.inventory.find((entry) => entry.id === charmId);
            const x = x0 + (i % 3) * (cell + gap);
            const y = y0 + Math.floor(i / 3) * (cell + gap);
            ctx.fillStyle = '#101820';
            ctx.fillRect(x, y, cell, cell);
            const rarity = charm?.rarity;
            ctx.strokeStyle = i === this.selection ? '#fff' : rarity === 'MYTHIC' ? '#d8a6ff' : rarity === 'LEGENDARY' ? '#e6a23c' : rarity === 'RARE' ? '#66aaff' : charm ? '#b8c0cc' : '#555';
            ctx.lineWidth = (i === this.selection ? 2 : 1) * sc;
            ctx.strokeRect(x + sc / 2, y + sc / 2, cell - sc, cell - sc);
            game.drawString('CHARM ' + (i + 1), x + 4 * sc, y + 5 * sc, 'blue');
            const name = charm ? talismanDisplay(charm) : 'EMPTY';
            const max = Math.max(5, Math.floor((cell - 8 * sc) / game.stringWidth('M')));
            game.drawString(name.length > max ? name.substring(0, max) : name, x + 4 * sc, y + cell / 2, charm ? undefined : 'r1');
            if (charm) game.drawString(charm.combatPower + ' CP', x + 4 * sc, y + cell - lh - 5 * sc, 'statIncrease');
        }
        const selectedSlot = TALISMAN_SLOTS[this.selection];
        const selectedId = save.equipped[selectedSlot];
        const selected = save.inventory.find((entry) => entry.id === selectedId);
        const cols = Math.max(8, Math.floor((sideW - 16 * sc) / game.stringWidth('M')));
        let y = top + 8 * sc;
        const put = (line: string, color?: string) => {
            if (y + lh > bottom - 5 * sc) return;
            game.drawString(line.substring(0, cols), sideX + 8 * sc, y, color);
            y += lh + 4 * sc;
        };
        put('EQUIPPED POWER ' + power.toLocaleString() + ' CP', 'blue');
        put(save.inventory.length + ' TALISMANS OWNED');
        put('SELECTED: ' + selectedSlot, 'blue');
        if (this.talismanChoosing) {
            put('CHOOSE A CHARM', 'blue');
            const equippedId = save.equipped[selectedSlot];
            if (equippedId) {
                put((this.talismanChoice === 0 ? '> ' : '  ') + 'UNEQUIP CURRENT', this.talismanChoice === 0 ? '#ffffff' : MUTED);
            }
            save.inventory.forEach((entry, index) => {
                const indexInChoices = index + (equippedId ? 1 : 0);
                const color = entry.rarity === 'MYTHIC' ? '#d8a6ff' : entry.rarity === 'LEGENDARY' ? '#e6a23c' : entry.rarity === 'RARE' ? '#66aaff' : '#b8c0cc';
                put((this.talismanChoice === indexInChoices ? '> ' : '  ') + entry.name, this.talismanChoice === indexInChoices ? '#ffffff' : color);
                if (y > bottom - 5 * sc) return;
            });
            if (!save.inventory.length && !equippedId) put('COLLECTION IS EMPTY', 'r1');
        } else if (selected) {
            const color = selected.rarity === 'MYTHIC' ? '#d8a6ff' : selected.rarity === 'LEGENDARY' ? '#e6a23c' : selected.rarity === 'RARE' ? '#66aaff' : '#b8c0cc';
            put(selected.name, color);
            put('ITEM LEVEL ' + selected.itemLevel);
            put('COMBAT POWER ' + selected.combatPower);
            for (const line of describeTalisman(selected).slice(0, 5)) put(line);
        } else {
            put('NO CHARM EQUIPPED');
            put('Press CROSS / Z to equip', 'r1');
            put('a charm from your collection.');
        }
        drawClassicFrame(ctx, m, h - m - barH, w - 2 * m, barH, sc);
        game.drawString(this.talismanChoosing ? 'UP / DOWN CHOOSE  CROSS / Z EQUIP  CIRCLE CANCEL' : 'D-PAD / STICK SELECT  CROSS / Z EQUIP / INSPECT  T / CIRCLE BACK', m + 10 * sc, h - m - barH + (barH - lh) / 2);
    }
}
