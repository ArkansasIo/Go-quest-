import { describe, expect, it } from 'vitest';
import { beginThreatTelegraph, selectThreatTarget, stepThreatTelegraph } from './roamingCombatAI';

describe('roaming combat AI', () => {
    it('selects only the nearest living hostile on the current map and in server range', () => {
        const targets = [
            { id: 'far', map: 'wilds', row: 10, col: 14, hostile: true, hp: 10 },
            { id: 'friendly', map: 'wilds', row: 10, col: 11, hostile: false, hp: 10 },
            { id: 'dead', map: 'wilds', row: 10, col: 10, hostile: true, hp: 0 },
            { id: 'other-map', map: 'town', row: 10, col: 10, hostile: true, hp: 10 },
            { id: 'nearest', map: 'wilds', row: 10, col: 11, hostile: true, hp: 10 },
        ];
        expect(selectThreatTarget(targets, 'wilds', 10, 10)?.id).toBe('nearest');
        expect(selectThreatTarget(targets, 'wilds', 10, 10, 0)).toBeUndefined();
    });

    it('waits for the warning telegraph before allowing an attack request', () => {
        const telegraph = beginThreatTelegraph('ashen-wolf', 650);
        const first = stepThreatTelegraph(telegraph, 250);
        expect(first.ready).toBe(false);
        expect(first.telegraph?.remainingMs).toBe(400);
        const second = stepThreatTelegraph(first.telegraph!, 250);
        expect(second.ready).toBe(false);
        const final = stepThreatTelegraph(second.telegraph!, 250);
        expect(final.ready).toBe(true);
        expect(final.telegraph).toBeUndefined();
    });
});
