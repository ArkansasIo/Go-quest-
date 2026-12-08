import { BaseState } from './BaseState';
import { DwGame } from './DwGame';
import { ChoiceBubble } from './ChoiceBubble';
import { RealmSelectState } from './RealmSelectState';
import { TitleScreenState } from './TitleScreenState';
import { closePanel, openPanel, panelOpen } from './multiplayer/overlay';
import { GUEST, KeyStore, canHashPasswords, createAccount, getSession, loadAccounts, login, memoryStore, setSession } from './aelmoor/accounts';
import { gameSessionLock } from './sessionLock';

/** localStorage, or a throwaway store where storage is blocked. */
export const accountStore = (): KeyStore => {
    try {
        if (typeof localStorage !== 'undefined') {
            return localStorage;
        }
    } catch {
        // blocked
    }
    return memoryStore();
};

/**
 * The account screen after the title: enter as the remembered account, log in, create an
 * account, or play as a guest. Accounts are kept in this browser (see aelmoor/accounts.ts).
 */
export class AccountState extends BaseState {

    private bubble!: ChoiceBubble<string>;
    private options: string[] = [];
    private message = '';
    private busy = false;
    private lockReady = false;
    private checkingLock = false;

    constructor(game: DwGame) {
        super(game);
        this.build();
        if (!canHashPasswords()) {
            // plain-http pages (not localhost) cannot hash passwords; guests can still play
            this.message = 'ACCOUNTS NEED HTTPS. GUEST OK.';
        }
    }

    private build() {
        const session = getSession(accountStore());
        const acc = session && session.account !== GUEST ? loadAccounts(accountStore())[session.account] : undefined;
        this.options = [
            ...acc ? [ `ENTER AS ${acc.display.toUpperCase()}` ] : [],
            'LOG IN', 'CREATE ACCOUNT', 'PLAY AS GUEST',
        ];
        const g = this.game;
        const ts = g.getTileSize();
        this.bubble = new ChoiceBubble<string>(g, 2 * ts, 4 * ts, g.getWidth() - 4 * ts, (this.options.length + 2) * 18 * g.scale, this.options, undefined, true, 'ACCOUNT');
    }

    override enter() {
        super.enter();
        this.build();
        this.checkSessionLock();
    }

    private checkSessionLock() {
        this.checkingLock = true;
        this.message = 'CHECKING OTHER TABS...';
        void gameSessionLock.acquire().then((status) => {
            this.checkingLock = false;
            this.lockReady = status === 'held' || status === 'unsupported';
            this.message = status === 'busy' ? 'CLOSE OTHER TAB; SELECT RETRY' :
                status === 'error' ? 'LOCK FAILED; SELECT TO RETRY' :
                    status === 'unsupported' ? 'SHARED STASH UNAVAILABLE' : '';
            if (status === 'unsupported') {
                openPanel({ title: 'SHARED STASH UNAVAILABLE', lines: [
                    'This browser cannot lock game tabs. Play is available, but the shared stash and its backups are disabled.',
                    'Use a browser with Web Locks support to access the stash.',
                ] });
            }
        });
    }

    private toRealms() {
        this.game.audio.playSound('confirmation');
        this.game.setState(new RealmSelectState(this.game));
    }

    private askLogin(create: boolean) {
        openPanel({
            title: create ? 'CREATE ACCOUNT' : 'LOG IN', lines: [ create ? 'Pick an account name (3-16 letters, digits or _).' : 'Thy account name:' ],
            input: { label: 'Account:', submit: 'NEXT', onSubmit: (user) => {
                openPanel({
                    title: create ? 'CREATE ACCOUNT' : 'LOG IN',
                    lines: [ create ? 'Pick a password (6+ characters). It is kept hashed in this browser only.' : `Password for ${user}:` ],
                    input: { label: 'Password:', secret: true, submit: create ? 'CREATE' : 'LOG IN', onSubmit: (pw) => {
                        this.busy = true;
                        this.message = create ? 'Creating account...' : 'Logging in...';
                        void (async() => {
                            const store = accountStore();
                            const made = create ? await createAccount(store, user, pw) : { ok: true as const };
                            const r = made.ok ? await login(store, user, pw) : made;
                            this.busy = false;
                            if (r.ok) {
                                closePanel();
                                this.toRealms();
                            } else {
                                this.message = r.error;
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
        if (this.busy || panelOpen()) {
            return;
        }
        if (this.checkingLock) return;
        this.bubble.update(delta);
        if (!this.bubble.handleInput()) {
            return;
        }
        if (!this.lockReady) {
            this.checkSessionLock();
            return;
        }
        const choice = this.options[this.bubble.getSelectedIndex()] as string | undefined;
        if (!choice) {
            this.game.setState(new TitleScreenState(this.game));
            return;
        }
        if (choice.startsWith('ENTER AS')) {
            this.toRealms();
        } else if (choice === 'LOG IN') {
            this.askLogin(false);
        } else if (choice === 'CREATE ACCOUNT') {
            this.askLogin(true);
        } else {
            setSession(accountStore(), { account: GUEST, realm: getSession(accountStore())?.account === GUEST ? getSession(accountStore())?.realm : undefined });
            this.toRealms();
        }
    }

    override render(ctx: CanvasRenderingContext2D) {
        const game = this.game;
        game.clearScreen();
        const sc = game.scale;
        const title = 'LANTERNS OF AELMOOR';
        game.drawString(title, (game.getWidth() - game.stringWidth(title)) / 2, 10 * sc);
        const sub = 'SIGN IN TO THY ACCOUNT';
        game.drawString(sub, (game.getWidth() - game.stringWidth(sub)) / 2, 30 * sc);
        this.bubble.paint(ctx);
        const lines = [ 'Accounts keep thy heroes', 'and unlocks in this', 'browser. Guests need none.' ];
        lines.forEach((l, i) => {
            game.drawString(l, 16 * sc, game.getHeight() - 60 * sc + i * (game.stringHeight() + 3 * sc));
        });
        if (this.message) {
            game.drawString(this.message.substring(0, 30), 10 * sc, game.getHeight() - 14 * sc);
        }
    }
}
