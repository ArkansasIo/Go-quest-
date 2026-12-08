# Loot tables

Dungeons, raids, world bosses and arch-bosses drop loot from shared tables in
[`src/app/dw/data/lootTables.json`](../src/app/dw/data/lootTables.json). The game rolls them in
[`systems/lootTables.ts`](../src/app/dw/systems/lootTables.ts), and the realm server rolls the
same file in [`server/loot.cjs`](../server/loot.cjs). Change a number in the JSON and both pick
it up.

## Sources

Every victory is matched to one source (`lootSourceFor`). Ordinary overworld fights have no
source and keep dropping only their own gold and experience.

| Source | Which fights | Guaranteed | Extra rolls | Rarity bonus | Set bias |
|---|---|---|---|---|---|
| `dungeonMob` | Random fights inside a dungeon, and the fights of a menu dungeon run | none | 1 (70% nothing) | 0 | 0 |
| `raidMob` | Random fights inside a raid, and the fights of a menu raid run | none | 1 (55% nothing) | 0.5 | 0.1 |
| `elite` | Wing champions, zone patrols, story dungeon wardens, and other guardians that promise gear | gold | 1 | 0.8 | 0.2 |
| `dungeonBoss` | Story tyrants, Gatehall dungeon and trial guardians, zone dungeon bosses | gear, gold | 2 | 1.2 | 0.4 |
| `raidBoss` | Zone raid wing bosses | gear, gold | 2, +1 per 5 players | 2.0 | 0.7 |
| `raidFinal` | Last raid boss (Gatehall and zone raids, menu raid bosses) | 2 gear, gold, rune | 3, +1 per 5 players | 2.6 | 0.85 |
| `worldBoss` | The 102 zone bosses | gear, gold | 1 | 1.5 | 0.3 |
| `archBoss` | The 14 biome arch-bosses | 2 gear, gold, gem | 2 | 2.5 | 0.6 |

A roll picks one kind by weight: `gear`, `gold`, `item` (a consumable), `gem`, `rune` or
`nothing`. Gold drops merge into one purse.

* **Gear** uses the game's tier rules (`rollLoot`): pieces of the content tier or one below,
  set pieces by the set bias, and the place's preferred armour set when it has one. Raid finals
  and arch-bosses roll one tier higher. Legendaries never drop from tables; tyrants still give
  their own legendary weapon. Rarity comes from `rollRarity` with the source's bonus, plus magic
  find and the foe's paragon level.
* **Gold** is a fraction of a level's base purse (`10 + 3 x level²`, level capped at 30).
* **Gems and runes** are of the tier for the content level. Catalogue bosses (rare encounters
  and menu instance bosses) skip them, because their own boss rewards already drop both.
* A fight that set its own gear count (`loot.count`) always gets at least that many pieces.

## Server

The realm server loads the tables at start-up (from `GBQ_LOOT_TABLES` and `GBQ_EQUIPMENT` if
set, otherwise from the repository).

* `GET /api/loot/tables`: every source's label, guaranteed drops, rolls and odds. No sign-in.
* `POST /api/loot/roll`: rolls one source with the server's own random numbers. Needs a
  session. Body: `{ "source": "raidFinal", "level": 20, "partySize": 10, "set": "emberlord" }`.
  Returns `{ source, level, drops }`, in the same shape as the game's drops. Limited to
  `GBQ_LOOT_ROLLS_PER_MINUTE` rolls per account (default 60), and every roll goes in the audit log.

The game still rolls its own loot while playing; the server endpoint is the piece a
server-authoritative realm needs (see `docs/REMAINING_CONTENT_INTEGRATION_BACKLOG.md`).

## Keeping the copies in step

The JSON carries copies of the game's rarity weights, gear table names and gem and rune families
so the server needs no TypeScript. `lootTables.spec.ts` fails if they drift from the game.
