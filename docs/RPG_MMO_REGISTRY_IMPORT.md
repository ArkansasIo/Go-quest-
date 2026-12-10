# RPG/MMORPG registry import — phase 2

Source: `RPG_MMO_Framework_Template v1.1.0`.

The exact source rows from the supplied CSV files are represented in
`src/app/dw/systems/rpgMmoRegistry.ts`:

- 38 master stats from `data/stats/master-stat-registry.csv`
- 13 derived-stat labels from `data/derived_stats.csv`
- 11 equipment slots from `data/equipment_slots.csv`
- The ten primary attributes are represented by the additive attribute model.

The source registry's units and bounds are retained. In particular, the source defines
critical chance with a soft and hard cap of 1, and damage reduction with a hard cap of 0.70.
These are stored as decimal fractions in the registry. They are not automatically converted
to the legacy game's percentage-point conventions.

The registry includes a validator for duplicate identifiers and cap ordering, plus unit tests
for the expected row counts and source caps.

## Integration boundary

This phase imports and validates source data only. It does not yet apply the new stat IDs to
live damage, healing, equipment, loot, movement or persistence. Those integrations require
explicit unit conversion and source-to-runtime mapping to avoid applying bonuses twice or
changing existing balance.
