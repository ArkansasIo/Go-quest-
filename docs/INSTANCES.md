# Dungeons, raids, trials and towers

> **In this repository** (TypeScript): `src/app/dw/systems/instances.ts`, `Endgame.ts`. The `src/*.js` paths below come from an earlier plain-JavaScript design and do not exist here.

104 dungeons, 35 raids, 16 trials and 18 towers, from `src/data_world.js`: the 76 dungeons and 28 raids below, plus 28 dungeons and 7 raids in expansions 14-20 (listed at the end). Entries marked **new** were added in content wave 3; their bosses are generated after the original 350, so existing boss ids and saves are unchanged. Every dungeon and raid is listed in the **Activity Finder** and **Looking for Group** once you are within 6 levels; a region entrance on the map opens all of that region's dungeons (or raids).

## Dungeons (76)

| # | Dungeon | Region | Theme | Level | |
|---|---|---|---|---|---|
| 1 | GOBLIN KEEP | ELDERWOOD | dungeon | 5 |  |
| 2 | DROWNED LANTERN | HOLLOWMERE | temple | 8 |  |
| 3 | BRIAR HOLLOW | THORNWOOD | temple | 10 |  |
| 4 | STONEKIN DEEP | GREYPEAK PASS | ice | 12 |  |
| 5 | BONE CRYPT | SANDSPIRE | crypt | 14 |  |
| 6 | WRECKERS COVE | SALTREACH COAST | dungeon | 16 |  |
| 7 | MOLTEN FORGE | EMBERWASTE | lava | 18 |  |
| 8 | RIME PALACE | FROSTMARCH | ice | 20 |  |
| 9 | IDOL TEMPLE | VERDANT DEEP | temple | 23 |  |
| 10 | KINGS BARROW | ASHEN BARROWS | crypt | 27 |  |
| 11 | CRYSTAL VAULT | SILVERHAVEN | void | 31 |  |
| 12 | DUSK CITADEL | DUSKMOOR | void | 41 |  |
| 13 | CORAL STRAND DEPTHS | CORAL STRAND | temple | 70 |  |
| 14 | WRECKWOOD DEPTHS | WRECKWOOD | temple | 100 |  |
| 15 | PEARL TRENCH DEPTHS | PEARL TRENCH | ice | 150 |  |
| 16 | GLIMMER REEF DEPTHS | GLIMMER REEF | ice | 180 |  |
| 17 | CLOUDHOLM DEPTHS | CLOUDHOLM | void | 270 |  |
| 18 | GLASS PEAKS DEPTHS | GLASS PEAKS | void | 300 |  |
| 19 | CINDER RIFT DEPTHS | CINDER RIFT | lava | 390 |  |
| 20 | HOWLING GAP DEPTHS | HOWLING GAP | lava | 420 |  |
| 21 | DAWNSHORE DEPTHS | DAWNSHORE | crypt | 570 |  |
| 22 | HALO FIELDS DEPTHS | HALO FIELDS | crypt | 600 |  |
| 23 | PRISM COAST DEPTHS | PRISM COAST | temple | 130 |  |
| 24 | GLASSWATER BAY DEPTHS | GLASSWATER BAY | temple | 160 |  |
| 25 | RIMEHOLD DEPTHS | RIMEHOLD | ice | 190 |  |
| 26 | SHARDWIND PASS DEPTHS | SHARDWIND PASS | ice | 220 |  |
| 27 | SPELLGROVE DEPTHS | SPELLGROVE | void | 250 |  |
| 28 | LEYMEADOW DEPTHS | LEYMEADOW | void | 280 |  |
| 29 | CRIMSON MOOR DEPTHS | CRIMSON MOOR | crypt | 330 |  |
| 30 | LEECH FEN DEPTHS | LEECH FEN | crypt | 360 |  |
| 31 | WYRMFIRE CALDERA DEPTHS | WYRMFIRE CALDERA | lava | 410 |  |
| 32 | SKYPEAK DEPTHS | SKYPEAK | lava | 440 |  |
| 33 | FJORDHOLM DEPTHS | FJORDHOLM | ice | 490 |  |
| 34 | SHIELD COAST DEPTHS | SHIELD COAST | ice | 520 |  |
| 35 | GLOOMHAVEN WOODS DEPTHS | GLOOMHAVEN WOODS | void | 570 |  |
| 36 | NIGHTVINE JUNGLE DEPTHS | NIGHTVINE JUNGLE | void | 600 |  |
| 37 | GREENHEART VALE DEPTHS | GREENHEART VALE | temple | 630 |  |
| 38 | WILDROOT JUNGLE DEPTHS | WILDROOT JUNGLE | temple | 660 |  |
| 39 | OLD MILL CELLARS | ELDERWOOD | dungeon | 7 | new |
| 40 | SUNKEN BELLTOWER | HOLLOWMERE | temple | 10 | new |
| 41 | THORNMOTHER'S NEST | THORNWOOD | temple | 12 | new |
| 42 | FROSTFANG MINES | GREYPEAK PASS | ice | 14 | new |
| 43 | TOMB OF THE SAND KING | SANDSPIRE | crypt | 16 | new |
| 44 | SMUGGLERS' GROTTO | SALTREACH COAST | dungeon | 18 | new |
| 45 | CINDERHEART CAVERNS | EMBERWASTE | lava | 20 | new |
| 46 | GLACIER CATACOMBS | FROSTMARCH | ice | 22 | new |
| 47 | ROOTBOUND SANCTUM | VERDANT DEEP | temple | 25 | new |
| 48 | HOLLOW KINGS' VAULT | ASHEN BARROWS | crypt | 29 | new |
| 49 | MIRROR LABYRINTH | SILVERHAVEN | void | 33 | new |
| 50 | MOONLESS ABBEY | DUSKMOOR | crypt | 43 | new |
| 51 | SALTGLASS ARCHIVE | WRECKWOOD | temple | 115 | new |
| 52 | MANGROVE MAZE UNDERCROFT | MANGROVE MAZE | temple | 130 | new |
| 53 | WYRMEGG HATCHERY | GLIMMER REEF | lava | 195 | new |
| 54 | BLACK FATHOM UNDERCROFT | BLACK FATHOM | ice | 210 | new |
| 55 | EMBERFELL FORGEHALL | GLASS PEAKS | lava | 315 | new |
| 56 | WINDMEADOW UNDERCROFT | WINDMEADOW | void | 330 | new |
| 57 | HALL OF FALSE STARS | HOWLING GAP | void | 435 | new |
| 58 | SCAR PLAINS UNDERCROFT | SCAR PLAINS | lava | 450 | new |
| 59 | PLAGUEWARD INFIRMARY | HALO FIELDS | crypt | 615 | new |
| 60 | LAST PEAK UNDERCROFT | LAST PEAK | crypt | 630 | new |
| 61 | PRISM HEART | GLASSWATER BAY | void | 175 | new |
| 62 | ECHO MIRE UNDERCROFT | ECHO MIRE | temple | 190 | new |
| 63 | THRONE OF ICICLES | SHARDWIND PASS | ice | 235 | new |
| 64 | FROSTSCAR WASTE UNDERCROFT | FROSTSCAR WASTE | ice | 250 | new |
| 65 | LEYLINE OBSERVATORY | LEYMEADOW | temple | 295 | new |
| 66 | CINDER ARCANUM UNDERCROFT | CINDER ARCANUM | void | 310 | new |
| 67 | BLOODMOON CHAPEL | LEECH FEN | crypt | 375 | new |
| 68 | RED DUNES UNDERCROFT | RED DUNES | crypt | 390 | new |
| 69 | DRAKE ROOST | SKYPEAK | lava | 455 | new |
| 70 | SCORCHED PLAINS UNDERCROFT | SCORCHED PLAINS | lava | 470 | new |
| 71 | SHIELDMAIDEN BARROW | SHIELD COAST | ice | 535 | new |
| 72 | MEAD HALLS UNDERCROFT | MEAD HALLS | ice | 550 | new |
| 73 | NIGHTBLOOM GARDEN | NIGHTVINE JUNGLE | void | 615 | new |
| 74 | SHADE MARSH UNDERCROFT | SHADE MARSH | void | 630 | new |
| 75 | ELDER GROVE HEART | WILDROOT JUNGLE | temple | 675 | new |
| 76 | SUNSHORE UNDERCROFT | SUNSHORE | temple | 690 | new |

