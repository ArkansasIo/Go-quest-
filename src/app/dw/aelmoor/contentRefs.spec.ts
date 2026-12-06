import { describe, expect, it } from 'vitest';
import enemiesJson from '../../../../public/res/enemies.json';
import {
    GAUNTLET_FOES, HOLIDAYS, KEY_DUNGEONS, RAID_BOSSES, RIVAL_ART, STRONGHOLDS, dailyWorldQuests, gauntletWave,
} from './endgame';
import { WORLD_ITEMS, guardianFor } from './worldItems';
import { SIEGE_ART, TRAINERS } from './social';
import { PETS } from './pets';

const ENEMIES = new Set(Object.keys(enemiesJson));
const missing = (names: string[]) => [ ...new Set(names) ].filter((n) => !ENEMIES.has(n));

describe('content references', () => {
    it('only sends foes that exist in res/enemies.json', () => {
        const names = [
            ...KEY_DUNGEONS.flatMap((d) => [ ...d.trash, d.boss ]),
            ...RAID_BOSSES.map((b) => b.art),
            ...GAUNTLET_FOES, ...Array.from({ length: 60 }, (u, i) => gauntletWave(i + 1).enemy),
            ...STRONGHOLDS.flatMap((h) => [ ...h.foes, h.boss ]),
            ...RIVAL_ART, ...SIEGE_ART,
            ...HOLIDAYS.map((h) => h.foe),
            ...Array.from({ length: 30 }, (u, d) => dailyWorldQuests(d, 20).map((q) => q.enemy)).flat(),
            ...WORLD_ITEMS.map((i) => guardianFor(i).enemy),
        ];
        expect(missing(names)).toEqual([]);
    });

    it('gives pet trainers only pets that exist', () => {
        const pets = new Set(PETS.map((p) => p.id));
        expect(TRAINERS.flatMap((t) => t.team).filter((id) => !pets.has(id))).toEqual([]);
    });
});
