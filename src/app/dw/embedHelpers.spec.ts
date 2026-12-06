import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { errorText, installEmbedFocus, installErrorReporter } from '@/app/dw/embedHelpers';

describe('embedHelpers', () => {

    beforeEach(() => {
        document.body.innerHTML = '<div id="parent"><canvas></canvas></div>';
        document.documentElement.className = '';
    });

    afterEach(() => {
        vi.restoreAllMocks();
        document.documentElement.className = '';
    });

    describe('installEmbedFocus()', () => {

        it('does nothing outside an embed frame', () => {
            expect(installEmbedFocus()).toBeUndefined();
            expect(document.querySelector('.focus-tip')).toBeNull();
        });

        it('asks for a click whenever the game loses focus, and hides once it has it', () => {
            document.documentElement.className = 'embedded';
            vi.spyOn(document, 'hasFocus').mockReturnValue(true);
            const focus = vi.spyOn(window, 'focus').mockImplementation(() => {});
            const tip = installEmbedFocus()!;
            expect(tip.textContent).toBe('CLICK TO PLAY');
            expect(tip.hidden).toBe(true);

            window.dispatchEvent(new Event('blur'));
            expect(tip.hidden).toBe(false);

            tip.click();
            expect(focus).toHaveBeenCalled();
            expect(tip.hidden).toBe(true);

            window.dispatchEvent(new Event('blur'));
            window.dispatchEvent(new Event('focus'));
            expect(tip.hidden).toBe(true);
        });

        it('starts visible if the page loads without focus', () => {
            document.documentElement.className = 'embedded';
            vi.spyOn(document, 'hasFocus').mockReturnValue(false);
            expect(installEmbedFocus()!.hidden).toBe(false);
        });
    });

    describe('installErrorReporter()', () => {

        it('shows an error in the status line and chat log, once', () => {
            const setStatusMessage = vi.fn();
            const push = vi.fn();
            const report = installErrorReporter({ setStatusMessage, chatBox: { push } }, document.createElement('div') as unknown as Window);
            report(new Error('boom'));
            report(new Error('boom'));
            expect(setStatusMessage).toHaveBeenCalledExactlyOnceWith('ERROR: boom');
            expect(push).toHaveBeenCalledExactlyOnceWith('* Something went wrong: boom');
        });

        it('ignores harmless browser noise', () => {
            const setStatusMessage = vi.fn();
            const report = installErrorReporter({ setStatusMessage }, document.createElement('div') as unknown as Window);
            report('ResizeObserver loop completed with undelivered notifications.');
            expect(setStatusMessage).not.toHaveBeenCalled();
        });

        it('reads errors, strings and other values', () => {
            expect(errorText(new TypeError('bad'))).toBe('bad');
            expect(errorText('plain')).toBe('plain');
            expect(errorText({ code: 1 })).toBe('{"code":1}');
        });
    });
});
