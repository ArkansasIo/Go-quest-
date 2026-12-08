/**
 * Character creation data: appearance options (rows of hero.png), the races and starting
 * classes on offer, and the five save slots.
 */
import { JOBS, JobDef, RACES, RaceDef } from '../systems/jobs';
import { describeMods } from './gearSystem';

/** Appearance options, one per hero.png row. Keep in sync with tools/art/gen_sprites.py HERO_LOOKS. */
export const HERO_LOOKS: string[] = [
    'TEAL CLOAK, BROWN HAIR', 'CRIMSON CLOAK, BLACK HAIR', 'FOREST CLOAK, GOLDEN BRAID', 'VIOLET CLOAK, WHITE BRAID',
    'NAVY CLOAK, RED HAIR', 'SAND CLOAK, DARK HAIR', 'SHADOW CLOAK, SILVER BRAID', 'GOLD CLOAK, AUBURN BRAID',
];

/** The 16 classes a new hero can start as (advanced jobs unlock later). */
export const STARTING_CLASSES: JobDef[] = JOBS.slice(0, 16);

export const STARTING_RACES: RaceDef[] = RACES;

export interface CharacterChoice {
    name: string;
    race: string;
    job: string;
    look: number;
    slot: number;
}

export const SAVE_SLOTS = 5;

export const classSummary = (job: JobDef): string => `${job.role.toUpperCase()}  ${describeMods(job.mods) || 'BALANCED'}`;

export const raceSummary = (race: RaceDef): string => `${race.bonus}  ${describeMods(race.mods)}`;
