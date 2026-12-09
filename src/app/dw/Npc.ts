import { Delay, SpriteSheet, Utils } from 'gtp';
import { RoamingEntity, RoamingEntityArgs } from './RoamingEntity';
import { Direction } from './Direction';
import { Hero } from './Hero';
import { NpcType, getNpcSpriteRow } from './NpcType';
import { DwGame } from './DwGame';
import { chooseNpcDirection, defaultBehaviorFor, nextPatrolIndex, patrolRoute, wrappedDistance } from './systems/npcTactics';
import type { NpcBehavior, NpcPosition } from './systems/npcTactics';
import { entityNameplate, rankNpc } from './systems/entityRanks';
import type { NpcFaction, NpcRole, EntityRank } from './systems/entityRanks';

type DirFunctionType = () => boolean;

export interface NpcArgs extends RoamingEntityArgs {
    type?: NpcType;
    wanders: boolean;
    behavior?: NpcBehavior;
    detectionRadius?: number;
    /** Optional authored social standing for named story NPCs. */
    role?: NpcRole;
    faction?: NpcFaction;
    title?: string;
    rank?: EntityRank;
    authority?: number;
    renown?: number;
}

export class Npc extends RoamingEntity {

    type: NpcType;
    wanders: boolean;
    private readonly nameplate: string;
    private readonly nameplateColour: string;
    readonly behavior: NpcBehavior;
    private readonly detectionRadius: number;
    private readonly origMapRow: number;
    private readonly origMapCol: number;
    private readonly origDir: number;
    private readonly stepDelay?: Delay;
    /** Patrol: the route around the post and the waypoint being walked to. */
    private readonly route: NpcPosition[];
    private routeIndex = 1;
    /** Investigate: where the hero was last seen, and for how many more steps it is remembered. */
    private lastSeen?: NpcPosition;
    private memory = 0;
    /** Tactical moves blocked in a row (a wall on the way); after a few the NPC tries elsewhere. */
    private blocked = 0;

    private readonly dirFuncs: DirFunctionType[];

