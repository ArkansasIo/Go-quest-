import { describe, expect, it } from 'vitest';
import { Extended } from './Extended';
import { createExtSave, migrateExtSave } from './ExtSave';
import { TALISMAN_SLOTS, createTalisman, createTalismanState, equippedTalismanMods, totalTalismanPower, upgradeTalismanItem, enchantTalismanItem, rerollTalismanItem, talismanSetMods, talismanCollectionMods, TalismanState, saveTalismanPreset, applyTalismanPreset, deleteTalismanPreset } from './talismans';
import { seededRng } from './rng';

describe('nine-slot talisman system', () => {
    it('defines exactly nine independent charm slots', () => {
        expect(TALISMAN_SLOTS).toHaveLength(9);
        expect(new Set(TALISMAN_SLOTS).size).toBe(9);
    });

    it('rolls level-scaled talismans with full item metadata and a special power', () => {
        const low = createTalisman(1, 'MAGIC', seededRng(10), 100);
        const high = createTalisman(720, 'MYTHIC', seededRng(10), 200);
        expect(low.itemLevel).toBe(1);
        expect(high.itemLevel).toBe(720);
        expect(high.combatPower).toBeGreaterThan(low.combatPower);
        expect(Object.keys(high.primaryStats).length).toBeGreaterThan(0);
        expect(Object.keys(high.subStats).length).toBeGreaterThan(0);
        expect(Object.values(high.attributes).some((value) => value > 0)).toBe(true);
        expect(high.effect.name.length).toBeGreaterThan(0);
    });

    it('migrates old saves without losing their existing data', () => {
        const old = migrateExtSave({ job: 'hero', difficulty: 3 });
        expect(old.talismans.inventory).toEqual([]);
        expect(old.talismans.equipped).toEqual({});
        expect(old.talismans.presets).toEqual([]);
        expect(old.difficulty).toBe(3);
    });

    it('applies stats from equipped charms and removes them on unequip', () => {
        const ext = new Extended(createExtSave(), seededRng(42));
        const hero = { level: 80, maxHp: 100, hp: 100, maxMp: 30, mp: 30 } as never;
        const talisman = ext.grantTalisman(80, 'LEGENDARY');
        const slot = TALISMAN_SLOTS[0];
        expect(ext.equipTalisman(slot, talisman.id, hero).ok).toBe(true);
        expect(ext.talismanPower()).toBe(talisman.combatPower);
        expect(Object.keys(equippedTalismanMods(ext.save.talismans)).length).toBeGreaterThan(0);
        expect(ext.unequipTalisman(slot, hero).ok).toBe(true);
        expect(ext.talismanPower()).toBe(0);
        expect(totalTalismanPower(createTalismanState())).toBe(0);
    });

    it('supports tempering, adding an affix, and rerolling a secondary stat', () => {
        const base = createTalisman(120, 'RARE', seededRng(90), 300);
        const tempered = upgradeTalismanItem(base);
        expect(tempered.enhancementLevel).toBe(1);
        expect(tempered.combatPower).toBeGreaterThan(base.combatPower);
        const enchanted = enchantTalismanItem(base, seededRng(91));
        expect(enchanted).toBeDefined();
        expect(Object.keys(enchanted!.subStats).length).toBe(Object.keys(base.subStats).length + 1);
        const rerolled = rerollTalismanItem(base, seededRng(92));
        expect(rerolled).toBeDefined();
        expect(Object.keys(rerolled!.subStats)).toEqual(Object.keys(base.subStats));
        expect(rerolled!.combatPower).toBeGreaterThan(0);
    });

    it('charges gold for talisman services and rejects insufficient funds', () => {
        const ext = new Extended(createExtSave(), seededRng(93));
        const hero = { level: 120, maxHp: 100, hp: 100, maxMp: 30, mp: 30 } as never;
        const talisman = ext.grantTalisman(120, 'RARE');
        const poor = { gold: 0 };
        expect(ext.upgradeTalisman(talisman.id, poor, hero).ok).toBe(false);
        const purse = { gold: 100000000 };
        expect(ext.upgradeTalisman(talisman.id, purse, hero).ok).toBe(true);
        expect(ext.enchantTalisman(talisman.id, purse, hero).ok).toBe(true);
        expect(ext.rerollTalisman(talisman.id, purse, hero).ok).toBe(true);
        expect(purse.gold).toBeLessThan(100000000);
    });

    it('activates matching-power set bonuses and unique-power collection milestones', () => {
        const first = createTalisman(100, 'RARE', seededRng(101), 401);
        const second = { ...createTalisman(100, 'RARE', seededRng(102), 402), effect: first.effect };
        const state: TalismanState = {
            inventory: [ first, second ],
            equipped: { [TALISMAN_SLOTS[0]]: first.id, [TALISMAN_SLOTS[1]]: second.id },
        };
        expect(Object.keys(talismanSetMods(state)).length).toBeGreaterThan(0);
        const collection: TalismanState = { inventory: [ first, second, ...Array.from({ length: 5 }, (index, i) => ({
            ...createTalisman(100, 'RARE', seededRng(110 + i), 410 + i),
            effect: { ...createTalisman(100, 'RARE', seededRng(120 + i), 420 + i).effect, id: `collection-${i}` },
        })) ], equipped: {} };
        expect(Object.keys(talismanCollectionMods(collection)).length).toBeGreaterThan(0);
    });

    it('sockets and unsockets talisman gems through the existing gem bag', () => {
        const ext = new Extended(createExtSave(), seededRng(130));
        const talisman = ext.grantTalisman(200, 'RARE');
        ext.save.gems.ruby_t1 = 1;
        const before = talisman.combatPower;
        expect(ext.socketTalisman(talisman.id, 'ruby_t1').ok).toBe(true);
        expect(ext.save.gems.ruby_t1 ?? 0).toBe(0);
        expect(talisman.combatPower).toBeGreaterThan(before);
        expect(ext.unsocketTalisman(talisman.id, 0).ok).toBe(true);
        expect(ext.save.gems.ruby_t1).toBe(1);
    });

    it('unlocks up to four gem sockets as talisman item level rises', () => {
        const ext = new Extended(createExtSave(), seededRng(131));
        const talisman = ext.grantTalisman(720, 'RARE');
        ext.save.gems.ruby_t1 = 4;
        for (let i = 0; i < 4; i++) {
            expect(ext.socketTalisman(talisman.id, 'ruby_t1').ok).toBe(true);
        }
        expect(talisman.gemSockets).toHaveLength(4);
        expect(ext.save.gems.ruby_t1 ?? 0).toBe(0);
        expect(ext.socketTalisman(talisman.id, 'ruby_t1').ok).toBe(false);
    });

    it('moves a physical talisman between slots instead of duplicating its bonuses', () => {
        const ext = new Extended(createExtSave(), seededRng(6));
        const hero = { level: 80, maxHp: 100, hp: 100, maxMp: 30, mp: 30 } as never;
        const talisman = ext.grantTalisman(80, 'LEGENDARY');
        const first = TALISMAN_SLOTS[0];
        const second = TALISMAN_SLOTS[1];
        expect(ext.equipTalisman(first, talisman.id, hero).ok).toBe(true);
        expect(ext.equipTalisman(second, talisman.id, hero).ok).toBe(true);
        expect(ext.save.talismans.equipped[first]).toBeUndefined();
        expect(ext.save.talismans.equipped[second]).toBe(talisman.id);
        expect(ext.talismanPower()).toBe(talisman.combatPower);
    });

    it('saves, restores and deletes named talisman loadouts without duplicating charms', () => {
        const first = createTalisman(100, 'RARE', seededRng(201), 501);
        const second = createTalisman(100, 'RARE', seededRng(202), 502);
        const state: TalismanState = {
            inventory: [ first, second ],
            equipped: { [TALISMAN_SLOTS[0]]: first.id, [TALISMAN_SLOTS[1]]: second.id },
        };
        const saved = saveTalismanPreset(state, '  Boss Slayer  ');
        expect(saved.presets).toHaveLength(1);
        expect(saved.presets?.[0].name).toBe('Boss Slayer');
        const changed: TalismanState = { ...saved, equipped: { [TALISMAN_SLOTS[0]]: second.id } };
        const restored = applyTalismanPreset(changed, 'Boss Slayer');
        expect(restored.equipped[TALISMAN_SLOTS[0]]).toBe(first.id);
        expect(restored.equipped[TALISMAN_SLOTS[1]]).toBe(second.id);
        const missingOwned: TalismanState = { ...restored, inventory: [ first ] };
        expect(applyTalismanPreset(missingOwned, 'Boss Slayer').equipped).toEqual({ [TALISMAN_SLOTS[0]]: first.id });
        expect(deleteTalismanPreset(restored, 'Boss Slayer').presets).toEqual([]);
        expect(saveTalismanPreset(state, '   ')).toBe(state);
    });

    it('rejects equipping an item that is not owned', () => {
        const ext = new Extended(createExtSave(), seededRng(5));
        const hero = { level: 1, maxHp: 10, hp: 10, maxMp: 0, mp: 0 } as never;
        expect(ext.equipTalisman(TALISMAN_SLOTS[0], 'missing', hero).ok).toBe(false);
    });
});
