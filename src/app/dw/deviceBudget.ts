/**
 * Conservative memory budget detection for browser builds.
 *
 * Safari on iOS does not consistently expose navigator.deviceMemory, but does expose
 * touch points / coarse pointers. Treat those devices as constrained so optional
 * decoded audio buffers and large canvas atlases are loaded only when needed.
 */
function hasCoarsePointer(): boolean {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
    return window.matchMedia('(pointer: coarse)').matches;
}

export const isMemoryConstrainedDevice = (
    nav: { maxTouchPoints?: number; deviceMemory?: number } | undefined =
        typeof navigator === 'undefined' ? undefined : navigator,
    coarsePointer = hasCoarsePointer(),
): boolean => {
    if (!nav) return false;
    const lowMemory = typeof nav.deviceMemory === 'number' && nav.deviceMemory <= 4;
    const touchDevice = typeof nav.maxTouchPoints === 'number' && nav.maxTouchPoints > 0;
    return lowMemory || touchDevice || coarsePointer;
};
