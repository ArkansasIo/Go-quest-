import { AbstractMapLogic, NpcTextGeneratorMap } from '../engine/systems/scripting/AbstractMapLogic';
import { itemShop } from './shops';
import { DwGame } from '@/app/dw/DwGame';
import { NpcText } from '@/app/dw/engine/systems/scripting/MapLogic';
import { Conversation } from '@/app/dw/Conversation';

const talks: NpcTextGeneratorMap = {

    blue_man_descendant_of_erdrick: (game: DwGame): NpcText => {
        return 'Art thou the heir of the First Bearer?\nHast thou any proof?';
    },

    blue_man_middle: (game: DwGame): NpcText => {
        return [
            'Dreadful is Duskmoor.',
            'Great strength and skill and wit only will bring thee back from that place.',
        ];
    },

    blue_woman_middle: (game: DwGame): NpcText => {
        return 'Please, save us from the minions of the Dusk King.';
    },

    blue_woman_near_fountain: (game: DwGame): NpcText => {
        return 'This bath cures rheumatism.';
    },

    gray_soldier_middle: (game: DwGame): NpcText => {
        return 'Golem is afraid of the music of the flute, so \'tis said.';
    },

    innkeeper: (game: DwGame): NpcText => {
        return {
            conversationType: 'innkeeper',
            cost: 20,
        };
    },

    old_man_entrance: (game: DwGame): NpcText => {
        return 'This is the village of Kolvane.';
    },

    old_man_locked_away: (game: DwGame): NpcText => {
        return [
            {
                id: 'makeUserChoose',
                clear: false,
                text: 'Hast thou found the flute?',
                choices: [
                    { text: 'YES', next: 'yesResponse' },
                    { text: 'NO', next: 'noResponse' },
                ],
            },
            {
                id: 'yesResponse', text: 'Go to the town of Silverhaven.', next: Conversation.DONE,
            },
            {
                id: 'noResponse', text: 'Howard had it, but he went to Saltreach and never returned.',
                next: Conversation.DONE,
            },
        ];
    },

    old_man_northeast: (game: DwGame): NpcText => {
        return 'In legends it is said that fairies know how to put Golem to sleep.';
    },

    old_man_northwest: (game: DwGame): NpcText => {
        // ready once the hero carries a legendary blade or has gathered most of the codex
        const pages = (game.story as Partial<typeof game.story> | undefined)?.pages?.length ?? 0;
        const readyForDragonlord = game.hero.weapon?.name === 'erdricksSword' || pages >= 10;

        if (readyForDragonlord) {
            return [
                'Ah... that light in thy hand. I have waited long years to see it burn so bright.',
                'Go now to Duskmoor, \\w{hero.name}. The Dusk King fears thee, and he is right to.',
            ];
        }

        return [
            'Thou thou art as brave as thy ancestor, \\w{hero.name}, thou cannot defeat the great Dusk King with such weapons.',
            'Thou shouldst come here again.',
        ];
    },

    red_soldier_nester: (game: DwGame): NpcText => {
        return 'Hast thou seen Nester?\nI think he may need help.';
    },

    red_soldier_shop: (game: DwGame): NpcText => {
        return "East of Barrowgate there is a town, 'tis said, where one may purchase weapons of extraordinary quality.";
    },

    southwest_soldier: (game: DwGame): NpcText => {
        return 'Saltreach is the place to buy keys.';
    },

    tools_merchant: (game: DwGame): NpcText => {
        return itemShop(game, 'Welcome. We deal in tools and supplies for the road. What can I do for thee?', 3, 'kol_tools',
            [ 'Herb', 'Greater Herb', 'Torch', 'Ward Oil', 'Lantern Oil', 'Homeward Feather' ]);
    },

    wandering_sw_merchant: (game: DwGame): NpcText => {
        return [
            {
                id: 'makeUserChoose',
                clear: false,
                text: 'Hast thou been to the Saltreach Coast?',
                choices: [
                    { text: 'YES', next: 'yesResponse' },
                    { text: 'NO', next: 'noResponse' },
                ],
            },
            {
                id: 'yesResponse', text: 'I have heard that powerful enemies live there.', next: Conversation.DONE,
            },
            {
                id: 'noResponse', text: 'To the south, I believe, there is a town called Saltreach.',
                next: Conversation.DONE,
            },
        ];
    },

    weapons_merchant: (game: DwGame): NpcText => {
        return {
            conversationType: 'merchant',
            choices: [ 'copperSword', 'handAxe', 'halfPlate', 'fullPlate', 'smallShield' ],
            introText: 'We deal in weapons and armor.\nDost thou wish to buy anything today?',
        };
    },
};

/**
 * Logic for Kol.
 */
export class Kol extends AbstractMapLogic {

    constructor() {
        super(talks);
    }
}
