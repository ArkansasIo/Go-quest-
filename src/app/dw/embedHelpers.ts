/**
 * Helpers for playing inside a portal's frame (itch.io and the like) and for reporting problems.
 *
 * - A game in a frame only gets key presses while the frame has focus. Clicking outside it (or the
 *   portal page grabbing focus) leaves the game looking frozen, so a "CLICK TO PLAY" prompt covers
 *   it whenever focus is lost, and any click on the game gives focus back.
 * - Unexpected errors are shown in the game's status line and chat log, so a player can say what
 *   went wrong instead of seeing a silent freeze.
 */

interface GameLike {
    setStatusMessage(message: string): void;
    chatBox?: { push(line: string): void };
}

/** Shows "CLICK TO PLAY" over the game while an embedded page has no keyboard focus. */
export const installEmbedFocus = (doc: Document = document, win: Window = window): HTMLElement | undefined => {
    if (!doc.documentElement.classList.contains('embedded')) {
        return undefined;
    }
    const parent = doc.getElementById('parent');
    if (!parent) {
        return undefined;
    }
    const tip = doc.createElement('button');
    tip.type = 'button';
    tip.className = 'focus-tip';
    tip.textContent = 'CLICK TO PLAY';
    tip.hidden = doc.hasFocus();
    parent.appendChild(tip);
    const regain = () => {
        win.focus();
        tip.hidden = true;
    };
    tip.addEventListener('click', regain);
    parent.addEventListener('mousedown', regain);
    parent.addEventListener('touchstart', regain, { passive: true });
    win.addEventListener('blur', () => {
        tip.hidden = false;
    });
    win.addEventListener('focus', () => {
        tip.hidden = true;
    });
    return tip;
};

/** Errors browsers raise that are harmless and not worth showing. */
const IGNORED = [ /ResizeObserver loop/i, /Script error\.?$/i ];

export const errorText = (reason: unknown): string => {
    if (reason instanceof Error) {
        return reason.message || reason.name;
    }
    return typeof reason === 'string' ? reason : JSON.stringify(reason) ?? 'unknown error';
};

/** Reports uncaught errors in the game's status line and chat log. Returns the reporter for tests. */
export const installErrorReporter = (game: GameLike, win: Window = window): (reason: unknown) => void => {
    let last = '';
    const report = (reason: unknown) => {
        const text = errorText(reason);
        if (!text || IGNORED.some((re) => re.test(text)) || text === last) {
            return;
        }
        last = text;
        try {
            game.setStatusMessage(`ERROR: ${text}`.substring(0, 40));
            game.chatBox?.push(`* Something went wrong: ${text}`);
        } catch {
            // reporting must never cause more trouble
        }
    };
    win.addEventListener('error', (e: ErrorEvent) => {
        report(e.error ?? e.message);
    });
    win.addEventListener('unhandledrejection', (e: PromiseRejectionEvent) => {
        report(e.reason);
    });
    return report;
};
