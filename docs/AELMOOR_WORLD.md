# Lanterns of Aelmoor: world, content and generators

This is the guide to what is actually in the game today: the overworld and its 12 regions,
the campaign, the generated maps, the gear and monster catalogues, and the scripts that
produce them. (Most other files in `docs/` were carried over from the GB-Quest project and
describe a different, much larger design.)

## The world

The overworld (`public/res/maps/overworld.json`, 200x160) keeps the original continent as the
heartland and adds eight regions around it. Every land tile belongs to a region (a hidden
`zoneLayer`), and the terrain under the hero normally decides the biome; three frontiers
define their biomes through the area layer instead.

| # | Region | Biome | Levels | Town | Dungeon (tyrant, page) |
|---|---|---|---|---|---|
| 1 | Elderwood | forest | 1-5 | Elderwood Village, Lanternhold Keep | Goblin Warren (King Gruk, I) |
| 2 | Hollowmere | swamp | 3-8 | Fenwick | Drowned Shrine (Grandma Silt, II) |
| 3 | Thornwood | forest | 6-10 | Briarwick | Briar Hollow (the Briarqueen, III) |
| 4 | Greypeak Pass | mountain | 8-12 | Stonekin Hold | Stonekin Deep (Khalvorn, IV) |
| 5 | Sandspire | desert | 10-14 | Kolvane Oasis | Bone Crypt (the Dune Devourer, V) |
| 6 | Saltreach Coast | coast | 12-16 | Saltreach Port | Wreckers' Cove (Captain Verra, VI) |
| 7 | Emberwaste | volcanic | 14-18 | Cinderhold | Molten Forge (Pyrrhax, VII) |
| 8 | Frostmarch | tundra | 16-20 | Rimehollow | Rime Palace (Isvara, VIII) |
| 9 | Verdant Deep | jungle | 18-22 | Tangleroot | Idol Temple (the Old Idol, IX) |
| 10 | Ashen Barrows | blight | 20-24 | Barrowgate | Kings' Barrow (Vael Morrow, X) |
| 11 | Silverhaven | crystal | 22-26 | Silverhaven City | Crystal Vault (Lady Serrin, XI) |
| 12 | Duskmoor | dusk | 25-30 | Last Light Camp | Dusk Citadel (the Dusk King, XII) |

### Kingdoms, zones and sub-zones

The 12 regions are grouped into **6 kingdoms**: Lanternhold (Elderwood, Thornwood), the
Stonekin Dominion (Greypeak, Sandspire), Fenmarch (Hollowmere, Ashen Barrows), the Free Ports
of Saltreach (Saltreach, Verdant Deep), the Ember-Rime Concord (Emberwaste, Frostmarch) and the
Crystal Throne (Silverhaven, Duskmoor). Each region is split into named **zones**, 102 in all,
and every zone into 3 **sub-zones** (306). The original 90 zones have compass-named
sub-zones ("NORTHERN AMBERTHICKET"); the 12 story frontiers have authored place names.
A zone normally takes its biome from its terrain, and its level
range rises with distance from the region's town. The status line names the sub-zone, biome
and level range as you walk; the world map's Z key cycles between region, kingdom and zone
views. Sub-zones are stored in the overworld's hidden `areaLayer` (value - 446 = sub-zone
index; zone = index / 3).

### Places in every zone

The world has **190 generated places**, all of which can be entered:

* **Villages (28) and towns (12):** inn, item shop and Lantern Keeper (towns add weapon and
  armour shops); villagers who name nearby places and their direction.
* **Towers (20, 3-5 floors)** and **underground areas (48: caves, mines, crypts, catacombs,
  2-3 floors):** monsters at the zone's level, chests, and a guardian at the top or bottom.
* **Buildings (82):** forts (garrison, armoury chest), ruins (a shade guarding treasure),
  temples (save and a free heal), watchtowers (a scout with rumours), farms (herb seller) and
  camps (a travelling trader).

Each region now has a story frontier with three named sub-zones, a zone boss and an enterable
watchtower whose scout connects it to the regional campaign:

| Region | Frontier |
|---|---|
| Elderwood | Lanternroot Glade |
| Hollowmere | Siltsong Fen |
| Thornwood | Thornbound Gardens |
| Greypeak | Oathbreaker Heights |
| Sandspire | Buried Sun Reach |
| Saltreach | Falselight Shore |
| Emberwaste | Cinder Oathfields |
| Frostmarch | Rimebound March |
| Verdant Deep | Rootwhisper Wilds |
| Ashen Barrows | Mourner Oathlands |
| Silverhaven | Mirrorfall Reach |
| Duskmoor | Lastlight Approach |

