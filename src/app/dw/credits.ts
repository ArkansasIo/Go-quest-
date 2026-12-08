/**
 * The game's credits: every name in the credits roll lives here.
 *
 * To credit someone, put their name in the role's `names` list, e.g.
 *     { role: 'Concept Artists', names: [ 'Ada Vale', 'Rook Ember' ] },
 * A role whose list is empty is credited to the developer (DEVELOPER in version.ts) until it is
 * filled in. Sections and roles show in the order they are written.
 */
import { DEVELOPER, ENGINE_BASIS, ENGINE_NAME, ENGINE_VERSION, GAME_SUBTITLE, GAME_TITLE, versionLabel } from './version';

export interface CreditRole {
    role: string;
    names: string[];
}

export interface CreditSection {
    title: string;
    roles: CreditRole[];
}

/** Who made the game. */
export const DEVELOPED_BY: string[] = [ DEVELOPER ];

export const CREDIT_SECTIONS: CreditSection[] = [
    {
        title: 'Direction & Production',
        roles: [
            { role: 'Creative Director', names: [] },
            { role: 'Game Director', names: [] },
            { role: 'Producer', names: [] },
        ],
    },
    {
        title: 'Design & Writing',
        roles: [
            { role: 'Lead Game Designer', names: [] },
            { role: 'Narrative Designer', names: [] },
            { role: 'Level Designers', names: [] },
        ],
    },
    {
        title: 'Programming',
        roles: [
            { role: 'Lead Programmer', names: [] },
            { role: 'Gameplay Programmers', names: [] },
            { role: 'UI & Tools Programmer', names: [] },
        ],
    },
    {
        title: 'Art & Animation',
        roles: [
            { role: 'Art Director', names: [] },
            { role: 'Concept Artists', names: [] },
            { role: '2D Character Artists', names: [] },
            { role: 'Animators', names: [] },
        ],
    },
    {
        title: 'Audio',
        roles: [
            { role: 'Music & Sound Design', names: [] },
            { role: 'Voice Cast', names: [] },
        ],
    },
    {
        title: 'QA & Localization',
        roles: [
            { role: 'Lead QA Tester', names: [] },
            { role: 'QA Testers', names: [] },
            { role: 'Localization', names: [] },
        ],
    },
];

/** Special thanks, shown after the team. */
export const SPECIAL_THANKS: string[] = [
    'Playtesters & Community Contributors',
];

/** What the game is built with, and the attributions its licences require. */
export const MADE_WITH: string[] = [
    `${ENGINE_NAME} ${ENGINE_VERSION}`,
    ENGINE_BASIS,
    'Original DragonWarriorJS foundation by bobbylight',
    'Rules content: SRD 5.2.1 (CC BY 4.0)',
];

/** A role's names, or the developer while none have been entered. */
export const creditedNames = (role: CreditRole): string[] => role.names.length ? role.names : [ DEVELOPER ];

/** One line of the credits roll. */
export type CreditLine =
    | { kind: 'title'; text: string; sub?: string }
    | { kind: 'heading'; text: string }
    | { kind: 'role'; role: string; names: string[] }
    | { kind: 'name'; text: string }
    | { kind: 'text'; text: string }
    | { kind: 'gap'; size: number };

/** The whole roll, top to bottom. `outro` lines (e.g. the ending's last words) close it. */
export const creditRoll = (outro: string[] = []): CreditLine[] => {
    const lines: CreditLine[] = [
        { kind: 'title', text: GAME_TITLE, sub: GAME_SUBTITLE },
        { kind: 'gap', size: 2 },
        { kind: 'heading', text: 'Developed by' },
        ...DEVELOPED_BY.map((text): CreditLine => ({ kind: 'name', text })),
    ];
    for (const section of CREDIT_SECTIONS) {
        lines.push({ kind: 'gap', size: 2 }, { kind: 'heading', text: section.title });
        for (const role of section.roles) {
            lines.push({ kind: 'role', role: role.role, names: creditedNames(role) });
        }
    }
    lines.push({ kind: 'gap', size: 2 }, { kind: 'heading', text: 'Special Thanks' });
    lines.push(...SPECIAL_THANKS.map((text): CreditLine => ({ kind: 'name', text })));
    lines.push({ kind: 'gap', size: 2 }, { kind: 'heading', text: 'Made with' });
    lines.push(...MADE_WITH.map((text): CreditLine => ({ kind: 'text', text })));
    lines.push({ kind: 'gap', size: 1 }, { kind: 'text', text: versionLabel() });
    if (outro.length) {
        lines.push({ kind: 'gap', size: 2 }, ...outro.map((text): CreditLine => text ? { kind: 'text', text } : { kind: 'gap', size: 1 }));
    }
    lines.push({ kind: 'gap', size: 2 }, { kind: 'title', text: 'Thank you for playing' });
    return lines;
};
