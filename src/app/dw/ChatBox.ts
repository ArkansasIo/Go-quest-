/**
 * The chat box (docs/REMAINING_SYSTEMS.md): a movable, resizable chat frame over the game with sticky
 * channels, slash commands, whisper replies, sent-line history, TAB completion, clickable names,
 * an unread WHISPERS tab and fade-when-idle. It shows the multiplayer log and sends through the
 * multiplayer link. Press / to open it; ESC leaves it.
 */
import { getEmote, ignore, unignore } from './aelmoor/socialTools';
import type { DwGame } from './DwGame';
import { CHANNEL_COLOR, ChatChannel } from './aelmoor/social';
import { CHAT_COMMANDS, ChatLine, ChatLineChannel, completeWord, parseChatInput, parseLogLine, parseSystemLine, resolveWhisperTarget } from './aelmoor/chatRules';

const SYSTEM_COLOR = '#c8c0a8';
const colorOf = (c: ChatLineChannel): string => c === 'system' ? SYSTEM_COLOR : CHANNEL_COLOR[c];

const CHANNEL_LABEL: Record<ChatChannel | 'whisper', string> = { say: 'Say', party: 'Party', trade: '[2. Trade]', lfg: '[3. LFG]', guild: 'Guild', whisper: 'Tell' };
const HISTORY = 40;

export class ChatBox {
    private root?: HTMLDivElement;
    private logEl?: HTMLDivElement;
    private input?: HTMLInputElement;
    private label?: HTMLButtonElement;
    private whisperTab?: HTMLButtonElement;
    private lines: ChatLine[] = [];
    private tab: 'all' | 'whisper' = 'all';
    private channel: ChatChannel = 'say';
    private whisperTo?: string;
    private replyTo?: string;
    private history: string[] = [];
    private historyAt = -1;
    private completion?: { prefix: string; options: string[]; i: number };
    private idleTimer?: ReturnType<typeof setTimeout>;
    private unread = false;

    constructor(private readonly game: DwGame) {
        if (typeof window !== 'undefined') {
            window.addEventListener('keydown', (e) => {
                const t = e.target as HTMLElement | null;
                if (e.key === '/' && !(t && /INPUT|TEXTAREA/.test(t.tagName)) && !document.querySelector('[role=dialog]')) {
                    e.preventDefault();
                    e.stopPropagation();
                    this.open('/');
                }
            }, true);
        }
    }

    get visible(): boolean {
        return !!this.root && this.root.style.display !== 'none';
    }

    toggle() {
        if (this.visible) {
            this.hide();
        } else {
            this.open();
        }
    }

    hide() {
        if (this.root) {
            this.root.style.display = 'none';
        }
        this.input?.blur();
    }

    /** Shows the frame and focuses the box, optionally starting with some text. */
    open(text = '') {
        this.build();
        if (!this.root || !this.input) {
            return;
        }
        this.root.style.display = 'flex';
        this.input.value = text;
        this.input.focus();
        this.wake();
    }

    /** A line as text from older callers: "[W] Bram: hi" and the like are read as chat. */
    push(raw: string) {
        this.pushLine(parseLogLine(raw));
    }

    /** A game notice: never read as a player's line, even with a colon in it. */
    pushSystem(raw: string) {
        this.pushLine(parseSystemLine(raw));
    }

    /** A chat line or notice, already sorted into its channel. */
    pushLine(line: ChatLine) {
        this.lines.push(line);
        if (this.lines.length > 200) {
            this.lines.shift();
        }
        if (line.channel === 'whisper' && line.prefix !== 'To' && line.from && line.from !== this.game.hero.name.toUpperCase()) {
            this.replyTo = line.from;
            if (this.tab !== 'whisper') {
                this.unread = true;
            }
        }
        if (this.root) {
            this.render();
            this.wake();
        }
    }

    // ------------------------------------------------------------------------------ DOM

