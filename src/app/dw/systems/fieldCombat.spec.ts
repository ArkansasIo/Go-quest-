/* eslint-disable @stylistic/arrow-parens, @stylistic/array-bracket-spacing, @typescript-eslint/no-confusing-void-expression */
import { describe, expect, it } from 'vitest';
import { FieldCombatWorld, FieldCombatEvent, spawnFieldPack } from './fieldCombat';
import { seededRng } from './rng';

const open = () => false;
const world = () => new FieldCombatWorld({ x: 5, y: 5, hp: 100, maxHp: 100 }, seededRng(19));
const step = (w: FieldCombatWorld, seconds: number, input: Parameters<FieldCombatWorld['step']>[1] = {}) => {
    const events: FieldCombatEvent[] = [];
    for (let t = 0; t < seconds; t += 0.05) events.push(...w.step(0.05, input, open));
    return events;
};

describe('roaming field combat', () => {
    it('moves in eight directions and respects tile collision independently on each axis', () => {
        const w = world();
        w.step(0.05, { moveX: 1, moveY: 1 }, (x) => x > 5.1);
        expect(w.hero.x).toBe(5);
        expect(w.hero.y).toBeGreaterThan(5);
    });
    it('chains attacks and damages only enemies in the facing arc', () => {
        const w = world();
        const front = w.spawnEnemy({ kind: 'slime', x: 5, y: 3.9, hp: 100 });
        const rear = w.spawnEnemy({ kind: 'bat', x: 5, y: 6.1, hp: 100 });
        const hits = w.step(0.01, { moveX: 0, moveY: -1, attack: true }, open).filter(e => e.type === 'hero-hit');
        expect(hits).toHaveLength(1);
        expect(front.hp).toBe(90);
        expect(rear.hp).toBe(100);
        step(w, 0.38, {});
        w.step(0.01, { attack: true }, open);
        expect(front.hp).toBe(78);
    });
    it('uses a wider heavy attack and clears the combo', () => {
        const w = world();
        const e = w.spawnEnemy({ kind: 'orc', x: 5, y: 3.2, hp: 100 });
        w.step(0.01, { moveY: -1, heavy: true }, open);
        expect(e.hp).toBe(82);
        expect(w.hero.combo).toBe(0);
    });
    it('blocks enemy movement at solid map boundaries', () => {
        const w = world();
        const e = w.spawnEnemy({ kind: 'goblin', x: 7, y: 5, hp: 20, speed: 4 });
        w.step(0.05, {}, (x, y) => x < 7.01 && y < 6.9);
        expect(e.x).toBe(7);
    });
    it('supports dodge invulnerability and directional guard reduction', () => {
        const w = world();
        w.spawnEnemy({ kind: 'orc', x: 5, y: 5.8, hp: 30, damage: 20, timer: 0 });
        w.step(0.05, { guard: true }, open);
        const events = step(w, 0.6, { guard: true });
        expect(events.find(e => e.type === 'enemy-hit')).toMatchObject({ guarded: true, damage: 4 });
        const before = w.hero.hp;
        w.step(0.01, { dodge: true, moveY: -1 }, open);
        step(w, 0.3, {});
        expect(w.hero.hp).toBe(before);
    });
    it('fires projectiles, collides with enemies and expires blocked shots', () => {
        const w = world();
        const e = w.spawnEnemy({ kind: 'wisp', x: 5, y: 3, hp: 30 });
        w.step(0.01, { moveY: -1, projectile: true }, open);
        const hits = step(w, 0.4, {});
        expect(e.hp).toBe(16);
        expect(hits.some(e => e.type === 'projectile-hit')).toBe(true);
        const count = w.projectiles.length;
        w.step(0.05, {}, () => true);
        expect(w.projectiles.length).toBeLessThanOrEqual(count);
    });
    it('applies repeated AoE ticks and cleans expired zones', () => {
        const w = world();
        const a = w.spawnEnemy({ kind: 'slime', x: 5.2, y: 5, hp: 50 });
        const b = w.spawnEnemy({ kind: 'bat', x: 6, y: 5, hp: 50 });
        w.step(0.01, { area: true }, open);
        const events = step(w, 0.7, {});
        expect(a.hp).toBeLessThan(50);
        expect(b.hp).toBeLessThan(50);
        expect(events.some(e => e.type === 'area-hit')).toBe(true);
        expect(w.zones).toHaveLength(0);
    });
    it('restores versioned field state without sharing mutable entity objects', () => {
        const original = world();
        original.spawnEnemy({ kind: 'wolf', x: 7, y: 5, hp: 35 });
        original.step(0.01, { moveX: 1 }, open);
        const saved = original.snapshot();
        const restored = world();
        restored.restore(saved);
        expect(restored.hero.x).toBe(original.hero.x);
        expect(restored.enemies).toEqual(original.enemies);
        restored.enemies[0].hp = 1;
        expect(original.enemies[0].hp).toBe(35);
    });

    it('rejects malformed or unsupported field-combat snapshots', () => {
        const w = world();
        expect(() => w.restore({ version: 9 } as never)).toThrow(/Unsupported/);
        const invalid = { ...w.snapshot(), enemies: [{ ...w.snapshot().enemies[0], x: Number.NaN }] };
        expect(() => w.restore(invalid)).toThrow(/invalid numeric state/i);
    });

    it('lets ranged enemies fire map projectiles that can be guarded or dodged', () => {
        const w = world();
        const caster = w.spawnEnemy({ kind: 'wisp', x: 5, y: 8, hp: 30, ranged: true, damage: 12, timer: 0 });
        const events = step(w, 1.5, { guard: true });
        expect(w.projectiles.length).toBe(0);
        expect(events.some(e => e.type === 'enemy-hit' && e.guarded)).toBe(true);
        expect(['chase', 'recover']).toContain(caster.state);
    });

    it('spawns bounded packs only at unblocked positions', () => {
        const w = world();
        const pack = spawnFieldPack(w, { kind: 'wolf', center: { x: 8, y: 8 }, count: 20, radius: 2, hp: 25 }, (x) => x > 8.5);
        expect(pack.length).toBeGreaterThan(0);
        expect(pack.length).toBeLessThanOrEqual(12);
        expect(pack.every(e => e.x <= 8.5)).toBe(true);
    });
});
