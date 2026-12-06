import type { DwGame } from '../DwGame';
import { Conversation } from '../Conversation';
import { NpcText } from '../engine/systems/scripting/MapLogic';

/** A shopkeeper on a hand-made map who opens the item vendor (supplies and pack upgrades). */
export const itemShop = (game: DwGame, intro: string, tier: number, shopId: string, items: string[]): NpcText => [
    { text: intro, action: () => {
        game.queueAfterTalk(() => {
            game.openVendor('items', tier, shopId, items);
        });
    }, next: Conversation.DONE },
];