## Raids (28)

| # | Raid | Region | Theme | Level | Bosses | |
|---|---|---|---|---|---|---|
| 1 | THE BONE CRYPT | SANDSPIRE | crypt | 14 | 4 |  |
| 2 | HEART OF EMBERS | EMBERWASTE | lava | 18 | 5 |  |
| 3 | THE RIME THRONE | FROSTMARCH | ice | 22 | 5 |  |
| 4 | THE LONG NIGHT | DUSKMOOR | void | 40 | 6 |  |
| 5 | THE DROWNED THRONE | MANGROVE MAZE | temple | 110 | 5 |  |
| 6 | ABYSSAL CHOIR | BLACK FATHOM | ice | 230 | 5 |  |
| 7 | THRONE OF WINDS | WINDMEADOW | void | 350 | 5 |  |
| 8 | HEART OF THE RIFT | SCAR PLAINS | lava | 530 | 5 |  |
| 9 | THE FIRST LANTERN | LAST PEAK | crypt | 710 | 5 |  |
| 10 | THE MIRROR CROWN | ECHO MIRE | temple | 210 | 5 |  |
| 11 | THE RIME DYNASTY | FROSTSCAR WASTE | ice | 290 | 5 |  |
| 12 | THE SPELL-LIGHT SPIRE | CINDER ARCANUM | void | 370 | 5 |  |
| 13 | THE ECLIPSE COURT | RED DUNES | crypt | 450 | 5 |  |
| 14 | THE DRAGONSPIRE | SCORCHED PLAINS | lava | 530 | 5 |  |
| 15 | HALL OF ECHOING SHIELDS | MEAD HALLS | ice | 610 | 5 |  |
| 16 | THE FIRST SHADE | SHADE MARSH | void | 690 | 5 |  |
| 17 | THE GREEN HORIZON | SUNSHORE | temple | 710 | 5 |  |
| 18 | THE GOBLIN WARCAMP | ELDERWOOD | dungeon | 12 | 4 | new |
| 19 | THE DROWNED CATHEDRAL | HOLLOWMERE | temple | 15 | 4 | new |
| 20 | THE THORN COURT | THORNWOOD | temple | 17 | 4 | new |
| 21 | THE STORM GIANT'S HALL | GREYPEAK PASS | ice | 19 | 5 | new |
| 22 | THE KRAKEN'S MAW | SALTREACH COAST | dungeon | 23 | 5 | new |
| 23 | THE WORLD ROOT | VERDANT DEEP | temple | 30 | 5 | new |
| 24 | THE BARROW KINGS | ASHEN BARROWS | crypt | 34 | 5 | new |
| 25 | THE SILVER CITADEL | SILVERHAVEN | void | 38 | 5 | new |
| 26 | THE SHATTERED PANTHEON | SHIELD COAST | void | 690 | 6 | new |
| 27 | THE ETERNAL ECLIPSE | NIGHTVINE JUNGLE | void | 700 | 6 | new |
| 28 | THE WORLDBREAKER | WILDROOT JUNGLE | lava | 706 | 7 | new |

