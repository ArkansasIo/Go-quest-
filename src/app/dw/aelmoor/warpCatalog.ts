/**
 * Canonical destinations shown by the hidden developer warp browser.
 * Keep these labels aligned with Cheats.warp's legacy destination switch and
 * the generated town/dungeon map registry.
 */
import { DUNGEONS, TOWNS } from '../aelmoor/regions';

export interface WarpDestinationCategory {
    id: 'towns' | 'dungeons' | 'special';
    title: string;
    destinations: string[];
}

const unique = (labels: string[]): string[] => [ ...new Set(labels) ];

export const WARP_DESTINATION_CATEGORIES: WarpDestinationCategory[] = [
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
            'Tower of Trials 1F',
        ],
    },
];
