import { BaseState } from './BaseState';
import { DwGame } from './DwGame';
import { ChoiceBubble } from './ChoiceBubble';
import { InitialMenuState } from './InitialMenuState';
import { AccountState, accountStore } from './AccountState';
import { RealmWatcher } from './Realms';
import { charactersByRealm, claimSaves, deleteAccountSaves, migrateEndedSeasons, unclaimedSaves } from './AdventureLog';
import { isSeasonalRealm, seasonDaysLeft, seasonRealmTitle } from './aelmoor/seasonRealms';
import { closePanel, openPanel, panelOpen } from './multiplayer/overlay';
import {
    GUEST, MAX_CHARACTERS_PER_REALM, REALMS, REALM_TYPE_LABEL, RealmDef, changePassword, customRealm, deleteAccount, getRealm, getSession, loadAccounts,
    logout, populationLabel, setSession, updateAccount,
} from './aelmoor/accounts';

/** A choice list with tighter rows, so the whole realm list fits above the realm details. */
class CompactChoiceBubble<T> extends ChoiceBubble<T> {
    constructor(...args: ConstructorParameters<typeof ChoiceBubble<T>>) {
        super(...args);
        this.yInc = 14 * this.game.scale;
    }
}

type Entry = { kind: 'realm'; realm: RealmDef } | { kind: 'action'; id: 'private' | 'account' | 'logout' };

const pad = (text: string, width: number): string => text.length >= width ? text.substring(0, width) : text + ' '.repeat(width - text.length);

/**
 * The realm list, like an MMO's: every realm with its type, live population (players seen
 * online in this browser) and how many of thy characters live there. Pick one to see its
 * characters. Also: make a private realm, account settings, log out.
 */
export class RealmSelectState extends BaseState {

    private bubble!: ChoiceBubble<Entry>;
    private settings?: ChoiceBubble<string>;
    private settingsOptions: string[] = [];
    private entries: Entry[] = [];
    private readonly watcher = new RealmWatcher();
    private message = '';

    constructor(game: DwGame) {
        super(game);
        // heroes of an ended season move to the eternal realm before the list is counted
        try {
            const moved = migrateEndedSeasons(this.account);
            if (moved.moved.length) {
                this.message = `${moved.moved.length} SEASON HERO(ES) MOVED TO ${REALMS[0].name}`;
            }
        } catch {
            // saves that cannot be read stay where they are
        }
        this.build(0);
    }

    private get account(): string {
        return getSession(accountStore())?.account ?? GUEST;
    }

    private realms(): RealmDef[] {
        const acc = loadAccounts(accountStore())[this.account];
        const session = getSession(accountStore());
        const custom = [ ...acc?.customRealms ?? [], ...session?.realm?.startsWith('custom-') ? [ session.realm.substring(7) ] : [] ];
        return [ ...REALMS, ...[ ...new Set(custom) ].map(customRealm) ];
    }

    /** A row's label, worked out each time it is drawn (so population stays live). */
    private label(e: Entry): string {
        if (e.kind === 'action') {
            return e.id === 'private' ? 'PRIVATE REALM' : e.id === 'account' ? 'ACCOUNT SETTINGS' : this.account === GUEST ? 'BACK TO ACCOUNT' : 'LOG OUT';
        }
        const online = this.watcher.online(e.realm.id).length;
        const name = isSeasonalRealm(e.realm.id) ? `${e.realm.name.substring(0, 8)} S${seasonRealmTitle(new Date()).split(' ')[0].substring(1)}` : e.realm.name;
        return `${pad(name, 12)}${pad(REALM_TYPE_LABEL[e.realm.type], 9)}${pad(populationLabel(online), 5)}${this.chars[e.realm.id] ?? 0}`;
    }

    private chars: Record<string, number | undefined> = {};

    private build(selected: number) {
        this.chars = charactersByRealm(this.account);
        this.entries = [
            ...this.realms().map((realm) => ({ kind: 'realm' as const, realm })),
            { kind: 'action', id: 'private' },
            { kind: 'action', id: 'account' },
            { kind: 'action', id: 'logout' },
        ];
        const g = this.game;
        const ts = g.getTileSize();
        this.bubble = new CompactChoiceBubble<Entry>(g, ts / 4, 38 * g.scale, g.getWidth() - ts / 2, (this.entries.length + 2) * 14 * g.scale, this.entries,
            (e) => this.label(e), true, 'REALMS');
        this.bubble.setSelectedIndex(Math.max(0, Math.min(this.entries.length - 1, selected)));
    }

