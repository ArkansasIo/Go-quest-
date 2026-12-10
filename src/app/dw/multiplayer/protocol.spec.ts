/* eslint-disable @stylistic/array-bracket-spacing */
import { describe, expect, it } from 'vitest';
import { cleanText, packCode, parseMessage, unpackCode } from './protocol';

const profile = {
    id: 'abc123', name: 'ark', level: 42, job: 'warden', role: 'tank', look: 3, itemLevel: 120, power: 4000,
    attack: 80, defense: 60, maxHp: 400, agility: 30,
};

describe('multiplayer protocol', () => {
    it('accepts and cleans a hello', () => {
        const msg = parseMessage(JSON.stringify({ t: 'hello', v: 1, profile }));
        expect(msg?.t).toEqual('hello');
        expect(msg?.t === 'hello' && msg.profile.name).toEqual('ARK');
    });

    it('drops malformed or hostile messages', () => {
        expect(parseMessage('not json')).toBeUndefined();
        expect(parseMessage(JSON.stringify({ t: 'hack' }))).toBeUndefined();
        expect(parseMessage(JSON.stringify({ t: 'hello', profile: { ...profile, role: 'god' } }))).toBeUndefined();
        expect(parseMessage(JSON.stringify({ t: 'pos', map: 'overworld', row: 'x', col: 2, dir: 'up' }))).toBeUndefined();
        expect(parseMessage('x'.repeat(5000))).toBeUndefined();
        expect(parseMessage(JSON.stringify({ t: 'chat', text: '   ' }))).toBeUndefined();
    });

    it('clamps numbers and strips unprintable text', () => {
        const gift = parseMessage(JSON.stringify({ t: 'gift', gold: 99999999 }));
        expect(gift).toEqual({ t: 'gift', gold: 9999 });
        const pos = parseMessage(JSON.stringify({ t: 'pos', map: 'overworld', row: 5.6, col: -3, dir: 'east' }));
        expect(pos).toEqual({ t: 'pos', map: 'overworld', row: 6, col: 0, dir: 'east' });
        expect(cleanText('hi\u0000<b>\u{1F600}', 80)).toEqual('hi<b>');
        const chat = parseMessage(JSON.stringify({ t: 'chat', text: 'a'.repeat(200) }));
        expect(chat?.t === 'chat' && chat.text.length).toEqual(80);
    });

    it('accepts only bounded server world-entity snapshots with known sprite types', () => {
        const entity = {
            id: 'overworld:moss-slime', map: 'overworld', row: 12, col: 18, dir: 'south',
            kind: 'monster', name: 'MOSS SLIME', title: 'WILD CREATURE', sprite: 'BOSS_BEAST',
            level: 2, rank: 'F', hp: 24, maxHp: 24, hostile: true,
        };
        const parsed = parseMessage({ t: 'worldEntities', map: 'overworld', revision: 1, entities: [ entity ] });
        expect(parsed?.t).toBe('worldEntities');
        expect(parsed?.t === 'worldEntities' && parsed.entities).toEqual([ entity ]);
        expect(parseMessage({ t: 'worldEntities', map: 'overworld', revision: 1, entities: [{ ...entity, sprite: 'ADMIN' }] })).toEqual({
            t: 'worldEntities', map: 'overworld', revision: 1, entities: [],
        });
        const capped = parseMessage({ t: 'worldEntities', map: 'overworld', revision: 1, entities: Array(101).fill(entity) });
        expect(capped?.t === 'worldEntities' ? capped.entities.length : 0).toBe(100);
    });

    it('parses bounded NPC interaction requests and rejects malformed entity IDs', () => {
        expect(parseMessage({ t: 'worldAction', op: 'interact', requestId: 'talk123', entityId: 'brecconary:wayfarer' }))
            .toEqual({ t: 'worldAction', op: 'interact', requestId: 'talk123', entityId: 'brecconary:wayfarer' });
        expect(parseMessage({ t: 'worldAction', op: 'interact', requestId: 'talk123', entityId: '../admin' })).toBeUndefined();
    });

    it('validates server-backed shop and trade actions', () => {
        expect(parseMessage({ t: 'worldAction', op: 'buy', itemId: 'healing-herb', quantity: 3 }))
            .toEqual({ t: 'worldAction', op: 'buy', itemId: 'healing-herb', quantity: 3 });
        expect(parseMessage({ t: 'worldAction', op: 'buy', itemId: 'healing-herb', quantity: 1000 })).toBeUndefined();
        expect(parseMessage({
            t: 'worldAction', op: 'trade-offer', tradeId: 'trade-123', gold: 25,
            items: [{ itemId: 'iron-ore', quantity: 4 }],
        })).toMatchObject({ t: 'worldAction', op: 'trade-offer', tradeId: 'trade-123', gold: 25 });
        expect(parseMessage({ t: 'worldAction', op: 'trade-cancel', tradeId: 'trade-123' }))
            .toMatchObject({ t: 'worldAction', op: 'trade-cancel', tradeId: 'trade-123' });
    });

    it('validates explicit world PvP consent and target intents', () => {
        expect(parseMessage({ t: 'worldAction', op: 'pvp-toggle', enabled: true, requestId: 'pvp123' }))
            .toEqual({ t: 'worldAction', op: 'pvp-toggle', enabled: true, requestId: 'pvp123' });
        expect(parseMessage({ t: 'worldAction', op: 'pvp-toggle', enabled: 'yes' })).toBeUndefined();
        expect(parseMessage({ t: 'worldAction', op: 'pvp-attack', target: 'peer_12345' }))
            .toEqual({ t: 'worldAction', op: 'pvp-attack', target: 'peer_12345' });
        expect(parseMessage({ t: 'worldAction', op: 'pvp-attack', target: '../admin' })).toBeUndefined();
    });

    it('validates ranged monster and PvP attack intents and PvP health roles', () => {
        expect(parseMessage({ t: 'worldAction', op: 'monster-strike', entityId: 'wilds:fire-drake' }))
            .toMatchObject({ t: 'worldAction', op: 'monster-strike', entityId: 'wilds:fire-drake' });
        expect(parseMessage({ t: 'worldAction', op: 'ranged-attack', entityId: 'wilds:fire-drake' }))
            .toMatchObject({ t: 'worldAction', op: 'ranged-attack', entityId: 'wilds:fire-drake' });
        expect(parseMessage({ t: 'worldAction', op: 'pvp-ranged-attack', target: 'peer_12345' }))
            .toMatchObject({ t: 'worldAction', op: 'pvp-ranged-attack', target: 'peer_12345' });
        expect(parseMessage({ t: 'worldResult', ok: true, op: 'pvp-hit', role: 'target', result: { hp: 25 } }))
            .toMatchObject({ t: 'worldResult', role: 'target', result: { hp: 25 } });
        expect(parseMessage({ t: 'worldResult', ok: true, op: 'pvp-hit', role: 'invalid' }))
            .not.toHaveProperty('role');
    });

    it('accepts server-validated monster strike intents', () => {
        expect(parseMessage({ t: 'worldAction', op: 'monster-strike', entityId: 'wilds:ashen-wolf' }))
            .toMatchObject({ t: 'worldAction', op: 'monster-strike', entityId: 'wilds:ashen-wolf' });
    });

    it('parses authoritative monster attacks and shop results', () => {
        expect(parseMessage({ t: 'worldAction', op: 'attack', entityId: 'wilds:moss-slime' }))
            .toMatchObject({ t: 'worldAction', op: 'attack', entityId: 'wilds:moss-slime' });
        expect(parseMessage({
            t: 'worldResult', ok: true, op: 'catalog',
            items: [{ id: 'healing-herb', name: 'Healing Herb', price: 12, sellPrice: 6, stackable: true }],
        })).toMatchObject({ t: 'worldResult', op: 'catalog', items: [{ id: 'healing-herb', price: 12 }] });
    });

    it('packs signalling data into a code and back', async() => {
        const data = { k: 'offer', sdp: 'v=0\r\no=- 123 2 IN IP4 127.0.0.1\r\n'.repeat(20) };
        const code = await packCode(data);
        expect(code.startsWith('AEL1.')).toBe(true);
        expect(code.length).toBeLessThan(JSON.stringify(data).length);
        expect(await unpackCode(code)).toEqual(data);
        await expect(unpackCode('hello')).rejects.toThrow();
    });
});
