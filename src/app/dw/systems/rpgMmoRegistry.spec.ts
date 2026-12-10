import { describe, expect, it } from 'vitest';
import {
    DERIVED_STAT_REGISTRY,
    EQUIPMENT_SLOT_REGISTRY,
    MASTER_STAT_REGISTRY,
    validateMasterRegistry,
} from './rpgMmoRegistry';

describe('RPG/MMO source data registry', () => {
    it('imports all 38 master stat rows from framework v1.1', () => {
        expect(MASTER_STAT_REGISTRY).toHaveLength(38);
    });

    it('imports all 13 derived stat definitions', () => {
        expect(DERIVED_STAT_REGISTRY).toHaveLength(13);
    });

    it('imports all 11 equipment slots', () => {
        expect(EQUIPMENT_SLOT_REGISTRY).toHaveLength(11);
    });

    it('preserves the source critical chance and damage reduction caps', () => {
        expect(MASTER_STAT_REGISTRY.find((stat) => stat.id === 'crit_chance')).toMatchObject({
            minimum: 0, softCap: 1, hardCap: 1,
        });
        expect(MASTER_STAT_REGISTRY.find((stat) => stat.id === 'damage_reduction')).toMatchObject({
            minimum: 0, hardCap: 0.70,
        });
    });

    it('validates unique IDs and numeric cap ordering', () => {
        expect(validateMasterRegistry()).toEqual({ valid: true, errors: [] });
    });
});
