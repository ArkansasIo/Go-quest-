import { Conversation } from './Conversation';
import { DwGame } from './DwGame';
import { NpcText } from './engine/systems/scripting/MapLogic';
import { MerchantConversationArgs } from './ConversationSegment';
import { Item } from './Item';
import { findGear } from './aelmoor/gearSystem';

export const merchantConversationTemplate =
    (game: DwGame, conversation: Conversation, segmentArgs: MerchantConversationArgs): NpcText => {

        return [
            {
                clear: false,
                text: segmentArgs.introText ?? 'Welcome! Would you like to see our wares?',
                choices: [
                    { text: 'Yes', next: Conversation.CHOICES_SEGMENT },
                    { text: 'No', next: Conversation.BID_FAREWELL_SEGMENT },
                ],
            },
            {
                id: Conversation.CHOICES_SEGMENT, // This ID is special and required
                text: 'What dost thou wish to buy?',
                shopping: {
                    choices: segmentArgs.choices,
                },
            },
            {
                id: Conversation.CONFIRM_SEGMENT,
                text: 'The \\w{item.name}? That will be \\w{item.baseCost} gold. Is that okay?',
                choices: [
                    { text: 'Yes', next: Conversation.PURCHASE_SEGMENT },
                    { text: 'No', next: Conversation.DECLINED_PURCHASE_SEGMENT },
                ],
            },
            {
                id: Conversation.PURCHASE_SEGMENT,
                action: () => {
                    if (conversation.item) {
                        const bought = conversation.item;
                        game.party.gold -= bought.baseCost;
                        if (bought instanceof Item) {
                            game.party.addInventoryItem(bought);
                        } else {
                            // Equipment is worn right away; what it replaces goes to the armory
                            const owned = findGear(game.getEquipment(), bought.name);
                            if (owned) {
                                game.addToArmory(owned);
                                game.equipGear(owned);
                                game.ext.applyDerived(game.hero);
                            }
                        }
                    } else {
                        throw new Error('No item specified in conversation!');
                    }
                },
                text: 'I thank thee!',
                next: Conversation.SOMETHING_ELSE_SEGMENT,
            },
            {
                id: Conversation.NOT_ENOUGH_SEGMENT,
                text: "I'm afraid you do not have enough gold!",
            },
            {
                id: Conversation.SOMETHING_ELSE_SEGMENT,
                text: 'Would you like to buy something else?',
                choices: [
                    { text: 'Yes', next: Conversation.CHOICES_SEGMENT },
                    { text: 'No', next: Conversation.BID_FAREWELL_SEGMENT },
                ],
            },
            {
                id: Conversation.DECLINED_PURCHASE_SEGMENT,
                text: "I'm sorry to hear that.",
                next: Conversation.SOMETHING_ELSE_SEGMENT,
            },
            {
                id: Conversation.BID_FAREWELL_SEGMENT,
                text: 'Please, come again.',
            },
        ];
    };
