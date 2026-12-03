import { defineConfig } from 'vite';
import {resolve} from 'path';

export default defineConfig({
    // Relative base so the build works when served from a sub-path,
    // e.g. https://<user>.github.io/Go-quest-/ on GitHub Pages.
    base: './',
    resolve: {
        alias: {
            "@": resolve(__dirname, "./src/"),
        },
    },
    server: {
        allowedHosts: ['5173-iy1j0kroaq7ir1pvb8k6g-59e4392b.us3.manus.computer'],
    },
    build: {
        rolldownOptions: {
            input: {
                main: resolve(__dirname, 'index.html'),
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
});
