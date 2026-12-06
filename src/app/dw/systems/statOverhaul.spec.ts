import { describe, expect, it } from 'vitest';
import { ENCHANTS, TEMPERS } from '../aelmoor/forge';
import { Rng, seededRng } from './rng';
import { STAT_CATEGORIES, SUBSTATS, SUBSTAT_KEYS, statsInCategory } from './stats';
import { ATTRIBUTES, ATTRIBUTE_KEYS, attributeMods, mainAttributesFor, withAttributes } from './attributes';
import { SLOT_AFFIXES, STAT_SLOTS, rollSlotAffixes, slotImplicitMods, tierForItemLevel } from './slotStats';
import {
    MAX_ENHANCE, SAFE_ENHANCE, createSlotEnhancementState, enhanceChance, enhanceCost, enhancementMods, slotEnhanceMods, tryEnhance,
} from './slotEnhancement';
import { GEAR_POWERS, activePowers, createGearPowerState, firePowers, imprintPower, powerMods, powersForSlot } from './gearPowers';
import { EFFECTS, EffectSet, isCrowdControl } from './effects';
import { conditionalMultiplier, elementFromName, heroHit, incomingHit } from './battleMath';
import { createGearInstance, gearMods, rollGearAffixes } from './gear';

/** An rng that always returns the same value. */
const fixed = (value: number): Rng => () => value;

describe('stat catalog', () => {
    it('describes every sub-stat with a category and a description', () => {
        for (const key of SUBSTAT_KEYS) {
            expect(SUBSTATS[key].description.length).toBeGreaterThan(5);
            expect(STAT_CATEGORIES).toContain(SUBSTATS[key].category);
        }
    });

    it('fills every family on the stat sheet', () => {
        for (const cat of STAT_CATEGORIES) {
            expect(statsInCategory(cat).length).toBeGreaterThan(0);
        }
        expect(statsInCategory('ATTRIBUTES')).toEqual([ ...ATTRIBUTE_KEYS ]);
    });
});

describe('attributes', () => {
    it('turns attribute points into sub-attributes', () => {
        const mods = attributeMods({ str: 10, sta: 5 });
        expect(mods.hit).toBeCloseTo(1);
        expect(mods.physical).toBeCloseTo(2);
        expect(mods.hp).toBeCloseTo(10);
        expect(mods.fortify).toBeCloseTo(0.5);
    });

    it('keeps the points and adds what they grant', () => {
        const mods = withAttributes({ agi: 100, crit: 2 });
        expect(mods.agi).toBe(100);
        expect(mods.crit).toBeCloseTo(6);
        expect(mods.dodge).toBeCloseTo(3);
    });

    it('only grants stats that exist in the catalog', () => {
        for (const key of ATTRIBUTE_KEYS) {
            for (const stat of Object.keys(ATTRIBUTES[key].perPoint)) {
                expect(SUBSTAT_KEYS).toContain(stat);
            }
        }
    });

    it('knows the main attributes of a job', () => {
        expect(mainAttributesFor('arcanist')).toEqual([ 'int' ]);
        expect(mainAttributesFor(undefined)).toEqual([]);
    });
});

describe('slot stats', () => {
    it('gives each of the 12 slots an implicit line and an affix pool of real stats', () => {
        expect(STAT_SLOTS).toHaveLength(12);
        for (const slot of STAT_SLOTS) {
            expect(Object.keys(slotImplicitMods(slot, 1)).length).toBeGreaterThan(0);
            expect(SLOT_AFFIXES[slot].length).toBeGreaterThanOrEqual(5);
            for (const roll of SLOT_AFFIXES[slot]) {
                expect(SUBSTAT_KEYS).toContain(roll.key);
            }
        }
    });

    it('grows implicits with tier', () => {
        expect(slotImplicitMods('armor', 12).sta).toBeGreaterThan(slotImplicitMods('armor', 1).sta ?? 0);
        expect(tierForItemLevel(55)).toBe(6);
        expect(tierForItemLevel(500)).toBe(12);
    });

    it('rolls distinct affixes from the slot pool', () => {
        const mods = rollSlotAffixes(seededRng(3), 'ring', 4, 50);
        expect(Object.keys(mods)).toHaveLength(4);
        const ringKeys = SLOT_AFFIXES.ring.map((r) => r.key);
        expect(Object.keys(mods).every((k) => ringKeys.includes(k as never))).toBe(true);
    });

    it('rolls artifact and relic affixes from their own pools and adds their implicit', () => {
        const relic = createGearInstance(seededRng(9), 'relic', 40, { quality: 'Epic' });
        const relicKeys = SLOT_AFFIXES.relic.map((r) => r.key);
        expect(Object.keys(relic.affixes).every((k) => relicKeys.includes(k as never))).toBe(true);
        expect(gearMods(relic).cdr).toBeGreaterThanOrEqual(slotImplicitMods('relic', 4).cdr ?? 0);
    });

    it('keeps the general pool when no slot is given', () => {
        expect(Object.keys(rollGearAffixes(seededRng(1), 'Rare', 20))).toHaveLength(2);
    });

    it('offers tempers and enchants for the new stats', () => {
        expect(TEMPERS.some((t) => t.stat === 'overpowerDmg')).toBe(true);
        expect(ENCHANTS.some((e) => e.stat === 'resFire')).toBe(true);
        expect(ENCHANTS.some((e) => e.stat === 'str')).toBe(true);
    });
});

