/* eslint-disable @stylistic/arrow-parens, @stylistic/array-bracket-spacing */
import { FieldCombatWorld, FieldPoint, FieldCombatInput, FieldCombatEvent } from './fieldCombat';

export interface TileCollisionMap {
    width: number;
    height: number;
    isSolidTile(column: number, row: number): boolean;
}
export interface FieldDrawCommand {
    kind: 'enemy' | 'enemy-health' | 'projectile' | 'area' | 'hero';
    x: number; y: number; radius: number; color: string;
    hpRatio?: number; label?: string;
}

/** Circle-vs-grid collision probe. Tile coordinates use their top-left integer cell. */
export const createTileCollisionProbe = (map: TileCollisionMap) => (x: number, y: number, radius: number): boolean => {
    const samples: FieldPoint[] = [
        { x: x - radius, y: y - radius }, { x: x + radius, y: y - radius },
        { x: x - radius, y: y + radius }, { x: x + radius, y: y + radius },
        { x, y }, { x: x - radius, y }, { x: x + radius, y }, { x, y: y - radius }, { x, y: y + radius },
    ];
    return samples.some(p => p.x < 0 || p.y < 0 || p.x >= map.width || p.y >= map.height ||
        map.isSolidTile(Math.floor(p.x), Math.floor(p.y)));
};

/** Converts the game's millisecond frame delta into stable 50ms-or-smaller simulation slices. */
export const updateFieldCombat = (
    world: FieldCombatWorld, deltaMilliseconds: number, input: FieldCombatInput,
    blocked: (x: number, y: number, radius: number) => boolean,
    onEvent?: (event: FieldCombatEvent) => void,
): FieldCombatEvent[] => {
    let remaining = Math.max(0, Math.min(1000, deltaMilliseconds)) / 1000;
    const events: FieldCombatEvent[] = [];
    let first = true;
    while (remaining > 0) {
        const dt = Math.min(0.05, remaining);
        remaining -= dt;
        const sliceInput = first ? input : { ...input, attack: false, heavy: false, dodge: false, projectile: false, area: false };
        first = false;
        for (const event of world.step(dt, sliceInput, blocked)) {
            events.push(event);
            onEvent?.(event);
        }
    }
    return events;
};

/** Renderer-neutral draw list for the map renderer; positions remain in tile coordinates. */
export const buildFieldCombatDrawList = (world: FieldCombatWorld): FieldDrawCommand[] => {
    const commands: FieldDrawCommand[] = [{
        kind: 'hero', x: world.hero.x, y: world.hero.y, radius: 0.28, color: '#f4df9b',
    }];
    for (const enemy of world.enemies) {
        if (enemy.state === 'dead') continue;
        commands.push({ kind: 'enemy', x: enemy.x, y: enemy.y, radius: enemy.radius,
            color: enemy.flash > 0 ? '#ffffff' : '#c65b55', label: enemy.kind });
        commands.push({ kind: 'enemy-health', x: enemy.x, y: enemy.y - enemy.radius - 0.12, radius: enemy.radius,
            color: '#70cf73', hpRatio: enemy.hp / enemy.maxHp });
    }
    for (const projectile of world.projectiles) {
        commands.push({ kind: 'projectile', x: projectile.x, y: projectile.y, radius: projectile.radius, color: projectile.color });
    }
    for (const zone of world.zones) {
        commands.push({ kind: 'area', x: zone.x, y: zone.y, radius: zone.radius, color: zone.color });
    }
    return commands;
};
