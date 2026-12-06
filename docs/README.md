# Lost Kingdom of Shadowbane Chronicles documentation

> **Note (2026-12-04):** This page describes *Lost Kingdom of Shadowbane Chronicles*, a separate plain-JavaScript project. Paths it mentions, such as `backend/`, `client/`, `server/server.cjs`, `tools/build.py` and `npm run build:itch`, do not exist in this repository. This repo is a TypeScript game built with Vite: see the root `README.md` and `package.json` (`npm run dev`, `npm run build`, `npm test`). Treat this page as design reference, not as a description of the code here.

| Document | What's inside |
|---|---|
| [ARTIFACTS_AND_RELICS.md](ARTIFACTS_AND_RELICS.md) | Full catalog of 42 dedicated artifacts and 42 dedicated relics, slot rules and progression |
| [GEMS_AND_SOCKETS.md](GEMS_AND_SOCKETS.md) | Gem families, socket capacity, inventory operations, stat integration and current limitations |
| [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md) | Confirmed implementation, outstanding feature work, C++/assembly port plan and completion criteria |
| [GDD.md](GDD.md) | Game design document: vision, pillars, loops, systems, content scale, economy, multiplayer, presentation, roadmap |
| [ARCHITECTURE.md](ARCHITECTURE.md) | Module map, runtime model, data flow, rendering, builds, extension points |
| [UML.md](UML.md) | Component, class, state, sequence, activity and deployment diagrams (Mermaid) |
| [CONTROLS.md](CONTROLS.md) | Buttons, keys, world map and atlas controls |
| [AUDIO.md](AUDIO.md) | Chip and 64-bit sound engines, all SFX, all 24 tracks and their arrangements |
| [GRAPHICS.md](GRAPHICS.md) | Palettes, sprite pipeline, 64-bit video mode, HD asset atlases, map rendering |
| [MULTIPLAYER.md](MULTIPLAYER.md) | Presence, chat, host-server protocol, leaderboard, play modes |
| [BUILD.md](BUILD.md) | Build, run, full-screen build, tests, release checklist |
| [SERVER.md](SERVER.md) | Realm server, accounts (register/login/logout), cloud saves, offline/online modes, API |
| [ARCHITECTURE.md](ARCHITECTURE.md) | Code map and separation of client, MMORPG backend, store, and admin control plane |
| [adr/0001-backend-modes.md](adr/0001-backend-modes.md) | Which server to run (realm server or MMO service) and which client code talks to each |
| [COMBAT_EFFECTS.md](COMBAT_EFFECTS.md) | Every attribute, substat, buff, debuff and condition, with what it does in combat |
| [EXPANSIONS.md](EXPANSIONS.md) | All 20 expansions: levels, regions, dungeons, raids and campaigns |
| [INSTANCES.md](INSTANCES.md) | All 104 dungeons, 35 raids, 16 trials and 18 towers |
| [RETRO8_HEROES.md](RETRO8_HEROES.md) | RETRO 8-BIT hero walkers for all 27 jobs, and 8-bit town buildings |
| [BUILDINGS.md](BUILDINGS.md) | Inns, shops, shrines and houses in every town and village |
| [ONLINE_REALMS_SOCIAL_STORE.md](ONLINE_REALMS_SOCIAL_STORE.md) | Nine-realm directory, friends, invite codes, and in-game store frame |
| [DEBUGGING.md](DEBUGGING.md) | Debug panel, automated sweep, debug hooks, bugs fixed |
| **Generated reference** (`node tools/gen_docs.cjs`) | |
| [STORY.md](STORY.md) | Prologue, 12 acts, 50 chapters, side quest templates, expansions, factions |
| [CHARACTERS.md](CHARACTERS.md) | Attributes, species, classes and features, backgrounds, spells, difficulty, level curve |
| [CONTENT_CATALOG.md](CONTENT_CATALOG.md) | 400 creatures, 350 bosses, dungeons, raids, trials, tower, gear, achievements |
| [WORLD_ATLAS.md](WORLD_ATLAS.md) | 28 regions, 90 zones with their roads, biomes and herbs |
| **Design notes** | |
| [MMORPG_DESIGN.md](MMORPG_DESIGN.md) · [MMORPG_FEATURE_MATRIX.md](MMORPG_FEATURE_MATRIX.md) · [DND5E_WOW_SYSTEMS.md](DND5E_WOW_SYSTEMS.md) · [RULES_IMPLEMENTATION.md](RULES_IMPLEMENTATION.md) | MMO and rules design |
| [CAMPAIGN_QUESTS_MULTIPLAYER.md](CAMPAIGN_QUESTS_MULTIPLAYER.md) · [LEVEL_1_TO_720.md](LEVEL_1_TO_720.md) · [BOSSES_MONSTERS_AND_WORLD_MAP.md](BOSSES_MONSTERS_AND_WORLD_MAP.md) · [WORLD_SCALE_AND_MAPS.md](WORLD_SCALE_AND_MAPS.md) | Campaign, progression and world notes |
| [PIXEL_ART_PIPELINE.md](PIXEL_ART_PIPELINE.md) · [SRD_ATTRIBUTION.md](SRD_ATTRIBUTION.md) | Art pipeline, licence attribution |