Lanternroot Glade, Siltsong Fen and Mirrorfall Reach introduce the **Lanternwood**, **Siltsong
Fen** and **Mirrorglass** biomes. Their area-defined environments have distinct overworld tints,
weather (including its combat effects), encounter pools, zone bosses, battle backdrops and map
colors. They reuse existing terrain tiles and monsters rather than adding new terrain types or
landmasses. Other frontier areas continue to use existing biomes.

The original campaign quests, gates, towers, random rifts and arch-boss requirements stay unchanged.
Each new biome has an arch-boss awakened by its frontier zone boss, and can be selected for a
normal or greater rift at the Gatehall's Riftkeeper.

Every region also has a **Lantern Shrine** on the overworld: step on it to heal, save, and
make it your Homeward point. The **Dusk Bridge** to Duskmoor is sealed until the hero holds
11 pages. The **Gatehall** (Elderwood) and the **Tower of Trials** (an island between
Hollowmere and Saltreach) hold the endgame.

Entering a region shows its banner (name, level range, act). Press **M** (or choose MAP) for
the world map. It has four views: regions, kingdoms, zones (with borders) and biomes. Regions
the hero hasn't visited stay dark.

* **Markers:** places the hero has found are marked by type, with a legend. The types are
  towns, dungeons, raids, trials, towers, bosses (zone, arch and field), shrines, other sites
  and the Gatehall.
* **Controls:** LEFT/RIGHT filters by type and UP/DOWN steps through the places shown, listed
  by level. Z changes the view.
* **Details panel:** shows each place's type, level, zone and status, for example CLEARED,
  LOCKED LV12, AWAKE, LIT or FLOOR 30/100. Finished places get a green outline. The summary
  line counts what has been found and done.
* **Instance gates:** each of the Gatehall's 90 instances also has a gate in the world, one
  per original zone, matched by level. The gate's warden sends the hero in once they are strong
  enough. Leaving an instance returns the hero to the Gatehall. The data behind the map is
  in `src/app/dw/aelmoor/atlas.ts`.

## Starting a game

The title menu offers:
* **CONTINUE**: loads the most recently saved game.
* **NEW GAME**: pick one of 5 slots. If the slot is already used, the game asks before overwriting it.
* **LOAD GAME**: pick a used slot to load.
* **DELETE GAME**: pick a slot to erase, then confirm.

Saves sit in browser `localStorage`. Each one records its slot (`slot` on the adventure log).
Saves made before slots existed fill the first free slots.

New Game opens character creation (`CharacterCreationState`, data in `aelmoor/creation.ts`).
Pick each of these, then BEGIN THE QUEST:
* a name (Z opens the name-entry screen)
* a race (from `RACES`)
* a starting class (the first 16 of `JOBS`)
* one of 8 looks

On the class and race rows, the description panel shows their stat modifiers. A preview of the
hero turns and walks while you choose. The look picks a row of `public/res/hero.png`;
`tools/art/gen_sprites.py` draws them from `HERO_LOOKS`.

## Campaign

Talk to the Elder in Elderwood Village to begin. Each tyrant waits on the last floor of its
region's dungeon; beating it recovers a Codex page and drops a legendary weapon. Pages,
flags, shrines and tower progress are saved on the adventure log (`story`). Beating the Dusk
King starts his last form; beating that plays the ending. CODEX in the menu shows the journal.

### Raid spotlight: The Glasswake Archive

Silverhaven's regional raid follows the Page of Mirrors arc: enter the Archive, clear its
four-role patrols (archer, hexer, guardian and mender), then defeat Lenskeeper Orra, the Shard
Cantor, the Glass Marshal and Serrin, Unshadowed. The final encounter has three health phases,
a telegraphed crushing blow, a damage-absorbing barrier and a turn enrage; the battle HUD and
combat text show the cues, and guarding or interrupting the charge answers the telegraph.
Wing caches and the raid's existing group loot/reward flow apply on completion. The Group
Finder supplies a simulated 12-player party in this browser build; this is not a live,
server-authoritative raid.

## Generated maps

