/**
 * A small HTML panel over the game canvas for the things a canvas cannot do well: copying and
 * pasting invite codes, and typing chat. Keys pressed inside it never reach the game.
 */

export interface PanelOptions {
    title: string;
    lines: string[];
    /** A code to show with a COPY button. */
    code?: string;
    /** Show a text box: its label and what to do with the text. */
    input?: { label: string; multiline?: boolean; secret?: boolean; submit: string; onSubmit: (text: string) => void };
    onClose?: () => void;
    /** Extra buttons (each closes the panel, then runs). */
    actions?: { label: string; run: () => void }[];
}

let current: HTMLElement | undefined;

export const closePanel = () => {
    current?.remove();
    current = undefined;
};

export const panelOpen = (): boolean => !!current;

/** Opens the panel (replacing any open one). */
export const openPanel = (opts: PanelOptions): void => {
    closePanel();
    if (typeof document === 'undefined') {
        return;
    }
    const box = document.createElement('div');
    box.setAttribute('role', 'dialog');
    box.style.cssText = 'position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:1000;width:min(92vw,520px);'
        + 'background:#000;color:#fff;border:3px solid #fff;border-radius:6px;padding:14px;font:14px monospace;box-shadow:0 0 0 3px #000;zoom:var(--aelmoor-ui-zoom,1);';
    const h = document.createElement('div');
    h.textContent = opts.title;
    h.style.cssText = 'font-weight:bold;margin-bottom:8px;letter-spacing:1px;';
    box.appendChild(h);
    for (const line of opts.lines) {
        const p = document.createElement('div');
        p.textContent = line;
        p.style.margin = '4px 0';
        box.appendChild(p);
    }
    const button = (label: string, onClick: () => void) => {
        const b = document.createElement('button');
        b.textContent = label;
        b.style.cssText = 'margin:8px 8px 0 0;padding:6px 12px;background:#fff;color:#000;border:0;font:bold 13px monospace;cursor:pointer;';
        b.onclick = onClick;
        return b;
    };
    if (opts.code) {
        const ta = document.createElement('textarea');
        ta.readOnly = true;
        ta.value = opts.code;
        ta.style.cssText = 'width:100%;height:90px;margin-top:8px;background:#111;color:#9fe8ff;border:1px solid #666;font:11px monospace;word-break:break-all;';
        box.appendChild(ta);
        const copy = button('COPY CODE', () => {
            ta.select();
            void navigator.clipboard?.writeText(opts.code ?? '').catch(() => undefined);
            copy.textContent = 'COPIED!';
        });
        box.appendChild(copy);
    }
    let field: HTMLTextAreaElement | HTMLInputElement | undefined;
    if (opts.input) {
        const label = document.createElement('div');
        label.textContent = opts.input.label;
        label.style.marginTop = '10px';
        box.appendChild(label);
        field = opts.input.multiline ? document.createElement('textarea') : document.createElement('input');
        field.style.cssText = `width:100%;${opts.input.multiline ? 'height:90px;' : ''}margin-top:6px;background:#111;color:#fff;border:1px solid #888;font:12px monospace;padding:4px;`;
        if (!opts.input.multiline) {
            (field as HTMLInputElement).maxLength = opts.input.secret ? 128 : 80;
            if (opts.input.secret) {
                (field as HTMLInputElement).type = 'password';
                field.setAttribute('autocomplete', 'current-password');
            }
        }
        box.appendChild(field);
        const input = opts.input;
        const submit = () => {
            const text = field?.value ?? '';
            closePanel();
            input.onSubmit(text);
        };
        if (!opts.input.multiline) {
            field.addEventListener('keydown', (e) => {
                if ((e as KeyboardEvent).key === 'Enter') {
                    submit();
                }
            });
        }
        box.appendChild(button(opts.input.submit, submit));
    }
    for (const action of opts.actions ?? []) {
        box.appendChild(button(action.label, () => {
            closePanel();
            action.run();
        }));
    }
    box.appendChild(button('CLOSE', () => {
        closePanel();
        opts.onClose?.();
    }));
    // Keep typing out of the game. Key releases still reach it: a key held when the panel
    // opened (e.g. ENTER on the menu item that opened it) would otherwise stay "down" in the
    // game's input manager and keep repeating after the panel closes.
    for (const type of [ 'keydown', 'keypress' ]) {
        box.addEventListener(type, (e) => {
            e.stopPropagation();
            if (type === 'keydown' && (e as KeyboardEvent).key === 'Escape') {
                closePanel();
                opts.onClose?.();
            }
        });
    }
    document.body.appendChild(box);
    current = box;
    setTimeout(() => field?.focus(), 0);
};
