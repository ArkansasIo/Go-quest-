/**
 * Drawing the hero's paper doll: the twelve gear boxes and the hero wearing them. Shared by the
 * character screen (CharacterSheetState) and the inventory screen (InventoryState).
 */
import { Image, SpriteSheet } from 'gtp';
import type { DwGame } from './DwGame';
import { paintGear } from './heroGear';
import { GearSlot, ScreenSlot, gearTable } from './aelmoor/gearSystem';
import { RARITY_TINT, clampRarity, rarityColor } from './aelmoor/rarity';
import { gearIcon, iconAsset } from './aelmoor/itemIcons';
import { gearDisplayName, rarityGrade } from './systems/gear';

export const LEFT_SLOTS: ScreenSlot[] = [ 'helm', 'armor', 'gauntlets', 'greaves', 'cloak', 'belt' ];
export const RIGHT_SLOTS: ScreenSlot[] = [ 'weapon', 'shield', 'amulet', 'ring', 'relic', 'artifact' ];
/** What an empty box says. */
export const SLOT_SHORT: Record<ScreenSlot, string> = {
    helm: 'HED', armor: 'BDY', gauntlets: 'HND', greaves: 'FT', cloak: 'BCK', belt: 'BLT',
    weapon: 'WPN', shield: 'OFF', amulet: 'NCK', ring: 'RNG', relic: 'REL', artifact: 'ART',
};
export const MUTED = '#929da5';

export const isGearSlot = (slot: ScreenSlot): slot is GearSlot => slot !== 'relic' && slot !== 'artifact';

/** The slot shown at a place on the doll (left column 0-5, then right 6-11). */
export const slotAt = (index: number): ScreenSlot => index < 6 ? LEFT_SLOTS[index] : RIGHT_SLOTS[index - 6];

/** Characters of the game font that fit in a width. */
export const fitText = (game: DwGame, text: string, width: number): string => {
    const max = Math.max(1, Math.floor(width / game.stringWidth('M')));
    return text.length > max ? text.substring(0, max) : text;
};

export const slotItemName = (game: DwGame, slot: ScreenSlot): string => {
    if (isGearSlot(slot)) {
        const key = game.getWorn(slot);
        return key ? gearTable(game.getEquipment(), slot)[key]?.displayName ?? key : 'Empty';
    }
    const item = game.ext.save[slot];
    return item ? gearDisplayName(item) : 'Empty';
};

export const slotItemColor = (game: DwGame, slot: ScreenSlot): string => {
    if (isGearSlot(slot)) {
        return game.getWorn(slot) ? rarityColor(game.wornRarityOf(slot)) : MUTED;
    }
    const item = game.ext.save[slot];
    return item ? rarityColor(rarityGrade(item.quality)) : MUTED;
};

/** The picture of what is worn in a slot, if any. */
export const slotIcon = (game: DwGame, slot: ScreenSlot): Image | undefined => {
    let id: string | undefined;
    if (isGearSlot(slot)) {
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
};

/** One square gear box: picture (or the slot's name when empty), rarity border, white when selected. */
export const drawSlotBox = (game: DwGame, ctx: CanvasRenderingContext2D, slot: ScreenSlot, x: number, y: number, size: number, selected: boolean) => {
    const sc = game.scale;
    ctx.fillStyle = '#000';
    ctx.fillRect(x, y, size, size);
    const worn = isGearSlot(slot) ? !!game.getWorn(slot) : !!game.ext.save[slot];
    const grade = isGearSlot(slot) ? game.wornRarityOf(slot) : rarityGrade(game.ext.save[slot]?.quality ?? 'Common');
    const [ r, g, b ] = RARITY_TINT[clampRarity(grade) - 1];
    ctx.strokeStyle = selected ? '#fff' : worn ? `rgb(${r}, ${g}, ${b})` : '#555';
    ctx.lineWidth = selected ? 2 * sc : sc;
    ctx.strokeRect(x + sc / 2, y + sc / 2, size - sc, size - sc);
    const icon = slotIcon(game, slot);
    if (icon) {
        ctx.save();
        // painted pictures are smoothed; pixel art keeps its hard pixels
        ctx.imageSmoothingEnabled = icon.width > 32 * sc;
        const pad = 6 * sc;
        const s = Math.min((size - 2 * pad) / icon.width, (size - 2 * pad) / icon.height);
        icon.drawScaled(ctx, x + (size - icon.width * s) / 2, y + (size - icon.height * s) / 2, icon.width * s, icon.height * s);
        ctx.restore();
    } else {
        const label = fitText(game, SLOT_SHORT[slot], size - 2 * sc);
        game.drawString(label, x + (size - game.stringWidth(label)) / 2, y + (size - game.stringHeight()) / 2, worn ? undefined : 'r1');
    }
};

/** The hero, wearing their gear, standing on a shadow. `time` animates the idle frame. */
export const drawAvatar = (game: DwGame, ctx: CanvasRenderingContext2D, x: number, y: number, size: number, time: number) => {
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
    const frame = Math.floor(time / 300) % 2;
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
};