Towns, region dungeons (all but the Goblin Warren), the Gatehall, the 90 instances and the
100 tower floors are built in the game from their names (`src/app/dw/aelmoor/procgen.ts` and
`maps.ts`) the first time the hero goes there. They are ordinary Tiled-format maps, so they
use the same rendering, collision, warps, NPCs and chests as the hand-made ones. A test walks
every generated map to make sure each exit, staircase, chest and person can be reached.

* **Gatehall:** four wardens open the dungeon, raid and trial lists and the tower checkpoints.
* **30 dungeons** (2-4 floors), **30 raids** (3-5 floors, elite champions, set loot) and
  **30 trials** (an arena: three champions, then the master). Instance levels run past 30;
  monsters scale up for paragon heroes.
* **Instance layouts:** dungeon and raid floors (the Gatehall's and each zone's) are laid out
  like MMO instances by `instanceLayouts.ts`: an entrance, trash halls, a boss room at the end
  of each wing, side treasure vaults, and a pillared final chamber with a carpet up to the last
  boss or the stairs down. A floor is one of three styles: *spine* (a central hall with wings
  off both sides), *hub* (a courtyard with west, east and north wings, the final chamber past
  the north wing; mostly raids) or *serpent* (a winding descent with a boss at each turn).
  Raid floors have two wing champions who hold the seal; each dungeon floor has one optional
  wing champion. Zone dungeons and raids put each wing boss in its own wing room, patrols in
  the halls between them, and the final boss in the throne chamber.
* **Tower of Trials:** 100 floors; every 10th floor has a sentinel on the stairs. Each sentinel
  beaten becomes a checkpoint the tower guide can send you to. After floor 100 the guide offers
  **ascensions** 1-7: the same floors, 90 content levels harder each time, so the top of
  Ascension 7 is level 720 (see [LEVEL_1_TO_720.md](LEVEL_1_TO_720.md)).

## Gear

`public/res/equipment.json` (generated) holds:

* **296 weapons in 23 classes** (dagger, straight/thrusting/curved swords, katana, twinblade,
  greatsword, colossal sword, axe, greataxe, hammer, flail, great hammer, spear, halberd, reaper,
  whip, fist, claw, bow, crossbow, staff, sacred seal). Each has a subclass, type
  (one-/two-handed/dual), damage subtype, speed, crit rate, attribute requirements and scaling
  grades, an affinity (Heavy, Keen, Flame, Frost, Storm, Sacred, Blood, Venom, Dusk) with an
  on-hit effect, and rolled substats. Twelve legendary weapons drop from the tyrants.
* **Armour in four classes** (cloth +MP, leather +dodge, chain +resist, plate +defence) for
  body, helm, gauntlets and greaves in every tier, with weight, elemental resistances,
  requirements and substats; shields; and **15 named armour sets** with 2- and 4-piece bonuses.
* **Accessories:** cloaks, belts, amulets and rings with stat bonuses.

The **EQUIP** screen has 12 slots: weapon, off-hand, helm, body, gauntlets, greaves, cloak,
belt, amulet, ring, relic, artifact. Z swaps in anything from the armory, I shows the full stat
sheet. Shops equip what you buy and put the old piece in the armory.

## Progression and the living world

* **Rifts, forge, professions, boonstones and world bosses:** see
  [RIFTS_FORGE_PROFESSIONS.md](RIFTS_FORGE_PROFESSIONS.md). The Gatehall's Riftkeeper opens
  rifts and its Forgemaster runs the forge.
* **Levels 1-720:** the classic Dragon Warrior table to 30, then paragon levels with steady stat
  growth, 12 named tiers, mastery points and titles. Monsters in the Gatehall and the Tower scale
  by the same curve. Shown in ADVENTURER (H) > CHARACTER > LEVEL. Details:
  [LEVEL_1_TO_720.md](LEVEL_1_TO_720.md).
* **Skill cores:** 60 cores in 12 schools (Might, Guard, Swift, Flame, Frost, Storm, Life, Shadow,
  Fortune, Earth, Blood, Dawn) and 5 tiers (Lesser to Mythic). Odd tiers are battle skills (used
  from SKILL), even tiers are passives. Slots open at levels 1, 10, 20, 30 and 45. Tyrants and
  field bosses always drop a core, instance/site/tower guardians half the time; three of a kind
  fuse into the next tier (CODEX > CORES).
* **Weapon mastery:** each of the 23 weapon classes levels 1-30 as you win with it: +1% damage
  per level, +1 attack every 3, and a perk every 5 levels (crit, haste, crit damage, leech...).
