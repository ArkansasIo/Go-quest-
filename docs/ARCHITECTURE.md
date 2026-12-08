# Architecture

Lanterns of Aelmoor is a TypeScript browser game built with Vite. It uses the `gtp` library for
game-loop, canvas, input, resource, and state primitives. The game assembles its runtime around
`DwGame`, which coordinates world state, the current screen, loaded maps, and gameplay systems.

## Runtime flow

```text
index.html
  └── src/app/dw.ts
        ├── create DwGame
        ├── install controllers and embed/error helpers
        └── start LoadingState
              └── TitleScreenState → menus / roaming / battles / other states
```

`src/app/dw.ts` creates the game with a 60 FPS target and starts the loading state. Loading
prepares maps, equipment, graphics, and audio before handing control to the title screen.
`BaseState` provides shared behavior for screens. Game screens extend the state abstraction
from `gtp`; transitions such as map changes and battle entrances are represented by their own
states.

## Source areas

| Location | Responsibility |
|---|---|
| `src/app/dw.ts` | Browser entry point and runtime startup |
| `src/app/dw/DwGame.ts` | Main game object and coordination of game systems |
| `src/app/dw/engine/` | Engine-facing systems and their usage notes |
| `src/app/dw/*State.ts` | Title, loading, roaming, battle, menu, and transition screens |
| `src/app/dw/` | Hero, party, enemies, equipment, dialogue, maps, and gameplay systems |
| `src/app/dw/aelmoor/` | Campaign data and Aelmoor-specific systems |
| `src/app/dw/systems/` | Shared data and rule-oriented systems |
| `src/app/dw/mapLogic/` | Map-specific NPC dialogue and event logic |
| `src/app/dw/engine/systems/input/` | Keyboard, gamepad, mouse, and touch adapters |
| `src/app/dw/engine/systems/scripting/` | Typed API and base class for TypeScript map scripts |
| `public/res/` | Runtime maps and other static assets |
| `server/` | Optional server implementation and Node tests |

The codebase favors focused TypeScript modules for individual systems while `DwGame` provides
the game context those systems use. Keep map-specific dialogue in map logic, reusable
mechanics in shared systems, and static content in data or assets where practical.

## Maps and content

Maps are Tiled JSON files in `public/res/maps/`. The `logicFile` map property associates map
objects with code under `src/app/dw/mapLogic/`. The map's layers describe visual tiles,
collisions, warps, NPCs, and enemy areas. Some Aelmoor maps and encounters are built by
runtime generation code in `src/app/dw/aelmoor/`.

Map scripts are ordinary TypeScript modules, not a separate embedded language. Their
contracts live in `src/app/dw/engine/systems/scripting/`; map-specific implementations remain
in `src/app/dw/mapLogic/` and are registered by `DwGame`. See
[`engine/README.md`](../src/app/dw/engine/README.md) for a small example.

When changing a map, preserve its established layer names and object properties. Update or
add the corresponding logic module when dialogue or scripted behavior changes. See
[Aelmoor: world and content](AELMOOR_WORLD.md) for the map workflow and examples.

## State and saves

The active screen is a `gtp` state. The game changes states as the player moves among loading,
title, roaming, battle, menu, and transition flows. `DwGame` owns the current hero and map
context and exposes higher-level systems used by those states.

Character progress is represented by an `AdventureLog` and stored using browser
`localStorage`. `src/app/dw/AdventureLog.ts` contains the save schema, migration, recovery,
slot, and storage behavior. Changes to persisted fields should account for existing saves and
the module's migration and validation helpers.

## Assets and build

Vite serves `index.html` and bundles the TypeScript entry point. Runtime resources are loaded
from `public/res/`; art and content-generation utilities are under `tools/`. Build metadata is
injected by `vite.config.js` and exposed by `src/app/dw/version.ts`.

See [Build and tests](BUILD.md) for the supported development, build, and validation commands.

## Tests

Frontend tests live alongside the TypeScript modules as `*.spec.ts` files and run with
Vitest. Server tests live under `server/` and run with Node's test runner. Tests use the
repository's established test setup (`src/test-setup.ts`); add focused tests for new behavior
and run the type check and relevant test command.
