import { getProperty, TiledObject } from 'gtp';
import { PartyMember } from './PartyMember';
import { Direction } from './Direction';

/**
 * The hero is the main party member.
 */
export class Hero extends PartyMember {

    static stepInc = 0;

    /**
     * Overridden to check for warps and other interesting things we can
     * intersect on the map.
     */
    override handleIntersectedObject(obj: TiledObject) {
        if ('warp' === obj.type) {
            const newRow: number = parseInt(getProperty(obj, 'row'), 10);
            const newCol: number = parseInt(getProperty(obj, 'col'), 10);
            const newDir: number = Direction.fromString(getProperty(obj, 'dir', 'SOUTH'));
            const target: string = getProperty(obj, 'map');
            if (this.game.getMap().name === 'overworld' && this.game.isGeneratedMap(target)) {
                // Overworld entrances to generated maps arrive at the map's own entry point
                this.game.loadMapAtEntry(target);
            } else {
                this.game.loadMap(target, newRow, newCol, newDir);
            }
        } else if ('shrine' === obj.type) {
            this.game.enterShrine(getProperty(obj, 'region', ''), obj.name);
        } else if ('insideOutside' === obj.type) {
            this.game.setInsideOutside(getProperty(obj, 'inside') === 'true');
        }
    }
}
