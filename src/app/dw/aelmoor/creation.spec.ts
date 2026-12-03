import { beforeEach, describe, expect, it } from 'vitest';
import { HERO_LOOKS, SAVE_SLOTS, STARTING_CLASSES, STARTING_RACES } from './creation';
import { createNewAdventureLog, getLatestSave, getSaveSlots, saveAdventureLog } from '@/app/dw/AdventureLog';

describe('character creation data', () => {
    it('offers 8 looks, 15 races and 16 starting classes', () => {
        expect(HERO_LOOKS).toHaveLength(8);
        expect(STARTING_RACES).toHaveLength(15);
        expect(STARTING_CLASSES).toHaveLength(16);
        expect(SAVE_SLOTS).toBe(5);
    });
});

describe('save slots', () => {
    beforeEach(() => {
        localStorage.clear();
    });

    it('lists five slots with saves in their own slot', () => {
        const a = createNewAdventureLog();
        a.slot = 3;
        a.hero.name = 'Mira';
        saveAdventureLog(a);
        const slots = getSaveSlots(5);
        expect(slots).toHaveLength(5);
        expect(slots[2]?.heroName).toBe('Mira');
        expect(slots.filter(Boolean)).toHaveLength(1);
    });

    it('puts older saves without a slot into the free slots', () => {
        const a = createNewAdventureLog();
        a.slot = 1;
        saveAdventureLog(a);
        const b = createNewAdventureLog();
        saveAdventureLog(b);
        const slots = getSaveSlots(5);
        expect(slots[0]?.id).toBe(a.id);
        expect(slots[1]?.id).toBe(b.id);
        expect(slots[1]?.slot).toBe(2);
    });

    it('continues the most recently saved quest', () => {
        expect(getLatestSave()).toBeUndefined();
        const a = createNewAdventureLog();
        saveAdventureLog(a);
        const b = createNewAdventureLog();
        b.hero.name = 'Later';
        saveAdventureLog(b);
        b.modifiedAt = '2999-01-01T00:00:00.000Z';
        localStorage.setItem('dw:adventureLogIndex', JSON.stringify([
            { id: a.id, heroName: a.hero.name, level: 1, createdAt: a.createdAt, modifiedAt: '2000-01-01T00:00:00.000Z' },
            { id: b.id, heroName: 'Later', level: 1, createdAt: b.createdAt, modifiedAt: b.modifiedAt },
        ]));
        expect(getLatestSave()?.heroName).toBe('Later');
    });
});
