# Roaming-world field combat

This module is the simulation and adapter foundation for moving action combat onto roaming maps. It is deliberately independent of Tiled rendering and the classic battle reward pipeline.

## Modules

- `src/app/dw/systems/fieldCombat.ts`: tile-coordinate hero movement, directional light/heavy attacks, three-hit combo scaling, dodge invulnerability, directional guard reduction, enemy chase/wind-up/recovery, ranged enemy projectiles, hero projectiles, persistent AoE zones, pack spawning, and versioned snapshots.
- `src/app/dw/systems/fieldCombatAdapter.ts`: circle-vs-tile collision probe, millisecond frame stepping, one-shot input handling, and renderer-neutral draw commands.
- Matching Vitest specs cover movement, collision, damage arcs, combo multipliers, guard/dodge, projectile and AoE hits, spawning, save validation, frame stepping and draw-list output.

## Integration contract

Create a `FieldCombatWorld` when a roaming map becomes active, using the hero's map-tile coordinates and current HP. Supply a deterministic RNG. Use `createTileCollisionProbe` with a map adapter that reports solid Tiled cells. Convert the current directional controls into `FieldCombatInput`, then call `updateFieldCombat(world, deltaMilliseconds, input, blocked, onEvent)`.

The `buildFieldCombatDrawList` output is a rendering contract in map-tile coordinates. The map renderer must convert tile positions to screen coordinates and draw the hero, living monsters, health bars, projectiles and AoE zones in the appropriate world layer. Event callbacks should route enemy damage and player damage through the game's canonical combat/stat/effect systems before applying progression or rewards.

## Save data

Use `snapshot()` to obtain version-1 JSON-safe map combat state and `restore()` to validate and restore it. Invalid versions and non-finite entity coordinates/health are rejected. Cooldowns are runtime state and restart when a field simulation is reconstructed; character HP and enemy/projectile/zone state are preserved in the snapshot.

## Important integration boundary

These files establish the simulation, collision adapter and draw contract. They do not yet replace the current `RoamingState` update/render loop or wire field enemy damage into the canonical `DwGame` damage, loot, XP, quest and persistence hooks. Those host integrations must be completed and tested before field combat can be described as live gameplay. The existing encounter arena remains active until that migration is complete.
