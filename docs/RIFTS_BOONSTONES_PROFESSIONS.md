# Rifts, Boonstones, Bosses and Professions

Implementation module: `src/app/dw/systems/riftsProfessions.ts`.

## World encounter systems

- Biome-specific rifts for forest, plains, desert, tundra, mountain, swamp, volcanic, coastal, crystal and shadow regions.
- Ten rift tiers, escalating wave counts, duration, elite modifiers and guardian/arc-boss linkage.
- Zone Warden, World Tyrant and four-phase Apex Arc Sovereign definitions generated from the world and zone identifiers.
- Rift run state transitions reject duplicate completion and require the guardian to be defeated before claiming completion.
- Biome boonstones grant time-limited effects with a three-use daily cap and prevent overlapping active blessings.

## Crafting professions

The requested roster is eight primary professions and three gathering professions.

Primary: Blacksmithing, Leatherworking, Tailoring, Engineering, Alchemy, Enchanting, Jewelcrafting, Inscription & Rune Forging.

Gathering: Mining, Herbalism, Skinning.

Recipes validate profession, skill and material costs. Crafting returns a new material balance rather than mutating the caller's inventory.

## Forge progression

- Tempering: ranks 1–12, with escalating tempering-stone and gold costs.
- Masterworking: ranks 1–5, gated by temper rank and masterwork-core/gold costs.
- Forge crafting supports blacksmithing and inscription recipes, with a higher skill requirement in shadow-biome stations.

## Integration boundary

This is a new deterministic domain module and its unit tests, not a claim that every feature is already connected to game menus, character save serialization, live encounter spawning, or the authoritative multiplayer backend. The existing project also has a separate legacy profession catalog in `systems/professions.ts`; the next integration step is to reconcile that older 18-profession model with this explicit 8+3 roster, migrate save data, then wire rift events and profession actions into the game states and server APIs.

## Test coverage

`riftsProfessions.test.ts` covers biome rift generation, boss roles, rift completion gating, boonstone limits, the 8+3 roster, crafting validation and tempering/masterworking requirements. Run with the repository's normal Vitest command.
