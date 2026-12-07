import { describe, expect, it } from 'vitest';
import { battleLayout, foeScale, hpColor, hpText, wrapName } from './FfBattleView';

describe('FF battle view', () => {
    const layout = battleLayout(544, 480, 2);

    it('puts the battlefield above a bottom panel split into foes and party', () => {
        expect(layout.panelY + layout.panelH).toBeLessThanOrEqual(480);
        expect(layout.fieldBottom).toBeLessThan(layout.panelY);
        expect(layout.margin + layout.leftW).toEqual(layout.rightX);
        expect(layout.rightX + layout.rightW + layout.margin).toEqual(544);
    });

    it('stands the foe on the left and the party on the right', () => {
        expect(layout.foeX).toBeLessThan(272);
        expect(layout.heroX).toBeGreaterThan(272);
        expect(layout.groundY).toBeLessThan(layout.fieldBottom);
    });

    it('draws small foes up to twice as big, and never past the battlefield', () => {
        expect(foeScale(32, 32, 544, layout)).toEqual(2);
        expect(foeScale(400, 400, 544, layout)).toEqual(1);
        const tall = foeScale(60, 150, 544, layout);
        expect(150 * tall).toBeLessThanOrEqual(layout.groundY - layout.stripH);
    });

    it('lines up HP numbers', () => {
        expect(hpText(5, 120)).toEqual('  5/120');
        expect(hpText(-3, 25)).toEqual(' 0/25');
    });

    it('colours HP by how much is left', () => {
        expect(hpColor(100, 100)).toEqual('#ffffff');
        expect(hpColor(40, 100)).toEqual('#ffe36b');
        expect(hpColor(20, 100)).toEqual('#ff6b6b');
        expect(hpColor(0, 100)).toEqual('#8a8a8a');
    });

    it('wraps a long foe name onto two lines at a word break', () => {
        expect(wrapName('SLIME', 12)).toEqual([ 'SLIME' ]);
        expect(wrapName('GRIMFANG THE CRUEL', 12)).toEqual([ 'GRIMFANG THE', 'CRUEL' ]);
        expect(wrapName('ABCDEFGHIJKLMNOP', 12)).toEqual([ 'ABCDEFGHIJKL', 'MNOP' ]);
    });
});