    override enter() {
        super.enter();
        this.watcher.start();
        const session = getSession(accountStore());
        const i = this.realms().findIndex((r) => r.id === session?.realm);
        this.build(Math.max(0, i));
    }

    override leaving() {
        this.watcher.stop();
    }

    private chooseRealm(realm: RealmDef) {
        setSession(accountStore(), { account: this.account, realm: realm.id });
        updateAccount(accountStore(), this.account, (a) => {
            a.lastRealm = realm.id;
        });
        this.game.audio.playSound('confirmation');
        this.game.setState(new InitialMenuState(this.game));
    }

    private openSettings() {
        const g = this.game;
        const ts = g.getTileSize();
        const unclaimed = unclaimedSaves().length;
        this.settingsOptions = this.account === GUEST ? [ 'ACCOUNT INFO', 'CREATE AN ACCOUNT' ] :
            [ 'ACCOUNT INFO', 'CHANGE DISPLAY NAME', 'CHANGE PASSWORD', `CLAIM GUEST SAVES (${unclaimed})`, 'DELETE ACCOUNT' ];
        this.settings = new ChoiceBubble<string>(g, 2 * ts, 5 * ts, g.getWidth() - 4 * ts, (this.settingsOptions.length + 2) * 18 * g.scale,
            this.settingsOptions, undefined, true, 'ACCOUNT');
    }

    private runSetting(choice: string) {
        const store = accountStore();
        const acc = loadAccounts(store)[this.account];
        if (choice === 'ACCOUNT INFO') {
            const chars = charactersByRealm(this.account);
            openPanel({ title: acc ? `ACCOUNT: ${acc.display}` : 'GUEST', lines: [
                ...acc ? [ `Created ${acc.created.substring(0, 10)}${acc.lastLogin ? `, last login ${acc.lastLogin.substring(0, 10)}` : ''}.` ] : [ 'Guest characters are not protected by a password.' ],
                ...this.realms().filter((r) => chars[r.id]).map((r) => `${r.name}: ${chars[r.id]} character(s)`),
                'Account-wide progress (titles, pets, forms and the XP bonus for veteran heroes) is shared by every character of this account.',
                'Accounts are stored in this browser only; there is no game server.',
            ] });
        } else if (choice === 'CREATE AN ACCOUNT') {
            this.game.setState(new AccountState(this.game));
        } else if (choice === 'CHANGE DISPLAY NAME') {
            openPanel({ title: 'DISPLAY NAME', lines: [ 'Up to 16 characters.' ], input: { label: 'Name:', submit: 'SAVE', onSubmit: (text) => {
                const name = text.replace(/[^\x20-\x7e]/g, '').trim().substring(0, 16);
                if (name) {
                    updateAccount(store, this.account, (a) => {
                        a.display = name;
                    });
                    this.message = `Display name is now ${name}.`;
                }
            } } });
        } else if (choice === 'CHANGE PASSWORD') {
            openPanel({ title: 'CHANGE PASSWORD', lines: [ 'Current password:' ], input: { label: 'Password:', secret: true, submit: 'NEXT', onSubmit: (old) => {
                openPanel({ title: 'CHANGE PASSWORD', lines: [ 'New password (6+ characters):' ], input: { label: 'Password:', secret: true, submit: 'CHANGE', onSubmit: (pw) => {
                    void changePassword(store, this.account, old, pw).then((r) => {
                        this.message = r.ok ? 'Password changed.' : r.error;
                    });
                } } });
            } } });
        } else if (choice.startsWith('CLAIM GUEST SAVES')) {
            const n = claimSaves(this.account, unclaimedSaves().map((s) => s.id));
            this.message = n ? `${n} guest character(s) now belong to thy account.` : 'No guest characters to claim.';
            this.build(this.bubble.getSelectedIndex());
        } else if (choice === 'DELETE ACCOUNT') {
            openPanel({ title: 'DELETE ACCOUNT', lines: [ 'This deletes the account AND all its characters on every realm. Type thy password to confirm.' ],
                input: { label: 'Password:', secret: true, submit: 'DELETE FOREVER', onSubmit: (pw) => {
                    void deleteAccount(store, this.account, pw).then((r) => {
                        if (r.ok) {
                            deleteAccountSaves(this.account);
                            closePanel();
                            this.game.setState(new AccountState(this.game));
                        } else {
                            this.message = r.error;
                        }
                    });
                } } });
        }
    }

