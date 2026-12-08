# NES / classic MMORPG menu GUI

The menu layer uses a classic 8-bit fantasy visual language with World of Warcraft-style information architecture. It is designed to keep the game world visible beneath the active panel, while nested menus remain readable at the game's native pixel scale.

> **Where it is drawn:** the live nested menus are rendered by `src/app/dw/ui/WowMenuView.ts` with the
> palette and panel helpers in `src/app/dw/ui/wowTheme.ts` (pull request #92). `NesWowMenuTheme.ts`
> below is a stand-alone palette and panel API following the same rules, for screens outside that
> renderer; `ExtMenu.ts` does not use it.

## Shared API

- `NES_WOW_MENU_THEME`: single source of truth for navy panels, gold trim, selection, text and status colors.
- `drawMenuBackdrop(ctx, width, height)`: translucent world dimmer.
- `drawMenuPanel(ctx, rect, kind)`: crisp, square-corner pixel panel with layered gold borders.
- `drawMenuSelection(ctx, rect)`: high-contrast selection plate for keyboard, pointer and gamepad focus.
- `MENU_INPUT_HINTS`: keyboard, PlayStation and Xbox action labels.
- `MAIN_MENU_SECTIONS`: canonical main-menu taxonomy.

## Menu hierarchy

Main Menu -> Character -> Attributes / Equipment / Appearance / Reputation / Titles.

Main Menu -> Inventory -> Equipment / Bags / Materials / Currency / Item Details / Compare.

Main Menu -> Skills & Talents -> Class Specialization / Talent Trees / Spellbook / Action Bars.

Main Menu -> Quest Log -> Campaign / Side Quests / Contracts / Tracked Objectives.

Main Menu -> World Map -> Regions / Zones / Dungeons / Raids / Waypoints.

Main Menu -> Dungeon Finder or Raid Finder -> Activity Type / Difficulty / Role / Party Size / Queue Status.

Main Menu -> Social & Guild -> Party / Friends / Guild / Chat Channels / Group Finder.

Main Menu -> Settings -> Graphics / Audio / Controls / Interface / Accessibility / Language.

## Interaction contract

- Arrow keys or D-pad move focus; confirm activates; cancel returns to the parent menu.
- Cross / A confirms; Circle / B cancels. Button labels are selected from the detected controller family.
- Menus must preserve the previous selection when returning from a submenu.
- Long lists are paged; the selected entry's detail panel explains its function.
- Touch and pointer targets must remain usable on small screens; do not rely on hover.
- Every interactive item must have a visible focus state and a text label or accessible name.

## Visual rules

- Use navy / midnight-blue panel fills, double gold borders and crisp pixel edges.
- Keep world visibility through a translucent overlay rather than replacing the scene with a solid black screen.
- Use gold for selected entries and important headings; blue for informational actions; red and green only for danger and success.
- Preserve the existing canvas font and classic frame geometry so the theme remains compatible with NES-resolution rendering.