* **Day and night:** a day lasts 24 real minutes; the clock and weather show top-right on the
  overworld. Nights are dark (the lantern glows around the hero), overworld monsters are 15-20%
  fiercer and give 30% more experience and gold.
* **Weather:** each biome rolls rain, storms, snow, blizzards, sandstorms, ashfall or mist every
  3 in-game hours.
* **Field bosses:** one per kingdom (Old Thornback, the Cairn Colossus, Mother of Eels, the
  Tidecaller, Cinderjaw, the Prism Behemoth) stands in its region's wildest zone at night and
  returns each in-game day. Each drops two pieces of gear and a skill core.
* **Daily contracts:** a slay, an explore and a guardian contract each real day, tracked and
  claimed in CODEX > CONTRACTS for gold and experience.
* **Bestiary:** every kind of monster defeated is recorded; 10, 25, 40, 60, 80 and 100 kinds
  each grant a permanent bonus.

## Controls

Arrows move, **Z** confirms (and opens the command menu), **X** cancels. Field hotkeys, all
rebindable from the CONTROLS screen (**K**, or ADVENTURER MENU > CONTROLS & KEYS) and saved in
the browser: **M** world map, **E** equipment, **J** codex journal, **C** status, **Q** spells,
**I** items, **T** talk, **F** search, **G** stairs, **D** door, **V** take, **H** adventurer
menu, **K** controls. Debug keys need Shift (Shift+R fights now, Shift+O skips the night).

The title menu works fully: BEGIN A NEW QUEST asks for the hero's name (type it, or pick
letters with the arrows), CONTINUE A QUEST lists every saved quest, ERASE A QUEST deletes one.

## Music and sound

The soundtrack and sound effects are original chiptune, generated by
`python3 tools/audio/gen_audio.py` into `public/res/audio/` (OGG): title, castle, town, four
overworld themes (heartland, southreach, eastmarch, Duskmoor; the music changes as you cross
regions), dungeon, battle and a boss theme for tyrants, guardians and field bosses, jingles and
18 effects. The old Dragon Quest recordings in `public/res/sound/` are no longer loaded and can
be deleted.

## Magic and items

Spells are learned by level: HEAL, HURT (1), SLEEP (5), GLOW (7), SILENCE (9), ESCAPE (10),
HOMEWARD (12), WARD (14), HEALMORE (16), HURTMORE (18), EMBER NOVA (24), DAWNLIGHT (30).
Items include the Greater Herb, Elixir, Homeward Feather, Ward Oil and Lantern Oil. Lava,
swamp and dusk-glow floors hurt to cross.

## Regenerating content

All generators are deterministic; run them from the repository root. The overworld generator
preserves the existing zone, site, dungeon-instance, and raid entrance identifiers and
positions. The generator and its regression test require Pillow (`python3 -m pip install Pillow`);
the generator fails before writing files if it is missing. Run `python3 -m unittest tools.world.test_gen_world` to check the generated world
and overworld against the checked-in assets before changing them.

| Script | Writes |
|---|---|
| `python3 tools/art/gen_tiles.py` | `public/res/tiles.png` (360 original tiles; names in `tools/art/tile_index.json`) |
| `python3 tools/art/gen_sprites.py` | `hero.png`, `npcs.png` (20 character types), `backdrops/*.png` (20 battle backdrops) |
| `python3 tools/content/gen_content.py` | `enemies.json`, `enemyTerritories.json`, `monsters.png`, `enemyAtlas.json`, `equipment.json` |
| `python3 tools/world/gen_world.py` | `maps/overworld.json`, `maps/zone_tiles.json`, `maps/area_tiles.json`, their color images, `world.json` (kingdoms, 102 zones, sites) |
| `python3 tools/audio/gen_audio.py` | `public/res/audio/*.ogg` (needs ffmpeg) |
| `python3 tools/world/preview_map.py <map.json> <out.png>` | a PNG preview of any map |

`tools/content/source/` and `tools/world/heartland_source.json` keep the original inputs, so
the generators can be re-run without compounding changes. The overworld can still be edited
in Tiled afterwards, but re-running `gen_world.py` overwrites those edits.

## Testing aids

Add `?skipTitle` to the URL to start a new game straight away, and `?debug` to expose the
game as `window.aelmoorGame`. The WARP cheat lists every town, dungeon, the Gatehall and the
tower.
