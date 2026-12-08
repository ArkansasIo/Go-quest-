# Aelmoor title-menu refresh

## Runtime changes

`TitleScreenState` now presents the title artwork as the full-screen composition and provides four interactive targets:

- **New Game** and **Continue** open the existing `AccountState`, preserving remembered-account, login, guest, and realm-selection behavior.
- **Options** opens a controls/help panel.
- **Credits** opens the game credits panel.
- Arrow keys / WASD move the focus, the engine's existing confirm input activates the focused choice, Escape closes an information panel, and pointer/touch activates a menu target.

The focus glow and pointer hitboxes are aligned to the four menu plaques baked into the replacement title image.

## Art pack

The companion archive `lanterns-of-aelmoor-art-refresh.zip` contains:

- `public/res/aelmoor/title_bg.png` — the user-selected title menu image, replacing the existing title background.
- `public/res/aelmoor/cutscenes/01-lanternbearer-ruined-gate.png` — prologue gate scene.
- `public/res/aelmoor/cutscenes/02-ember-codex-throne.png` — Ember Codex revelation scene.
- `public/res/aelmoor/ui/elderwood-approach-hud-concept.png` — visual target for the exploration HUD.

Extract the archive at the repository root. The cutscene and HUD images are staged as assets; the current campaign cutscene painter and live HUD are intentionally not replaced by static concept art in this change.

## Validation

The source was reviewed against the repository's existing `AccountState`, `TitleScreenState`, and asset-loading flow. A local TypeScript build and browser interaction test have not been run in this environment; run `npm run tsc`, `npm test`, and `npm run build` after applying the asset archive.
