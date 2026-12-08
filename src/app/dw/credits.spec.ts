import { describe, expect, it } from 'vitest';
import { CREDIT_SECTIONS, creditRoll, creditedNames } from '@/app/dw/credits';
import { creditLineHeight, creditRollHeight } from '@/app/dw/CreditsState';
import { DEVELOPER, GAME_TITLE } from '@/app/dw/version';

describe('credits', () => {

    it('credits the developer for roles not filled in yet', () => {
        expect(creditedNames({ role: 'Animators', names: [] })).toEqual([ DEVELOPER ]);
        expect(creditedNames({ role: 'Animators', names: [ 'A', 'B' ] })).toEqual([ 'A', 'B' ]);
    });

    it('opens with the title and lists every section and role in order', () => {
        const roll = creditRoll();
        expect(roll[0]).toEqual(expect.objectContaining({ kind: 'title', text: GAME_TITLE }));
        const headings = roll.flatMap((l) => l.kind === 'heading' ? [ l.text ] : []);
        expect(headings).toEqual([ 'Developed by', ...CREDIT_SECTIONS.map((s) => s.title), 'Special Thanks', 'Made with' ]);
        const roles = roll.flatMap((l) => l.kind === 'role' ? [ l.role ] : []);
        expect(roles).toEqual(CREDIT_SECTIONS.flatMap((s) => s.roles.map((r) => r.role)));
    });

    it('keeps the licence attributions', () => {
        const text = creditRoll().flatMap((l) => l.kind === 'text' ? [ l.text ] : []);
        expect(text).toContain('Original DragonWarriorJS foundation by bobbylight');
        expect(text).toContain('Rules content: SRD 5.2.1 (CC BY 4.0)');
    });

    it('closes with the outro, then thanks for playing', () => {
        const roll = creditRoll([ 'The end of the night.' ]);
        expect(roll[roll.length - 1]).toEqual({ kind: 'title', text: 'Thank you for playing' });
        expect(roll).toContainEqual({ kind: 'text', text: 'The end of the night.' });
    });

    it('gives every line room, more for roles with more names', () => {
        const roll = creditRoll();
        roll.forEach((l) => {
            expect(creditLineHeight(l)).toBeGreaterThan(0);
        });
        expect(creditLineHeight({ kind: 'role', role: 'QA', names: [ 'A', 'B', 'C' ] }))
            .toBeGreaterThan(creditLineHeight({ kind: 'role', role: 'QA', names: [ 'A' ] }));
        expect(creditRollHeight(roll)).toEqual(roll.reduce((sum, l) => sum + creditLineHeight(l), 0));
    });
});