describe('slot enhancement +0 to +100', () => {
    it('always succeeds up to the safe level', () => {
        const s = createSlotEnhancementState();
        for (let i = 0; i < SAFE_ENHANCE; i++) {
            expect(tryEnhance(s, 'weapon', fixed(0.99)).ok).toBe(true);
        }
        expect(s.levels.weapon).toBe(SAFE_ENHANCE);
    });

    it('never loses a level on failure, and failstacks raise the next chance', () => {
        const s = createSlotEnhancementState();
        s.levels.ring = 80;
        const before = enhanceChance(80);
        const r = tryEnhance(s, 'ring', fixed(0.999));
        expect(r.ok).toBe(false);
        expect(s.levels.ring).toBe(80);
        expect(enhanceChance(80, s.failstacks.ring)).toBeGreaterThan(before);
        expect(tryEnhance(s, 'ring', fixed(0)).ok).toBe(true);
        expect(s.failstacks.ring).toBe(0);
    });

    it('caps at +100', () => {
        const s = createSlotEnhancementState();
        s.levels.relic = MAX_ENHANCE;
        expect(tryEnhance(s, 'relic', fixed(0)).ok).toBe(false);
    });

    it('chance falls with level but never below 25%', () => {
        expect(enhanceChance(0)).toBe(100);
        expect(enhanceChance(50)).toBeLessThan(enhanceChance(25));
        expect(enhanceChance(99)).toBeGreaterThanOrEqual(25);
        expect(enhanceCost(90).gold).toBeGreaterThan(enhanceCost(10).gold);
    });

    it('adds per-level stats and a milestone bonus every 10 levels', () => {
        expect(slotEnhanceMods('weapon', 0)).toEqual({});
        expect(slotEnhanceMods('weapon', 10).overpower).toBe(1);
        expect(slotEnhanceMods('weapon', 9).overpower).toBeUndefined();
        expect(slotEnhanceMods('weapon', 100).dmg).toBeCloseTo(60);
    });

    it('counts only slots that hold gear', () => {
        const s = createSlotEnhancementState();
        s.levels.weapon = 10;
        s.levels.ring = 10;
        expect(enhancementMods(s, [ 'weapon' ]).crit).toBeUndefined();
        expect(enhancementMods(s, [ 'weapon', 'ring' ]).crit).toBeGreaterThan(0);
    });
});

describe('legendary gear powers', () => {
    it('gives every slot at least two powers that use real effects', () => {
        for (const slot of STAT_SLOTS) {
            expect(powersForSlot(slot).length).toBeGreaterThanOrEqual(2);
        }
        const ids = GEAR_POWERS.flatMap((p) => [ p.action?.enemyEffect?.id, p.action?.selfEffect?.id ]).filter((id): id is string => !!id);
        expect(ids.filter((id) => !EFFECTS[id])).toEqual([]);
    });

    it('needs the power\'s level to imprint', () => {
        const s = createGearPowerState();
        expect(imprintPower(s, 'eclipse_heart', 10).ok).toBe(false);
        expect(imprintPower(s, 'eclipse_heart', 40).ok).toBe(true);
        expect(s.imprints.artifact).toBe('eclipse_heart');
    });

    it('applies passive powers only while the slot holds gear', () => {
        const s = createGearPowerState();
        imprintPower(s, 'band_of_fortune', 10);
        expect(powerMods(activePowers(s, []))).toEqual({});
        expect(powerMods(activePowers(s, [ 'ring' ])).luckyHit).toBe(8);
    });

    it('fires triggered powers by chance', () => {
        const s = createGearPowerState();
        imprintPower(s, 'cleaving_ember', 10);
        const powers = activePowers(s, [ 'weapon' ]);
        expect(firePowers(powers, 'hit', fixed(0.1))).toHaveLength(1);
        expect(firePowers(powers, 'hit', fixed(0.5))).toHaveLength(0);
        expect(firePowers(powers, 'kill', fixed(0))).toHaveLength(0);
    });
});

