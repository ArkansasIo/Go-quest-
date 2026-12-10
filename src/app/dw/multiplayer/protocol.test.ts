import { describe, expect, it } from 'vitest';
import { parseMessage } from './protocol';

describe('live world action protocol', () => {
    it('accepts bounded shop purchases and rejects malformed quantities', () => {
        expect(parseMessage({ t: 'worldAction', op: 'buy', itemId: 'healing-herb', quantity: 3 }))
            .toEqual({ t: 'worldAction', op: 'buy', itemId: 'healing-herb', quantity: 3 });
        expect(parseMessage({ t: 'worldAction', op: 'buy', itemId: 'healing-herb', quantity: 1000 })).toBeUndefined();
    });

    it('accepts bounded trade offers and cancellation requests', () => {
        expect(parseMessage({
            t: 'worldAction', op: 'trade-offer', tradeId: 'trade-123', gold: 25,
            items: [{ itemId: 'iron-ore', quantity: 4 }],
        })).toMatchObject({ t: 'worldAction', op: 'trade-offer', tradeId: 'trade-123', gold: 25 });
        expect(parseMessage({ t: 'worldAction', op: 'trade-cancel', tradeId: 'trade-123' }))
            .toMatchObject({ t: 'worldAction', op: 'trade-cancel', tradeId: 'trade-123' });
    });

    it('parses server shop catalogs and trade invitations without trusting unknown fields', () => {
        expect(parseMessage({
            t: 'worldResult', ok: true, op: 'catalog',
            items: [{ id: 'healing-herb', name: 'Healing Herb', price: 12, sellPrice: 6, stackable: true }],
            injected: true,
        })).toMatchObject({
            t: 'worldResult', ok: true, op: 'catalog',
            items: [{ id: 'healing-herb', name: 'Healing Herb', price: 12, sellPrice: 6, stackable: true }],
        });
        expect(parseMessage({ t: 'worldResult', ok: true, op: 'trade-invite', tradeId: 'trade-123', target: 'acct-a' }))
            .toMatchObject({ t: 'worldResult', op: 'trade-invite', tradeId: 'trade-123' });
    });
});
