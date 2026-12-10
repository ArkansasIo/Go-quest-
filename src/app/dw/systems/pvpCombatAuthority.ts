/** Server-side PvP attack validation. Client commands describe intent, never damage or target HP. */
export interface PvpCombatant {
    id: string;
    x: number;
    y: number;
    hp: number;
    alive: boolean;
    weaponDamage: number;
    attackRange: number;
    facingX: number;
    facingY: number;
    nextAttackAt: number;
}

export interface PvpAttackIntent {
    attackerId: string;
    sequence: number;
    directionX: number;
    directionY: number;
    sentAt: number;
}

export interface PvpHitResult {
    attackerId: string;
    targetId: string;
    sequence: number;
    damage: number;
    serverTime: number;
}

export interface PvpAuthorityState {
    combatants: Map<string, PvpCombatant>;
    lastSequence: Map<string, number>;
    attackCooldownMs: number;
    maxClockSkewMs: number;
    damageScale: number;
}

const dot = (ax: number, ay: number, bx: number, by: number) => ax * bx + ay * by;

/** Validates an attack against authoritative positions/stats and computes damage server-side. */
export function resolvePvpAttack(
    state: PvpAuthorityState,
    intent: PvpAttackIntent,
    serverNow: number
): PvpHitResult[] {
    const attacker = state.combatants.get(intent.attackerId);
    if (
        !attacker ||
        !attacker.alive ||
        attacker.hp <= 0 ||
        !Number.isSafeInteger(intent.sequence) ||
        intent.sequence <= (state.lastSequence.get(intent.attackerId) ?? 0)
    ) {
        return [];
    }

    if (
        !Number.isFinite(serverNow) ||
        !Number.isFinite(intent.sentAt) ||
        Math.abs(serverNow - intent.sentAt) > state.maxClockSkewMs
    ) {
        return [];
    }

    const directionLength = Math.hypot(intent.directionX, intent.directionY);
    if (directionLength < 0.5 || directionLength > 1.5 || serverNow < attacker.nextAttackAt) {
        return [];
    }

    state.lastSequence.set(attacker.id, intent.sequence);
    attacker.nextAttackAt = serverNow + state.attackCooldownMs;

    const directionX = intent.directionX / directionLength;
    const directionY = intent.directionY / directionLength;
    const hits: PvpHitResult[] = [];

    for (const target of state.combatants.values()) {
        if (target.id === attacker.id || !target.alive || target.hp <= 0) {
            continue;
        }

        const targetX = target.x - attacker.x;
        const targetY = target.y - attacker.y;
        const distance = Math.hypot(targetX, targetY);

        if (
            distance > attacker.attackRange + 0.35 ||
            distance < 0.0001 ||
            dot(targetX / distance, targetY / distance, directionX, directionY) < 0.45
        ) {
            continue;
        }

        const damage = Math.max(1, Math.floor(Math.max(1, attacker.weaponDamage) * Math.max(0, state.damageScale)));
        hits.push({
            attackerId: attacker.id,
            targetId: target.id,
            sequence: intent.sequence,
            damage,
            serverTime: serverNow
        });
    }

    return hits;
}
