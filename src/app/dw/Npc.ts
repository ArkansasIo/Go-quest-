import { Delay, SpriteSheet, Utils } from 'gtp';
import { RoamingEntity, RoamingEntityArgs } from './RoamingEntity';
import { Direction } from './Direction';
import { Hero } from './Hero';
import { NpcType, getNpcSpriteRow } from './NpcType';
import { DwGame } from './DwGame';
import { chooseNpcDirection } from './systems/npcTactics';
import type { NpcBehavior } from './systems/npcTactics';

type DirFunctionType = () => boolean;

export interface NpcArgs extends RoamingEntityArgs {
    type?: NpcType;
    wanders: boolean;
    behavior?: NpcBehavior;
    detectionRadius?: number;
}

export class Npc extends RoamingEntity {

    type: NpcType;
    wanders: boolean;
    readonly behavior: NpcBehavior;
    private readonly detectionRadius: number;
    private readonly origMapRow: number;
    private readonly origMapCol: number;
    private readonly origDir: number;
    private readonly stepDelay?: Delay;

    private readonly dirFuncs: DirFunctionType[];

    constructor(game: DwGame, args: NpcArgs) {
        super(game, args);
        this.type = args.type ?? 'MERCHANT_GREEN';
        this.wanders = args.wanders;
        this.behavior = args.behavior ?? (args.wanders ? 'wander' : 'stationary');
        this.detectionRadius = Math.max(1, args.detectionRadius ?? 5);

        this.origMapRow = this.mapRow;
        this.origMapCol = this.mapCol;
        this.origDir = this.direction;

        if (this.wanders || this.behavior === 'guard' || this.behavior === 'flee' || this.behavior === 'patrol') {
            this.stepDelay = new Delay({ millis: this.behavior === 'guard' ? 900 : this.behavior === 'patrol' ? 1800 : 3000, minDelta: -200, maxDelta: 500 });
        }

        this.dirFuncs = [ this.tryToMoveUp.bind(this), this.tryToMoveDown.bind(this),
            this.tryToMoveRight.bind(this), this.tryToMoveLeft.bind(this) ];

        //gtp.Utils.mixin(RoamingEntityMixin.prototype, this);
        //RoamingEntityMixin.call(this);
    }

    // TODO: Change NPC image to remove the need for this
    private computeColumn() {
        switch (this.direction) {
            case Direction.NORTH:
                return 4;
            case Direction.EAST:
                return 2;
            default:
            case Direction.SOUTH:
                return 0;
            case Direction.WEST:
                return 6;
        }
    }

    update(delta: number) {

        if (this.stepDelay?.update(delta)) {
            if (!this.isMoving()) {
                this.step();
            }
            this.stepDelay.reset();
        } else {
            this.handleIsMovingInUpdate();
        }
    }

    render(ctx: CanvasRenderingContext2D) {

        const ss: SpriteSheet = this.game.assets.get('npcs');
        const ssRow: number = getNpcSpriteRow(this.type);
        let ssCol: number = this.computeColumn();
        let x: number = this.mapCol * this.game.getTileSize();
        x -= this.game.getMapXOffs();
        x += this.xOffs;
        let y: number = this.mapRow * this.game.getTileSize();
        y -= this.game.getMapYOffs();
        y += this.yOffs;
        ssCol += Hero.stepInc;
        ss.drawSprite(ctx, x, y, ssRow, ssCol);
    }

    reset() {
        this.setMapLocation(this.origMapRow, this.origMapCol);
        this.direction = this.origDir;
        this.stepDelay?.reset();
    }

    private step() {
        const hero = this.game.hero;
        const map = this.game.getMap();
        const tacticalDirection = chooseNpcDirection({
            behavior: this.behavior,
            npc: { row: this.mapRow, col: this.mapCol },
            hero: { row: hero.mapRow, col: hero.mapCol },
            home: { row: this.origMapRow, col: this.origMapCol },
            detectionRadius: this.detectionRadius,
            mapWidth: map.width,
            mapHeight: map.height,
        });

        if (tacticalDirection !== undefined) {
            this.dirFuncs[tacticalDirection === Direction.NORTH ? 0 : tacticalDirection === Direction.SOUTH ? 1 :
                tacticalDirection === Direction.EAST ? 2 : 3]();
            return;
        }

        if (!this.wanders && this.behavior !== 'patrol') {
            return;
        }

        // Try each direction at most once; blocked tiles must never cause an infinite loop.
        const start = Utils.randomInt(0, 4);
        for (let offset = 0; offset < this.dirFuncs.length; offset++) {
            if (this.dirFuncs[(start + offset) % this.dirFuncs.length]()) {
                return;
            }
        }
    }
}
