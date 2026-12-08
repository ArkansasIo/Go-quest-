import { Chest } from './Chest';
import { RoamingState } from './RoamingState';
import { Conversation } from './Conversation';
import { LocationString, toLocationString } from '@/app/dw/LocationString';
import { getItemByName } from '@/app/dw/Item';

/**
 * Returns the text to display when the player opens a treasure chest.
 */
export const getChestConversation = (state: RoamingState): Conversation => {

    const game = state.game;
    const location: LocationString = toLocationString(game.hero.mapRow, game.hero.mapCol);
    const chest: Chest | undefined = game.getMap().chests.get(location);

    const conversation: Conversation = new Conversation(game, false);

    if (!chest) {
        conversation.addSegment('There is nothing to do here, \\w{hero.name}.');
        return conversation;
    }

    let gold: number;

    switch (chest.contentType) {

        case 'item': {
            const item = getItemByName(String(chest.contents));
            conversation.addSegment({
                sound: 'openChest',
                text: `Fortune smiles upon thee, \\w{hero.name}. Thou hast found ${item ? 'a ' + item.displayName : 'nothing'}.`,
                action: () => {
                    game.removeChest(chest);
                    if (item) {
                        game.party.addInventoryItem(item);
                    }
                },
            });
            break;
        }

        case 'gear': {
            const key = String(chest.contents);
            conversation.addSegment({
                sound: 'openChest',
                text: 'Fortune smiles upon thee, \\w{hero.name}.',
                action: () => {
                    game.removeChest(chest);
                },
            });
            conversation.addSegment({
                text: 'Thou hast found equipment! It waits in thy armory (EQUIP).',
                action: () => {
                    const name = game.grantGear(key);
                    if (name) {
                        game.setStatusMessage(`Found: ${name}`);
                    }
                },
            });
            break;
        }

        case 'gold':
            gold = typeof chest.contents === 'number' ? chest.contents :
                typeof chest.contents === 'string' ? parseInt(chest.contents, 10) || 0 : chest.contents();
            conversation.addSegment({
                sound: 'openChest',
                text: `Of GOLD thou hast gained ${gold}.`,
                action: () => {
                    game.removeChest(chest);
                    game.party.gold += gold;
                },
            });
            break;

        case 'magicKey':
            conversation.addSegment({
                sound: 'openChest',
                text: 'Fortune smiles upon thee, \\w{hero.name}.',
                action: () => {
                    game.removeChest(chest);
                },
            });
            conversation.addSegment('Thou hast found the Magic Key');
            break;

        default:
            // map loading (DwGame.parseChestContents / parseHiddenItem) already reports bad values with the map name
            console.error(`Bad map data: unsupported chest contentType at ${chest.location}!`);
            conversation.addSegment('There is nothing to do here, \\w{hero.name}.');
            break;
    }

    return conversation;
};
