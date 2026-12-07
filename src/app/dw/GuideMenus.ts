/**
 * Menus for the GAME GUIDE (aelmoor/gameGuide.ts): the book of every page by category, and
 * the page for one system with its overview and sub-pages.
 */
import { GUIDE_CATEGORIES, GuidePage, pagesIn } from './aelmoor/gameGuide';
import type { MenuItem, MenuNodeFactory } from './ExtMenu';

const item = (label: string, run: MenuItem['run'], color?: string): MenuItem => ({ label, run, color });

/** One system's page: OVERVIEW, then a sub-page per section, then related pages. */
export const guidePageMenu = (page: GuidePage): MenuNodeFactory => () => ({
    title: page.title,
    noGuide: true,
    items: [
        item('OVERVIEW', () => ({ title: page.title, lines: [ page.summary, '', ...page.sections.map((sec) => `- ${sec.heading}`) ] })),
        ...page.sections.map((sec) => item(sec.heading, () => ({ title: `${page.title}: ${sec.heading}`.substring(0, 34), lines: sec.lines }))),
        ...related(page).map((other) => item(`SEE: ${other.title}`.substring(0, 28), () => guidePageMenu(other), 'blue')),
    ],
});

/** Up to two other pages from the same category. */
const related = (page: GuidePage): GuidePage[] => pagesIn(page.category).filter((p) => p.id !== page.id).slice(0, 2);

/** The whole guide, by category. */
export const guideBook = (): MenuNodeFactory => () => ({
    title: 'GAME GUIDE',
    noGuide: true,
    items: [
        ...GUIDE_CATEGORIES.map((cat) => item(`${cat} (${pagesIn(cat).length})`, () => () => ({
            title: cat,
            noGuide: true,
            items: pagesIn(cat).map((p) => item(p.title, () => guidePageMenu(p))),
        }))),
    ],
});
