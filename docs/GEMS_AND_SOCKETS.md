# Gem Sockets and Gem Rules

> **In this repository** (TypeScript): `src/app/dw/systems/sockets.ts`, `WorkshopMenus.ts`. The `src/*.js` paths below come from an earlier plain-JavaScript design and do not exist here.

## Scope

The gem rules layer is implemented in `src/gems.js`. The player-facing socket forge is implemented in `src/gem_ui.js` and is loaded after `src/gems.js` in both the development page and generated browser build. Players can open it from an eligible weapon/armour entry in Inventory > Gear. The screen supports socket insertion, extraction, owned-gem counts, socket capacity and a fusion menu.

## Gem families

| Gem | Modifier | Tier 1 value |
|---|---|---:|
| Ruby | Weapon damage (`dmg`) | +1 |
| Sapphire | All resistance (`resist`) | +1 |
| Emerald | Attack rating (`hit`) | +1 |
| Amethyst | Maximum health (`hp`) | +5 |
| Topaz | Haste (`haste`) | +1 |
| Diamond | Saving throws (`saves`) | +1 |
| Onyx | Critical chance (`crit`) | +1 |
| Opal | Magic find (`mf`) | +1 |
| Garnet | Life leech (`leech`) | +1 |

Each family has nine tiers (`ruby_t1` through `ruby_t9`, etc.). The modifier scales linearly with tier. There are 81 defined gem variants across nine families.

## Socket eligibility and capacity

- Only weapons and armour can receive gem sockets in this first rules version.
- Wondrous items, artifacts and relics are not socket-eligible.
- Socket capacity is based on item level: IL 1–180 = 1 socket; 181–360 = 2; 361–540 = 3; 541–720 = 4.
- The hard cap is four sockets per item.
- Socket operations validate gem IDs, item eligibility, index range and whether the target socket is already occupied.

## Inventory operations

`addGemToInventory` adds valid gem IDs to `character.gems`. `socketGemFromInventory` consumes one gem only after insertion succeeds. `unsocketGemToInventory` removes the gem from the item and returns it to the character's gem inventory. Failed operations do not consume gems or mutate the item.

## Stat integration

`gemAffixes(item)` converts socket contents to the existing gear modifier keys. `src/rules.js` adds those values into the same derived-stat pipeline used by ordinary affixes, so equipped socketed gear contributes to character derivation.

## Current limitations

- Gem loot tables and automatic monster/boss rewards are not yet connected.
- No gathering recipes, vendor stock or full loot-table integration have been added yet.
- No socket unlock/upgrade currency or extraction fee exists yet.
- The rules currently allow the defined gem families in any eligible weapon or armour socket; slot-specific gem restrictions are not yet defined.
- Online server-side validation and synchronization must be added before socket operations are trusted in multiplayer.

## Tests

Gem fusion is available from the socket forge: three identical gems of tiers 1–8 produce one gem of the next tier. `tests/gems.test.js` covers catalog bounds, socket capacity, immutable insertion/extraction, inventory consumption/refund and modifier aggregation. Run with `npm test`.
## More sources (jeweler, pity, raid chests, gathering)

- **Jeweler:** GEAR > JEWELER (GEMS & RUNES). Each in-game day it sells four gems and two runes
  near the tier your level finds, each once a day. You can only buy in towns and the Gatehall.
  Runes cost more than gems.
- **Rune pity:** if a boss drops no rune 4 kills in a row, the next kill always drops one (from
  that boss's rune families). Any rune resets the count.
- **Weekly raid chest:** your first kill of each raid boss in an ISO week also opens a chest
  with 2 gems and a rune, one tier above the boss's normal drops.
- **Gathering:** a lucky gather now finds a gem one tier higher for every 50 profession skill,
  up to tier 6. Before, it was always tier 1. Mining also has a 2% chance of turning up a rune.

Code: `src/app/dw/systems/socketSources.ts`.