    private build() {
        if (this.root || typeof document === 'undefined') {
            return;
        }
        const root = document.createElement('div');
        root.setAttribute('aria-label', 'Chat');
        root.style.cssText = 'position:fixed;left:12px;bottom:12px;width:min(360px,calc(100vw - 24px));height:min(220px,calc(100vh - 24px));min-width:min(240px,calc(100vw - 24px));min-height:140px;max-width:calc(100vw - 24px);max-height:calc(100vh - 24px);resize:both;overflow:hidden;' +
            'display:flex;flex-direction:column;background:rgba(10,12,20,0.88);border:2px solid #b08a3c;border-radius:6px;z-index:900;' +
            'font:13px/1.35 monospace;color:#eee;transition:opacity .4s;zoom:var(--aelmoor-ui-zoom,1);';
        const bar = document.createElement('div');
        bar.style.cssText = 'display:flex;align-items:center;gap:4px;padding:3px 6px;background:#1b1f2c;cursor:move;user-select:none;';
        const title = document.createElement('span');
        title.textContent = 'CHAT';
        title.style.cssText = 'font-weight:bold;color:#ffd860;margin-right:6px;';
        const allTab = this.tabButton('ALL', () => {
            this.setTab('all');
        });
        this.whisperTab = this.tabButton('WHISPERS', () => {
            this.setTab('whisper');
        });
        const close = this.tabButton('X', () => {
            this.hide();
        });
        close.style.marginLeft = 'auto';
        close.setAttribute('aria-label', 'Close chat');
        bar.append(title, allTab, this.whisperTab, close);
        this.drag(bar, root);
        bar.addEventListener('dblclick', () => {
            root.style.left = '12px';
            root.style.top = '';
            root.style.bottom = '12px';
            root.style.width = '360px';
            root.style.height = '220px';
        });
        const log = document.createElement('div');
        log.style.cssText = 'flex:1;overflow-y:auto;padding:4px 6px;';
        log.setAttribute('role', 'log');
        log.addEventListener('click', (e) => {
            const name = (e.target as HTMLElement).dataset.name;
            if (name) {
                this.setChannel('whisper', name);
                this.input?.focus();
            }
        });
        const row = document.createElement('div');
        row.style.cssText = 'display:flex;gap:4px;padding:4px;border-top:1px solid #333;';
        const label = document.createElement('button');
        label.title = 'Change channel';
        label.style.cssText = 'background:none;border:1px solid #444;color:#fff;font:inherit;cursor:pointer;white-space:nowrap;';
        label.addEventListener('click', () => {
            const order: ChatChannel[] = [ 'say', 'party', 'trade', 'lfg', 'guild' ];
            this.setChannel(order[(order.indexOf(this.channel) + 1) % order.length]);
            this.input?.focus();
        });
        const input = document.createElement('input');
        input.maxLength = 80;
        input.setAttribute('aria-label', 'Chat message');
        input.style.cssText = 'flex:1;background:#0b0d14;border:1px solid #444;color:#fff;font:inherit;padding:2px 4px;';
        input.addEventListener('keydown', (e) => {
            this.onKey(e);
        });
        input.addEventListener('keyup', (e) => {
            e.stopPropagation();
        });
        row.append(label, input);
        root.append(bar, log, row);
        root.addEventListener('mouseenter', () => {
            this.wake();
        });
        document.body.appendChild(root);
        this.root = root;
        this.logEl = log;
        this.input = input;
        this.label = label;
        this.setChannel('say');
        this.render();
    }

    private tabButton(text: string, onClick: () => void): HTMLButtonElement {
        const b = document.createElement('button');
        b.textContent = text;
        b.style.cssText = 'background:#2a2f40;border:1px solid #555;color:#ddd;font:11px monospace;padding:1px 6px;cursor:pointer;';
        b.addEventListener('click', onClick);
        return b;
    }

    private drag(handle: HTMLElement, frame: HTMLElement) {
        handle.addEventListener('mousedown', (e) => {
            if ((e.target as HTMLElement).tagName === 'BUTTON') {
                return;
            }
            const r = frame.getBoundingClientRect();
            const dx = e.clientX - r.left;
            const dy = e.clientY - r.top;
            const move = (m: MouseEvent) => {
                frame.style.left = `${Math.max(0, m.clientX - dx)}px`;
                frame.style.top = `${Math.max(0, m.clientY - dy)}px`;
                frame.style.bottom = '';
            };
            const up = () => {
                window.removeEventListener('mousemove', move);
                window.removeEventListener('mouseup', up);
            };
            window.addEventListener('mousemove', move);
            window.addEventListener('mouseup', up);
        });
    }

