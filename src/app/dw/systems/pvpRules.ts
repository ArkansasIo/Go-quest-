/**
 * Player-versus-player rules for war mode, and who may inspect a character's gear.
 * See docs/PVP_AND_INSPECT.md.
 *
 * - **Zones:** towns, settlements and the Gatehall are *sanctuaries* where nobody can be
 *   attacked. The rest of a normal realm is *contested*: both players must be in war mode, and
 *   the defender cannot be more than {@link LEVEL_GAP_LIMIT} levels below the attacker. On a
 *   PvP realm everything outside sanctuaries is *hostile*: war mode is always on and there is no
 *   level limit.
 * - **Never:** party members, a player on another map, or yourself.
 * - **Both sides check:** the attacker's game only offers ATTACK when the rules allow it, and the
 *   defender's game checks again with its own state before a fight starts, so a modified client
 *   cannot force a fight on someone in a sanctuary or out of war mode.
 */

export type PvpZone = 'sanctuary' | 'contested' | 'hostile';

/** In contested zones a player cannot attack someone this many levels below them. */
export const LEVEL_GAP_LIMIT = 10;

export const ZONE_LABEL: Record<PvpZone, string> = {
    sanctuary: 'SANCTUARY',
    contested: 'CONTESTED',
    hostile: 'HOSTILE',
};

export const ZONE_HINT: Record<PvpZone, string> = {
    sanctuary: 'No player may attack here.',
    contested: 'Players in war mode may attack each other.',
    hostile: 'Any player may attack thee here.',
};

/** The PvP zone of a map. */
export const pvpZoneFor = (opts: { settlement: boolean; pvpRealm: boolean }): PvpZone =>
    opts.settlement ? 'sanctuary' : opts.pvpRealm ? 'hostile' : 'contested';

export interface AttackCheck {
    /** The attacker's war mode. */
    attackerFlagged: boolean;
    /** The defender's war mode. */
    defenderFlagged: boolean;
    attackerLevel: number;
    defenderLevel: number;
    /** The zone the fight would happen in (the stricter of the two players' zones). */
    zone: PvpZone;
    sameMap: boolean;
    partied: boolean;
    self?: boolean;
}

export interface AttackVerdict {
    ok: boolean;
    reason?: string;
}

/** The stricter of two zones (sanctuary beats contested beats hostile). */
export const stricterZone = (a: PvpZone, b: PvpZone): PvpZone => {
    const order: PvpZone[] = [ 'sanctuary', 'contested', 'hostile' ];
    return order[Math.min(order.indexOf(a), order.indexOf(b))];
};

/** Whether one player may attack another. */
export const canAttack = (c: AttackCheck): AttackVerdict => {
    if (c.self) {
        return { ok: false, reason: 'Thou canst not attack thyself.' };
    }
    if (c.partied) {
        return { ok: false, reason: 'They are in thy party.' };
    }
    if (!c.sameMap) {
        return { ok: false, reason: 'They are not here.' };
    }
    if (c.zone === 'sanctuary') {
        return { ok: false, reason: 'This is a sanctuary: no fighting here.' };
    }
    if (c.zone === 'hostile') {
        return { ok: true };
    }
    if (!c.attackerFlagged) {
        return { ok: false, reason: 'Turn on war mode first.' };
    }
    if (!c.defenderFlagged) {
        return { ok: false, reason: 'They are not in war mode.' };
    }
    if (c.attackerLevel - c.defenderLevel > LEVEL_GAP_LIMIT) {
        return { ok: false, reason: `They are more than ${LEVEL_GAP_LIMIT} levels below thee.` };
    }
    return { ok: true };
};

// ---------------------------------------------------------------------------------- inspect

export type InspectPrivacy = 'everyone' | 'party' | 'nobody';

export const INSPECT_PRIVACY: InspectPrivacy[] = [ 'everyone', 'party', 'nobody' ];

export const PRIVACY_LABEL: Record<InspectPrivacy, string> = {
    everyone: 'EVERYONE',
    party: 'PARTY ONLY',
    nobody: 'NOBODY',
};

/** Whether a character's gear may be shown to someone asking. */
export const canInspect = (privacy: InspectPrivacy, partied: boolean): boolean =>
    privacy === 'everyone' || privacy === 'party' && partied;

/** One worn piece as shown in an inspect window. */
export interface InspectPiece {
    slot: string;
    name: string;
    rarity: number;
}

export const nextPrivacy = (p: InspectPrivacy): InspectPrivacy => INSPECT_PRIVACY[(INSPECT_PRIVACY.indexOf(p) + 1) % INSPECT_PRIVACY.length];
