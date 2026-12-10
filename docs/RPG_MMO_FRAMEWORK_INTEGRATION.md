# RPG/MMORPG framework integration

## Audit result

The supplied `RPG_MMO_Framework_Template_Full_Stats_v1.1.zip` is an engine-agnostic design and data package. It contains architecture documents, UML diagrams, templates, CSV registries and a JSON schema. It does not contain a runnable game engine, server implementation, or executable combat/inventory systems.

## Existing Go-quest systems to preserve

The repository is a TypeScript/Vite game using the Arklight Engine. Existing gameplay already has:

- `src/app/dw/systems/stats.ts`: canonical combat sub-stat keys, caps, modifier composition and stat metadata.
- `src/app/dw/systems/attributes.ts`: six legacy attribute keys (`str`, `agi`, `int`, `wil`, `sta`, `fai`) and their combat contributions.
- `src/app/dw/systems/effects.ts`: buffs, debuffs, damage-over-time, crowd control and diminishing returns.
- `src/app/dw/systems/battleMath.ts`: outgoing and incoming hit resolution, conditional damage, armor penetration and resistances.
- `src/app/dw/aelmoor/`: campaign-specific content and progression.

These systems must not be replaced wholesale. They are already connected to the game.

## Compatibility decisions

The framework defines ten attributes: STR, DEX, CON, INT, WIS, VIT, SPI, LCK and WIL. The current game uses six different attributes. Several are not semantically equivalent:

| Framework attribute | Existing game key | Integration decision |
|---|---|---|
| STR | str | Direct semantic match |
| DEX | agi | Related, but not identical; use an explicit conversion rule |
| CON | sta | Related, but must remain separately represented |
| INT | int | Direct semantic match |
| WIS | wil | Not interchangeable; preserve separately |
| VIT | sta | Not interchangeable with CON |
| SPI | no direct key | Add as a separate attribute |
| LCK | no direct key | Add as a separate attribute; keep loot weighting separate from deterministic combat |
| WIL | wil | Related but not identical; preserve separately |\n| CHA | no direct key | Add as a separate social/leadership attribute |

An additive runtime module now provides the ten-attribute data model and deterministic modifier evaluation without changing legacy hero saves or combat calculations.

## Runtime module

`src/app/dw/systems/rpgMmoFramework.ts` provides:

- Typed definitions for all ten framework attributes.
- Safe normalization of partial or invalid attribute input.
- A deterministic stat modifier pipeline.
- Minimum and hard-cap enforcement, with soft-cap metadata retained for future curve functions.
- Source attribution for each evaluated stat.

This module is deliberately not wired into existing combat or save data yet. That requires a versioned save migration and explicit gameplay conversion rules; silently merging the attribute sets would change existing character balance.

## Next integration phases

1. **Data and validation:** import the supplied master stat registry and validate stat IDs, dependencies, caps and schema consistency.
2. **Character progression:** add versioned nine-attribute character data, migration defaults and class/race growth rules.
3. **Combat bridge:** map extended attributes into existing `StatMods` through explicit, tested conversion rules.
4. **Equipment and effects:** connect equipment affixes and effect modifiers to the shared stat evaluator without double-applying bonuses.
5. **Server authority:** validate online rewards, character mutations and combat outcomes on the server; never trust client-submitted final stats.
6. **UI and balance:** expose source breakdowns and effective stats in the character sheet, then add regression and balance tests.

## Validation note

The repository's documented checks are `npm run tsc`, `npm run lint`, `npm test` and `npm run test:server`. This integration change has not been run through those commands in this environment; do not treat the files as verified by CI until those checks pass.
