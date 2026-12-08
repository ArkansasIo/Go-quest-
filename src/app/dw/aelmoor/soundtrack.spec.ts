import { describe, expect, it } from 'vitest';
import {
    SFX_IDS, TRACKS, battleTrack, cueFor, dungeonTrack, fieldTrack, getTrack, isTownMusic, parseAudioSettings, stepVolume, townTrack,
    volumeBar,
} from './soundtrack';

describe('soundtrack', () => {
    it('has 77 music tracks with unique ids and files, 12 of them core', () => {
        expect(TRACKS.length).toEqual(77);
        expect(new Set(TRACKS.map((t) => t.id)).size).toEqual(77);
        expect(new Set(TRACKS.map((t) => t.file)).size).toEqual(77);
        expect(TRACKS.filter((t) => t.core).length).toEqual(12);
    });

    it('plays the orchestral score for the prologue and the core in-game tracks', () => {
        expect(getTrack('MUSIC_PROLOGUE')?.file).toBe('prologue');
        for (const id of [ 'MUSIC_TANTEGEL', 'MUSIC_TOWN', 'MUSIC_OVERWORLD', 'MUSIC_DUNGEON_FLOOR_1', 'MUSIC_BATTLE', 'MUSIC_BOSS' ]) {
            expect(getTrack(id)?.file).toMatch(/^orch_/);
        }
    });

    it('includes the story and vocal collections', () => {
        expect(TRACKS.filter((t) => t.category === 'story')).toHaveLength(11);
        expect(TRACKS.filter((t) => t.category === 'vocal')).toHaveLength(3);
        expect(getTrack('MUSIC_BOSS_MALGRETH')?.fallback).toBe('MUSIC_BOSS');
    });

    it('gives every streamed track a core fallback', () => {
        for (const t of TRACKS.filter((x) => !x.core)) {
            expect(getTrack(t.fallback)?.core).toBe(true);
        }
    });

    it('picks field music by region, night and riding', () => {
        expect(fieldTrack({ region: 'greypeak', night: false, riding: false })).toEqual('MUSIC_FIELD_GREYPEAK');
        expect(fieldTrack({ region: 'greypeak', night: true, riding: false })).toEqual('MUSIC_FIELD_NIGHT');
        expect(fieldTrack({ region: 'greypeak', night: true, riding: true })).toEqual('MUSIC_RIDING');
        expect(fieldTrack({ region: 'duskmoor', night: true, riding: false })).toEqual('MUSIC_OVERWORLD_DUSK');
        expect(fieldTrack({ night: false, riding: false })).toEqual('MUSIC_OVERWORLD');
    });

    it('picks town and dungeon music by theme, and every pick is a real track', () => {
        expect(townTrack('coast')).toEqual('MUSIC_TOWN_PORT');
        expect(townTrack('village')).toEqual('MUSIC_VILLAGE');
        expect(townTrack(undefined)).toEqual('MUSIC_TOWN');
        expect(dungeonTrack('crypt')).toEqual('MUSIC_CRYPT');
        expect(dungeonTrack('volcanic')).toEqual('MUSIC_FIRE_DEPTHS');
        for (const theme of [ 'coast', 'mountain', 'sand', 'village', 'cave', 'crypt', 'ruin', 'ice', 'forge', 'swamp', 'x' ]) {
            expect(getTrack(townTrack(theme))).toBeDefined();
            expect(getTrack(dungeonTrack(theme))).toBeDefined();
        }
        expect(isTownMusic(townTrack('coast'))).toBe(true);
        expect(isTownMusic('MUSIC_CAVE')).toBe(false);
    });

    it('lets the biggest threat choose the battle theme', () => {
        expect(battleTrack({})).toEqual('MUSIC_BATTLE');
        expect(battleTrack({ night: true })).toEqual('MUSIC_BATTLE_NIGHT');
        expect(battleTrack({ arena: true, night: true })).toEqual('MUSIC_ARENA');
        expect(battleTrack({ boss: true, arena: true })).toEqual('MUSIC_BOSS');
        expect(battleTrack({ raidBoss: true, boss: true })).toEqual('MUSIC_RAID_BOSS');
        expect(battleTrack({ archBoss: true, raidBoss: true })).toEqual('MUSIC_ARCH_BOSS');
        expect(battleTrack({ finalBoss: true, archBoss: true })).toEqual('MUSIC_FINAL_BOSS');
    });

    it('steps and draws volumes', () => {
        expect(stepVolume(0.5, 1)).toBeCloseTo(0.6);
        expect(stepVolume(1, 1)).toEqual(1);
        expect(stepVolume(0, -1)).toEqual(0);
        expect(volumeBar(0.3)).toEqual('###....... 30%');
    });

    it('parses saved settings defensively', () => {
        expect(parseAudioSettings(null).music).toBeGreaterThan(0);
        expect(parseAudioSettings('not json').master).toBeGreaterThan(0);
        const s = parseAudioSettings(JSON.stringify({ master: 2, music: 0.4, muted: true, heard: [ 'MUSIC_BATTLE', 3 ] }));
        expect(s.master).toBeLessThanOrEqual(1);
        expect(s.music).toEqual(0.4);
        expect(s.muted).toBe(true);
        expect(s.heard).toEqual([ 'MUSIC_BATTLE' ]);
    });

    it('cues sounds for menu messages', () => {
        expect(cueFor([ 'ASHHAND the RUNEBLADE joins thy party!' ])).toEqual('partyJoin');
        expect(cueFor([ 'Thou needest 50 gold.' ])).toEqual('denied');
        expect(cueFor([ 'Achievement unlocked: SEASONED!' ])).toEqual('achievement');
        expect(cueFor([ 'Nothing special.' ])).toBeUndefined();
        expect(SFX_IDS.length).toBeGreaterThanOrEqual(40);
    });
});
