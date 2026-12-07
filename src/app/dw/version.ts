/**
 * Game, engine and build information. The build values are filled in by Vite at build time
 * (see vite.config.ts `define`); in tests and the dev server they fall back to "dev".
 */

declare const ARKLIGHT_GAME_VERSION: string | undefined;
declare const ARKLIGHT_BUILD_COMMIT: string | undefined;
declare const ARKLIGHT_BUILD_NUMBER: string | undefined;
declare const ARKLIGHT_BUILD_DATE: string | undefined;
declare const ARKLIGHT_BUILD_MODE: string | undefined;

const defined = (value: string | undefined, fallback: string): string => typeof value === 'string' && value ? value : fallback;

export const GAME_TITLE = 'Lanterns of Aelmoor';
export const GAME_SUBTITLE = 'The Ember Codex';
export const DEVELOPER = 'ArkansasIo';
export const ENGINE_NAME = 'Arklight Engine';
export const ENGINE_VERSION = '1.0';
/** The engine's foundations. */
export const ENGINE_BASIS = 'gtp game library + Arklight Engine systems';

export const GAME_VERSION = defined(typeof ARKLIGHT_GAME_VERSION === 'undefined' ? undefined : ARKLIGHT_GAME_VERSION, '1.8.0');
export const BUILD_COMMIT = defined(typeof ARKLIGHT_BUILD_COMMIT === 'undefined' ? undefined : ARKLIGHT_BUILD_COMMIT, 'dev');
export const BUILD_NUMBER = defined(typeof ARKLIGHT_BUILD_NUMBER === 'undefined' ? undefined : ARKLIGHT_BUILD_NUMBER, '0');
export const BUILD_DATE = defined(typeof ARKLIGHT_BUILD_DATE === 'undefined' ? undefined : ARKLIGHT_BUILD_DATE, 'dev');
export const BUILD_MODE = defined(typeof ARKLIGHT_BUILD_MODE === 'undefined' ? undefined : ARKLIGHT_BUILD_MODE, 'development');

/** "v1.0.0 build 42 (abc1234)" */
export const versionLabel = (): string => `v${GAME_VERSION} build ${BUILD_NUMBER} (${BUILD_COMMIT})`;

/** Every line of the ABOUT screen. */
export const aboutLines = (): string[] => [
    `${GAME_TITLE}: ${GAME_SUBTITLE}`,
    `Version ${GAME_VERSION}`,
    `Developer: ${DEVELOPER}`,
    `Engine: ${ENGINE_NAME} ${ENGINE_VERSION}`,
    `Built on ${ENGINE_BASIS}`,
    `Build ${BUILD_NUMBER}  commit ${BUILD_COMMIT}`,
    `Built ${BUILD_DATE} (${BUILD_MODE})`,
    'Rules content: SRD 5.2.1, CC BY 4.0',
];
