import { DwGame } from '../DwGame';
import { AbstractMapLogic, NpcTextGeneratorMap } from '../engine/systems/scripting/AbstractMapLogic';
import { NpcText } from '../engine/systems/scripting/MapLogic';

const talks: NpcTextGeneratorMap = {

    merchant1: (game: DwGame): NpcText => {
        return {
            conversationType: 'merchant',
            choices: [ 'bambooPole', 'club', 'copperSword' ],
            introText: 'We deal in weapons and armor.\nDost thou wish to buy anything today?',
        };
    },
};

/**
 * Logic for Garinham.
 */
export class Garinham extends AbstractMapLogic {

    constructor() {
        super(talks);
    }
}
