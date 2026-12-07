import { FadeOutInState } from 'gtp';
import { DwGame } from '../DwGame';
import { Conversation } from '../Conversation';
import { TitleScreenState } from '../TitleScreenState';
import { AbstractMapLogic, NpcTextGeneratorMap } from '../engine/systems/scripting/AbstractMapLogic';
import { NpcText } from '../engine/systems/scripting/MapLogic';
import { itemShop } from './shops';

const talks: NpcTextGeneratorMap = {

    south_soldier_left: (game: DwGame) => {
        return 'Welcome to Lanternhold Keep.';
    },

    south_soldier_right: (game: DwGame): NpcText => {
        return 'Welcome to Lanternhold Keep.';
    },

    bottom_left_merchant_1: (game: DwGame): NpcText => {
        return 'We are merchants who have traveled much in this land.\n' +
           'Many of our colleagues have been killed by servants of the Dusk King.';
    },

    bottom_left_merchant_2: (game: DwGame): NpcText => {
        return "Rumor has it that entire towns have been destroyed by the Dusk King's servants.";
    },

    bottom_right_soldier: (game: DwGame): NpcText => {
        return 'Where oh where can I find the Elder\'s lost apprentice?';
    },

    bottom_right_soldier_2: (game: DwGame): NpcText => {
        return 'When entering the cave, take with thee a torch.';
    },

    bottom_right_old_man: (game: DwGame): NpcText => {
        return "\\w{hero.name}'s coming was foretold by legend. May the light shine upon this brave warrior.";
    },

    stairs_soldier_north: (game: DwGame): NpcText => {
        return 'Warden Aldric will record thy deeds in his Lantern Ledger so thou may return to thy quest later.';
    },

    stairs_soldier_south: (game: DwGame): NpcText => {
        return 'If thou art planning to take a rest, first see Warden Aldric.';
    },

    woman_near_stairs: (game: DwGame): NpcText => {
        return 'Where oh where can I find the Elder\'s lost apprentice?';
    },

    man_near_stairs: (game: DwGame): NpcText => {
        return 'There was a time when Elderwood was a paradise.\n' +
           "Then the Dusk King's minions came.";
    },

    treasure_room_soldier: (game: DwGame): NpcText => {
        return [ 'Halt! This is the royal treasury.', 'Hmm... thou bearest the lantern. Very well, look but touch nothing.' ];
    },

    man_in_west_room: (game: DwGame): NpcText => {
        return 'To become strong enough to face future trials thou must first battle many foes.';
    },

    top_right_soldier: (game: DwGame): NpcText => {
        return 'Thou must have a key to open a door.';
    },

    outside_merchant: (game: DwGame): NpcText => {
        return itemShop(game, 'Fresh herbs and torches, right outside the castle gate!', 1, 'castle_outside', [ 'Herb', 'Torch' ]);
    },

    outside_woman: (game: DwGame): NpcText => {
        return [ 'Out for some air? The castle walls are cold even in summer.', 'They say the lantern shines brightest just before dawn.' ];
    },

    prison_guard_soldier: (game: DwGame): NpcText => {
        return [ 'These are the castle cells.', 'None may pass without the king\'s leave.' ];
    },

    old_man_east: (game: DwGame): NpcText => {
        return [ 'Eh? Speak up, young one.', 'I have guarded these halls since before the lantern dimmed. Let an old man rest.' ];
    },

    prisoner_red_soldier: (game: DwGame): NpcText => {
        return [ 'I only wanted a closer look at the royal treasury.', 'Is that so great a crime?' ];
    },

    // King's court NPCs

    king_soldier_right: (game: DwGame): NpcText => {
        return 'Listen to what people say.\nIt can be of great help.';
    },

    king_soldier_left: (game: DwGame): NpcText => {
        return [ 'A word of advice.',
            'Save thy money for more expensive armor.' ];
    },

    king_soldier_wandering: (game: DwGame): NpcText => {
        return [
            {
                text: 'Dost thou know about Princess Gwaelin?',
                choices: [
                    { text: 'Yes', next: 'knows' },
                    { text: 'No', next: 'doesntKnow' },
                ],
            },
            {
                id: 'doesntKnow',
                text: 'Half a year hath passed since the Princess was kidnapped by the enemy.',
            },
            'Never does the King speak of it, but he must be suffering much.',
            {
                id: 'knows',
                text: '\\w{hero.name}, please save the Princess.',
                next: '_done',
            },
        ];
    },

    king: (game: DwGame): NpcText => {
        return [
            {
                text: 'I am greatly pleased that thou has returned, \\w{hero.name}.',
            },
            {
                text: 'Before reaching thy next level of experience thou must gain \\w{hero.expRemaining} Points.',
            },
            {
                text: "Will thou tell me now of thy deeds so they won't be forgotten?",
                choices: [
                    { text: 'Yes', next: 'tell' },
                    { text: 'No', next: 'dontTell' },
                ],
            },
            {
                id: 'tell',
                text: 'Thy deeds have been recorded on the Lantern Ledger.',
                action: () => {
                    game.setHomeward({ map: 'tantegelCastleUpstairs', row: game.hero.mapRow, col: game.hero.mapCol });
                    game.saveAdventureLog();
                },
            },
            {
                id: 'dontTell',
                text: 'Dost thou wish to continue thy quest?',
                choices: [
                    { text: 'Yes', next: 'continue' },
                    { text: 'No', next: 'dontContinue' },
                ],
            },
            {
                id: 'dontContinue',
                text: 'Rest then for awhile.',
            },
            {
                action: () => {
                    game.setState(new FadeOutInState(game.state, new TitleScreenState(game)));
                },
                next: Conversation.DONE,
            },
            {
                id: 'continue',
                text: 'Goodbye now, \\w{hero.name}. Take care and tempt not the Fates.',
                next: Conversation.DONE,
            },
        ];
    },

};

/**
 * Logic for Tantegel Castle.
 */
export class TantegelCastle extends AbstractMapLogic {

    constructor() {
        super(talks);
    }
}
