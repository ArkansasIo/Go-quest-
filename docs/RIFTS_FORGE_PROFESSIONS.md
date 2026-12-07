# Rifts, the forge, boonstones, professions and world bosses

The rules are in `src/app/dw/aelmoor/`:
* `crafting.ts`: professions and recipes
* `forge.ts`: tempering, masterworking and salvage
* `boonstones.ts`
* `rifts.ts`
* `worldBosses.ts`

`src/app/dw/Workshop.ts` connects them to the game, and `src/app/dw/WorkshopMenus.ts` holds
the menus. Everything is saved on the story as `workshop`. Professions keep using the
existing skill, perk and material data, so skill earned earlier carries over.

Where to find things:
* **ADVENTURER (H) > CRAFTING:** PROFESSIONS, FORGE, RUNE FORGE, BOONSTONES, MATERIALS and SUPPLIES.
* **ADVENTURER > WORLD & TRAVEL > INSTANCES & BOSSES:** RIFTS and WORLD BOSSES.
* **The Gatehall:** the **Riftkeeper** (south-west) opens rifts. The **Forgemaster** (south-east)
  offers every forge service and teaches professions.

## Professions: 8 primary, 3 gathering

A hero may know **two primary professions** at a time. Learn them from a trainer in any town,
in a village or at the Gatehall. Unlearning one loses its skill. The three gathering
professions are open to everyone. Skill runs from 1 to 720 and rises through crafting and
lessons. Each profession keeps its perk tree.

| Primary profession | Makes |
|---|---|
| Weaponsmithing | Weapons in tiers I-X, and Starsteel Ingots |
| Armorsmithing | Plate and chain helms, body armour, gauntlets, greaves and shields; Starsteel Ingots |
| Leatherworking | Leather armour, armour kits |
| Tailoring | Cloth armour, cloaks and belts, bandages, ward shawls |
| Alchemy | Elixirs, rune oil, feasts |
| Enchanting | Enchants the worn weapon, armour or jewellery. Disenchants spare gear into relic dust |
| Jewelcrafting | Cut gems, rings and amulets |
| Runecarving | Runes, boonstones (from rift shards), lucky charms |

| Gathering profession | Yields |
|---|---|
| Mining | Ore, sometimes relic shards |
| Herbalism | Herbs, sometimes flax (cloth) |
| Skinning | Hides, sometimes monster parts |

**Recipe tiers:** each recipe comes in tiers I-X, one per material tier. Tier I starts at
skill 1 and tier X at skill 670. Crafted gear is gear tier 1-12, picked at random from the
matching pieces.

**Where materials come from:**
* Gathering works in the wilds and needs a few steps' walk between attempts.
* Ordinary battles also drop cloth, wood and relic dust.
* Salvaging gear gives materials back.
* Rift shards come from rifts.
* Arch embers come from arch-bosses and rift guardians.

## The forge

* **Temper:** adds an affix to a worn piece.
  * Slots: weapons have 2 temper slots; every other piece has 1.
  * Tries: each piece allows 5 tempers in total. A new temper and a reroll each use one.
  * Cost: 3 ore of the chosen tier (I-X) plus gold. The ore tier sets how strong the affix can roll.
  * Weapon tempers: Brutality, Precision, Ruin, Bloodthirst, Alacrity, and five elements.
  * Armour tempers: Bulwark, Vigor, Evasion, Bastion, Spikes, Warding.
  * Jewellery tempers: Fortune, Prosperity, Insight, Mending, Keenness, Vitality.
* **Masterwork:** raises a piece from rank 0 to 12.
  * Each rank adds 5% of the piece's base power or defense, and makes its tempers and enchant
    5% stronger.
  * Ranks 4, 8 and 12 add a further 25%. Affixes are 2.35x as strong at rank 12.
  * Every rank costs rift shards and gold. Ranks 5-12 also need Starsteel Ingots, and ranks
    9-12 also need an Arch Ember.
* **Salvage:** breaks spare armory gear into materials of its tier. Set and legendary pieces
  also give rift shards. Enchanters can **disenchant** instead, for relic dust.

## Rune Forge and boonstones

