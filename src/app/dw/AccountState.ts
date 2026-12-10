import { BaseState } from './BaseState';
import { DwGame } from './DwGame';
import { ChoiceBubble } from './ChoiceBubble';
import { TitleScreenState } from './TitleScreenState';
import { closePanel, openPanel, panelOpen } from './multiplayer/overlay';
import { GUEST, KeyStore, createAccount, getSession, linkOnlineAccount, loadAccounts, login, logout, memoryStore, setSession } from './aelmoor/accounts';
import { realmClient } from './net/realm';
import { gameSessionLock } from './sessionLock';
import { AEL_TEXT, clearText, drawAelBackdrop, drawAelCaption, drawAelHeading, drawAelPanel } from './ui/aelmoorTheme';

/** localStorage, or one persistent in-memory store where storage is blocked. */
const fallbackAccountStore = memoryStore();
export const accountStore = (): KeyStore => {
    try {
        if (typeof localStorage !== 'undefined') {
            return localStorage;
        }
    } catch {
        // blocked
    }
    return fallbackAccountStore;
};

/**
 * Account gateway. Online credentials are sent only to the realm API; local-only accounts
 * remain available for offline play, and guests never need a server connection.
 */
export class AccountState extends BaseState {

    private bubble!: ChoiceBubble<string>;
    private options: string[] = [];
    private message = 'CONNECTING TO AELMOOR...';
    private busy = false;
    private lockReady = false;
    private checkingLock = false;
    private checkingServer = false;
    private serverOnline = false;

    constructor(game: DwGame) {
        super(game);
        this.build();
    }

    private build() {
        const store = accountStore();
        const session = getSession(store);
        const acc = session && session.account !== GUEST ? loadAccounts(store)[session.account] : undefined;
        const onlineAccount = realmClient.account;
        const remembered = acc?.display ?? onlineAccount?.name ?? '';
        this.options = [
            ...remembered ? [ `CONTINUE ${remembered.toUpperCase().substring(0, 10)}` ] : [],
            'ONLINE SIGN IN',
            'REGISTER ONLINE',
            'LOCAL SIGN IN',
            'LOCAL REGISTER',
            'PLAY AS GUEST',
        ];
        const g = this.game;
        const ts = g.getTileSize();
        const w = 16 * ts;
        this.bubble = new ChoiceBubble<string>(g, g.getWidth() - w - ts, 4 * ts, w, (this.options.length + 2) * 18 * g.scale, this.options, undefined, true, 'ACCOUNT');
        this.bubble.skin = 'aelmoor';
    }

    override enter() {
        super.enter();
        this.build();
        this.checkSessionLock();
        void this.checkOnlineAccount();
    }

    private async checkOnlineAccount() {
        if (this.checkingServer) return;
        this.checkingServer = true;
        const online = await realmClient.checkHealth();
        this.serverOnline = online;
        if (online && realmClient.signedIn) {
            const refreshed = await realmClient.refresh();
            if (refreshed.ok) {
                linkOnlineAccount(accountStore(), refreshed.value.name, refreshed.value.created);
                this.message = `ONLINE: ${refreshed.value.name.toUpperCase()}`;
            } else {
                if (refreshed.status === 401) logout(accountStore());
                this.message = refreshed.error;
            }
        } else if (!online && realmClient.account) {
            const cached = realmClient.account;
            linkOnlineAccount(accountStore(), cached.name, cached.created);
            this.message = 'SERVER OFFLINE. LOCAL PLAY AVAILABLE.';
        } else {
            this.message = online ? 'REALM ONLINE. SIGN IN OR REGISTER.' : 'REALM OFFLINE. LOCAL PLAY AVAILABLE.';
        }
        this.checkingServer = false;
        this.build();
    }

    /** Re-checks the realm when it was offline, so a server started after this screen opened is found. */
    async openOnline(create: boolean) {
        if (!this.serverOnline) {
            this.busy = true;
            this.message = 'CHECKING REALM...';
            await this.checkOnlineAccount();
            this.busy = false;
        }
        if (this.serverOnline) {
            this.askOnline(create);
        } else {
            this.message = create ? 'REALM OFFLINE. REGISTERING NEEDS THE SERVER.' : 'REALM OFFLINE. TRY LOCAL SIGN IN.';
        }
    }

    private checkSessionLock() {
        this.checkingLock = true;
        this.message = 'CHECKING OTHER TABS...';
        void gameSessionLock.acquire().then((status) => {
            this.checkingLock = false;
            this.lockReady = status === 'held' || status === 'unsupported';
            if (status === 'busy') this.message = 'CLOSE OTHER TAB; SELECT RETRY';
            else if (status === 'error') this.message = 'LOCK FAILED; SELECT TO RETRY';
            else if (status === 'unsupported') {
                this.message = 'SHARED STASH UNAVAILABLE';
                openPanel({ theme: 'aelmoor', title: 'SHARED STASH UNAVAILABLE', lines: [
                    'This browser cannot lock game tabs. Play is available, but the shared stash and its backups are disabled.',
                    'Use a browser with Web Locks support to access the stash.',
                ] });
            }
        });
    }

    private toTitleMenu() {
        this.game.audio.playSound('confirmation');
        this.game.setState(new TitleScreenState(this.game, true));
    }

