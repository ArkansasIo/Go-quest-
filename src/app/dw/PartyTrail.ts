/**
 * Draws the open-world party on the map, following in the hero's footsteps.
 */
import { SpriteSheet } from 'gtp';
import type { DwGame } from './DwGame';
import { Hero } from './Hero';
import { Facing, WornLook, paintGear } from './heroGear';
import type { GroupMember } from './aelmoor/groups';

interface Tile {
    row: number;
    col: number;
}

/** Weapon class a follower carries, from their job and role. */
const JOB_WEAPON: Record<string, string> = {
    strider: 'Bow', corsair: 'Crossbow', shade: 'Dagger', shinobi: 'Dagger', ronin: 'Katana', wyrmlancer: 'Spear',
    ascetic: 'Fist', voidhunter: 'Twinblade', berserker: 'Greataxe', dreadknight: 'Greatsword', beastcaller: 'Axe',
};

export const followerLook = (m: GroupMember): WornLook => {
    const caster = m.role === 'healer' || [ 'arcanist', 'necromancer', 'summoner', 'pactbound' ].includes(m.job);
    return {
        weaponClass: JOB_WEAPON[m.job] ?? (caster ? 'Staff' : 'Straight Sword'),
        weaponRarity: Math.min(9, 2 + Math.floor(m.itemLevel / 100)),
        armorTier: Math.max(1, Math.min(13, Math.floor(m.itemLevel / 60) + 1)),
        armorRarity: Math.min(9, 2 + Math.floor(m.itemLevel / 120)),
        shield: m.role === 'tank' && !JOB_WEAPON[m.job],
        shieldRarity: 3,
    };
};

const facingBetween = (from: Tile, to: Tile, fallback: Facing): Facing => {
    if (to.row < from.row) {
        return 'north';
    } else if (to.row > from.row) {
        return 'south';
    } else if (to.col > from.col) {
        return 'east';
    } else if (to.col < from.col) {
        return 'west';
    }
    return fallback;
};

const COLUMN: Record<Facing, number> = { south: 0, west: 2, north: 4, east: 6 };

export class PartyTrail {

    private trail: Tile[] = [];
    private facings: Facing[] = [];
    private mapName = '';
    private last?: Tile;

    constructor(private readonly game: DwGame) {}

    /** Records the hero's position; call every frame before rendering. */
    track() {
        const hero = this.game.hero;
        const here = { row: hero.mapRow, col: hero.mapCol };
        const mapName = this.game.getMap().name;
        const jumped = !this.last || Math.abs(this.last.row - here.row) + Math.abs(this.last.col - here.col) > 1;
        if (mapName !== this.mapName || jumped) {
            this.mapName = mapName;
            this.trail = [ here, here, here, here ];
            this.facings = [ 'south', 'south', 'south', 'south' ];
        } else if (this.last && (this.last.row !== here.row || this.last.col !== here.col)) {
            this.trail.unshift(this.last);
            this.facings.unshift(facingBetween(this.trail[1] ?? this.last, this.last, this.facings[0] ?? 'south'));
            this.trail.length = Math.min(this.trail.length, 5);
            this.facings.length = Math.min(this.facings.length, 5);
        }
        this.last = here;
    }

    /** Positions (row, col with fractions) for each follower, for tests and drawing. */
    positions(count: number): { row: number; col: number; facing: Facing }[] {
        const hero = this.game.hero;
        const ts = this.game.getTileSize();
        const frac = ts ? (Math.abs(hero.xOffs) + Math.abs(hero.yOffs)) / ts : 0;
        const out: { row: number; col: number; facing: Facing }[] = [];
        for (let i = 0; i < count; i++) {
            const at = this.trail[i] as Tile | undefined;
            if (!at) {
                break;
            }
            const from = this.trail[i + 1] ?? at;
            out.push({
                row: at.row + (from.row - at.row) * frac,
                col: at.col + (from.col - at.col) * frac,
                facing: facingBetween(from, at, this.facings[i] ?? 'south'),
            });
        }
        return out;
    }

    render(ctx: CanvasRenderingContext2D, members: GroupMember[], petSprite?: string) {
        if (!members.length && !petSprite) {
            return;
        }
        const ts = this.game.getTileSize();
        const sheet: SpriteSheet = this.game.assets.get('hero');
        const hero = this.game.hero;
        const positions = this.positions(members.length + (petSprite ? 1 : 0));
        // the pet trots at the back: a small version of its monster
        const petAt = petSprite ? positions[members.length] as typeof positions[number] | undefined : undefined;
        if (petSprite && petAt && Math.abs(petAt.row - hero.mapRow) + Math.abs(petAt.col - hero.mapCol) >= 0.05) {
            const data = this.game.getEnemy(petSprite) as ReturnType<DwGame['getEnemy']> | undefined;
            const img = data ? this.game.assets.get<{ width: number; height: number; drawScaled: (c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) => void } | undefined>(data.image) : undefined;
            if (img) {
                const size = ts * 0.8;
                const bob = Hero.stepInc ? 1 * this.game.scale : 0;
                const scale = size / Math.max(img.width, img.height);
                const w = img.width * scale;
                const h = img.height * scale;
                img.drawScaled(ctx, petAt.col * ts - this.game.getMapXOffs() + (ts - w) / 2, petAt.row * ts - this.game.getMapYOffs() + (ts - h) - bob, w, h);
            }
        }
        // draw the furthest back first so nearer followers overlap them
        for (let i = Math.min(positions.length, members.length) - 1; i >= 0; i--) {
            const p = positions[i];
            if (Math.abs(p.row - hero.mapRow) + Math.abs(p.col - hero.mapCol) < 0.05) {
                continue; // standing under the hero
            }
            const x = p.col * ts - this.game.getMapXOffs();
            const y = p.row * ts - this.game.getMapYOffs();
            const look = followerLook(members[i]);
            paintGear(ctx, x, y, ts, look, p.facing, Hero.stepInc, true);
            sheet.drawSprite(ctx, x, y, members[i].look % 8, COLUMN[p.facing] + Hero.stepInc);
            paintGear(ctx, x, y, ts, look, p.facing, Hero.stepInc, false);
        }
    }
}
