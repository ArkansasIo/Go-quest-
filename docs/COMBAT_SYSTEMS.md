# Combat systems

The code is in these files:
* `src/app/dw/systems/combat.ts`: battle modes, stances, Fury and foe debuffs
* `src/app/dw/systems/effects.ts`: buffs, debuffs and conditions
* `src/app/dw/systems/d20.ts`: the D20 rules
* `src/app/dw/BattleState.ts`: the battle itself

Settings are in CHARACTER > COMBAT, or QUESTS > COMBAT SETTINGS.

## Turn-based and real-time battles

* **TURN-BASED** (the default) is the classic: thou choosest an action, then the foe acts.
* **REAL-TIME** is an active time battle.
  * Gauges: thou and the foe each fill a time gauge (blue for thee, red over the foe). How fast
    it fills depends on agility against the other side's, on HASTE, and on slows (frostbite,
    slowed). Thou mayest act when thine is full; the foe attacks when its own is full,
    whether or not thou hast chosen.
  * Pausing: gauges stop while text is on screen.
  * Speed: SLOW, NORMAL or FAST, filling in 4, 2.6 or 1.6 seconds for an evenly matched
    fighter.
  * AUTO-BATTLE: the hero attacks whenever the gauge fills.

## Stances

| Stance | Effect |
|---|---|
| Balanced | none |
| Aggressive | +15% damage dealt, 15% less resistance |
| Defensive | -15% damage dealt, +20% resistance |

## Fury and Ember Burst

* **Filling Fury:** the gold bar fills from damage dealt (60 points per foe's max HP) and damage
  taken (90 points per hero's max HP).
* **Ember Burst:** when the bar is full, SKILL offers EMBER BURST. It strikes for triple damage,
  leaves the foe VULNERABLE (+25% damage taken) and makes thee MIGHTY (+15% damage) for two
  turns, and cleanses every debuff and condition on thee. It can be used again whenever Fury
  refills.

## Buffs, debuffs and conditions

There are 35 effects (`effects.ts`):
* **Buffs:** bless, haste, regen, fortify, might, barrier, mirror, focus, frenzy, thornskin and more.
* **Debuffs:** burning, bleeding, venom, frostbite, shocked, weakened, vulnerable, sundered, slowed and doomed.
* **Conditions:** poisoned, blinded, stunned, paralyzed, asleep, silenced, marked and cursed.

Effects tick at the end of each turn: damage over time, healing over time and expiry.

**Where effects come from:** job and racial abilities, skill cores, supplies and weapon procs
apply them. Monsters now inflict a debuff that suits them, with a 20% chance per hit (30% for
bosses):

| Monster | Debuff |
|---|---|
| fire monsters | burning |
| scorpions, serpents, oozes | venom |
| frost monsters | frostbite |
| beasts | bleeding |
| undead | weakened |
| storm wisps | shocked |

**Display:** active effects show beside the battle, buffs in green and debuffs in red. The
foe's effects show above it.

## Rules layers

* **Classic Dragon Warrior damage**, with substats on top: damage %, crit, haste, dodge, block,
  lifesteal, thorns and resistances (`battleMath.ts`).
* **Optional D20 rules:** attack rolls against AC, saving throws and death saves
  (see [CAMPAIGN_AND_D20.md](CAMPAIGN_AND_D20.md)).
