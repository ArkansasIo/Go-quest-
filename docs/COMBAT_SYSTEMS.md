# Combat systems

The code is in these files:
* `src/app/dw/systems/combat.ts`: battle modes, stances, Fury and foe debuffs
* `src/app/dw/systems/actionCombat.ts` and `src/app/dw/ActionBattle.ts`: ACTION battles
* `src/app/dw/systems/effects.ts`: buffs, debuffs and conditions
* `src/app/dw/systems/d20.ts`: the D20 rules
* `src/app/dw/BattleState.ts`: the battle itself

Settings are in CHARACTER > COMBAT, or QUESTS > COMBAT SETTINGS.

## Turn-based combat

Every encounter uses the classic command-based battle flow. Old action-combat and active-time gauge
save settings are migrated to TURN-BASED automatically; no real-time action mode is selectable.

Choose commands from the battle menu:
- **ATTACK** — use the equipped weapon and resolve the attack against the current foe.
- **SKILL** — use class abilities, combat arts and other learned techniques.
- **SPELL** — cast an available spell using the character's resources.
- **ITEM** — use a healing item or other consumable.
- **DEFEND** — reduce incoming damage for the enemy response.

The hero, party members and enemies resolve their turns through the existing battle rules. Damage,
critical hits, D20 checks, status effects, equipment modifiers, boss phases, group scaling, loot,
experience and encounter rewards remain part of the shared battle engine. Bosses, raids, trials,
dungeons, towers and arena encounters use this same turn-based resolution.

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

Effects tick on the action clock (one authored duration unit = 1.5 seconds). Damage over time, healing over time and expiration are advanced continuously.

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