describe('crowd control, dispels and diminishing returns', () => {
    it('halves then quarters repeated control of one family, then resists it', () => {
        const fx = new EffectSet();
        expect(fx.applyCc('stunned', 4, 0, fixed(0.9))).toBe(4);
        fx.remove('stunned');
        expect(fx.applyCc('stunned', 4, 0, fixed(0.9))).toBe(2);
        fx.remove('stunned');
        expect(fx.applyCc('stunned', 4, 0, fixed(0.9))).toBe(1);
        fx.remove('stunned');
        expect(fx.applyCc('stunned', 4, 0, fixed(0.9))).toBe(0);
        expect(fx.applyCc('frozen', 2, 0, fixed(0.9))).toBe(2);
    });

    it('lets tenacity shorten or shrug off control', () => {
        const fx = new EffectSet();
        expect(fx.applyCc('frozen', 4, 50, fixed(0.1))).toBe(0);
        expect(fx.applyCc('frozen', 4, 50, fixed(0.9))).toBe(2);
    });

    it('makes unstoppable bearers immune and cleanses control', () => {
        const fx = new EffectSet();
        fx.apply('rooted', 3);
        fx.apply('unstoppable', 2);
        expect(fx.has('rooted')).toBe(false);
        expect(fx.applyCc('stunned', 2, 0, fixed(0.9))).toBe(0);
    });

    it('dispels by type', () => {
        const fx = new EffectSet();
        fx.apply('venom', 3);
        fx.apply('bleeding', 3);
        fx.apply('might', 3);
        expect(fx.dispel('poison')).toEqual([ 'venom' ]);
        expect(fx.dispel('magic', 'buff')).toEqual([ 'might' ]);
        expect(fx.has('bleeding')).toBe(true);
    });

    it('tags control effects', () => {
        expect(isCrowdControl('stunned')).toBe(true);
        expect(isCrowdControl('frozen')).toBe(true);
        expect(isCrowdControl('might')).toBe(false);
    });
});

describe('hit math with the new stats', () => {
    it('multiplies each conditional bucket on its own', () => {
        const mods = { vulnDmg: 50, bossDmg: 20, injuredDmg: 100 };
        expect(conditionalMultiplier(mods, {})).toBeCloseTo(1);
        expect(conditionalMultiplier(mods, { vulnerable: true, boss: true })).toBeCloseTo(1.5 * 1.2);
        expect(conditionalMultiplier(mods, { enemyHealth: 0.3 })).toBeCloseTo(2);
    });

    it('overpowers for +50% plus overpower damage', () => {
        const plain = heroHit(fixed(0.99), 100, {}, 0, 0);
        const over = heroHit(fixed(0.001), 100, { overpower: 10, overpowerDmg: 50 }, 0, 0);
        expect(plain.damage).toBe(100);
        expect(over.overpower).toBe(true);
        expect(over.damage).toBe(200);
    });

    it('lets mastery amplify damage bonuses and armour pen ignore armour', () => {
        expect(heroHit(fixed(0.99), 100, { dmg: 50, mastery: 20 }, 0, 0).damage).toBe(160);
        expect(heroHit(fixed(0.99), 100, { armorPen: 50 }, 0, 40).damage).toBe(80);
    });

    it('applies elemental resistance, damage reduction and parry', () => {
        expect(incomingHit(fixed(0.99), 100, { resFire: 50 }, 0, false, { element: 'fire' }).damage).toBe(50);
        expect(incomingHit(fixed(0.99), 100, { resFire: 50 }, 0, false, { element: 'cold' }).damage).toBe(100);
        expect(incomingHit(fixed(0.99), 100, { drClose: 20 }, 0, true).damage).toBe(80);
        expect(incomingHit(fixed(0.99), 100, { drElite: 25 }, 0, true, { elite: true }).damage).toBe(75);
        expect(incomingHit(fixed(0.99), 100, { fortify: 50 }, 0, true, { heroHealth: 0.4 }).damage).toBe(85);
        const parried = incomingHit(fixed(0.01), 100, { parry: 10 }, 0, true);
        expect(parried.parried).toBe(true);
        expect(parried.damage).toBe(0);
    });

    it('guesses an attack\'s element from names', () => {
        expect(elementFromName('Red Dragon breath')).toBe('fire');
        expect(elementFromName('Frost Giant')).toBe('cold');
        expect(elementFromName('Goblin')).toBe('physical');
    });
});
