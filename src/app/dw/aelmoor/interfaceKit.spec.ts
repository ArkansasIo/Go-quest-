import { describe, expect, it } from 'vitest';
import {
    CUTSCENES, DIALOGUES, LANGUAGES, LORE, TUTORIAL, alignmentMods, alignmentName, arrowTo, decodeSave, dictionarySize, encodeSave, keepLoot,
    loreUnlocked, modsDiff, remapTable, setUiLanguage, stickDirection, tr, translate,
} from './interfaceKit';

describe('interfaceKit', () => {
    it('points arrows at targets', () => {
        expect(arrowTo(10, 10, 10, 20)).toEqual({ arrow: 'E', dist: 10 });
        expect(arrowTo(10, 10, 0, 10).arrow).toBe('N');
        expect(arrowTo(10, 10, 20, 0).arrow).toBe('SW');
        expect(arrowTo(5, 5, 5, 5).arrow).toBe('*');
    });

    it('filters loot by rarity but keeps set pieces', () => {
        expect(keepLoot(0, 1, false)).toBe(true);
        expect(keepLoot(3, 3, false)).toBe(false);
        expect(keepLoot(3, 3, true)).toBe(true);
        expect(keepLoot(3, 4, false)).toBe(true);
    });

    it('diffs mods for item compare', () => {
        expect(modsDiff({ crit: 2, hp: 10 }, { crit: 5, dmg: 3, hp: 10 })).toEqual([ [ 'crit', 3 ], [ 'dmg', 3 ] ]);
    });

    it('builds remap tables and reads sticks', () => {
        expect([ ...remapTable({ up: 87, confirm: 90 }) ]).toEqual([ [ 87, 38 ] ]);
        expect(stickDirection(0.9, 0.1)).toBe('right');
        expect(stickDirection(0.1, -0.9)).toBe('up');
        expect(stickDirection(0.2, 0.2)).toBeUndefined();
    });

    it('round-trips save codes and rejects junk', () => {
        const json = JSON.stringify({ hero: { name: 'Ëlla', level: 7 } });
        const r = decodeSave(encodeSave(json));
        expect(r.ok && (r.save.hero as { name: string }).name).toBe('Ëlla');
        expect(decodeSave('AELSAVE1.!!!').ok).toBe(false);
        expect(decodeSave('{"x":1}').ok).toBe(false);
        expect(decodeSave(json).ok).toBe(true);
    });

    it('unlocks lore by level, place, kill and flag', () => {
        const w = { level: 10, visited: [ 'hollowmere_1' ], kills: [ 'Slime' ], flags: [] };
        const open = LORE.filter((e) => loreUnlocked(e, w)).map((e) => e.id);
        expect(open).toContain('aelmoor');
        expect(open).toContain('hollowmere');
        expect(open).toContain('slime');
        expect(open).not.toContain('cult');
        expect(open).not.toContain('skyreach');
    });

    it('names alignments and grants their power', () => {
        expect(alignmentName(0)).toBe('NEUTRAL');
        expect(alignmentName(12)).toBe('PARAGON OF LIGHT');
        expect(alignmentMods(-12)).toEqual({ necrotic: 15, leech: 2 });
        expect(DIALOGUES.every((d) => d.choices.length >= 2)).toBe(true);
    });

    it('translates menu words and keeps the rest', () => {
        expect(translate('GEAR & INVENTORY 12', 'es')).toBe('EQUIPO & INVENTARIO 12');
        expect(translate('FOOBAR', 'de')).toBe('FOOBAR');
        setUiLanguage('fr');
        expect(tr('CLOSE')).toBe('FERMER');
        setUiLanguage('xx');
        expect(tr('CLOSE')).toBe('CLOSE');
        expect(LANGUAGES.slice(1).every((l) => dictionarySize(l.id) > 80)).toBe(true);
    });

    it('has tutorial steps and cutscenes', () => {
        expect(TUTORIAL.length).toBe(10);
        expect(CUTSCENES.find((c) => c.trigger === 'start')).toBeDefined();
    });
});
