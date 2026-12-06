# Stats, gear power and effects

This page covers the stat overhaul. It adds primary attributes and their sub-attributes,
offence and defence ratings, conditional damage, resistances, crowd control, slot implicits,
slot enhancement from +0 to +100, and legendary gear powers. It builds on
[COMBAT_EFFECTS.md](COMBAT_EFFECTS.md) and [GEAR_STATS_ECONOMY.md](GEAR_STATS_ECONOMY.md).

In game, open it from **ADVENTURER (H) > CHARACTER > STATS & GEAR POWER**. That screen has the
stat sheet, the attribute breakdown, slot enhancement, legendary powers and slot implicits.
The older D20 ability scores (STR, DEX, CON...) are now under **D20 ABILITY SCORES**.

The designs, names and numbers here are original. The structure is the familiar ARPG/MMO one:
primary stats that feed secondary stats, damage "buckets", gear powers, and enhancement levels.

## Code

| File | What it holds |
| --- | --- |
| `src/app/dw/systems/stats.ts` | Every stat, with its unit, cap, family and description |
| `src/app/dw/systems/attributes.ts` | The six attributes and the sub-attributes each point grants |
| `src/app/dw/systems/slotStats.ts` | The implicit line and affix pool of each of the 12 slots |
| `src/app/dw/systems/slotEnhancement.ts` | Slot enhancement from +0 to +100 |
| `src/app/dw/systems/gearPowers.ts` | Legendary powers and their triggers |
| `src/app/dw/systems/effects.ts` | Buffs, debuffs, crowd control, dispel types and diminishing returns |
| `src/app/dw/systems/battleMath.ts` | How the stats change hits taken and dealt |
| `src/app/dw/GearMastery.ts` | Game state, menus and combat hooks for the above |

## Attributes and sub-attributes

Attribute points come from gear (implicits, affixes, enchants and enhancement), legendary
powers and buffs. The hero's own strength and agility are unchanged, so a new hero has exactly
the classic Dragon Warrior stats.

| Attribute | Each point grants |
| --- | --- |
| STRENGTH | +0.1 accuracy, +0.05 armour, +0.2% physical damage |
| AGILITY | +0.04% crit, +0.03% dodge, +0.03% haste |
| INTELLECT | +0.2% spell power, +0.5 max MP, +0.02% resist all |
| WILLPOWER | +0.15% healing, +0.25% overpower damage, +0.1% resource gain, +0.005% regen |
| STAMINA | +2 max HP, +0.1% fortify |
| FAITH | +0.2% holy damage, +0.05% saves, +0.05% tenacity |

Each attribute also lists which jobs use it as a main stat. The ATTRIBUTES screen shows this.

## Sub-stats by family

* **Offence:** accuracy, damage %, crit chance and crit damage, haste, lifesteal, elemental and
  physical/poison damage, spell power, **mastery** (multiplies the whole damage-% bucket),
  **versatility** (more damage dealt and half as much less taken), **overpower** (chance for +50%
  plus overpower damage), **armour pen** and **lucky hit** (the foe becomes vulnerable).
* **Conditional:** damage to vulnerable, crowd-controlled, injured (under 35%) or elite foes and
  to bosses; damage while healthy (above 80%); close (melee) or distant (bow, gun, staff) damage;
  and damage over time. Each of these is a separate multiplier, so spreading points across them
  is worth more than stacking one.
* **Defence:** armour, max HP, resist all, dodge, block, **parry**, damage reduction from close
  attacks, distant attacks and elites, **fortify** (15% less damage at or under that % of
  health), **barrier** (start each battle with a shield of that % of max HP), **tenacity**
  (shorter crowd control, and a chance to shrug it off), **regeneration** and HP on kill.
* **Resistances:** fire, cold, shock, shadow, holy and poison, each capped at 70%. The element of
  an enemy spell or breath attack is guessed from its name.
* **Utility:** max MP, magic find, gold find, XP, healing, **cooldown reduction** (spells cost
  less mana) and **resource generation** (fury fills faster).

## Equipment slots

There are 12 slots: weapon, body, off-hand, helm, gauntlets, greaves, cloak, belt, amulet,
ring, relic and artifact. Every item has an **implicit** line set by its slot that grows with its
tier (1-12). Its random affixes come from that slot's own **affix pool**.

| Slot | Implicit | Affix pool leans to |
| --- | --- | --- |
| Weapon | armour pen, overpower damage | attributes, damage, crit, overpower, conditional damage |
| Body | stamina, close DR | HP, armour, DR, fortify, thorns, resistances |
| Off-hand | block, elite DR | block, parry, barrier |
| Helm | tenacity, intellect | cooldown, tenacity, saves |
| Gauntlets | crit damage, strength | crit, overpower, lucky hit |
| Greaves | agility, fortify | dodge, tenacity, regen |
| Cloak | distant DR, shadow and holy res | resistances, dodge |
| Belt | stamina, HP on kill | HP, fortify, resource |
| Amulet | every attribute | attributes, versatility, mastery, spell power |
| Ring | crit, four resistances | crit, elemental damage, magic find |
| Relic | cooldown, resource | cooldown, resource, healing, find |
| Artifact | mastery, overpower | mastery, overpower, boss and elite damage |

Tempering and enchanting at the forge also offer the new stats (attributes, resistances,
overpower, conditional damage, mastery, versatility and more).

## Slot enhancement from +0 to +100

The enhancement level belongs to the **slot**, so it stays when you swap gear. A slot only
gives its bonus while it holds gear.

* Every level adds the slot's per-level stats. Every 10th level is a **milestone** that adds a
  bigger bonus (for example, the weapon slot gains +1% overpower and +2% armour pen).
* Each attempt costs gold and **enhancement stones**. You get stones in battle: a 35% chance
  from an ordinary win, and 3 from every boss.
* From +0 to +20 every attempt succeeds. After that, the chance falls to 25% at +100.
* A failure never loses a level. It adds a **failstack**, which raises the next chance by 2%
  until the next success.

## Legendary gear powers

Each slot can carry one imprinted power, for 250 gold. Powers unlock with hero level, and there
are two to four per slot. A power is either **passive** (stats while the slot holds gear) or
fires on a trigger:

* **hit**: fires on a hit.
* **crit**: fires on a critical hit.
* **kill**: fires when a foe dies.
* **hurt**: fires when you take damage.
* **battleStart**: fires when a battle begins.
* **lowHealth**: fires when your health drops under 35%, at most once a battle.

When a power fires it can put an effect on the foe or on you, deal extra damage, heal you, or
raise a barrier.

## Buffs, debuffs and crowd control

Effects now carry a **crowd control family** and a **dispel type**.

* **Crowd control:** frozen, chilled, rooted, feared, charmed, dazed, knocked down and taunted.
  These join the original stun, sleep, silence, slow, frostbite and fear effects.
* **Damage over time:** ignited, corroded, diseased, hemorrhage, holy fire and decay.
* **Debuffs:** exposed, enfeebled, hexed and drained.
* **Buffs:** unstoppable, empowered, berserking, fortified, lucky, invigorated, stealthed and
  overpowering.
* **Auras:** valor, warding and swiftness.
* **Diminishing returns:** within one battle, the 2nd control of the same family lasts half as
  long, the 3rd lasts a quarter as long, and the 4th is resisted. Tenacity shortens control on
  top of that.
* **Unstoppable** removes all control and makes its bearer immune to control.
* **Dispel types:** magic, curse, poison, disease, bleed and enrage. `EffectSet.dispel(type)`
  removes every effect of that type.
