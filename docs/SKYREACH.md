# SKYREACH and the world towers

## SKYREACH, the floating fortress

SKYREACH is a stone island drifting over the middle of Aelmoor, with a castle on top and 50
stacked floors inside. It is an original design for this game. On the overworld you see the
fortress floating in the sky, with a lantern glowing on its spire, waterfalls pouring off the
rock and clouds drifting past. Its shadow falls on the ground below.

**Getting there:** the **sky anchor**, a priest standing in the fortress's shadow, lifts you
up from level 5. It is also on the world map (M) as FLOATING FORTRESS, and the map shows the
highest floor you have reached.

**Every floor has:**

- **A sky-town around the arrival point.** It has a fountain and lantern posts, plus:
  - the **gatekeeper**, who sends you to any floor you have reached, or back to the ground
  - an **innkeeper**
  - an **item merchant**
  - a **herald**, who tells you the floor's level and whether its guardian has fallen
- **Open fields** with random encounters and two chests. The sky all around the island can't
  be crossed.
- **A labyrinth** to the north. It is a maze with a few loops and a chest in a far dead end.
- **The guardian's chamber** at the heart of the labyrinth. The guardian stands on the
  stairs up until you beat it.

**Tiers:** the 50 floors come in five tiers of ten. Each tier has its own ground, labyrinth
walls, battle backdrop and music:

| Floors | Tier | Ground | Music |
|---|---|---|---|
| 1-10 | Verdant | Meadow and forest | Elderwood Canopy |
| 11-20 | Sunscorched | Desert | Sands of Sandspire |
| 21-30 | Frozen | Snow and ice | Frostmarch |
| 31-40 | Crystal | Crystal | Silverhaven Lights |
| 41-50 | Starfall | Dusk ground | Duskmoor |

**Monsters:** floor 1 is level 16 and floor 50 is level 720. Floors above level 120 use
paragon scaling.

**Guardians:**

- Beating a guardian opens the stairs to the next floor for good. Its first defeat also pays a
  hoard of gold and Valor.
- Every tenth guardian is a **tier lord**: tougher, with double loot and a title such as
  "Conqueror of the Verdant Tier".
- Floor 50 holds **THE SKY SOVEREIGN** and plays the final-boss theme. Beating it earns the
  title "Sovereign of the Sky".
- Guardians use the boss mechanics from `docs/WORLD_SYSTEMS.md`.
- Fights in SKYREACH can drop void and shard materials (see `docs/MATERIAL_CLASSES.md`).

## The 18 world towers

The 18 tower instances now stand on the world map, spread from the easiest zones to the
hardest.

- **On the map:** each tower is a spire in its own colours, with a flag, lit windows and a
  door. A warden stands in front of it, and the towers are listed on the world map as WORLD
  TOWER, with CLEARED or UNCLIMBED.
- **Floors:** 6 to 11, with themes ranging from classic stone to ruin, crypt, sand, ice,
  temple, crystal, forge and dusk. There are monsters and a chest on every floor below the
  top.
- **The boss:** the tower's boss waits on the top floor. Clearing a tower counts as clearing
  that tower instance: it pays the first-clear gold chest and Valor, and adds to the clear
  record.
- **Entry:** the warden lets you in once you are within reach of the tower's level.

## Code

- `src/app/dw/aelmoor/skyreach.ts`: floors, levels, tiers, guardians, titles and the floor
  layout (island, maze, plaza)
- `src/app/dw/aelmoor/worldTowers.ts`: placement and floor levels for the towers
- `src/app/dw/aelmoor/maps.ts`: `buildSkyFloor` and `buildWorldTowerFloor`
- `src/app/dw/Skyreach.ts`: overworld NPCs, the gate menu, rewards, and drawing the fortress,
  its shadow and the spires
- Tests: `skyreach.spec.ts`, which checks among other things that every floor is fully
  reachable
