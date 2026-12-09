/** Bounded exponential backoff for live-world reconnect attempts. */
export const WORLD_RECONNECT_DELAYS_MS = [ 1000, 2000, 4000, 8000, 15000 ] as const;

/** Returns the delay for a zero-based attempt, or undefined when retries are exhausted. */
export const worldReconnectDelay = (attempt: number): number | undefined => {
    if (!Number.isInteger(attempt) || attempt < 0) return undefined;
    return WORLD_RECONNECT_DELAYS_MS[attempt];
};
