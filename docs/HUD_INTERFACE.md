# HUD and interface

This page covers the minimap, the skill bar, effect icons and the modern HUD. You'll find all
of their settings under **ADVENTURER (H) > INTERFACE & STORY**.

## Minimap (overworld)

- **N** turns the minimap on or off.
- **Zoom:** the **+** and **-** buttons under the map switch between 24, 40 and 72 tiles across.
  **MINIMAP ZOOM** in the menu cycles through the same levels.
- **Waypoint:** click a spot on the minimap to mark it. A cyan dot shows the spot on the
  minimap, and the tracker shows `WAYPOINT` with an arrow and the distance. Click near the
  waypoint again to clear it. It also clears itself when you reach it.

## Battle

- **Skill bar:** while the SKILL BAR has anything on it, keys 1-8 appear along the bottom of
  the battle screen. Each key shows its name and mana cost (after cooldown reduction), and is
  greyed out when it's already used this battle or you lack the mana.
- **Effects:** both your effects and the foe's now show how many turns they have left.

## Modern HUD

Turn on the modern HUD with **MODERN HUD**. It now has these parts:

- **Effects:** coloured badges (green for buffs, red for debuffs, purple for conditions).
  - In battle they show turns left.
  - While walking they show your ward, torchlight and spirit ward with steps left.
  - Hover over a badge for its name, what it does, and how long is left.
- **Skill bar:** keys 1-8, showing what each key holds, its mana cost, and whether you can use
  it now. Hover over a key for details.
- **Party:** health bars for each party member.
- **Quest:** the quest you're tracking.

**HUD LAYOUT** turns each part on or off, and turns the tooltips on or off. Badges and keys
always have an accessible label for screen readers.

## Code

- `src/app/dw/UiSystems.ts`: minimap zoom, waypoint and clicks (`minimapHit`, `applyMinimapHit`), and HUD layout settings
- `src/app/dw/BattleState.ts`: `barSlotStates()`, `heroEffectList()` and the on-screen skill bar
- `src/app/dw/ModernHud.ts`: effect badges, skill bar and party bars (`hudEffects`, `hudAbilities`)
