import { defineConfig } from 'vite';
import { resolve } from 'path';
import { fileURLToPath } from 'url';
import { execSync } from 'child_process';
import { readFileSync } from 'fs';

/** Runs a git command for build info, or returns a fallback outside a git checkout. */
const git = (args, fallback) => {
    try {
        return execSync(`git ${args}`, { stdio: [ 'ignore', 'pipe', 'ignore' ] }).toString().trim() || fallback;
    } catch {
        return fallback;
    }
};

const root = fileURLToPath(new URL('.', import.meta.url));
const pkg = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'));

const realmProxy = {
    '/api': `http://127.0.0.1:${process.env.REALM_PORT || 8787}`,
    '/ws': { target: `ws://127.0.0.1:${process.env.REALM_PORT || 8787}`, ws: true },
};

export default defineConfig(({ mode }) => ({
    // Game version and build info, read by src/app/dw/version.ts
    define: {
        ARKLIGHT_GAME_VERSION: JSON.stringify(pkg.version),
        ARKLIGHT_BUILD_COMMIT: JSON.stringify(git('rev-parse --short HEAD', 'local')),
        ARKLIGHT_BUILD_NUMBER: JSON.stringify(git('rev-list --count HEAD', '0')),
        ARKLIGHT_BUILD_DATE: JSON.stringify(`${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC`),
        ARKLIGHT_BUILD_MODE: JSON.stringify(mode),
    },
    // Relative base so the build works when served from a sub-path,
    // e.g. https://<user>.github.io/Go-quest-/ on GitHub Pages.
    base: './',
    resolve: {
        alias: {
            "@": resolve(root, "./src/"),
        },
    },
    server: {
        allowedHosts: ['5173-iy1j0kroaq7ir1pvb8k6g-59e4392b.us3.manus.computer'],
        // `npm run dev` talks to a local realm server (`npm run server`) on the same origin,
        // so accounts, cloud saves and seasons work while developing. REALM_PORT changes the port.
        proxy: realmProxy,
    },
    // `npm run serve` previews the production build; it needs the same realm proxy to register and play online.
    preview: {
        proxy: realmProxy,
    },
    build: {
        rolldownOptions: {
            input: {
                main: resolve(root, 'index.html'),
            },
            output: {
                // keep each chunk under the 500 kB warning: the engine, the game's data and the game itself
                codeSplitting: {
                    groups: [
                        { name: 'vendor', test: /node_modules/ },
                        { name: 'data', test: /src[\\/](data|app[\\/]dw[\\/](aelmoor|systems))[\\/]/ },
                        { name: 'features', test: /src[\\/]app[\\/]dw[\\/](multiplayer|net|input|engine[\\/]systems[\\/](input|scripting)|Endgame|Social|UiSystems|CombatPlus|WorldItems|GearProgress|GuildOps|ChatBox|ModernHud|Realms|WorldServices|Multiplayer|Skyreach|Community|CommunityMenus|HeroSystems|Workshop|WorkshopMenus)\b/ },
                    ],
                },
            },
        },
    },
    plugins: [],
    test: {
        environment: 'jsdom',
        globals: true,
        setupFiles: ['src/test-setup.ts'],
        coverage: {
            reporter: ['text', 'json', 'lcov'],
            reportOnFailure: true,
        },
    },
}));