    private wake() {
        if (!this.root) {
            return;
        }
        this.root.style.opacity = '1';
        if (this.idleTimer) {
            clearTimeout(this.idleTimer);
        }
        this.idleTimer = setTimeout(() => {
            if (this.root && document.activeElement !== this.input && !this.root.matches(':hover')) {
                this.root.style.opacity = '0.35';
            }
        }, 8000);
    }

    private setTab(tab: 'all' | 'whisper') {
        this.tab = tab;
        if (tab === 'whisper') {
            this.unread = false;
        }
        this.render();
    }

    private setChannel(ch: ChatChannel | 'whisper', to?: string) {
        if (ch === 'whisper') {
            this.whisperTo = to ?? this.whisperTo;
        } else {
            this.channel = ch;
            this.whisperTo = undefined;
        }
        if (this.label) {
            const c = this.whisperTo ? 'whisper' : this.channel;
            this.label.textContent = this.whisperTo ? `Tell ${this.whisperTo}:` : `${CHANNEL_LABEL[c]}:`;
            this.label.style.color = CHANNEL_COLOR[c];
        }
    }

    private render() {
        if (!this.logEl) {
            return;
        }
        const shown = this.tab === 'whisper' ? this.lines.filter((l) => l.channel === 'whisper') : this.lines;
        this.logEl.replaceChildren(...shown.slice(-120).map((l) => {
            const div = document.createElement('div');
            div.style.color = colorOf(l.channel);
            if (l.prefix) {
                div.append(`${l.prefix} `);
            }
            if (l.from) {
                const name = document.createElement('span');
                name.textContent = `[${l.from}]`;
                name.dataset.name = l.from;
                name.style.cssText = 'cursor:pointer;text-decoration:underline dotted;';
                name.title = `Whisper ${l.from}`;
                div.append(name, ': ');
            }
            div.append(l.text);
            return div;
        }));
        this.logEl.scrollTop = this.logEl.scrollHeight;
        if (this.whisperTab) {
            this.whisperTab.textContent = this.unread ? 'WHISPERS *' : 'WHISPERS';
            this.whisperTab.style.borderColor = this.unread ? CHANNEL_COLOR.whisper : '#555';
        }
    }

    // ------------------------------------------------------------------------------ input

    private names(): string[] {
        const peers = typeof this.game.multiplayer === 'object' ? this.game.multiplayer.peerList().map((p) => p.profile.name.toUpperCase()) : [];
        const speakers = this.lines.map((l) => l.from).filter((n): n is string => !!n);
        return [ ...new Set([ ...peers, ...speakers ]) ].filter((n) => n !== this.game.hero.name.toUpperCase());
    }

