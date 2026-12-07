/// <reference types="vite/client" />

interface ImportMetaEnv {
    // Vite environment variable names are conventionally uppercase.
    // eslint-disable-next-line @typescript-eslint/naming-convention
    readonly VITE_REALM_URL?: string;
}
