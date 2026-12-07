import { describe, expect, it } from 'vitest';
import { DUNGEONS } from '../aelmoor/regions';
import {
    ZONE_INSTANCES, defeatZoneEncounter, getZoneActivity, getZoneInstances, startZoneActivity,
} from './zoneInstances';

describe('zone-owned dungeon and raid activities', () => {
    it('creates one dungeon and one raid entrance for every campaign dungeon zone', () => {
        expect(ZONE_INSTANCES).toHaveLength(DUNGEONS.length);
        for (const dungeon of DUNGEONS) {
            const zone = getZoneInstances(dungeon.region);
            expect(zone?.dungeon.sourceDungeon).toBe(dungeon);
            expect(zone?.dungeon.kind).toBe('dungeon');
            expect(zone?.raid.kind).toBe('raid');
            expect(zone?.dungeon.zoneId).toBe(dungeon.region);
            expect(zone?.raid.zoneId).toBe(dungeon.region);
        }
    });

    it('defines solo-to-five-player dungeons and ten-to-twenty-player raids', () => {
        for (const zone of ZONE_INSTANCES) {
            expect(zone.dungeon.minPlayers).toBe(1);
            expect(zone.dungeon.maxPlayers).toBe(5);
            expect(zone.raid.minPlayers).toBe(10);
            expect(zone.raid.maxPlayers).toBe(20);
            expect(zone.raid.encounters.length).toBeGreaterThanOrEqual(4);
        }
    });

    it('authors the Glasswake Archive with distinct raid mobs and live boss mechanics', () => {
        const raid = getZoneInstances('silverhaven')!.raid;
        expect(raid.name).toBe('THE GLASSWAKE ARCHIVE');
        expect(raid.patrols?.map((patrol) => patrol.role)).toEqual([ 'ARCHER', 'HEXER', 'GUARDIAN', 'MENDER' ]);
        expect(raid.encounters.map((encounter) => encounter.name)).toEqual([
            'Lenskeeper Orra', 'The Shard Cantor', 'The Glass Marshal', 'Serrin, Unshadowed',
        ]);
        expect(raid.encounters[0].combatMechanics).toEqual([ 'phases', 'telegraph' ]);
        expect(raid.encounters[3].combatMechanics).toEqual([ 'phases', 'telegraph', 'barrier', 'enrage' ]);
        expect(raid.encounters[3].enemy).toBe('Serrin');
    });

    it('enforces group size and validates activity start time', () => {
        const zone = ZONE_INSTANCES[0];
        expect(() => startZoneActivity(zone.raid.id, 5, 100)).toThrow(/requires 10-20 players/);
        expect(() => startZoneActivity(zone.dungeon.id, 6, 100)).toThrow(/requires 1-5 players/);
        expect(() => startZoneActivity(zone.dungeon.id, 1, Number.NaN)).toThrow();
        expect(startZoneActivity(zone.dungeon.id, 1, 100).encounterIndex).toBe(0);
    });

    it('requires each encounter to be defeated in order and completes only on the final boss', () => {
        const activity = ZONE_INSTANCES[0].dungeon;
        let run = startZoneActivity(activity.id, 1, 100);
        expect(() => defeatZoneEncounter(run, activity.encounters[1].id)).toThrow(/current encounter/);
        for (const encounter of activity.encounters) {
            run = defeatZoneEncounter(run, encounter.id);
        }
        expect(run.completed).toBe(true);
        expect(run.defeatedEncounterIds).toHaveLength(activity.encounters.length);
        expect(() => defeatZoneEncounter(run, activity.encounters[2].id)).toThrow(/already complete/);
    });

    it('refuses to start a run while another is still going', () => {
        const activity = ZONE_INSTANCES[0].dungeon;
        let run = startZoneActivity(activity.id, 1, 100);
        expect(() => startZoneActivity(activity.id, 1, 200, run)).toThrow(/current zone activity/);
        for (const encounter of activity.encounters) {
            run = defeatZoneEncounter(run, encounter.id);
        }
        expect(startZoneActivity(activity.id, 1, 300, run).startedAt).toBe(300);
    });

    it('exposes stable activity lookups by id', () => {
        const activity = ZONE_INSTANCES[0].raid;
        expect(getZoneActivity(activity.id)).toBe(activity);
        expect(getZoneActivity('not-an-activity')).toBeUndefined();
    });
});
