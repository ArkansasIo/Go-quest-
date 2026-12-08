/**
 * What the player picked on the title screen. The account and realm screens come first; the start
 * menu then picks this up and goes straight to it (the save slots for NEW GAME and LOAD GAME,
 * the latest quest for CONTINUE).
 */
export type TitleIntent = 'new' | 'continue' | 'load';

let pending: TitleIntent | undefined;

export const setTitleIntent = (intent: TitleIntent | undefined) => {
    pending = intent;
};

/** Returns the pending choice once, then forgets it. */
export const takeTitleIntent = (): TitleIntent | undefined => {
    const intent = pending;
    pending = undefined;
    return intent;
};
