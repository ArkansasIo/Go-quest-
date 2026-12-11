# Combat systems

Turn-based command combat is the active encounter system. Battles use a classic RPG command flow: the player selects an action, the party and selected abilities resolve, then surviving enemies take their turn. The battle scene retains the game's illustrated enemy and party presentation.

Core files:
- `src/app/dw/BattleState.ts`: encounter lifecycle, command resolution, enemy turns, campaign rewards, status effects, equipment and boss/raid progression
- `src/app/dw/BattleCommandBubble.ts`: battle command selection and input
- `src/app/dw/EnemyAI.ts`: enemy action selection and combat behavior
- `src/app/dw/systems/battleMath.ts`: damage, critical hits, mitigation and equipment interactions
- `src/app/dw/systems/effects.ts`: buffs, debuffs and conditions
- `src/app/dw/aelmoor/encounters.ts`: authored boss mechanics, phases and encounter effects

## Turn sequence

1. Select a command: Attack, Magic, Skills, Items, Defend or an available class/gear ability.
2. Resolve the hero's action using the existing accuracy, critical, resistance, armor and status-effect rules.
3. Resolve party and companion support actions where applicable.
4. Resolve enemy actions, including boss mechanics and status effects.
5. Advance defeat, victory, loot, experience, gold, quest, raid and instance progression.

## Encounter content

- **Party combat:** party members and companions contribute through the established group and support systems.
- **Abilities and spells:** class abilities, combat arts, spell schools, weapon effects and consumables remain available through command selection.
- **Boss mechanics:** phases, barriers, drains, charges, interrupts, enrage and crushing attacks remain connected to encounter resolution.
- **Instances:** dungeons, raids, trials, towers, rifts and world-boss encounters continue to use the same battle lifecycle and reward hooks.
- **Progression:** damage, critical hits, weapon procs, status effects, loot, XP, gold, quests and encounter completion continue through canonical battle hooks.
- **Rulesets:** Classic and D20 damage rules remain selectable independently of the turn-based battle mode.

## Save compatibility

New campaigns default to `turn`. Existing saves with `action` or `realtime` combat settings are normalized to `turn` when combat settings are read. Character data, equipment, story flags and progression are preserved.

## Stances

| Stance | Effect |
|---|---|
| Balanced | none |
| Aggressive | +15% damage dealt, 15% less resistance |
| Defensive | -15% damage dealt, +20% resistance |

## Fury and Ember Burst

Fury fills from damage dealt and taken. At 100, Ember Burst becomes available through the class ability flow and applies its damage/effect package through the canonical combat resolver.

## Buffs, debuffs and conditions

Turn-based effects advance as battle actions resolve. Burning, venom, frostbite, bleeding, weakness and shock remain available where enemy and ability rules apply.

## Legacy action modules

The former action arena modules remain in the source tree for compatibility and future reference, but standard encounters no longer instantiate or update them. The active BattleState path is the turn-based command flow.