    constructor(game: DwGame, args: NpcArgs) {
        super(game, args);
        this.type = args.type ?? 'MERCHANT_GREEN';
        this.wanders = args.wanders;
        const roleByType: Record<NpcType, NpcRole> = {
            SOLDIER_GRAY: 'guard', SOLDIER_RED: 'guard', GATEKEEPER: 'guard',
            MAN_BLUE: 'citizen', WOMAN_BLUE: 'citizen', CHILD: 'citizen', NOMAD: 'scout',
            MERCHANT_GREEN: 'merchant', OLD_MAN_GRAY: 'scholar', ELDER: 'scholar',
            KING: 'royal', NOBLE: 'noble', PRIEST: 'highPriest', SMITH: 'craftsman',
            SAILOR: 'scout', STONEKIN: 'citizen', FENFOLK: 'citizen',
            BOSS_SHADE: 'legend', BOSS_BEAST: 'legend', BOSS_ROYAL: 'royal',
        };
        const inferredRole: NpcRole = args.role ?? roleByType[this.type];
        const ranked = rankNpc({
            name: args.name, role: inferredRole, faction: args.faction,
            title: args.title, rank: args.rank, authority: args.authority, renown: args.renown,
        });
        this.nameplate = entityNameplate(ranked);
        this.nameplateColour = ({ F: '#c7c7c7', E: '#78c878', D: '#78bce8', C: '#a995ed',
            B: '#e5a45d', A: '#e87870', S: '#ead36b', SS: '#e9a5dc', SSS: '#fff2c4' })[ranked.rank];
        this.behavior = args.behavior ?? defaultBehaviorFor(this.type, args.wanders);
        this.detectionRadius = Math.max(1, args.detectionRadius ?? 5);

        this.origMapRow = this.mapRow;
        this.origMapCol = this.mapCol;
        this.origDir = this.direction;
        this.route = patrolRoute({ row: this.mapRow, col: this.mapCol });

        if (this.wanders || this.behavior === 'guard' || this.behavior === 'flee' || this.behavior === 'patrol' || this.behavior === 'investigate') {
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
        // Keep ordinary villagers unobtrusive; named/role NPCs receive a compact rank plate.
        if (this.type !== 'MAN_BLUE' && this.type !== 'WOMAN_BLUE' && this.type !== 'CHILD' &&
            this.type !== 'STONEKIN' && this.type !== 'FENFOLK') {
            const tile = this.game.getTileSize();
            const label = this.nameplate.length > 34 ? `${this.nameplate.slice(0, 31)}…` : this.nameplate;
            ctx.save();
            ctx.font = '7px monospace';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'bottom';
            const labelWidth = Math.min(tile * 4, ctx.measureText(label).width + 6);
            const labelX = x + tile / 2;
            const labelY = y - 1;
            ctx.fillStyle = 'rgba(8, 10, 18, 0.82)';
            ctx.fillRect(labelX - labelWidth / 2, labelY - 9, labelWidth, 9);
            ctx.strokeStyle = this.nameplateColour;
            ctx.lineWidth = 0.7;
            ctx.strokeRect(labelX - labelWidth / 2, labelY - 9, labelWidth, 9);
            ctx.fillStyle = this.nameplateColour;
            ctx.fillText(label, labelX, labelY - 1, labelWidth - 4);
            ctx.restore();
        }
    }

    reset() {
        this.setMapLocation(this.origMapRow, this.origMapCol);
        this.direction = this.origDir;
        this.stepDelay?.reset();
        this.routeIndex = 1;
        this.lastSeen = undefined;
        this.memory = 0;
        this.blocked = 0;
    }

    /** Whether the hero is unwelcome here: HATED or HOSTILE with the faction that holds the region. */
    private heroUnwelcome(): boolean {
        const g = this.game as Partial<DwGame>;
        try {
            return typeof g.community?.vendorAccess === 'function' && g.community.vendorAccess() === 'refused';
        } catch {
            return false;
        }
    }

    private step() {
        const hero = this.game.hero;
        const map = this.game.getMap();
        const me = { row: this.mapRow, col: this.mapCol };
        const heroPos = { row: hero.mapRow, col: hero.mapCol };
        if (this.behavior === 'investigate') {
            if (wrappedDistance(me, heroPos, map.width, map.height) <= this.detectionRadius) {
                this.lastSeen = heroPos;
                this.memory = 8;
            } else if (this.memory > 0 && --this.memory === 0) {
                this.lastSeen = undefined;
            }
        }
        if (this.behavior === 'patrol') {
            this.routeIndex = nextPatrolIndex(me, this.route, this.routeIndex);
        }
        const tacticalDirection = chooseNpcDirection({
            behavior: this.behavior,
            npc: me,
            hero: heroPos,
            home: { row: this.origMapRow, col: this.origMapCol },
            detectionRadius: this.detectionRadius,
            mapWidth: map.width,
            mapHeight: map.height,
            hostile: this.behavior === 'guard' ? this.heroUnwelcome() : undefined,
            lastSeen: this.lastSeen,
            patrolTarget: this.behavior === 'patrol' ? this.route[this.routeIndex] : undefined,
        });

        if (tacticalDirection !== undefined) {
            const moved = this.dirFuncs[tacticalDirection === Direction.NORTH ? 0 : tacticalDirection === Direction.SOUTH ? 1 :
                tacticalDirection === Direction.EAST ? 2 : 3]();
            if (moved) {
                this.blocked = 0;
                return;
            }
            // something is in the way: after a few tries skip the waypoint and step around
            if (++this.blocked < 3) {
                return;
            }
            this.blocked = 0;
            this.routeIndex = (this.routeIndex + 1) % this.route.length;
            this.lastSeen = undefined;
        }

        if (!this.wanders && this.behavior !== 'patrol' && tacticalDirection === undefined) {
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
