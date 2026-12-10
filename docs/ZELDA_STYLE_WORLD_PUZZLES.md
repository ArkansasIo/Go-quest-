# Zelda-style world puzzle system

Lanterns of Aelmoor now has a reusable puzzle-rule module at
`src/app/dw/aelmoor/worldPuzzles.ts`. It is deliberately independent of rendering so
map logic can own the animation, sound, collision and dialogue while the shared rules
own the state transition.

Supported mechanisms:

- **Switches:** activate once or toggle when marked resettable.
- **Pressure plates:** activate on step-on and release on step-off.
- **Breakables:** attack to destroy cracked walls, pots and barriers.
- **Push blocks:** move a block once and activate linked mechanisms.
- **Key gates:** consume a configurable number of keys and open linked doors.
- **Warp stones:** return a validated map/row/column destination.

Puzzle state is an immutable `Record<string, boolean>`. Store it in the active map's
save state and pass story flags and key counts from the game context. The resolver does
not draw sprites or move the hero; callers should apply `result.state`, spend
`result.keys`, and perform `result.warp` only after a successful interaction.

Run the focused tests with `npx vitest run src/app/dw/aelmoor/worldPuzzles.spec.ts`.