    override update(delta: number) {
        this.handleDefaultKeys();
        if (panelOpen()) {
            return;
        }
        if (this.settings) {
            this.settings.update(delta);
            if (this.settings.handleInput()) {
                const choice = this.settingsOptions[this.settings.getSelectedIndex()] as string | undefined;
                delete this.settings;
                if (choice) {
                    this.runSetting(choice);
                }
            }
            return;
        }
        this.bubble.update(delta);
        if (!this.bubble.handleInput()) {
            return;
        }
        const e = this.entries[this.bubble.getSelectedIndex()] as Entry | undefined;
        if (!e) {
            this.game.setState(new AccountState(this.game));
            return;
        }
        if (e.kind === 'realm') {
            const chars = charactersByRealm(this.account)[e.realm.id] ?? 0;
            this.message = chars >= MAX_CHARACTERS_PER_REALM ? `${e.realm.name} is full for thee (5 characters).` : '';
            this.chooseRealm(e.realm);
        } else if (e.id === 'private') {
            openPanel({ title: 'PRIVATE REALM', lines: [ 'Type a realm name. Friends who join a realm of the same name (in this browser, or by invite code in MULTIPLAYER) meet thee there.' ],
                input: { label: 'Realm name:', submit: 'ENTER', onSubmit: (name) => {
                    const realm = customRealm(name);
                    updateAccount(accountStore(), this.account, (a) => {
                        a.customRealms = [ ...new Set([ ...a.customRealms, realm.name ]) ].slice(-8);
                    });
                    this.chooseRealm(realm);
                } } });
        } else if (e.id === 'account') {
            this.openSettings();
        } else {
            if (this.account !== GUEST) {
                logout(accountStore());
            }
            this.game.setState(new AccountState(this.game));
        }
    }

    override render(ctx: CanvasRenderingContext2D) {
        const game = this.game;
        game.clearScreen();
        const sc = game.scale;
        const acc = loadAccounts(accountStore())[this.account];
        const head = `ACCOUNT: ${acc?.display.toUpperCase() ?? 'GUEST'}`;
        game.drawString(head.substring(0, 30), 10 * sc, 10 * sc);
        game.drawString('REALM       TYPE     POP  #', 14 * sc, 26 * sc);
        this.bubble.paint(ctx);
        const e = this.entries[this.bubble.getSelectedIndex()] as Entry | undefined;
        if (e?.kind === 'realm') {
            const online = this.watcher.online(e.realm.id);
            const now = new Date();
            const blurb = isSeasonalRealm(e.realm.id)
                ? `${seasonRealmTitle(now)}: ${seasonDaysLeft(now)} days left. Then heroes move to ${REALMS[0].name}.`
                : getRealm(e.realm.id).blurb;
            const words = blurb.split(' ');
            const lines: string[] = [];
            let cur = '';
            for (const w of words) {
                if ((cur + ' ' + w).trim().length > 30) {
                    lines.push(cur.trim());
                    cur = w;
                } else {
                    cur += ` ${w}`;
                }
            }
            lines.push(cur.trim());
            lines.push(online.length ? `ONLINE: ${online.map((p) => `${p.name} ${p.level}`).join(', ')}`.substring(0, 30) : 'NOBODY ONLINE HERE');
            [ ...lines.slice(0, 2), lines[lines.length - 1] ].forEach((l, i) => {
                game.drawString(l, 8 * sc, game.getHeight() - 46 * sc + i * (game.stringHeight() + 3 * sc));
            });
        }
        this.settings?.paint(ctx);
        if (this.message) {
            game.drawString(this.message.substring(0, 30), 10 * sc, game.getHeight() - 10 * sc);
        }
    }
}