## Trials (16)

| # | Trial | Rule | Level | |
|---|---|---|---|---|
| 1 | GAUNTLET OF STEEL | 5 bosses back to back, no rests. | 10 |  |
| 2 | TRIAL OF HOURS | Win within 12 rounds. | 15 |  |
| 3 | TRIAL OF SOLITUDE | No companions allowed. | 12 |  |
| 4 | TRIAL OF GLASS | You have half HP. | 18 |  |
| 5 | TRIAL OF THE HORDE | 10 waves of foes. | 20 |  |
| 6 | TRIAL OF MIRRORS | Fight copies of heroes. | 25 |  |
| 7 | TRIAL OF EMBERS | Bosses are MIGHTY and covered in THORNSKIN. | 30 | new |
| 8 | TRIAL OF FROST | Your party fights FROSTBITTEN x3 (-3 AC, slow). | 35 | new |
| 9 | TRIAL OF TITANS | Bosses have double HP and are FORTIFIED. | 45 | new |
| 10 | TRIAL OF STORMS | Bosses are HASTED: extra attacks and actions. | 55 | new |
| 11 | TRIAL OF THE CURSED | Your party cannot be healed. | 70 | new |
| 12 | TRIAL OF DOOM | Your party is DOOMED: -2 to attacks and saves. | 90 | new |
| 13 | TRIAL OF SHADOWS | Bosses are VEILED: advantage, and hard to hit. | 120 | new |
| 14 | TRIAL OF FURY | Everyone is FRENZIED x3: +30% damage, fast turns. | 160 | new |
| 15 | TRIAL OF TWO | Two heroes against two bosses at once. | 220 | new |
| 16 | TRIAL OF ENDURANCE | 8 bosses in a row, no healing between. | 300 | new |

