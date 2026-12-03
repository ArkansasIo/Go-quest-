/**
 * Faction services (docs/WORLD_SYSTEMS.md): reputation from fighting in a faction's region,
 * championing a faction with its tabard, the quartermaster's standing-gated goods, and the
 * vendor discount in the faction's towns.
 */
import { REGIONS } from '../systems/world';
import { FactionId, FactionStanding, factionForBaseAct } from '../systems/factions';

/** The faction whose region this is. */
export const factionForRegion = (region: string | undefined): FactionId | undefined => {
    const r = REGIONS.find((x) => x.id === region);
    return r ? factionForBaseAct(r.act) : undefined;
};

/** Reputation from kills stops at this much (quests and championing go further). */
export const KILL_REP_CAP = 21000;

/** Reputation for a victory in the faction's region (bosses count more). */
export const killReputation = (boss: boolean, current: number): number =>
    current >= KILL_REP_CAP ? 0 : boss ? 60 : 8;

/** Wearing a tabard: every victory anywhere also counts for the championed faction. */
export const championReputation = (boss: boolean): number => boss ? 40 : 5;

export type QuartermasterKind = 'tabard' | 'gear' | 'materials' | 'title';

export interface QuartermasterGood {
    id: string;
    name: string;
    kind: QuartermasterKind;
    standing: FactionStanding;
    price: number;
    /** Rarity for gear. */
    rarity?: number;
}

/** Every faction's quartermaster sells the same kinds of goods, unlocked by standing. */
export const QUARTERMASTER: QuartermasterGood[] = [
    { id: 'tabard', name: 'TABARD (CHAMPION)', kind: 'tabard', standing: 'FRIENDLY', price: 150 },
    { id: 'supplies', name: 'FACTION SUPPLIES', kind: 'materials', standing: 'FRIENDLY', price: 120 },
    { id: 'honored_gear', name: 'HONORED GEAR (RARE)', kind: 'gear', standing: 'HONORED', price: 900, rarity: 4 },
    { id: 'revered_gear', name: 'REVERED GEAR (MYTHIC)', kind: 'gear', standing: 'REVERED', price: 2500, rarity: 7 },
    { id: 'exalted_title', name: 'EXALTED TITLE', kind: 'title', standing: 'EXALTED', price: 1000 },
    { id: 'exalted_gear', name: 'EXALTED GEAR (DIVINE)', kind: 'gear', standing: 'EXALTED', price: 6000, rarity: 9 },
];

export const STANDING_ORDER: FactionStanding[] = [ 'HATED', 'HOSTILE', 'UNFRIENDLY', 'NEUTRAL', 'FRIENDLY', 'HONORED', 'REVERED', 'EXALTED' ];

export const meetsStanding = (have: FactionStanding, need: FactionStanding): boolean =>
    STANDING_ORDER.indexOf(have) >= STANDING_ORDER.indexOf(need);

/** Price after the faction discount (whole gold, at least 1). */
export const discounted = (price: number, discountPct: number): number => Math.max(1, Math.round(price * (1 - discountPct / 100)));

/** The title earned at EXALTED with a faction. */
export const factionTitle = (factionName: string): string => `Exalted of the ${factionName}`;
