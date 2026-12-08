import { AdventureLog, decodeSharedStashBackup, inspectSharedStashForRestore, restoreSharedStash } from './AdventureLog';
import { GUEST, REALMS } from './aelmoor/accounts';
import { openPanel } from './multiplayer/overlay';

type Scope = Pick<AdventureLog, 'account' | 'realm'>;

/** Available before loading a character so a damaged stash can be replaced. */
export const openSharedStashRestore = (getScope: () => Scope): void => {
    openPanel({ title: 'RESTORE SHARED STASH', lines: [ 'Paste a shared stash backup code.' ],
        input: { label: 'Code:', multiline: true, submit: 'NEXT', onSubmit: (text) => {
            try {
                const backup = decodeSharedStashBackup(text);
                const scope = getScope();
                const target = inspectSharedStashForRestore(scope);
                openPanel({ title: 'CONFIRM REPLACEMENT', lines: [
                    `Backup from ${backup.account} / ${backup.realm}: ${backup.stash.vault.length} stacks or items.`,
                    `Target: ${scope.account ?? GUEST} / ${scope.realm ?? REALMS[0].id}.`,
                    'This replaces the entire shared stash, including its tabs.',
                    'Older backups may conflict with items currently held by characters.',
                    ...target.damaged ? [ 'The current stash is damaged; an unfinished transfer may be lost.' ] : [],
                    'Type REPLACE to continue.',
                ], input: { label: 'Confirmation:', submit: 'REPLACE', onSubmit: (confirmation) => {
                    if (confirmation !== 'REPLACE') {
                        openPanel({ title: 'NOT RESTORED', lines: [ 'The stash was not changed.' ] });
                        return;
                    }
                    const current = getScope();
                    if (current.account !== scope.account || current.realm !== scope.realm) {
                        openPanel({ title: 'RESTORE FAILED', lines: [ 'The active account or realm changed.' ] });
                        return;
                    }
                    try {
                        restoreSharedStash(current, backup.stash, target.raw);
                        openPanel({ title: 'STASH RESTORED', lines: [ 'The shared stash was replaced.' ] });
                    } catch (error) {
                        openPanel({ title: 'RESTORE FAILED', lines: [ error instanceof Error ? error.message : 'The stash could not be restored.' ] });
                    }
                } } });
            } catch (error) {
                openPanel({ title: 'RESTORE FAILED', lines: [ error instanceof Error ? error.message : 'The backup could not be read.' ] });
            }
        } } });
};
