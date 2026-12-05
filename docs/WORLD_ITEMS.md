# World items of Yggdrasil (1.11.0)

The world tree Yggdrasil holds thirteen worlds on its branches, and each world hides six
**world items**. These are the 78 original items in `src/data/overlord_world_items.ts`, now
playable. They follow the rules of the world-class items of MMO legend:

* **One holder per realm.** Only one hero on a realm may hold a given world item, counted across
  every save in this browser. If another hero has it, the hunt shows who. When a holder's
  save is deleted, the item returns to the world.
* **World-class power.** Each item has a passive and a power. Every world item also wards its
  holder (+saving throws).
* **They come back.** A spent consumable, or every item of a fallen hardcore hero, returns to
  Yggdrasil for someone else to claim.

## The hunt

1. **Begin** the item's hunt from its world. World 1 opens at level 10, then one more every
   4 levels, up to world 13 at level 58.
2. **Find its signs** by winning 5 battles.
3. **Defeat its guardian**, a boss fight that grows stronger along the tree and with the
   item's rarity.
4. **Return** to its keeper (Archivist Maelin, Warden Thorne, Quartermaster Vey or Seer Ilyra)
   to claim it.

If the hero is in a connected multiplayer room, the other players see a message when an item is claimed.

## Powers by category

| Category | Passive (grows with world and rarity) | World power |
| --- | --- | --- |
| Weapon | damage, crit, crit damage | WORLD STRIKE: 5x, 8x or 12x a normal blow |
| Armor | HP, resistance, block | WORLD AEGIS: barrier of 30, 45 or 60% of max HP |
| Accessory | haste, dodge, magic find | WORLD BIND: stuns the foe for 2-3 turns |
| Relic | damage, MP, radiant, necrotic | WORLD ERASURE: erases a lesser foe; a boss loses 10, 20 or 30% of its max HP |
| Consumable | heal, HP | WORLD RENEWAL: full HP and MP, cleansed; the item is spent |
| Crafting | gold, magic find, XP | WORLD TRANSMUTATION: once a day, a rarity-7 piece of gear |

The three values in each power follow the rarity: epic, legendary, mythic.

* **Attunement:** attune up to 3 items for their passives.
* **Battle power:** set one item as thy battle power and press **E** in battle. It works once
  per fight and takes thy turn.

## Where

* Adventurer menu: **YGGDRASIL WORLD ITEMS**
* The **Yggdrasil Archivist** (a robed NPC) in every town and village

Code: `aelmoor/worldItems.ts` holds the rules and the realm registry; `WorldItems.ts` holds the
hunts, menus and battle hooks.
