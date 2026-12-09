import { RealmClient } from './realmClient';

/** Shared authenticated client used by the title, account and realm screens. */
export const realmClient = new RealmClient({
    baseUrl: import.meta.env.VITE_REALM_URL ?? '',
});
