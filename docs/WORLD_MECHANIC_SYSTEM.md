# World mechanic save and runtime integration

The puzzle and dungeon-mechanic modules are coordinated by `worldMechanicSystem.ts`. Generated dungeon consoles in `maps.ts` now initialize map-scoped runtime state and record multi-stage disarm/overload progress in the campaign save.

## Responsibilities

- Store puzzle switches, pressure plates, breakables, blocks, gates and waystones by map ID.
- Store each generated dungeon mechanism's deterministic hazard phase and interaction progress.
- Restore data defensively from older or malformed saves.
- Add newly generated mechanisms without overwriting progress for existing IDs.
- Advance hazards using simulation ticks, never render-frame counts.
- Expose a single hazard query for the map/combat layer.

## Save integration

Add the optional `worldMechanics?: WorldMechanicSaveData` field to the campaign `StoryState`. The existing adventure-log serializer already persists the campaign story object, so no separate browser storage key is needed. During story migration, pass this field through `restoreWorldMechanicSave` to validate it.

## Runtime integration contract

1. When a generated map is entered, call `ensureMapMechanicState(story.worldMechanics ?? {}, mapId, plan.mechanics)`.
2. Store the returned save data on `story.worldMechanics`.
3. Advance `advanceMapMechanics` from the fixed simulation/update clock.
4. Before applying tile hazard damage, query `isMapHazardActive`. The warning phase is a telegraph only; it must not damage the hero or party.
5. Send console interactions through `interactWithDungeonMechanic`. Render progress and completed/disabled state from its result.
6. Resolve overworld switches and gates through `interactWithWorldPuzzle`; apply a returned warp only after validating the destination against the game's map registry.
7. In multiplayer, the authoritative world server should own the tick and interaction result. Clients render the replicated state and must not independently award keys or progression.

The module is deliberately independent of the turn-based battle state. Hazard damage is a map simulation event and should start the existing turn-based encounter only when the game design explicitly calls for a guardian battle.
