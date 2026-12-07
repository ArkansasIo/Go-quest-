/*
 * Game bootstrap code.  This can be in an inline <script> tag as well.
 */
import { DwGame } from './dw/DwGame';
import { LoadingState } from './dw/LoadingState';
import { controllers } from './dw/engine/systems/input/Controllers';
import { installEmbedFocus, installErrorReporter } from './dw/embedHelpers';
import { BUILD_DATE, DEVELOPER, ENGINE_NAME, ENGINE_VERSION, GAME_TITLE, versionLabel } from './dw/version';

const SCALE = 2;
const tileSize: number = 16 * SCALE;
const CANVAS_WIDTH: number = tileSize * 17; // TODO: No magic numbers for row/column sizes
const CANVAS_HEIGHT: number = tileSize * 15;

const game = new DwGame({ parent: 'parent', scale: SCALE, width: CANVAS_WIDTH, height: CANVAS_HEIGHT,
    keyRefreshMillis: 300, targetFps: 60 });
game.setState(new LoadingState(game));
// PS5 / gamepad, touch, mouse and extra keyboard controls
controllers.install(game);
// on itch.io and other portals: a prompt when the game loses keyboard focus
installEmbedFocus();
// show unexpected errors in the game instead of freezing silently
installErrorReporter(game);
const buildInfo = document.getElementById('build-info');
if (buildInfo) {
    buildInfo.textContent = versionLabel();
}
// Expose the game for automated play-testing (?debug in the URL)
if (new URLSearchParams(window.location.search).has('debug')) {
    (window as unknown as { aelmoorGame: DwGame }).aelmoorGame = game;
}
game.start();

console.info(`${GAME_TITLE} ${versionLabel()} - ${DEVELOPER} - ${ENGINE_NAME} ${ENGINE_VERSION} - built ${BUILD_DATE}`);
