# Accessibility

All these options are under **ADVENTURER (H) > INTERFACE & STORY**. They're saved on this
device, so they apply to every save in this browser.

## ACCESSIBILITY

| Option | What it does |
| --- | --- |
| COLOURS | Colour-vision correction for protanopia, deuteranopia or tritanopia, or a high-contrast mode. It applies to the whole screen. |
| MENU TEXT SIZE | 100%, 125% or 150% for the HTML panels, the modern HUD and the chat box. |
| REDUCE MOTION | Turns off battle screen shake, the flashing of the foe when hit, and sliding or animated bars in the HTML overlays. |
| SCREEN SIZE | Makes the whole game screen bigger, game text included. |

## CONTROLS & GAMEPAD

- **Keyboard:** add a second key to any core control (up, down, left, right, confirm, cancel,
  start).
- **PAD BUTTONS (REMAP):** choose a button to cycle it through the actions: confirm, cancel,
  talk, command menu, items, spells, equipment, status, world map, adventurer menu, codex and
  minimap. Remapped buttons show in blue.
  - **SWAP CONFIRM / CANCEL** swaps the two face buttons, Nintendo style.
  - **RESET PAD BUTTONS** puts every button back to its default.
  - The D-pad and the triggers can't be remapped. Holding a trigger plus a face button still
    uses skill-bar keys 1-8.
- Gamepad, touch controls, mouse and rumble can each be turned on or off.

## Code

- `src/app/dw/aelmoor/accessibility.ts`: colour correction and screen size
- `src/app/dw/UiSystems.ts`: menu text size, reduce motion and the PAD BUTTONS menu
- `src/app/dw/engine/systems/input/controllerMaps.ts`: `padAction`, `swapConfirmCancel` and `padKeyCodes` with remaps
- `src/app/dw/engine/systems/input/Controllers.ts`: saves the pad remap
