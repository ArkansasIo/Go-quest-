# The campaign, quests and D20 rules

The code is in these files:
* `src/app/dw/aelmoor/campaignData.ts`: the authored act outlines
* `src/app/dw/aelmoor/quests.ts`: quest generation and objective logic
* `src/app/dw/QuestTracker.ts`: the quest log in the game
* `src/app/dw/QuestMenus.ts`: the quest menus
* `src/app/dw/systems/d20.ts`: the D20 rules

To open the quests, go to ADVENTURER (H) > QUESTS & JOURNAL > CAMPAIGN & QUESTS.

## Lore and licence

The story and lore are original to Aelmoor. Creature types and rules follow the D&D System
Reference Document 5.2.1 (CC BY 4.0; see [SRD_ATTRIBUTION.md](SRD_ATTRIBUTION.md)). That
includes ability checks, saving throws, AC, proficiency, death saves, the fey, fire and
shadow planes, dragons, giants, liches, fiends and celestials. Setting-specific book lore,
such as named worlds, gods and characters, is not used.

## Size

| | Acts | Main quests | Side quests |
|---|---|---|---|
| Base game: *Lanterns of Aelmoor* | 12 | 96 | 300 |
| 9 expansions | 54 | 324 | 972 |
| **Total** | **66** | **420** | **1,272** |

Main quests come from authored act outlines: hook, ally, lieutenant, check, villain and
epilogue. Side quests are built from templates, tied to each act's zones, sites, instance
gates, zone bosses and biome monsters, and each has its own quest giver.

## Base campaign (levels 1-30)

There is one act per region, in story order:

| Act | Title | Region |
|---|---|---|
| 1 | The Last Lantern | Elderwood |
| 2 | Still Water | Hollowmere |
| 3 | A Crown of Briars | Thornwood |
| 4 | Under the Mountain | Greypeak |
| 5 | The Dune That Eats | Sandspire |
| 6 | Wreckers' Tide | Saltreach |
| 7 | Forge of Cinders | Emberwaste |
| 8 | The Rime Palace | Frostmarch |
| 9 | The Old Idol | Verdant Deep |
| 10 | Kings Beneath | Ashen Barrows |
| 11 | The Mirror Vault | Silverhaven |
| 12 | Dawn | Duskmoor |

Each act has 8 main quests:
1. Reach the region's town.
2. Explore its zones.
3. Thin its monsters.
4. Pass a D20 ability check for the ally.
5. Beat the zone boss of its wildest zone.
6. Light its lantern shrine.
7. Enter its dungeon.
8. Defeat the tyrant, which recovers the Codex page.

## Expansions (levels 31-720)

1. **Shadows of the Undervault**: the dark sea beneath the world and the aboleth that rules it
2. **Wrath of the Wyrmlords**: five dragon lords wake
3. **The Verdant Court**: the fey courts claim the forests
4. **Embers of the Elemental Rift**: the elemental planes break through
5. **Crown of the Frost Giants**: the giants' law of rank shatters
6. **The Lich's Long Dark**: a lich claims the lost night
7. **Tides of the Drowned Throne**: a sunken kingdom rises
8. **The Burning Pact**: fiends collect on an ancient pact
9. **Dawn of the Celestial War**: the heavens contest the light

Each expansion has 6 acts of about 13 levels each, from level 31 up to 720. Expansions open
after the base campaign, each one after the last.

Each act has 6 main quests:
1. Go to a zone of the expansion's biomes.
2. Defeat monsters in those biomes or their rifts.
3. Pass an ability check.
4. Clear an instance gate.
5. Pass a proving ground: a greater rift tier, a Tower sentinel (with ascension), an
   arch-boss or a zone boss.
6. Confront the act's villain from the quest log, in a story-boss fight at the act's top level.

## Objectives and rewards

**Objectives** can ask the hero to:
* visit a zone or enter a map
* defeat monsters in a zone, region or biome
* beat a boss or clear an instance (by its flag)
* light a shrine
* reach a level
* gather, craft or clear rifts a number of times
* reach a greater rift tier or a masterwork rank
* pass a D20 ability check (retry after an in-game hour)
* defeat a story boss

**Rules for the log:** main quests join the log by themselves. Up to 25 side quests can be
active at once. A finished quest is marked ready, and its reward is claimed in the log.

**Rewards:**
* Experience: main quests give 60% of the XP needed to level at their level, side quests 25%.
* Gold.
* Finishing an act gives bonus XP and the act's name as a title.

## D20 combat rules (optional)

Switch this on in CHARACTER > COMBAT RULES or in QUESTS > COMBAT RULES. Classic rules stay
the default. Damage keeps Aelmoor's own formulas, which scale with level and gear; D20 mode
decides hits, crits and saves.

* **Proficiency:** +2 to +6. Aelmoor levels map onto 5e levels 1-20, one per 36 levels, so
  bounded accuracy holds across all 720 levels.
* **Hero attacks:** d20 + proficiency + STR against the foe's AC. DEX is used instead with
  light weapons such as daggers, bows, rapiers, katanas, whips, claws and fists.
* **Foe's AC:** 11 + proficiency, ±2-3 for speed relative to the hero, +1 for bosses.
* **Natural rolls:** a natural 20 is a critical hit and a natural 1 always misses. Every 5% of
  CRIT widens the crit range by one, down to 17-20.
* **Advantage:** against sleeping or stunned foes, and with FORESIGHT. Advantage and
  disadvantage cancel out.
* **Foes' attacks:** d20 + proficiency + 3 (adjusted by strength, +2 for bosses) against the
  hero's AC. A critical hit doubles the damage.
* **Hero's AC:** 10 + DEX + armour (cloth 1, leather 2, chain 4, plate 6; DEX capped at +2 in
  chain and ignored in plate) + 2 for a shield + 1 per 5% DODGE.
* **Spells and breath:** a WIS save against spells or a DEX save against breath. The DC is
  8 + proficiency + 3, +2 for bosses. A success halves the damage.
* **Death saves:** one per battle. On 10 or more the hero clings to life at 1 HP; a natural 20
  restores a quarter of max HP.
* **Ability checks in quests:** d20 + ability modifier + proficiency against a DC of 10-25 by level.
