# Documentation

Start with the player-facing overview and the current project guides:

| Document | Purpose |
|---|---|
| [Game Design Document](GDD.md) | The game's premise, design pillars, campaign loop, and player experience |
| [Aelmoor: world and content](AELMOOR_WORLD.md) | Current campaign, regions, locations, maps, progression, and content |
| [Architecture](ARCHITECTURE.md) | Runtime, source layout, map integration, and save data |
| [Engine systems](../src/app/dw/engine/README.md) | Engine adapters, native TypeScript map scripts, and asset boundaries |
| [Controls](CONTROLS.md) | Keyboard, controller, map, and real-time combat controls |
| [Accessibility](ACCESSIBILITY.md) | In-game accessibility and input options |
| [Build and tests](BUILD.md) | Development setup, build commands, and validation |
| [Server setup](SERVER.md) | Optional MySQL account, cloud-save, and multiplayer relay backend |
| [Server jobs](SERVER_JOBS.md) | Scheduled housekeeping (backups, sessions, auction expiry, season close, log checks) |
| [World server](WORLD_SERVER.md) | Live worlds on their own processes, entered with a ticket from the realm |\n| [World authority](WORLD_AUTHORITY.md) | Server-side combat, inventory, gold, trading rules, and persistence adapter contract |
| [itch.io release](ITCH_IO.md) | Build and manually upload the browser game |
| [Contributing](CONTRIBUTING.md) | Guidelines for code, maps, assets, and documentation |

## System references

The repository contains additional notes about gameplay and content, including
[combat](COMBAT_SYSTEMS.md), [equipment and progression](GEAR_PROGRESSION.md),
[spells](SPELL_SCHOOLS.md), [multiplayer](MULTIPLAYER.md), and
[music](MUSIC_AND_AUDIO.md). Some are proposals, design explorations, or notes carried over
from earlier iterations. Treat the current source, tests, and [world guide](AELMOOR_WORLD.md)
as authoritative for what is implemented.

## Online services

- [Online deployment checklist](ONLINE_DEPLOYMENT.md): environment setup, Docker Compose, reverse proxy, TLS, and production smoke tests.
