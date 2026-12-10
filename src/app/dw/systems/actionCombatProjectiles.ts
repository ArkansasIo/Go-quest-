/** Moving, server-resolvable projectiles for top-down action combat. */
export type ProjectileFaction = 'player' | 'enemy' | 'neutral';

export interface ProjectileTarget {
    id: string;
    faction: ProjectileFaction;
    x: number;
    y: number;
    radius: number;
    hp: number;
    alive: boolean;
}

export interface ProjectileSpec {
    id: string;
    ownerId: string;
    faction: ProjectileFaction;
    x: number;
    y: number;
    velocityX: number;
    velocityY: number;
    radius: number;
    maxDistance: number;
    damage: number;
    damageType: string;
    hitFactions: ProjectileFaction[];
    hitOnce?: boolean;
    pierce?: number;
    ttl: number;
}

export interface CombatProjectile extends ProjectileSpec {
    travelled: number;
    age: number;
    hitIds: string[];
    active: boolean;
}

export interface ProjectileHit {
    projectileId: string;
    ownerId: string;
    targetId: string;
    damage: number;
    damageType: string;
    x: number;
    y: number;
}

const clampDelta = (n: number) => Math.max(0, Math.min(0.1, Number.isFinite(n) ? n : 0));

export function spawnProjectile(spec: ProjectileSpec): CombatProjectile {
    const speed = Math.hypot(spec.velocityX, spec.velocityY);
    if (
        !spec.id ||
        !spec.ownerId ||
        speed <= 0 ||
        spec.radius < 0 ||
        spec.maxDistance <= 0 ||
        spec.ttl <= 0 ||
        spec.damage < 0
    ) {
        throw new Error('Invalid projectile specification');
    }

    return {
        ...spec,
        travelled: 0,
        age: 0,
        hitIds: [],
        active: true,
        hitOnce: spec.hitOnce ?? true,
        pierce: Math.max(0, Math.floor(spec.pierce ?? 0)),
    };
}

/** Advance in short deterministic steps; callers apply returned hit packets to canonical HP. */
export function stepProjectiles(
    projectiles: CombatProjectile[],
    deltaSeconds: number,
    targets: readonly ProjectileTarget[],
): ProjectileHit[] {
    const dt = clampDelta(deltaSeconds);
    const hits: ProjectileHit[] = [];

    for (const projectile of projectiles) {
        if (!projectile.active) {
            continue;
        }

        projectile.age += dt;
        const speed = Math.hypot(projectile.velocityX, projectile.velocityY);
        const remaining = Math.max(0, projectile.maxDistance - projectile.travelled);
        const stepDistance = Math.min(speed * dt, remaining);
        const steps = Math.max(1, Math.ceil(stepDistance / Math.max(0.05, projectile.radius * 0.5)));
        const dx = projectile.velocityX / speed * stepDistance / steps;
        const dy = projectile.velocityY / speed * stepDistance / steps;

        for (let i = 0; i < steps && projectile.active; i++) {
            projectile.x += dx;
            projectile.y += dy;
            projectile.travelled += Math.hypot(dx, dy);

            for (const target of targets) {
                if (
                    !target.alive ||
                    target.hp <= 0 ||
                    target.id === projectile.ownerId ||
                    !projectile.hitFactions.includes(target.faction) ||
                    projectile.hitIds.includes(target.id)
                ) {
                    continue;
                }

                if (Math.hypot(target.x - projectile.x, target.y - projectile.y) > target.radius + projectile.radius) {
                    continue;
                }

                projectile.hitIds.push(target.id);
                hits.push({
                    projectileId: projectile.id,
                    ownerId: projectile.ownerId,
                    targetId: target.id,
                    damage: projectile.damage,
                    damageType: projectile.damageType,
                    x: projectile.x,
                    y: projectile.y,
                });

                if ((projectile.pierce ?? 0) > 0) {
                    projectile.pierce = (projectile.pierce ?? 0) - 1;
                } else {
                    projectile.active = false;
                }
                break;
            }
        }

        if (projectile.age >= projectile.ttl || projectile.travelled >= projectile.maxDistance) {
            projectile.active = false;
        }
    }

    return hits;
}
