import { describe, expect, it } from 'vitest';
import { CAMPAIGN_CUTSCENES } from './campaignCutscenes';

describe('Lanterns of Aelmoor campaign cutscenes', () => {
    it('has unique scene ids and level-based triggers', () => {
        const ids = CAMPAIGN_CUTSCENES.map((scene) => scene.id);
        expect(new Set(ids).size).toBe(ids.length);
        expect(CAMPAIGN_CUTSCENES.every((scene) => /^level:\d+$/.test(scene.trigger))).toBe(true);
    });

    it('contains complete, renderable pixel-art shots', () => {
        for (const scene of CAMPAIGN_CUTSCENES) {
            expect(scene.title.length).toBeGreaterThan(0);
            expect(scene.shots.length).toBeGreaterThanOrEqual(2);
            for (const shot of scene.shots) {
                expect(shot.text.length).toBeGreaterThan(0);
                expect(shot.sky).toHaveLength(2);
                expect(shot.sky.every((color) => /^#[0-9a-f]{6}$/i.test(color))).toBe(true);
                expect([ 'hills', 'castle', 'tower', 'fire', 'sea', 'stars' ]).toContain(shot.scene);
            }
        }
    });

    it('covers the twelve regions and the campaign ending', () => {
        expect(CAMPAIGN_CUTSCENES.map((scene) => scene.id)).toEqual(expect.arrayContaining([
            'elderwood-call', 'hollowmere-lament', 'thornwood-crown', 'greypeak-oath',
            'sandspire-buried', 'saltreach-storm', 'emberwaste-forge', 'frostmarch-whiteout',
            'verdantdeep-awakening', 'ashenbarrows-procession', 'silverhaven-mirror',
            'duskmoor-approach', 'dawn-after-dusk',
        ]));
    });
});
