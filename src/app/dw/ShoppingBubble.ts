import { DwGame } from './DwGame';
import { ShoppingInfo } from './ConversationSegment';
import { Sellable } from './Sellable';
import { ChoiceBubble } from './ChoiceBubble';
import { getItemByName } from './Item';
import { findGear, gearTable } from './aelmoor/gearSystem';

export class ShoppingBubble extends ChoiceBubble<Sellable> {

    constructor(game: DwGame, shoppingInfo: ShoppingInfo) {

        const tileSize: number = game.getTileSize();
        const choices = shoppingInfo.choices.map((choice) => ShoppingBubble.resolve(game, choice))
            .filter((c): c is Sellable => !!c);
        super(game, 5 * tileSize, 1 * tileSize, 9 * tileSize, 6 * tileSize,
            choices, (choice) => choice.displayName, true);
        this.yInc = 10 * game.scale;
    }

    /** A shop entry: weapon, armour, shield, consumable item, or a helm/gauntlet/greave/accessory key. */
    static resolve(game: DwGame, choice: string): Sellable | undefined {
        const classic: Sellable | undefined = game.getWeapon(choice) || game.getArmor(choice) || game.getShield(choice) || getItemByName(choice);
        if (classic) {
            return classic;
        }
        try {
            const owned = findGear(game.getEquipment(), choice);
            const data = owned ? gearTable(game.getEquipment(), owned.slot)[choice] : undefined;
            return data ? { name: choice, displayName: data.displayName ?? choice, baseCost: data.baseCost ?? 0 } : undefined;
        } catch {
            return undefined;
        }
    }
}
