# Expansion cutscenes

`src/app/dw/aelmoor/expansionCutscenes.ts` gives each of the nine expansions two cinematics:

- **Opening** (`open:<id>`): plays when the expansion's first act opens. It shows the synopsis,
  the first act, and the final villain waiting ahead.
- **Finale** (`done:<id>`): plays when every act of the expansion is done.

They're built from the outlines in `campaignData.ts`, so they always match the story. Colours and
silhouettes come from the expansion's main biome.

`cutsceneDue(trigger, ctx)` now checks every cutscene trigger: `start`, `level:N`, `open:<id>`
and `done:<id>`. The **CUTSCENES** gallery (Interface menu) is split into PROLOGUE, CAMPAIGN and
EXPANSIONS. Each shows seen/total, and you can replay any scene you've already seen.
