# GB-Quest Native Java Port Roadmap

> **Note (2026-12-04):** This page describes *Lost Kingdom of Shadowbane Chronicles*, a separate plain-JavaScript project. Paths it mentions, such as `backend/`, `client/`, `server/server.cjs`, `tools/build.py` and `npm run build:itch`, do not exist in this repository. This repo is a TypeScript game built with Vite: see the root `README.md` and `package.json` (`npm run dev`, `npm run build`, `npm test`). Treat this page as design reference, not as a description of the code here.

## Goal

Deliver a native Java desktop edition of Lost Kingdom of Shadowbane Chronicles while keeping the browser edition intact. Java is a separate runtime implementation; the existing JavaScript game remains the behavioral reference until each subsystem reaches parity.

## Current implementation

The current Java foundation provides a native Swing/AWT window, a tile-based world, camera tracking, keyboard movement, collision, enemy pursuit, contact damage, directional melee, XP/level progression, gold and potion pickups, and HUD rendering. Character creation now exposes the source-game catalog of 27 classes and 15 species; the Java rules layer includes nine attributes, species bonuses, derived HP/AC, proficiency, saving throws, skills and progression through level 720. The equipment layer includes rarity/affix generation, stat-bearing gear, inventory, equipment slots, vendor buying/selling, rarity-colored enemy equipment drops, ground pickups and exact stat-roll persistence. Version 2 saves preserve identity, progression, wallet and gear.

Build: `mvn -B -f java-launcher/pom.xml clean package`

Run from repository root: `java -jar java-launcher/target/gbquest-java-0.4.0.jar`

## Porting rules

1. Preserve existing browser behavior; do not delete or rewrite the JavaScript implementation as a shortcut.
2. Port rules and data before presentation code. Keep formulas deterministic and cover them with tests.
3. Use shared JSON data catalogs where possible instead of manually duplicating item, class, creature, and world definitions.
4. Keep simulation independent from rendering and input so headless tests can validate combat and progression.
5. Treat online play as a separate milestone: server-authoritative combat, account/session security, persistence migrations, and protocol compatibility must be implemented before claiming multiplayer parity.
6. Load HD64 and Citadel atlases through explicit atlas/index readers and validate every sprite rectangle before rendering.

## Feature parity workstreams

- **Foundation:** fixed-timestep simulation, scene/state stack, settings, input mapping, audio, asset catalog and save migrations.
- **Character rules:** races/species, all classes/subclasses, nine attributes, derived stats, skills, saves, resources, leveling through 720, talents, ascension and boons.
- **Items:** inventory, equipment slots, rarity, affixes, sockets, gems, runes, durability, crafting materials, vendors, market and loot generation.
- **Combat:** d20 checks, initiative, actions/bonus actions/reactions, spells and slots, conditions, buffs/debuffs, boss phases, companions, threat and rewards.
- **World:** zones, collision maps, NPCs, dialogue, quests, factions, dungeons, raids, towers, secrets, weather and world events.
- **Social/MMO:** profiles, parties, guilds, guild wars, rankings, matchmaking, backend API, authoritative server and reconnect handling.
- **Presentation:** HD64/Citadel sprite atlases, animation states, portraits, UI menus, accessibility, audio and display settings.

## Release gates

A subsystem is not considered ported until:
- Java behavior is compared against representative JavaScript reference cases.
- Unit tests cover normal, boundary, and invalid inputs.
- Save/load migration is tested.
- Assets and UI render without missing references.
- CI builds the executable JAR on Java 17.
- A release note clearly identifies any remaining differences.

The current code is an initial playable foundation, not a completed feature-parity port.
