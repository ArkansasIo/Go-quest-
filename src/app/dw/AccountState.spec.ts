import { describe, expect, it, vi } from 'vitest';
import { AccountState } from './AccountState';

const checkHealth = vi.hoisted(() => vi.fn());

vi.mock(import('./net/realm'), () => ({
    realmClient: { checkHealth, signedIn: false, account: undefined } as never,
}));

interface Internals {
    serverOnline: boolean;
    busy: boolean;
    message: string;
    checkingServer: boolean;
    build: () => void;
    askOnline: (create: boolean) => void;
    openOnline: (create: boolean) => Promise<void>;
    checkOnlineAccount: () => Promise<void>;
}

const makeState = (): Internals => {
    const state = Object.create(AccountState.prototype) as Internals;
    Object.assign(state, { serverOnline: false, busy: false, message: '', checkingServer: false, build: vi.fn(), askOnline: vi.fn() });
    return state;
};

describe('AccountState.openOnline', () => {
    it('re-checks an offline realm and opens the form once the server is up', async() => {
        const state = makeState();
        const askOnline = state.askOnline;

        checkHealth.mockResolvedValueOnce(false);
        await state.openOnline(true);
        expect(askOnline).not.toHaveBeenCalled();
        expect(state.message).toContain('REGISTERING NEEDS THE SERVER');
        expect(state.busy).toBe(false);

        checkHealth.mockResolvedValueOnce(true);
        await state.openOnline(true);
        expect(checkHealth).toHaveBeenCalledTimes(2);
        expect(askOnline).toHaveBeenCalledWith(true);
    });
});
