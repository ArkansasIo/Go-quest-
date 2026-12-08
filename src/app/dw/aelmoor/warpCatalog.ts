/**
 * Canonical destinations shown by the hidden developer warp browser.
 * Keep these labels aligned with Cheats.warp's legacy destination switch and
 * the generated town/dungeon map registry.
 */
import { DUNGEONS, TOWNS } from '../aelmoor/regions';
import { TOWER_FLOORS } from './gates';

export interface WarpDestinationCategory {
    id: 'regions' | 'towns' | 'dungeons' | 'towers' | 'special';
    title: string;
    destinations: string[];
}

const unique = (labels: string[]): string[] => [ ...new Set(labels) ];
const regionIds = unique([ ...TOWNS.map((town) => town.region), ...DUNGEONS.map((dungeon) => dungeon.region) ]).sort();
const regionTitle = (region: string): string => region[0].toUpperCase() + region.slice(1);

export const WARP_DESTINATION_CATEGORIES: WarpDestinationCategory[] = [
    {
        id: 'regions',
        title: 'REGIONS',
        destinations: regionIds.map((region) => `REGION: ${regionTitle(region)}`),
    },
    {
        id: 'towns',
        title: 'TOWNS & SETTLEMENTS',
        destinations: unique(TOWNS.map((town) => town.name)),
    },
    {
        id: 'dungeons',
        title: 'DUNGEONS',
        destinations: unique(DUNGEONS.filter((dungeon) => dungeon.prefix !== 'erdricksCave')
            .map((dungeon) => dungeon.name)),
    },
    {
        id: 'towers',
        title: 'TOWERS & TRIAL FLOORS',
        destinations: Array.from({ length: TOWER_FLOORS }, (unused, floorIndex) => `Tower of Trials ${floorIndex + 1}F`),
    },
    {
        id: 'special',
        title: 'SPECIAL LOCATIONS',
        destinations: [
            'Elderwood Village',
            'Lanternhold (1st floor)',
            'Lanternhold (throne)',
            'Briarwick',
            'Goblin Warren',
            'Kolvane Oasis',
            'The Gatehall',
        ],
    },
];

/** Resolve generated region, town, dungeon and tower labels to their entry maps. */
export const mapForWarpDestination = (label: string): string | undefined => {
    const regionMatch = /^REGION: ([A-Z]+)$/i.exec(label);
    if (regionMatch) {
        const regionId = regionMatch[1].toLowerCase();
        const town = TOWNS.find((entry) => entry.region === regionId);
        const dungeon = DUNGEONS.find((entry) => entry.region === regionId);
        return town?.map ?? (dungeon ? `${dungeon.prefix}1` : undefined);
    }

    const towerMatch = /^Tower of Trials (\d+)F$/i.exec(label);
    if (towerMatch) {
        const floor = Number(towerMatch[1]);
        return Number.isInteger(floor) && floor >= 1 && floor <= TOWER_FLOORS ? `tower${floor}` : undefined;
    }

    const town = TOWNS.find((entry) => entry.name === label);
    if (town) {
        return town.map;
    }
    const dungeon = DUNGEONS.find((entry) => entry.name === label);
    return dungeon ? `${dungeon.prefix}1` : undefined;
};
