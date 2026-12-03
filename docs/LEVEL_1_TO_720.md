# Levels 1-720

The rules live in `src/app/dw/systems/progression.ts`. Monster scaling and Tower ascensions
live in `src/app/dw/aelmoor/gates.ts`.

## Classic levels (1-30)

Levels 1-30 use the original Dragon Warrior experience and stat tables unchanged: 65,535 XP
reaches level 30.

## Paragon levels (31-720)

From level 31, every level counts as a Paragon rank (level - 30).

* **Stat growth:** base stats are level 30's stats times the growth curve
  `paragonGrowth(level) = 1 + (level - 30) / 60`. So stats are 2x at level 90 and 12.5x at 720.
  Each level-up shows its gains, as in the classic game.
* **XP curve:** `65535 + 1500 * rank + 12 * rank²`. Reaching level 720 takes 6,813,735 XP.
  Level-matched paragon content pays about a sixth of the XP to the next level per fight, all the
  way up.
* **Mastery points:** one every 5 ranks plus one every 20 ranks, spent in CHARACTER > CLASS & JOBS.
* **Titles:**
  * "Paragon N" every 10 ranks
  * the name of each tier on reaching it
  * "The Undimmed Lantern" at 720
* **Older saves:** heroes who reached levels past 30 before stat growth existed receive the missing
  stats the next time they load (`Extended.catchUpParagonStats`).

## The twelve tiers

| Tier | Name | Levels | XP to reach | Base STR / AGI / HP / MP at the tier's last level |
|---|---|---|---|---|
| 1 | Wanderer | 1-60 | 0 | 210 / 195 / 315 / 300 |
| 2 | Lanternbearer | 61-120 | 123,567 | 350 / 325 / 525 / 500 |
| 3 | Pathfinder | 121-180 | 301,407 | 490 / 455 / 735 / 700 |
| 4 | Ember Knight | 181-240 | 565,647 | 630 / 585 / 945 / 900 |
| 5 | Shieldwarden | 241-300 | 916,287 | 770 / 715 / 1155 / 1100 |
| 6 | Highblade | 301-360 | 1,353,327 | 910 / 845 / 1365 / 1300 |
| 7 | Starward | 361-420 | 1,876,767 | 1050 / 975 / 1575 / 1500 |
| 8 | Dawnlord | 421-480 | 2,486,607 | 1190 / 1105 / 1785 / 1700 |
| 9 | Mythbound | 481-540 | 3,182,847 | 1330 / 1235 / 1995 / 1900 |
| 10 | Ascendant | 541-600 | 3,965,487 | 1470 / 1365 / 2205 / 2100 |
| 11 | Eternal | 601-660 | 4,834,527 | 1610 / 1495 / 2415 / 2300 |
| 12 | Legend of Aelmoor | 661-720 | 5,789,967 | 1750 / 1625 / 2625 / 2500 |

To see the level screen, open ADVENTURER (H) > CHARACTER > LEVEL. It shows:
* the current tier
* XP to the next level and a progress bar
* the next tier
* every tier's levels and base stats

PROFILE shows the tier too. The status box shortens big numbers, for example 5600K.

## Monsters that keep pace

Gatehall and Tower floors above content level 30 scale their monsters by the same
`paragonGrowth` curve as the hero: HP, strength, agility, experience and gold. A hero fighting
content of their own level therefore trades blows at about the same rate at level 50 as at 700.
Bosses and champions add their usual multiplier on top of that.

## Tower ascensions

The first climb of the Tower of Trials covers levels 2-91. After beating the floor-100 sentinel,
the tower guide (floor 1) offers the next ascension. It resets the Tower to floor 1, with every
floor 90 levels harder:

| Ascension | Content levels | Hero level to begin |
|---|---|---|
| 0 (first climb) | 2-91 | 1 |
| 1 | 92-181 | 80 |
| 2 | 182-271 | 170 |
| 3 | 272-361 | 260 |
| 4 | 362-451 | 350 |
| 5 | 452-541 | 440 |
| 6 | 542-631 | 530 |
| 7 | 632-720 | 620 |

Each ascension has its own sentinel flags (`tower:a3:40`, for example), so first-climb progress
and achievements are kept. Ascended sentinels carry the ascension number in their name. The
floor names read "TOWER OF TRIALS 40F A3".
