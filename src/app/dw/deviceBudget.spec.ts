import { describe, expect, it } from 'vitest';
import { isMemoryConstrainedDevice } from './deviceBudget';

describe('isMemoryConstrainedDevice()', () => {
    it('treats touch devices as constrained when deviceMemory is unavailable', () => {
        expect(isMemoryConstrainedDevice({ maxTouchPoints: 5 })).toBe(true);
    });

    it('treats browsers with four gigabytes or less as constrained', () => {
        expect(isMemoryConstrainedDevice({ maxTouchPoints: 0, deviceMemory: 4 }, false)).toBe(true);
        expect(isMemoryConstrainedDevice({ maxTouchPoints: 0, deviceMemory: 2 }, false)).toBe(true);
    });

    it('keeps optional high-memory assets enabled on a desktop-class browser', () => {
        expect(isMemoryConstrainedDevice({ maxTouchPoints: 0, deviceMemory: 8 }, false)).toBe(false);
    });

    it('respects coarse-pointer detection', () => {
        expect(isMemoryConstrainedDevice({ maxTouchPoints: 0 }, true)).toBe(true);
    });
});
