/** Faction identity, reputation bands and local-save progression. */
export type FactionId =
    | 'lantern' | 'nomad' | 'stonekin' | 'fey' | 'haven' | 'fenfolk'
    | 'saltreach' | 'ember' | 'frostmarch' | 'verdant' | 'barrow' | 'dusk';

export type FactionStanding = 'HATED' | 'HOSTILE' | 'UNFRIENDLY' | 'NEUTRAL' | 'FRIENDLY' | 'HONORED' | 'REVERED' | 'EXALTED';

export interface FactionDef {
    id: FactionId;
    name: string;
    territory: string;
    description: string;
}

export const FACTIONS: readonly FactionDef[] = [
    { id: 'lantern', name: 'Lantern Pact', territory: 'Elderwood and the central kingdoms', description: 'Keepers of the Ember Codex and the last free lanterns' },
    { id: 'nomad', name: 'Sand Nomads', territory: 'Sandspire and the western badlands', description: 'Caravan clans who guide travellers through the shifting dunes' },
    { id: 'stonekin', name: 'Stonekin', territory: 'Greypeak Pass', description: 'Mountain clans bound by oath, craft and ancestral memory' },
    { id: 'fey', name: 'Thorn Court', territory: 'Thornwood', description: 'The fey courts who guard the old paths beneath the boughs' },
    { id: 'haven', name: 'Silverhaven', territory: 'Silverhaven coast', description: 'Harbour guilds, crystal scholars and coastal defenders' },
    { id: 'fenfolk', name: 'Fenfolk', territory: 'Hollowmere', description: 'Mire dwellers who preserve the old ways of the drowned fen' },
    { id: 'saltreach', name: 'Saltreach League', territory: 'Saltreach Coast', description: 'Sailors and merchants who keep the sea lanes open' },
    { id: 'ember', name: 'Emberforged', territory: 'Emberwaste', description: 'Smiths and fire wardens sworn to master the living forge' },
    { id: 'frostmarch', name: 'Frostbound', territory: 'Frostmarch', description: 'Survivors and wardens resisting the Rime Queen' },
    { id: 'verdant', name: 'Verdant Circle', territory: 'Verdant Deep', description: 'Jungle guardians who protect the ancient living temples' },
    { id: 'barrow', name: 'Barrow Covenant', territory: 'Ashen Barrows', description: 'Grave wardens who keep the restless kings beneath the earth' },
    { id: 'dusk', name: 'Duskmoor Remnant', territory: 'Duskmoor', description: 'Those who endure the long night and seek the return of dawn' },
] as const;

export const FACTION_REPUTATION_MIN = -42000;
export const FACTION_REPUTATION_MAX = 42000;

const BANDS: readonly { min: number; standing: FactionStanding }[] = [
    { min: -42000, standing: 'HATED' },
    { min: -6000, standing: 'HOSTILE' },
    { min: -3000, standing: 'UNFRIENDLY' },
    { min: 0, standing: 'NEUTRAL' },
    { min: 3000, standing: 'FRIENDLY' },
    { min: 9000, standing: 'HONORED' },
    { min: 21000, standing: 'REVERED' },
    { min: 42000, standing: 'EXALTED' },
];

/** Base campaign act -> regional faction. Expansion campaigns can define their own later. */
const BASE_ACT_FACTIONS: FactionId[] = [ 'lantern', 'fenfolk', 'fey', 'stonekin', 'nomad', 'saltreach', 'ember', 'frostmarch', 'verdant',
    'barrow', 'haven', 'dusk' ];

export const factionForBaseAct = (actNumber: number): FactionId | undefined =>
    Number.isInteger(actNumber) && actNumber >= 1 ? BASE_ACT_FACTIONS[actNumber - 1] as FactionId | undefined : undefined;

export const factionById = (id: string): FactionDef | undefined => FACTIONS.find((faction) => faction.id === id);

export const factionStanding = (reputation: number): FactionStanding => {
    const value = Math.max(FACTION_REPUTATION_MIN, Math.min(FACTION_REPUTATION_MAX,
        Number.isFinite(reputation) ? Math.trunc(reputation) : 0));
    return BANDS.filter((band) => value >= band.min).pop()?.standing ?? 'HATED';
};

export const changeFactionReputation = (current: number, delta: number): number => {
    const safeCurrent = Number.isFinite(current) ? current : 0;
    const safeDelta = Number.isFinite(delta) ? Math.trunc(delta) : 0;
    return Math.max(FACTION_REPUTATION_MIN, Math.min(FACTION_REPUTATION_MAX, Math.trunc(safeCurrent) + safeDelta));
};

export const factionVendorDiscount = (reputation: number): number => {
    switch (factionStanding(reputation)) {
        case 'EXALTED': return 20;
        case 'REVERED': return 15;
        case 'HONORED': return 10;
        case 'FRIENDLY': return 5;
        default: return 0;
    }
};

export const canUseFactionVendor = (reputation: number, required: FactionStanding = 'NEUTRAL'): boolean => {
    const order: FactionStanding[] = [ 'HATED', 'HOSTILE', 'UNFRIENDLY', 'NEUTRAL', 'FRIENDLY', 'HONORED', 'REVERED', 'EXALTED' ];
    return order.indexOf(factionStanding(reputation)) >= order.indexOf(required);
};