    private onKey(e: KeyboardEvent) {
        e.stopPropagation(); // the game must not move while typing
        const input = this.input;
        if (!input) {
            return;
        }
        if (e.key === 'Escape') {
            input.blur();
            return;
        }
        if (e.key === 'Tab') {
            e.preventDefault();
            this.complete(e.shiftKey);
            return;
        }
        this.completion = undefined;
        if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            e.preventDefault();
            if (!this.history.length) {
                return;
            }
            this.historyAt = Math.max(-1, Math.min(this.history.length - 1, this.historyAt + (e.key === 'ArrowUp' ? 1 : -1)));
            input.value = this.historyAt < 0 ? '' : this.history[this.history.length - 1 - this.historyAt];
            return;
        }
        if (e.key === 'Backspace' && !input.value && this.whisperTo) {
            this.setChannel('say');
            return;
        }
        if (e.key === ' ') {
            // live channel switching: "/p " or "/w NAME " changes the label and clears the command
            const tell = /^\/(w|whisper|tell) (\S+)$/i.exec(input.value);
            const sw = parseChatInput(`${input.value} x`, this.channel, this.whisperTo, this.replyTo);
            // a name that is only the start of a longer one ("SIR" of "SIR BRAM") waits for more
            const longer = tell && this.names().some((n) => n.startsWith(`${tell[2].toUpperCase()} `));
            if (tell && !longer) {
                e.preventDefault();
                this.setChannel('whisper', resolveWhisperTarget([ tell[2] ], this.names())?.to ?? tell[2].toUpperCase());
                input.value = '';
            } else if (sw.kind === 'message' && sw.switched && sw.channel !== 'whisper' && !input.value.includes(' ')) {
                e.preventDefault();
                this.setChannel(sw.channel);
                input.value = '';
            }
            return;
        }
        if (e.key === 'Enter') {
            e.preventDefault();
            const text = input.value.trim();
            input.value = '';
            this.historyAt = -1;
            if (text) {
                this.history.push(text);
                this.history = this.history.slice(-HISTORY);
                this.send(text);
            } else {
                input.blur();
            }
        }
    }

    private complete(back: boolean) {
        const input = this.input;
        if (!input) {
            return;
        }
        if (!this.completion) {
            const word = input.value.split(' ').pop() ?? '';
            const options = completeWord(word, word.startsWith('/') && !input.value.includes(' ') ? CHAT_COMMANDS : this.names());
            if (!options.length) {
                return;
            }
            this.completion = { prefix: input.value.substring(0, input.value.length - word.length), options, i: -1 };
        }
        const c = this.completion;
        c.i = (c.i + (back ? -1 : 1) + c.options.length) % c.options.length;
        input.value = `${c.prefix}${c.options[c.i]}`;
    }

    private send(text: string) {
        const mp = this.game.multiplayer;
        let cmd = parseChatInput(text, this.channel, this.whisperTo, this.replyTo);
        // "/w Sir Bram hello": names can have spaces, so match the longest known name
        const tell = /^\/(w|whisper|tell)\s+(.+)$/i.exec(text.trim());
        if (tell && cmd.kind === 'message') {
            const target = resolveWhisperTarget(tell[2].split(/\s+/), this.names());
            if (target) {
                cmd = { ...cmd, to: target.to, text: target.text };
            }
        }
        const me = this.game.hero.name.toUpperCase();
        const local = (t: string) => {
            this.pushSystem(`* ${t}`);
        };
        switch (cmd.kind) {
            case 'help':
                local(`Commands: ${CHAT_COMMANDS.join(' ')}`);
                return;
            case 'clear':
                this.lines = [];
                this.render();
                return;
            case 'who': {
                const peers = typeof mp === 'object' ? mp.peerList() : [];
                local(peers.length ? `Online: ${peers.map((p) => `${p.profile.name} (${p.profile.level})`).join(', ')}` : 'Nobody else is online. Use MULTIPLAYER or enter a realm.');
                return;
            }
            case 'roll': {
                const n = 1 + Math.floor(Math.random() * cmd.max);
                if (typeof mp === 'object' && mp.connected) {
                    const error = mp.say(`rolls ${n} (1-${cmd.max}).`, 'say');
                    if (error) {
                        local(error);
                    }
                } else {
                    local(`${me} rolls ${n} (1-${cmd.max}).`);
                }
                return;
            }
            case 'ignore':
            case 'unignore': {
                const tools = this.game.socialTools;
                if (cmd.kind === 'ignore') {
                    local(ignore(tools.state, cmd.name, me));
                } else {
                    local(unignore(tools.state, cmd.name));
                }
                return;
            }
            case 'emote': {
                const e = getEmote(cmd.id);
                if (e) {
                    this.game.socialTools.emote(e);
                }
                return;
            }
            case 'error':
                local(cmd.message);
                return;
            case 'message':
                if (cmd.switched) {
                    this.setChannel(cmd.channel, cmd.to);
                }
                if (!cmd.text) {
                    return;
                }
                if (typeof mp !== 'object' || !mp.connected) {
                    local('Not connected. Enter a realm or use MULTIPLAYER to chat with others.');
                    return;
                }
                if (cmd.channel === 'whisper') {
                    const target = (cmd.to ?? '').toUpperCase();
                    if (target === me) {
                        local('Thou canst not whisper thyself.');
                        return;
                    }
                    const peer = mp.peerList().find((p) => p.profile.name.toUpperCase() === target);
                    if (!peer) {
                        local(`${cmd.to ?? 'That player'} is not online.`);
                        return;
                    }
                    const error = mp.whisper(peer, cmd.text);
                    if (error) {
                        local(error);
                    }
                    return;
                }
                {
                    const error = mp.say(cmd.text, cmd.channel);
                    if (error) {
                        local(error);
                    }
                }
        }
    }
}
