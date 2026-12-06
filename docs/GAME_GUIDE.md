# In-game guide pages

Every system has a guide page in the game: an overview plus sub-pages such as HOW IT WORKS,
REWARDS and TIPS.

## Where players find them
- **? GUIDE** at the bottom of a menu opens that menu's page. It stays visible on every page of
  a long list, and menus that show it list 8 entries per page instead of 9 to make room.
- **GAME GUIDE** on the Adventurer menu, and under SETTINGS & SYSTEM, is the whole guide sorted
  into nine categories: Getting started, Character, Gear, Crafting, World, Adventure, Social,
  Economy and Settings.
- Each page ends with up to two **SEE:** links to related pages.

## Code
| File | What it holds |
| --- | --- |
| `src/app/dw/aelmoor/gameGuide.ts` | The pages, the menu titles each explains, and title matching |
| `src/app/dw/GuideMenus.ts` | The guide book and page menus |
| `src/app/dw/ExtMenu.ts` | Adds ? GUIDE to any menu whose title has a page |

## Adding or changing a page
1. Add or edit an entry in `GUIDE_PAGES`. List the menu titles it explains in `menus`.
2. A title is matched without its live values: everything from the first `(`, digit, `+` or
   `<` is dropped, so `MAILBOX (3 NEW)` matches `MAILBOX` and `WORLD TIER 2` matches
   `WORLD TIER`.
3. Each title may be on one page only. `gameGuide.spec.ts` checks this.
4. Keep numbers in step with the rules code. When a rule changes, change its page too.
5. A menu that shouldn't get a ? GUIDE entry can set `noGuide: true`.
