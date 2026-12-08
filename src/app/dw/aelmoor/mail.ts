/**
 * The mailbox (docs/WORLD_SYSTEMS.md): letters with gold, Valor or materials attached, from
 * the guild, faction quartermasters and event organisers. Each letter is claimed once.
 */

export interface MailAttachment {
    gold?: number;
    valor?: number;
    /** Material id and count. */
    material?: { id: string; count: number };
}

export interface Letter {
    id: string;
    from: string;
    subject: string;
    body: string;
    day: number;
    attach?: MailAttachment;
    read: boolean;
    claimed: boolean;
}

export const MAX_MAIL = 30;

export interface Mailbox {
    letters: Letter[];
    nextId: number;
}

export const createMailbox = (): Mailbox => ({ letters: [], nextId: 1 });

/** Delivers a letter; the oldest claimed (or oldest) letter makes room when full. */
export const deliver = (box: Mailbox, from: string, subject: string, body: string, day: number, attach?: MailAttachment): Letter => {
    if (box.letters.length >= MAX_MAIL) {
        // letters are newest first: drop the oldest collected (or plain) letter, else the oldest
        let idx = box.letters.length - 1;
        for (let i = box.letters.length - 1; i >= 0; i--) {
            if (box.letters[i].claimed || !box.letters[i].attach) {
                idx = i;
                break;
            }
        }
        box.letters.splice(idx, 1);
    }
    const letter: Letter = { id: `m${box.nextId++}`, from, subject: subject.substring(0, 28), body, day, attach, read: false, claimed: false };
    box.letters.unshift(letter);
    return letter;
};

export const unreadCount = (box: Mailbox): number => box.letters.filter((l) => !l.read).length;

/** Marks a letter claimed and returns its attachment, or undefined if there is none or it was claimed. */
export const claim = (letter: Letter): MailAttachment | undefined => {
    letter.read = true;
    if (!letter.attach || letter.claimed) {
        return undefined;
    }
    letter.claimed = true;
    return letter.attach;
};

export const describeAttachment = (a: MailAttachment | undefined): string => {
    if (!a) {
        return 'No attachment.';
    }
    const parts: string[] = [];
    if (a.gold) {
        parts.push(`${a.gold} gold`);
    }
    if (a.valor) {
        parts.push(`${a.valor} Valor`);
    }
    if (a.material) {
        parts.push(`${a.material.count} x ${a.material.id}`);
    }
    return parts.join(', ') || 'No attachment.';
};
