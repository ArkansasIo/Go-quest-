<div align="center">

<img src="public/res/aelmoor/title_bg.png" alt="The world of Lanterns of Aelmoor" width="720">

# Lanterns of Aelmoor

### Twelve pages. Twelve tyrants. One light left.

An original fantasy adventure about a failing sun, a scattered codex, and the long road across
Aelmoor.

[**Play in your browser**](https://arkansasio.github.io/Go-quest-/) ·
[Game Design](docs/GDD.md) ·
[Documentation](docs/README.md)

</div>

---

## The Ember Codex

For three centuries, the Lantern Pact kept the dark beyond Aelmoor. Then the sun failed over
Duskmoor, and the Ember Codex was torn into twelve pages. Begin in Elderwood, explore the
regions beyond it, and face the tyrants who hold the pages.

Lanterns of Aelmoor is a browser-based role-playing game built on **DragonWarriorJS**, a
TypeScript recreation of the classic Dragon Warrior game. The project keeps the familiar
overhead exploration and menu-driven adventure while expanding the world, story, and
role-playing systems.

## Your journey

- **Explore Aelmoor:** travel through distinct regions, towns, caves, towers, and dungeons.
- **Follow the campaign:** meet the people of the Lantern Pact, recover Codex pages, and
  uncover the source of the darkness.
- **Build your adventurer:** choose a name, race, starting class, and appearance; develop your
  character through equipment, spells, skills, and progression systems.
- **Store your gear:** use personal vaults and an account-and-realm shared stash at Bankers.
  See [inventory and banking](docs/INVENTORY_BANK_VENDORS.md).
- **Face the region tyrants:** prepare for dungeon guardians, claim their Codex pages, and
  continue toward Duskmoor.
- **Play your way:** use keyboard, gamepad, mouse, or touch controls; adjust bindings and
  accessibility options in game.

For the detailed world, campaign, maps, and progression guide, see
[Aelmoor: world and content](docs/AELMOOR_WORLD.md).

## Start playing locally

You need Node.js and npm.

```bash
npm install
npm run dev
```

Open the local address printed by Vite. To build and preview the production version:

```bash
npm run build
npm run serve
```

## Controls

| Action | Keyboard |
|---|---|
| Move / choose | Arrow keys or WASD |
| Confirm / interact | Z, J, or Space |
| Cancel / back | X, K, Escape, or Backspace |
| Menu | Enter |
| World map | M |
| Codex journal | J |
| Character / adventurer menus | C, E, I, Q, H |

Bindings vary by screen and can be changed in the game. The complete reference is in
[Controls](docs/CONTROLS.md).

## Project map

| Path | Contents |
|---|---|
| `src/app/dw/` | Game runtime, screens, entities, and gameplay systems |
| `src/app/dw/aelmoor/` | Campaign data and Aelmoor-specific systems |
| `src/app/dw/mapLogic/` | Conversations and events attached to maps |
| `src/app/dw/engine/` | Engine adapters and the typed map-script API |
| `public/res/` | Maps, graphics, and audio |
| `tools/` | Asset and content generation utilities |
| `server/` | Optional Node server and server tests |
| `docs/` | Design and development documentation |

Maps are exported from Tiled to `public/res/maps/`. Their object and tile layers define the
place; the map's `logicFile` property connects its conversations and events to TypeScript in
`src/app/dw/mapLogic/`.

## Optional realm server

The MySQL-backed realm server provides online accounts, cloud saves, and authenticated
multiplayer-room message relay. It does not authoritatively simulate game state. See
[Server setup](docs/SERVER.md) for local Docker Compose and hosted deployment instructions;
the browser can connect to an external server when built with `VITE_REALM_URL`.

## Work on the game

```bash
npm run tsc          # TypeScript type check
npm run lint         # Lint game source
npm test             # Frontend tests
npm run test:server  # Server tests
```

Read [Contributing](docs/CONTRIBUTING.md) before changing code or content. The
[documentation index](docs/README.md) links the GDD, architecture notes, map guide, build
instructions, and related system references.

---

<div align="center">

Made by **ArkansasIo** · Built with TypeScript, Vite, and the Arklight Engine

</div>
