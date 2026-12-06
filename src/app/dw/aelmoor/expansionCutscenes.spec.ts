import { describe, expect, it } from 'vitest';
import { EXPANSIONS } from './campaignData';
import { CutsceneContext, EXPANSION_CUTSCENES, cutsceneDue, doneTrigger, openTrigger } from './expansionCutscenes';

const ctx = (over: Partial<CutsceneContext> = {}): CutsceneContext => ({
    level: 1,
    campaignOpen: () => false,
    campaignDone: () => false,
    ...over,
});

describe('expansion cutscenes', () => {
    it('has an opening and a finale for every expansion', () => {
        for (const e of EXPANSIONS) {
            expect(EXPANSION_CUTSCENES.filter((c) => c.trigger === openTrigger(e.id))).toHaveLength(1);
            expect(EXPANSION_CUTSCENES.filter((c) => c.trigger === doneTrigger(e.id))).toHaveLength(1);
        }
    });

    it('has unique ids', () => {
        const ids = EXPANSION_CUTSCENES.map((c) => c.id);
        expect(new Set(ids).size).toEqual(ids.length);
    });

    it('has renderable shots that tell the story', () => {
        for (const c of EXPANSION_CUTSCENES) {
            expect(c.shots.length).toBeGreaterThanOrEqual(2);
            for (const shot of c.shots) {
                expect(shot.text.length).toBeGreaterThan(0);
                expect(shot.sky.every((color) => /^#[0-9a-f]{6}$/i.test(color))).toBe(true);
                expect([ 'hills', 'castle', 'tower', 'fire', 'sea', 'stars' ]).toContain(shot.scene);
            }
        }
        const x1 = EXPANSIONS[0];
        const opening = EXPANSION_CUTSCENES.find((c) => c.trigger === openTrigger(x1.id))!;
        expect(opening.shots[0].text).toEqual(x1.synopsis);
        expect(opening.shots[2].text).toContain(x1.acts[x1.acts.length - 1].villain);
    });
});

describe('cutsceneDue', () => {
    it('plays start scenes at once', () => {
        expect(cutsceneDue('start', ctx())).toBe(true);
    });

    it('waits for the level', () => {
        expect(cutsceneDue('level:10', ctx({ level: 9 }))).toBe(false);
        expect(cutsceneDue('level:10', ctx({ level: 10 }))).toBe(true);
    });

    it('waits for the expansion to open or end', () => {
        const open = ctx({ campaignOpen: (id) => id === 'x1' });
        expect(cutsceneDue('open:x1', open)).toBe(true);
        expect(cutsceneDue('open:x2', open)).toBe(false);
        expect(cutsceneDue('done:x1', open)).toBe(false);
        expect(cutsceneDue('done:x1', ctx({ campaignDone: (id) => id === 'x1' }))).toBe(true);
    });

    it('ignores unknown triggers', () => {
        expect(cutsceneDue('visit:elderwood', ctx())).toBe(false);
    });
});