The Rune Forge offers rune carving (runecarvers only), the existing gem and rune sockets and
fusing, and **boonstones**.

* **The stones:** there are 12 boons, each at ranks I-V:
  * Hearth (HP), Ember (damage), Hawk (crit), Ruin (crit damage), Bulwark (resist), Leech, Gale (haste)
  * Shade (dodge), Aegis (block), Thorn, Fortune (magic find), Sage (XP)
* **Slots:** a hero has 3 boonstone slots, opening at levels 30, 150 and 400.
* **Fusing:** three identical stones fuse into one of the next rank.
* **Sources:** rift guardians, zone bosses and arch-bosses drop boonstones. Runecarvers inscribe them.

## Rifts

The Riftkeeper opens a **rift** at the hero's level.
* **Floors and theme:** a rift has three floors. Random rifts use the 14 original biomes;
  **FRONTIER RIFTS** lets players select Lanternwood, Siltsong Fen or Mirrorglass for a normal
  or greater rift. Their floors use level-scaled encounters.
* **Progress:** every monster beaten adds 8-14% progress.
* **Guardian:** at 100% the rift guardian attacks. Frontier guardians are echoes and do not
  count as defeats of the overworld arch-bosses.
* **Rewards:** beating the guardian pays rift shards, gear and a **keystone**. It may also drop
  a boonstone or an arch ember. The hero then returns to the Gatehall.

A **greater rift** costs a keystone and runs at a chosen tier from 1 to 150.
* **Level:** tier 1 is content level 15, and each tier adds 5, so tier 142 is level 720.
  Tiers past that make monsters stronger again.
* **Time:** greater rifts are timed at 700 steps. The time left when the guardian falls raises
  the highest tier the hero can open:
  * more than half left: +3
  * more than a quarter left: +2
  * otherwise: +1
* **Failure:** if time runs out, the rift collapses with no reward. Every guardian also drops a
  new keystone.

## World bosses

* **Zone bosses:** each of the 102 overworld zones has a zone boss, made from a biome monster's
  art and named for its zone.
  * It stands in the zone until beaten and returns each in-game day.
  * After the first kill it fights at the hero's level (when that is higher), with paragon
    scaling, so every zone stays worth a visit.
  * Drops: ore, hides, rift shards, sometimes a boonstone, and gear.
* **Arch-bosses:** the 14 original biomes and three new frontier biomes have 17 arch-bosses.
  * It wakes in the biome's original highest zone once every original zone boss of that biome
    has fallen. Frontier bosses do not reset existing unlock progress.
  * The badlands, coast and crystal biomes have no original overworld zones. Their arch-bosses
    are the guardians of rifts of their biome.
  * Defeating the frontier zone boss wakes the Oathroot Keeper in Lanternwood, the Drowned
    Cantor in Siltsong Fen or the Shardbound Regent in Mirrorglass.
  * Drops: arch embers, a boonstone and two pieces of gear.

Bosses borrow only a monster's art. Their stats come from their level (`bossBaseStats`),
plus a boss multiplier and the paragon factor. Players can check progress in
ADVENTURE > WORLD BOSSES.

## Item level and combat power

`src/app/dw/aelmoor/power.ts`.

**Item level** (1-800) rates one piece of gear. It is the sum of:
* the piece's level x4
* +12 for a set piece, or +30 for a legendary
* +40 per masterwork rank
* +6 per temper tier and +4 per enchant tier

The hero's item level is the average over the 12 equipment slots; empty slots count as 0.

**Combat power** has three parts, added together:
* **Offense:** attack, with damage, elemental, crit, crit damage, haste and lifesteal.
* **Survival:** HP, with resist, dodge and block, plus defense, thorns and healing.
* **Support:** MP and item level.

**Recommended power** is what a typical hero of a content level has with typical gear. Your
power compared to it gives a rating: TRIVIAL, EASY, FAIR, HARD or DEADLY. The rating appears
on:
* CHARACTER > POWER, which also shows item level per slot
* the equipment screen (ITEM LV and POWER, and each piece's item level on I)
* the world map's details panel, instance gate wardens and boss challenges
* the Riftkeeper's menu, where greater rift tiers are coloured by rating
