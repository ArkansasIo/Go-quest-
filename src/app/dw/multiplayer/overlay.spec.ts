import { afterEach, describe, expect, it, vi } from 'vitest';
import { closePanel, openPanel, panelOpen } from './overlay';

describe('overlay panel', () => {
    afterEach(() => {
        closePanel();
    });

    const field = () => document.querySelector<HTMLInputElement>('[role=dialog] input')!;

    it('keeps typed keys out of the game but lets key releases through', () => {
        openPanel({ title: 'LOG IN', lines: [], input: { label: 'Account:', submit: 'NEXT', onSubmit: () => undefined } });
        const seen: string[] = [];
        const listener = (e: KeyboardEvent) => {
            seen.push(`${e.type}:${e.key}`);
        };
        document.addEventListener('keydown', listener);
        document.addEventListener('keyup', listener);
        try {
            field().dispatchEvent(new KeyboardEvent('keydown', { key: 'z', bubbles: true }));
            field().dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', bubbles: true }));
        } finally {
            document.removeEventListener('keydown', listener);
            document.removeEventListener('keyup', listener);
        }
        // The game must see ENTER released (it may have been held when the panel opened), never the typing.
        expect(seen).toEqual([ 'keyup:Enter' ]);
    });

    it('closes once on Escape', () => {
        const onClose = vi.fn();
        openPanel({ title: 'LOG IN', lines: [], onClose, input: { label: 'Account:', submit: 'NEXT', onSubmit: () => undefined } });
        const input = field();
        input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        input.dispatchEvent(new KeyboardEvent('keyup', { key: 'Escape', bubbles: true }));
        expect(panelOpen()).toBe(false);
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('submits on Enter in a one-line field', () => {
        const onSubmit = vi.fn();
        openPanel({ title: 'LOG IN', lines: [], input: { label: 'Account:', submit: 'NEXT', onSubmit } });
        field().value = 'tester_one';
        field().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
        expect(onSubmit).toHaveBeenCalledWith('tester_one');
        expect(panelOpen()).toBe(false);
    });
});