    private askOnline(create: boolean) {
        openPanel({
            theme: 'aelmoor',
            title: create ? 'REGISTER ONLINE' : 'ONLINE SIGN IN',
            lines: [
                'Realm account: 3-16 letters, digits or underscore.',
                create ? 'Choose a password of 8-72 characters.' : 'Your password is verified by the realm server.',
                'Credentials are sent to the configured HTTPS realm API, never stored in the browser.',
            ],
            input: { label: 'Account name:', submit: 'NEXT', onSubmit: (user) => {
                openPanel({
                    theme: 'aelmoor',
                    title: create ? 'CREATE REALM ACCOUNT' : 'AUTHENTICATE',
                    lines: [ create ? 'Password (8-72 characters):' : `Password for ${user}:` ],
                    input: { label: 'Password:', secret: true, submit: create ? 'REGISTER' : 'SIGN IN', onSubmit: (password) => {
                        this.busy = true;
                        this.message = create ? 'REGISTERING WITH REALM...' : 'AUTHENTICATING...';
                        void (async() => {
                            const result = create ? await realmClient.register(user, password) : await realmClient.login(user, password);
                            this.busy = false;
                            if (result.ok) {
                                linkOnlineAccount(accountStore(), result.value.name, result.value.created);
                                this.message = 'ONLINE ACCOUNT READY.';
                                closePanel();
                                this.toTitleMenu();
                            } else {
                                this.message = result.error.toUpperCase().substring(0, 38);
                                this.game.audio.playSound('bump');
                                openPanel({ theme: 'aelmoor', title: 'ACCOUNT NOT READY', lines: [ result.error, 'Check the account details and realm connection, then try again.' ],
                                    actions: [ { label: 'TRY AGAIN', run: () => {
                                        this.askOnline(create);
                                    } } ] });
                            }
                        })();
                    } },
                });
            } },
        });
    }

    private askLocal(create: boolean) {
        openPanel({
            theme: 'aelmoor',
            title: create ? 'LOCAL ACCOUNT' : 'LOCAL SIGN IN',
            lines: [ create ? 'Stored on this device only. Choose a name (3-16 characters).' : 'Sign in to an account stored on this device.' ],
            input: { label: 'Account:', submit: 'NEXT', onSubmit: (user) => {
                openPanel({
                    theme: 'aelmoor',
                    title: create ? 'CREATE LOCAL ACCOUNT' : 'LOCAL SIGN IN',
                    lines: [ 'Password (6-128 characters):' ],
                    input: { label: 'Password:', secret: true, submit: create ? 'CREATE' : 'SIGN IN', onSubmit: (password) => {
                        this.busy = true;
                        void (async() => {
                            const store = accountStore();
                            const made = create ? await createAccount(store, user, password) : { ok: true as const };
                            const result = made.ok ? await login(store, user, password) : made;
                            this.busy = false;
                            if (result.ok) {
                                closePanel();
                                this.toTitleMenu();
                            } else {
                                this.message = result.error;
                                this.game.audio.playSound('bump');
                            }
                        })();
                    } },
                });
            } },
        });
    }

    override update(delta: number) {
        this.handleDefaultKeys();
        if (this.busy || panelOpen() || this.checkingServer || this.checkingLock) return;
        this.bubble.update(delta);
        if (!this.bubble.handleInput()) return;
        if (!this.lockReady) {
            this.checkSessionLock();
            return;
        }
        const choice = this.options[this.bubble.getSelectedIndex()] as string | undefined;
        if (!choice) {
            this.game.setState(new TitleScreenState(this.game));
        } else if (choice.startsWith('CONTINUE')) {
            this.toTitleMenu();
        } else if (choice === 'ONLINE SIGN IN') {
            void this.openOnline(false);
        } else if (choice === 'REGISTER ONLINE') {
            void this.openOnline(true);
        } else if (choice === 'LOCAL SIGN IN') {
            this.askLocal(false);
        } else if (choice === 'LOCAL REGISTER') {
            this.askLocal(true);
        } else {
            void realmClient.logout();
            setSession(accountStore(), { account: GUEST, realm: getSession(accountStore())?.account === GUEST ? getSession(accountStore())?.realm : undefined });
            this.toTitleMenu();
        }
    }

    override render(ctx: CanvasRenderingContext2D) {
        const game = this.game;
        drawAelBackdrop(ctx, game);
        const sc = game.scale;
        const b = this.bubble;
        drawAelHeading(ctx, 'Adventurer Account', b.x + b.w / 2, 82, 39, 'Enter the realm or continue thy journey');
        b.paint(ctx);
        const lines = [
            this.serverOnline ? 'REALM SERVICE: ONLINE' : 'REALM SERVICE: OFFLINE',
            'Online accounts sync across devices.',
            'Local accounts stay on this device.',
            'Guests can play without an account.',
        ];
        const lh = game.stringHeight() + 4 * sc;
        const info = { x: b.x, y: b.y + b.h + 8 * sc, w: b.w, h: lines.length * lh + 14 * sc };
        drawAelPanel(ctx, info, sc, { studs: false });
        clearText(game, () => {
            lines.forEach((line, i) => {
                game.drawString(line, info.x + 9 * sc, info.y + 8 * sc + i * lh, i === 0 ? this.serverOnline ? AEL_TEXT.gold : AEL_TEXT.dim : AEL_TEXT.dim);
            });
            if (this.message) {
                game.drawString(this.message.toUpperCase().substring(0, 36), info.x + 2 * sc, info.y + info.h + 8 * sc, AEL_TEXT.gold);
            }
        });
        drawAelCaption(ctx, 'Z / Enter: select     X: back to the title', game.getWidth() / 2, game.getHeight() - 18, 15);
    }
}
