/* eslint-disable @stylistic/arrow-parens, @stylistic/array-bracket-spacing */
import { describe, expect, it } from 'vitest';
import { FieldCombatWorld } from './fieldCombat';
import { buildFieldCombatDrawList, createTileCollisionProbe, updateFieldCombat } from './fieldCombatAdapter';
import { seededRng } from './rng';

describe('field combat map adapter', () => {
    it('tests circle collision against solid tiles and map boundaries', () => {
        const blocked = createTileCollisionProbe({ width: 8, height: 8, isSolidTile: (x, y) => x === 4 && y === 4 });
        expect(blocked(3.5, 4.5, 0.2)).toBe(true);
        expect(blocked(2.5, 2.5, 0.2)).toBe(false);
        expect(blocked(0.1, 2, 0.2)).toBe(true);
    });
    it('splits long frame deltas and consumes one-shot inputs once', () => {
        const world = new FieldCombatWorld({ x: 2, y: 2, hp: 50, maxHp: 50 }, seededRng(2));
        world.spawnEnemy({ kind: 'slime', x: 2, y: 0.8, hp: 50 });
        const events = updateFieldCombat(world, 250, { moveY: -1, attack: true }, () => false);
        expect(events.filter(e => e.type === 'hero-hit')).toHaveLength(1);
        expect(world.hero.combo).toBe(1);
    });
    it('builds map draw commands for living enemies, health, projectiles and zones', () => {
        const world = new FieldCombatWorld({ x: 2, y: 2, hp: 50, maxHp: 50 }, seededRng(3));
        const enemy = world.spawnEnemy({ kind: 'wolf', x: 3, y: 2, hp: 20 });
        world.spawnProjectile({ owner: 'hero', x: 2, y: 1, vx: 0, vy: -2, damage: 4, radius: 0.1, ttl: 2, color: '#fff' });
        world.createArea({ owner: 'hero', x: 2, y: 2, radius: 2, damage: 2, ttl: 1, tick: 1, interval: 1, color: '#f80' });
        const commands = buildFieldCombatDrawList(world);
        expect(commands.map(c => c.kind)).toEqual(['hero', 'enemy', 'enemy-health', 'projectile', 'area']);
        world.enemies[0].hp = 0;
        world.enemies[0].state = 'dead';
        expect(buildFieldCombatDrawList(world).some(c => c.kind === 'enemy')).toBe(false);
        expect(enemy.id).toBeGreaterThan(0);
    });
});
