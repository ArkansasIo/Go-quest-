type LockStatus = 'idle' | 'held' | 'busy' | 'unsupported' | 'error';
type LockRequest = (callback: (acquired: boolean) => Promise<void> | void) => Promise<void>;

/** Holds the browser lock for the lifetime of the page, including title and account screens. */
export const createSessionLock = (request?: LockRequest) => {
    let status: LockStatus = 'idle';
    let waiting: Promise<LockStatus> | undefined;
    let release: (() => void) | undefined;

    const acquire = (): Promise<LockStatus> => {
        if (status === 'held' || status === 'unsupported') return Promise.resolve(status);
        if (waiting) return waiting;
        if (!request) {
            status = 'unsupported';
            return Promise.resolve(status);
        }
        waiting = new Promise<LockStatus>((resolve) => {
            void Promise.resolve().then(() => request((acquired) => {
                if (!acquired) {
                    status = 'busy';
                    resolve(status);
                    return;
                }
                status = 'held';
                resolve(status);
                return new Promise<void>((done) => {
                    release = done;
                });
            })).catch(() => {
                status = 'error';
                resolve(status);
            });
        }).finally(() => {
            waiting = undefined;
        });
        return waiting;
    };

    return {
        acquire,
        status: () => status,
        release: () => {
            release?.();
            release = undefined;
            status = 'idle';
        },
    };
};

const requestLock: LockRequest | undefined = typeof navigator !== 'undefined' && navigator.locks ?
    (callback) => navigator.locks.request('aelmoor-game-session', { ifAvailable: true }, (lock) =>
        Promise.resolve(callback(lock !== null))).then(() => {}) : undefined;

export const gameSessionLock = createSessionLock(requestLock);