## Towers (18)

Bosses every 10 floors, mini-bosses every 5. Progress is saved per tower; the Spire's record still drives the tower achievements and leaderboard.

| # | Tower | Floors | Levels | Themes | |
|---|---|---|---|---|---|
| 1 | SPIRE OF A HUNDRED | 100 | 3-703 | void, crypt, lava, ice, temple |  |
| 2 | OSSUARY STAIR | 30 | 20-110 | crypt | new |
| 3 | EMBER CHIMNEY | 30 | 60-150 | lava | new |
| 4 | GLACIER NEEDLE | 30 | 100-190 | ice | new |
| 5 | SUNSPIRE | 40 | 140-260 | temple | new |
| 6 | HOLLOW OBELISK | 40 | 180-300 | void | new |
| 7 | CLOCKWORK BELFRY | 50 | 220-370 | dungeon, temple | new |
| 8 | THORNSPIRE | 50 | 260-410 | temple, dungeon | new |
| 9 | TIDEWATCH LIGHTHOUSE | 50 | 300-450 | dungeon, ice | new |
| 10 | STARFALL OBSERVATORY | 60 | 330-510 | void, temple | new |
| 11 | DRAGONBONE PINNACLE | 60 | 380-560 | lava, crypt | new |
| 12 | MIRROR STAIR | 60 | 420-600 | void, ice | new |
| 13 | CRIMSON KEEP | 70 | 460-670 | crypt, lava | new |
| 14 | STORMCROWN | 70 | 500-710 | ice, temple | new |
| 15 | AETHER LADDER | 80 | 540-700 | void, temple | new |
| 16 | NIGHTSHADE SPIRE | 80 | 580-660 | void, crypt | new |
| 17 | WORLDTREE ASCENT | 90 | 610-700 | temple, dungeon | new |
| 18 | THE ENDLESS STAIR | 100 | 620-720 | void, crypt, lava, ice, temple | new |

## Expansions 14-20

