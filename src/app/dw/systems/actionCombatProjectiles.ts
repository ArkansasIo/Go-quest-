/** Moving, server-resolvable projectiles for top-down action combat. */
export type ProjectileFaction = 'player' | 'enemy' | 'neutral';
export interface ProjectileTarget { id: string; faction: ProjectileFaction; x: number; y: number; radius: number; hp: number; alive: boolean }
export interface ProjectileSpec { id: string; ownerId: string; faction: ProjectileFaction; x: number; y: number; velocityX: number; velocityY: number; radius: number; maxDistance: number; damage: number; damageType: string; hitFactions: ProjectileFaction[]; hitOnce?: boolean; pierce?: number; ttl: number }
export interface CombatProjectile extends ProjectileSpec { travelled: number; age: number; hitIds: string[]; active: boolean }
export interface ProjectileHit { projectileId: string; ownerId: string; targetId: string; damage: number; damageType: string; x: number; y: number }
const clampDelta = (n: number) => Math.max(0, Math.min(0.1, Number.isFinite(n) ? n : 0));
export function spawnProjectile(spec: ProjectileSpec): CombatProjectile {
  const speed = Math.hypot(spec.velocityX, spec.velocityY);
  if (!spec.id || !spec.ownerId || speed <= 0 || spec.radius < 0 || spec.maxDistance <= 0 || spec.ttl <= 0 || spec.damage < 0) throw new Error('Invalid projectile specification');
  return { ...spec, travelled: 0, age: 0, hitIds: [], active: true, hitOnce: spec.hitOnce ?? true, pierce: Math.max(0, Math.floor(spec.pierce ?? 0)) };
}
/** Advance in short deterministic steps; callers apply returned hit packets to canonical HP. */
export function stepProjectiles(projectiles: CombatProjectile[], deltaSeconds: number, targets: readonly ProjectileTarget[]): ProjectileHit[] {
  const dt = clampDelta(deltaSeconds);
  const hits: ProjectileHit[] = [];
  for (const p of projectiles) {
    if (!p.active) continue;
    p.age += dt;
    const speed = Math.hypot(p.velocityX, p.velocityY);
    const remaining = Math.max(0, p.maxDistance - p.travelled);
    const stepDistance = Math.min(speed * dt, remaining);
    const steps = Math.max(1, Math.ceil(stepDistance / Math.max(0.05, p.radius * 0.5)));
    const dx = p.velocityX / speed * stepDistance / steps;
    const dy = p.velocityY / speed * stepDistance / steps;
    for (let i = 0; i < steps && p.active; i++) {
      p.x += dx; p.y += dy; p.travelled += Math.hypot(dx, dy);
      for (const target of targets) {
        if (!target.alive || target.hp <= 0 || target.id === p.ownerId || !p.hitFactions.includes(target.faction) || p.hitIds.includes(target.id)) continue;
        if (Math.hypot(target.x - p.x, target.y - p.y) > target.radius + p.radius) continue;
        p.hitIds.push(target.id);
        hits.push({ projectileId: p.id, ownerId: p.ownerId, targetId: target.id, damage: p.damage, damageType: p.damageType, x: p.x, y: p.y });
        if ((p.pierce ?? 0) > 0) p.pierce = (p.pierce ?? 0) - 1;
        else p.active = false;
        break;
      }
    }
    if (p.age >= p.ttl || p.travelled >= p.maxDistance) p.active = false;
  }
  return hits;
}
