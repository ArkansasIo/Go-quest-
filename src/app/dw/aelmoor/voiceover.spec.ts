import { describe, expect, it } from 'vitest';
import { cutsceneVoiceLine, getVoiceLine, VOICE_LINES } from './voiceover';
import { DIALOGUES } from './interfaceKit';

describe('Aelmoor voice-over catalogue', () => {
    it('contains unique stable dialogue IDs', () => {
        expect(VOICE_LINES.length).toBeGreaterThanOrEqual(18);
        expect(new Set(VOICE_LINES.map((entry) => entry.id)).size).toBe(VOICE_LINES.length);
    });

    it('provides complete, non-empty dialogue for every line', () => {
        for (const entry of VOICE_LINES) {
            expect(entry.text.trim().length).toBeGreaterThan(10);
            expect(entry.rate).toBeGreaterThanOrEqual(0.75);
            expect(entry.rate).toBeLessThanOrEqual(1.2);
            expect(entry.pitch).toBeGreaterThanOrEqual(0.6);
            expect(entry.pitch).toBeLessThanOrEqual(1.4);
        }
    });

    it('provides a spoken line for every authored choice dialogue', () => {
        for (const dialogue of DIALOGUES) {
            expect(getVoiceLine(`dialogue_${dialogue.id}`)).toBeDefined();
        }
    });

    it('maps campaign cutscenes to the correct spoken lines', () => {
        expect(cutsceneVoiceLine('intro', 0)).toBe('opening_narrator');
        expect(cutsceneVoiceLine('intro', 2)).toBe('hero_oath');
        expect(cutsceneVoiceLine('hollowmere-lament', 0)).toBe('hollowmere_intro');
        expect(cutsceneVoiceLine('unknown-scene', 0)).toBeUndefined();
    });

    it('looks up known lines and safely rejects unknown IDs', () => {
        expect(getVoiceLine('opening_narrator')?.role).toBe('narrator');
        expect(getVoiceLine('malgreth_phase_two')?.role).toBe('malgreth');
        expect(getVoiceLine('not_a_real_line')).toBeUndefined();
    });
});
