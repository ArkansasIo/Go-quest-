# Contributing

Thanks for helping improve Lanterns of Aelmoor. Keep changes focused, follow the existing
TypeScript patterns, and keep documentation aligned with the behavior that is actually in
the game.

## Code changes

- Put reusable game behavior in the appropriate module under `src/app/dw/`; keep
  map-specific conversations and events under `src/app/dw/mapLogic/`.
- Keep persisted save changes compatible with existing characters. Review
  `src/app/dw/AdventureLog.ts` before changing the save schema.
- Add focused tests for new or changed behavior in the existing `*.spec.ts` style.
- Do not change lint rules to make a change pass.
- Avoid claiming planned or partially implemented systems are shipped in player-facing docs.

## Map and content changes

Maps are Tiled JSON exports under `public/res/maps/`. Preserve the existing map layer and
object conventions, and check the map's `logicFile` property when changing NPC dialogue or
events. Keep game behavior in map logic rather than embedding new rules in exported map data.

The map authoring project and world-generation information are described in
[Aelmoor: world and content](AELMOOR_WORLD.md). Asset-generation tools live under `tools/`;
regenerate generated files only when their source inputs or generator definitions change.

## Verify changes

Run the smallest relevant checks, typically:

```bash
npm run tsc
npm run lint
npm test
```

For server changes, also run:

```bash
npm run test:server
```

See [Build and tests](BUILD.md) for the full script list. Do not commit generated build output
unless the change specifically requires it.