| Dungeon or raid | Expansion | Region | Theme | Level | Bosses |
|---|---|---|---|---|---|
| BRASSGATE DEPTHS | CLOCKWORK EMPIRE | BRASSGATE | lava | 110 | 3 |
| COGWORK CANYON DEPTHS | CLOCKWORK EMPIRE | COGWORK CANYON | lava | 140 | 3 |
| GEARHEART ARCHIVE | CLOCKWORK EMPIRE | COGWORK CANYON | void | 155 | 3 |
| FOUNDRY SPIRES UNDERCROFT | CLOCKWORK EMPIRE | FOUNDRY SPIRES | lava | 170 | 3 |
| **THE GRAND ENGINE** (raid) | CLOCKWORK EMPIRE | FOUNDRY SPIRES | lava | 190 | 5 |
| STORMWRACK SHORE DEPTHS | TIDES OF THE LEVIATHAN | STORMWRACK SHORE | temple | 170 | 3 |
| KELPDROWN FEN DEPTHS | TIDES OF THE LEVIATHAN | KELPDROWN FEN | temple | 200 | 3 |
| TIDECALLER SHRINE | TIDES OF THE LEVIATHAN | KELPDROWN FEN | temple | 215 | 3 |
| CORALWOOD UNDERCROFT | TIDES OF THE LEVIATHAN | CORALWOOD | temple | 230 | 3 |
| **THE LEVIATHAN'S GULLET** (raid) | TIDES OF THE LEVIATHAN | CORALWOOD | temple | 270 | 5 |
| DUNESEA DEPTHS | SANDS OF ETERNITY | DUNESEA | crypt | 230 | 3 |
| MIRAGE COAST DEPTHS | SANDS OF ETERNITY | MIRAGE COAST | crypt | 260 | 3 |
| ORACLE'S SANDCOURT | SANDS OF ETERNITY | MIRAGE COAST | temple | 275 | 3 |
| SUNFORGE WASTES UNDERCROFT | SANDS OF ETERNITY | SUNFORGE WASTES | crypt | 290 | 3 |
| **THE HOURGLASS TOMB** (raid) | SANDS OF ETERNITY | SUNFORGE WASTES | crypt | 350 | 5 |
| STARFALL CRATER DEPTHS | THE HOLLOW STARS | STARFALL CRATER | void | 310 | 3 |
| UMBRAL STEPPE DEPTHS | THE HOLLOW STARS | UMBRAL STEPPE | void | 340 | 3 |
| ASTRAL ORRERY | THE HOLLOW STARS | UMBRAL STEPPE | void | 355 | 3 |
| HOARFROST REACH UNDERCROFT | THE HOLLOW STARS | HOARFROST REACH | void | 370 | 3 |
| **THE STARLESS VAULT** (raid) | THE HOLLOW STARS | HOARFROST REACH | void | 430 | 5 |
| MOONPETAL WILDS DEPTHS | COURTS OF THE FEY | MOONPETAL WILDS | temple | 390 | 3 |
| GLAMOUR GLADE DEPTHS | COURTS OF THE FEY | GLAMOUR GLADE | temple | 420 | 3 |
| HALL OF MASKS | COURTS OF THE FEY | GLAMOUR GLADE | void | 435 | 3 |
| EVERSPRING UNDERCROFT | COURTS OF THE FEY | EVERSPRING | temple | 450 | 3 |
| **THE THORNED THRONE** (raid) | COURTS OF THE FEY | EVERSPRING | temple | 510 | 5 |
| WARFROST PLAINS DEPTHS | IRON LEGION | WARFROST PLAINS | ice | 490 | 3 |
| LEGION SCAR DEPTHS | IRON LEGION | LEGION SCAR | ice | 520 | 3 |
| LEGION WAR FORGE | IRON LEGION | LEGION SCAR | lava | 535 | 3 |
| ANVIL MOUNTAINS UNDERCROFT | IRON LEGION | ANVIL MOUNTAINS | ice | 550 | 3 |
| **THE IRON CITADEL** (raid) | IRON LEGION | ANVIL MOUNTAINS | ice | 630 | 5 |
| ASHEN OLYMPUS DEPTHS | TWILIGHT OF THE GODS | ASHEN OLYMPUS | void | 650 | 3 |
| GODFALL RIFT DEPTHS | TWILIGHT OF THE GODS | GODFALL RIFT | void | 680 | 3 |
| PANTHEON RUINS | TWILIGHT OF THE GODS | GODFALL RIFT | temple | 695 | 3 |
| LAST DAWN UNDERCROFT | TWILIGHT OF THE GODS | LAST DAWN | void | 710 | 3 |
| **THE FALL OF HEAVEN** (raid) | TWILIGHT OF THE GODS | LAST DAWN | void | 710 | 5 |

## Instance maps

Every dungeon (104), raid (35) and trial (16) has a walkable map in the zone (region) it
belongs to: each region has 8 to 9 dungeons, 2 to 3 raids and 1 to 2 trials. Towers already
climb floor by floor and are left as they are. See `aelmoor/instanceMaps.ts` and
`buildInstanceMap` in `aelmoor/maps.ts`.

- **Getting in:** in a region, **ADVENTURE > THIS ZONE'S INSTANCES** lists its instances.
  Pick one to **WALK IN** alone, **WALK IN WITH GROUP** (the group's ready screen also has
  **WALK IN**), or do a **QUICK RUN** with the old menu fights. The global lists
  (DUNGEONS, RAIDS, TRIALS) offer **WALK IN (THE MAP)** too.
- **Inside:** the warden at the entrance explains the run, and can start it or end it and lead
  thee out. One guardian per stage stands in its own chamber and only appears on its turn.
  Talk to it to fight. The boss waits on the red carpet in the last chamber. Side chambers
  hold a little gold (once per save).
- **Runs:** fights on the map use the same run as the menus, so lockouts, Valor, clear chests
  and loot rolls are unchanged. Winning a stage no longer chains straight into the next fight
  on the map: the next guardian appears instead.
- **Looks:** the theme comes from the instance's name (FROZEN is icy, MINES a cave,
  CATACOMBS a crypt, SPIRE a tower), else from the region's dungeon. Trials are arenas.
  Instances are lit, so no torch is needed.
- **Leaving:** the stairs at the entrance (stairs key) lead back to the region, beside its
  dungeon entrance.
- **Size:** dungeons are 42×34 with 7 chambers, raids 58×46 with 11 chambers, and trials are a
  single arena.
