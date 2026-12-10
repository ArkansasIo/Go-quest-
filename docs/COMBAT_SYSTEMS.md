# Combat systems

The code is in these files:
* `src/app/dw/systems/combat.ts`: battle modes, stances, Fury and foe debuffs
* `src/app/dw/systems/actionCombat.ts` and `src/app/dw/ActionBattle.ts`: ACTION battles
* `src/app/dw/systems/effects.ts`: buffs, debuffs and conditions
* `src/app/dw/systems/d20.ts`: the D20 rules
* `src/app/dw/BattleState.ts`: the battle itself

Settings are in CHARACTER > COMBAT, or QUESTS > COMBAT SETTINGS.

## Action-first and active-time battles

COMBAT SETTINGS > MODE cycles ACTION and optional REAL-TIME. Legacy saves with TURN-BASED selected are migrated to ACTION automatically.

* **ACTION** (the default) is the primary battle system: movement, attacks, skills, guarding, dodging and enemy attacks all resolve continuously.
* **REAL-TIME** is an optional active-time gauge battle.
  * Gauges: thou and the foe each fill a time gauge (blue for thee, red over the foe). How fast
    it fills depends on agility against the other side's, on HASTE, and on slows (frostbite,
    slowed). Thou mayest act when thine is full; the foe attacks when its own is full,
    whether or not thou hast chosen.
  * Pausing: gauges stop while text is on screen.
  * Speed: SLOW, NORMAL or FAST, filling in 4, 2.6 or 1.6 seconds for an evenly matched
    fighter.
  * AUTO-BATTLE: the hero attacks whenever the gauge fills.
## Action mode

The battle opens as an arena seen from above. Nothing waits for thee.

| Key | Does |
|---|---|
| Arrows or WASD | Move (eight directions) |
| Z, J or SPACE (hold) | Light attack: a sweep in front that hits every foe it reaches |
| C | Heavy attack: slower, wider and stronger strike |
| V (hold) | Guard: reduce incoming strike damage while holding the stance |
| X, K or SHIFT | Dodge: a quick dash in the way thou facest; nothing can hit thee during it (1.1 s cooldown) |
| 1-4 | Thine equipped combat arts (COMBAT & PROGRESS > COMBAT ARTS), each on a real-time cooldown (1.5 s per authored cooldown unit) |
| H | Drink the best healing item in thy bag (Elixir 60%, Greater Herb 35%, Herb 20% of max HP; 4 s cooldown) |

* **Arts:** physical arts sweep a wider area in front (their strike multiplier, e.g. CLEAVE 140%).
  Casting arts land on the nearest foe within 6 tiles and splash those near it for 60%. Nova arts
  heal 25% of max HP. Arts with no strike (WARCRY and the like) are cast for their name.
* **The pack:** the foe brings lesser copies: one to three for ordinary fights, three for elites,
  two guards for bosses. Each has its own health bar (40% of the leader's, 15% beside a boss).
  Casters, archers, dragons and the like fight from range and back away when thou closest in.
* **Telegraphs:** a foe in reach marks the spot where thou standest with a red circle that fills
  up over 0.65 s. When it is full, the blow lands on anyone still inside. Step out or dodge.
* **Boss mechanics:** phases trigger at 66% and 33% HP; enrage triggers after 60 seconds; barriers absorb damage below 50% HP; life drain heals the boss from damage dealt; frenzy ramps below 25% HP; crushing attacks are telegraphed as large red circles and can be avoided by moving or dodging.
* **Damage and rewards** use the existing combat math: hits retain crits, overpower, weapon procs, legendary powers, D20 rolls, fury, status effects, equipment modifiers and resistances. Pack members have individual health and enemy AI. When the pack is defeated, the existing victory flow awards experience, gold, loot, quests and story rewards. Defeat and duel yield use their existing flows.
* **Status effects:** effects tick on the real-time clock; one authored duration unit equals 1.5 seconds. Damage-over-time, healing-over-time and expiration continue during action battles.
* **Screen:** health globe (left), mana globe (right), combo counter, boss phase/barrier state and action bar cooldowns.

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

Effects tick on the action clock (one authored duration unit = 1.5 seconds) or at the end of an active-time action, depending on battle mode. In ACTION, damage over time, healing over time and expiry are advanced continuously.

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
