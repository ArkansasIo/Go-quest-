import { describe, expect, it } from 'vitest';
import { WORLD_RECONNECT_DELAYS_MS, shouldFailoverWorld, worldReconnectDelay } from './worldReconnect';

describe('world reconnect policy', () => {
    it('uses bounded exponential backoff', () => {
        expect(WORLD_RECONNECT_DELAYS_MS).toEqual([ 1000, 2000, 4000, 8000, 15000 ]);
        expect(WORLD_RECONNECT_DELAYS_MS.map((delay, attempt) => worldReconnectDelay(attempt))).toEqual([ 1000, 2000, 4000, 8000, 15000 ]);
    });

    it('stops after the configured attempts', () => {
        expect(worldReconnectDelay(5)).toBeUndefined();
        expect(worldReconnectDelay(99)).toBeUndefined();
    });

    it('falls back to matchmaking for stale, full, and offline worlds', () => {
        expect([ 404, 409, 503 ].map(shouldFailoverWorld)).toEqual([ true, true, true ]);
        expect([ undefined, 400, 401, 403, 500 ].map(shouldFailoverWorld)).toEqual([ false, false, false, false, false ]);
    });

    it('rejects invalid attempt indexes', () => {
        expect(worldReconnectDelay(-1)).toBeUndefined();
        expect(worldReconnectDelay(1.5)).toBeUndefined();
        expect(worldReconnectDelay(Number.NaN)).toBeUndefined();
    });
});
