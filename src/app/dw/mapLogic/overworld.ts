import { DwGame } from '../DwGame';
import { AbstractMapLogic, NpcTextGeneratorMap } from '../engine/systems/scripting/AbstractMapLogic';
import { NpcText } from '../engine/systems/scripting/MapLogic';

const talks: NpcTextGeneratorMap = {

    npc: (game: DwGame): NpcText => {
        return [
            'I speak with... \\ddelays...',
            'Did you notice that?',
        ];
    },

};

/**
 * Logic for the overworld.
 */
export class Overworld extends AbstractMapLogic {

    constructor() {
        super(talks);
    }
}
