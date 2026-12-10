import { describe, expect, it } from 'vitest';
import { ProjectileTarget, spawnProjectile, stepProjectiles } from './actionCombatProjectiles';

const enemy = (id: string, x: number): ProjectileTarget => ({
    id,
    faction: 'enemy',
    x,
    y: 0,
    radius: 0.25,
    hp: 30,
    alive: true,
});

describe('top-down action projectiles', () => {
    it('moves through the world and resolves a collision into a hit packet', () => {
        const projectile = spawnProjectile({
            id: 'firebolt',
            ownerId: 'hero',
            faction: 'player',
            x: 0,
            y: 0,
            velocityX: 10,
            velocityY: 0,
            radius: 0.12,
            maxDistance: 8,
            damage: 18,
            damageType: 'fire',
            hitFactions: [ 'enemy' ],
            ttl: 2,
        });
        const hits = stepProjectiles([ projectile ], 0.1, [ enemy('slime', 0.8) ]);

        expect(hits).toHaveLength(1);
        expect(hits[0].targetId).toBe('slime');
        expect(hits[0].damage).toBe(18);
        expect(projectile.active).toBe(false);
    });

    it('does not hit allies or the projectile owner', () => {
        const projectile = spawnProjectile({
            id: 'arrow',
            ownerId: 'hero',
            faction: 'player',
            x: 0,
            y: 0,
            velocityX: 10,
            velocityY: 0,
            radius: 0.2,
            maxDistance: 5,
            damage: 5,
            damageType: 'physical',
            hitFactions: [ 'enemy' ],
            ttl: 1,
        });
        const ally = { ...enemy('ally', 0.5), faction: 'player' as const };

        expect(stepProjectiles([ projectile ], 0.1, [ ally ])).toHaveLength(0);
    });

    it('supports piercing multiple targets once each', () => {
        const projectile = spawnProjectile({
            id: 'pierce',
            ownerId: 'hero',
            faction: 'player',
            x: 0,
            y: 0,
            velocityX: 10,
            velocityY: 0,
            radius: 0.2,
            maxDistance: 5,
            damage: 7,
            damageType: 'arcane',
            hitFactions: [ 'enemy' ],
            pierce: 1,
            ttl: 1,
        });
        const hits = stepProjectiles([ projectile ], 0.1, [ enemy('one', 0.4), enemy('two', 0.8) ]);

        expect(hits.map((hit) => hit.targetId)).toEqual([ 'one', 'two' ]);
    });

    it('rejects invalid projectile data and expires at its lifetime', () => {
        expect(() => spawnProjectile({
            id: '',
            ownerId: 'hero',
            faction: 'player',
            x: 0,
            y: 0,
            velocityX: 0,
            velocityY: 0,
            radius: 1,
            maxDistance: 1,
            damage: 1,
            damageType: 'fire',
            hitFactions: [ 'enemy' ],
            ttl: 1,
        })).toThrow();

        const projectile = spawnProjectile({
            id: 'short',
            ownerId: 'hero',
            faction: 'player',
            x: 0,
            y: 0,
            velocityX: 1,
            velocityY: 0,
            radius: 0.1,
            maxDistance: 10,
            damage: 1,
            damageType: 'fire',
            hitFactions: [ 'enemy' ],
            ttl: 0.05,
        });

        stepProjectiles([ projectile ], 0.1, []);
        expect(projectile.active).toBe(false);
    });
});
