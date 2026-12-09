import { BaseState } from './BaseState';
import { DwGame } from './DwGame';
import { ChoiceBubble } from './ChoiceBubble';
import { InitialMenuState } from './InitialMenuState';
import { AccountState, accountStore } from './AccountState';
import { realmClient } from './net/realm';
import { TitleScreenState } from './TitleScreenState';
import { RealmWatcher } from './Realms';
import { charactersByRealm, claimSaves, deleteAccountSaves, migrateEndedSeasons, unclaimedSaves } from './AdventureLog';
import { isSeasonalRealm, seasonDaysLeft, seasonRealmTitle, seasonTag } from './aelmoor/seasonRealms';
import { closePanel, openPanel, panelOpen } from './multiplayer/overlay';
import {
    GUEST, MAX_CHARACTERS_PER_REALM, REALMS, REALM_TYPE_LABEL, RealmDef, changePassword, customRealm, deleteAccount, getRealm, getSession, loadAccounts,
    logout, populationLabel, setSession, updateAccount,
} from './aelmoor/accounts';
import { AEL_TEXT, clearText, drawAelBackdrop, drawAelCaption, drawAelHeading, drawAelPanel } from './ui/aelmoorTheme';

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
        const name = isSeasonalRealm(e.realm.id) ? `${e.realm.name.substring(0, 8)} ${seasonTag(new Date())}` : e.realm.name;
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
        // the list scrolls when there are more realms than fit above the details window
        const w = 31 * ts / 2;
        const h = Math.min((this.entries.length + 2) * 14 * g.scale, 400);
        this.bubble = new CompactChoiceBubble<Entry>(g, g.getWidth() - w - ts / 2, 190, w, h, this.entries,
            (e) => this.label(e), true);
        this.bubble.skin = 'aelmoor';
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
        const acc = loadAccounts(accountStore())[this.account];
        this.settingsOptions = this.account === GUEST ? [ 'ACCOUNT INFO', 'CREATE AN ACCOUNT' ] : acc?.online ?
            [ 'ACCOUNT INFO', 'CHANGE PASSWORD', `CLAIM GUEST SAVES (${unclaimed})` ] :
                [ 'ACCOUNT INFO', 'CHANGE DISPLAY NAME', 'CHANGE PASSWORD', `CLAIM GUEST SAVES (${unclaimed})`, 'DELETE ACCOUNT' ];
        const b = this.bubble;
        this.settings = new ChoiceBubble<string>(g, b.x + ts / 2, b.y + ts, b.w - ts, (this.settingsOptions.length + 2) * 18 * g.scale,
            this.settingsOptions, undefined, true, 'ACCOUNT');
        this.settings.skin = 'aelmoor';
        this.bubble.setActive(false);
    }

    private runSetting(choice: string) {
        const store = accountStore();
        const acc = loadAccounts(store)[this.account];
        if (choice === 'ACCOUNT INFO') {
            const chars = charactersByRealm(this.account);
            openPanel({ theme: 'aelmoor', title: acc ? `ACCOUNT: ${acc.display}` : 'GUEST', lines: [
                ...acc ? [ `Created ${acc.created.substring(0, 10)}${acc.lastLogin ? `, last login ${acc.lastLogin.substring(0, 10)}` : ''}.` ] : [ 'Guest characters are not protected by a password.' ],
                ...this.realms().filter((r) => chars[r.id]).map((r) => `${r.name}: ${chars[r.id]} character(s)`),
                'Account-wide progress (titles, pets, forms and the XP bonus for veteran heroes) is shared by every character of this account.',
                acc?.online ? 'This is a server-authenticated account. Your realm session is stored separately from your local password data.' : 'This local account is stored in this browser only; use an online account to sync across devices.',
            ] });
        } else if (choice === 'CREATE AN ACCOUNT') {
            this.game.setState(new AccountState(this.game));
        } else if (choice === 'CHANGE DISPLAY NAME') {
            openPanel({ theme: 'aelmoor', title: 'DISPLAY NAME', lines: [ 'Up to 16 characters.' ], input: { label: 'Name:', submit: 'SAVE', onSubmit: (text) => {
                const name = text.replace(/[^\x20-\x7e]/g, '').trim().substring(0, 16);
                if (name) {
                    updateAccount(store, this.account, (a) => {
                        a.display = name;
                    });
                    this.message = `Display name is now ${name}.`;
                }
            } } });
        } else if (choice === 'CHANGE PASSWORD') {
            if (acc?.online) {
                openPanel({ theme: 'aelmoor', title: 'ONLINE PASSWORD', lines: [ 'Confirm the current realm password.' ], input: { label: 'Current password:', secret: true, submit: 'NEXT', onSubmit: (old) => {
                    openPanel({ theme: 'aelmoor', title: 'ONLINE PASSWORD', lines: [ 'New password (8-72 characters). All other sessions will be signed out.' ], input: { label: 'New password:', secret: true, submit: 'CHANGE', onSubmit: (pw) => {
                        void realmClient.changePassword(old, pw).then((r) => {
                            this.message = r.ok ? 'Password changed. Other sessions revoked.' : r.error;
                            if (!r.ok) openPanel({ theme: 'aelmoor', title: 'PASSWORD NOT CHANGED', lines: [ r.error ] });
                        });
                    } } });
                } } });
            } else {
                openPanel({ theme: 'aelmoor', title: 'CHANGE PASSWORD', lines: [ 'Current password:' ], input: { label: 'Password:', secret: true, submit: 'NEXT', onSubmit: (old) => {
                    openPanel({ theme: 'aelmoor', title: 'CHANGE PASSWORD', lines: [ 'New password (6+ characters):' ], input: { label: 'Password:', secret: true, submit: 'CHANGE', onSubmit: (pw) => {
                        void changePassword(store, this.account, old, pw).then((r) => {
                            this.message = r.ok ? 'Password changed.' : r.error;
                        });
                    } } });
                } } });
            }
        } else if (choice.startsWith('CLAIM GUEST SAVES')) {
            const n = claimSaves(this.account, unclaimedSaves().map((s) => s.id));
            this.message = n ? `${n} guest character(s) now belong to thy account.` : 'No guest characters to claim.';
            this.build(this.bubble.getSelectedIndex());
        } else if (choice === 'DELETE ACCOUNT') {
            openPanel({ theme: 'aelmoor', title: 'DELETE ACCOUNT', lines: [ 'This deletes the account AND all its characters on every realm. Type thy password to confirm.' ],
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
                this.bubble.setActive(true);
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
            this.game.setState(new TitleScreenState(this.game, true));
            return;
        }
        if (e.kind === 'realm') {
            const chars = charactersByRealm(this.account)[e.realm.id] ?? 0;
            this.message = chars >= MAX_CHARACTERS_PER_REALM ? `${e.realm.name} is full for thee (5 characters).` : '';
            this.chooseRealm(e.realm);
        } else if (e.id === 'private') {
            openPanel({ theme: 'aelmoor', title: 'PRIVATE REALM', lines: [ 'Type a realm name. Friends who join a realm of the same name (in this browser, or by invite code in MULTIPLAYER) meet thee there.' ],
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
                void realmClient.logout();
                logout(accountStore());
            }
            this.game.setState(new AccountState(this.game));
        }
    }

    override render(ctx: CanvasRenderingContext2D) {
        const game = this.game;
        drawAelBackdrop(ctx, game);
        const sc = game.scale;
        const b = this.bubble;
        const acc = loadAccounts(accountStore())[this.account];
        drawAelHeading(ctx, 'Choose a Realm', b.x + b.w / 2, 58, 40, `Account: ${acc?.display ?? 'Guest'}`);
        clearText(game, () => {
            game.drawString('REALM       TYPE     POP  #', b.x + b.getXMargin(), b.y - 30, AEL_TEXT.gold);
        });
        b.paint(ctx);
        const e = this.entries[b.getSelectedIndex()] as Entry | undefined;
        const lh = game.stringHeight() + 3 * sc;
        const details = { x: b.x, y: b.y + b.h + 6 * sc, w: b.w, h: 3 * lh + 12 * sc };
        drawAelPanel(ctx, details, sc, { studs: false });
        const lines: string[] = [];
        if (e?.kind === 'realm') {
            const online = this.watcher.online(e.realm.id);
            const now = new Date();
            const blurb = isSeasonalRealm(e.realm.id)
                ? `${seasonRealmTitle(now)}: ${seasonDaysLeft(now)} days left. Then heroes move to ${REALMS[0].name}.`
                : getRealm(e.realm.id).blurb;
            const words = blurb.split(' ');
            const wrapped: string[] = [];
            let cur = '';
            for (const w of words) {
                if ((cur + ' ' + w).trim().length > 28) {
                    wrapped.push(cur.trim());
                    cur = w;
                } else {
                    cur += ` ${w}`;
                }
            }
            wrapped.push(cur.trim());
            lines.push(...wrapped.slice(0, 2));
            lines.push(online.length ? `ONLINE: ${online.map((p) => `${p.name} ${p.level}`).join(', ')}`.substring(0, 28) : 'NOBODY ONLINE HERE');
        } else if (e?.kind === 'action') {
            lines.push(e.id === 'private' ? 'Meet friends on a realm' : e.id === 'account' ? 'Name, password, guest' : 'Return to the account',
                e.id === 'private' ? 'of thine own naming.' : e.id === 'account' ? 'saves and more.' : 'screen.');
        }
        clearText(game, () => {
            lines.forEach((l, i) => {
                game.drawString(l, details.x + 9 * sc, details.y + 6 * sc + i * lh, i === lines.length - 1 && e?.kind === 'realm' ? AEL_TEXT.dim : undefined);
            });
            if (this.message) {
                game.drawString(this.message.substring(0, 30), details.x + 2 * sc, details.y + details.h + 5 * sc, AEL_TEXT.gold);
            }
        });
        this.settings?.paint(ctx);
        drawAelCaption(ctx, 'Z / Enter: enter realm     X: back', game.getWidth() / 2, game.getHeight() - 14, 15);
    }
}
