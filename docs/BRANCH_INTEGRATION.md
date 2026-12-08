# Branch Integration Audit

This integration branch is based on the current `main` branch and ports non-conflicting Aelmoor art assets from `feat/cutscene-matched-game-art`.

## Ported in this branch

- Aelmoor master art atlas metadata and SVG artwork
- Character-rank, codex, hero, Dusk King, monster/boss, effects/UI, title, and world-tile atlases
- Biome backdrop SVGs for badlands, blight, cave, coast, crystal, desert, dungeon, dusk, forest, grassland, hills, jungle, mountain, swamp, tower, tundra, and volcanic regions
- Master art library documentation
- Campaign cutscene regression tests

## Existing work already present on main

The audit found current-main implementations for the following previously developed systems, so their stale branch snapshots were not copied over newer runtime code:

- Quest compass and expansion cutscenes
- Grid inventory and item icon generation
- Instance maps, instance layouts, loot tables, and capstone dungeons
- Group finder, difficulty tiers, and multiplayer group systems
- Guild bank, vendor rules, NPC tactics, world events, and world hunts
- Seasonal runtime and season server
- World sharding regions/worlds, stat overhaul, PvP rules, and accessibility
- Game guide, MMO submenus, and FF-style battle view

Branches with zero commits ahead of `main` contain no unique commits to merge. Several other branches diverge from older bases and modify files that have since changed on `main`; those files are intentionally not wholesale-overwritten.

## Remaining review

- The open Souldcrest Stormfire pull request is based on an old mainline and GitHub reports merge conflicts. Its title-specific code and audio were not copied blindly into Lanterns of Aelmoor.
- Runtime wiring and visual asset references require a separate compatibility review before these new atlas files are used by gameplay.
- This pull request must pass the repository's CI workflows before merging to `main`.
