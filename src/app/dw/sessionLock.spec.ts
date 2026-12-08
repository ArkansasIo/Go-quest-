import { describe, expect, it, vi } from 'vitest';
import { createSessionLock } from './sessionLock';

describe('game session lock', () => {
    it('blocks another tab until the first releases its lock', async() => {
        let held = false;
        const request = async(callback: (acquired: boolean) => Promise<void> | void) => {
            if (held) {
                await callback(false);
                return;
            }
            held = true;
            try {
                await callback(true);
            } finally {
                held = false;
            }
        };
        const first = createSessionLock(request);
        const second = createSessionLock(request);
        expect(await first.acquire()).toBe('held');
        expect(await second.acquire()).toBe('busy');
        first.release();
        await vi.waitFor(() => {
            expect(held).toBe(false);
        });
        expect(await second.acquire()).toBe('held');
        second.release();
    });

    it('distinguishes unsupported browsers from lock failures', async() => {
        expect(await createSessionLock().acquire()).toBe('unsupported');
        const broken = createSessionLock(() => Promise.reject(new Error('lock failed')));
        expect(await broken.acquire()).toBe('error');
    });
});
