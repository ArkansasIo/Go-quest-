/**
 * Conservative memory budget detection for browser builds.
 *
 * Safari on iOS does not consistently expose navigator.deviceMemory, but does expose
 * touch points / coarse pointers. Treat those devices as constrained so optional
 * decoded audio buffers and large canvas atlases are loaded only when needed.
 */
export const isMemoryConstrainedDevice = (
    nav: { maxTouchPoints?: number; deviceMemory?: number } | undefined =
        typeof navigator === 'undefined' ? undefined : navigator,
    coarsePointer = typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches,
): boolean => !!nav && (
    (typeof nav.deviceMemory === 'number' && nav.deviceMemory <= 4) ||
    (typeof nav.maxTouchPoints === 'number' && nav.maxTouchPoints > 0) ||
    coarsePointer
);
