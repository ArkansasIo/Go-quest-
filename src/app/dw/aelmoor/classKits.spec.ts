import { describe, expect, it } from 'vitest';
import { JOBS, getJob } from '../systems/jobs';
import { KIT_LEVELS, isKitSchool, kitAbilities, kitElement, kitSchool, kitSpells, knownKitAbilities, knownKitSpells } from './classKits';

describe('classKits', () => {
    it('gives every class eight spells and eight abilities, four from level 1 and all by 40', () => {
        for (const job of JOBS) {
            expect(kitSpells(job.id)).toHaveLength(8);
            expect(kitAbilities(job.id)).toHaveLength(8);
            expect(knownKitSpells(job.id, 1)).toHaveLength(4);
            expect(knownKitAbilities(job.id, 1)).toHaveLength(4);
            expect(knownKitSpells(job.id, 40)).toHaveLength(8);
            expect(new Set(kitSpells(job.id).map((s) => s.name)).size).toEqual(8);
            expect(new Set(kitAbilities(job.id).map((a) => a.name)).size).toEqual(8);
        }
        expect(KIT_LEVELS.filter((l) => l === 1)).toHaveLength(4);
        expect(knownKitSpells('warden', 25)).toHaveLength(6);
    });

    it('casts in the class element along a ladder for its role', () => {
        expect(kitElement('arcanist')).toEqual('FIRE');
        expect(kitElement('vanguard')).toEqual('HOLY');
        expect(kitSpells('arcanist')[0].name).toEqual('FLAME BOLT');
        expect(kitSpells('chaplain')[0].effect.healPct).toBeGreaterThan(0);
        expect(kitSpells('warden')[0].effect.self?.id).toEqual('barrier');
        expect(kitSpells('arcanist').at(-1)!.cost).toBeGreaterThan(kitSpells('arcanist')[0].cost);
    });

    it('gives abilities by role, with recharge times', () => {
        expect(getJob('warden').role).toEqual('tank');
        expect(kitAbilities('warden')[0].name).toEqual('SHIELD BASH');
        expect(kitAbilities('chaplain').at(-1)!.effect.healPct).toEqual(50);
        expect(kitAbilities('shade').every((a) => a.cooldown >= 2)).toBe(true);
        expect(new Set(kitAbilities('shade').map((a) => a.id)).size).toEqual(8);
    });

    it('marks class spells so they never train a school', () => {
        const school = kitSchool('arcanist');
        expect(isKitSchool(school.id)).toBe(true);
        expect(isKitSchool('pyromancy')).toBe(false);
        expect(kitSpells('arcanist').every((s) => s.school === school.id)).toBe(true);
    });
});
