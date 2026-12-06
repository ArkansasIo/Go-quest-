# Engine systems

This directory contains first-party integrations and systems that sit between the game and
the `gtp` engine library. The library provides the core game loop, canvas rendering, states,
input primitives, resource loading, and audio. Game-specific content remains outside this
directory, and shared runtime assets remain in `public/res/`.

## Systems

- [`systems/input/`](systems/input/) maps keyboard, gamepad, mouse, and touch actions to the
  key events the game already understands.
- [`systems/scripting/`](systems/scripting/) defines the typed API used by map scripts.

## Game scripts

Scripts are ordinary TypeScript modules compiled by Vite; there is no custom parser, embedded
interpreter, `eval`, or runtime script download. A map's `logicFile` property identifies its
map logic class. `DwGame` registers map logic instances, and each map class implements
`MapLogic` directly or extends `AbstractMapLogic`.

For example, map dialogue is authored as typed functions:

```ts
import { AbstractMapLogic, type NpcTextGeneratorMap } from '../engine/systems/scripting/AbstractMapLogic';

const talks: NpcTextGeneratorMap = {
    elder: (game) => `Welcome, ${game.hero.name}.`,
};

export class ExampleTown extends AbstractMapLogic {
    constructor() {
        super(talks);
    }
}
```

Use the game object and existing conversation types for scripted behavior. Keep the scripts
for specific maps in `src/app/dw/mapLogic/`; put reusable script contracts and engine-facing
helpers here. Add a class to the map-logic registration in `DwGame` before referencing it
from a map.

## Assets

Game art, audio, and Tiled map data are loaded from `public/res/`. They are intentionally kept
with the game content rather than copied into the engine systems folder.
