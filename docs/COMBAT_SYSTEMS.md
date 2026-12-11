# Combat systems

The active combat implementation is a continuous, top-down action system inspired by the readable movement, directional attacks, enemy movement patterns and attack telegraphs of classic top-down action adventures. The reference repository was used to study architecture and gameplay concepts; this project implements its own TypeScript systems and does not copy ZQuest Classic GPL-3.0 source or assets.

Core files:
- `src/app/dw/systems/actionCombat.ts`: deterministic arena simulation, movement, attack arcs, dodge, guard, enemy AI and encounter events
- `src/app/dw/ActionBattle.ts`: input, sprite rendering, effects, boss hooks, party assistance, damage and victory/death integration
- `src/app/dw/BattleState.ts`: encounter lifecycle, campaign rewards, status effects, equipment and boss/raid progression
- `src/app/dw/systems/actionBoss.ts`: boss phases, barriers, drains, charges and enrage
- `src/app/dw/systems/effects.ts`: buffs, debuffs and conditions
- `src/app/dw/systems/battleMath.ts`: damage, critical hits, mitigation and equipment interactions

## Primary controls

| Input | Action |
|---|---|
| Arrow keys / WASD | Move in eight directions |
| Z / J / Space | Directional weapon swing |
| C | Heavy attack |
| V | Guard |
| X / K / Shift | Dodge dash with brief invulnerability |
| 1–4 | Equipped combat arts |
| H | Use a healing potion |

Gamepad movement is read through the shared input manager. The combat scene keeps the hero and enemies visible together from a top-down camera. Facing follows movement; melee attacks use a forward arc and can hit multiple foes. Heavy attacks have a larger sweep and a separate cooldown. Dodge is directional and briefly invulnerable. Enemy attacks telegraph their impact area before resolving, so the player can reposition or dodge rather than waiting for a turn.

## Encounter systems

- **Enemy movement:** melee enemies close distance; ranged enemies maintain space; pack members separate to avoid stacking.
- **Enemy attacks:** wind-up, target marker, strike and recovery phases create readable attack windows.
- **Combat arts:** equipped physical arts sweep an expanded area; casting arts select a nearby target and splash; nova arts heal.
- **Boss mechanics:** charges, barriers, drain, phase changes, enrage and crushing attacks use the action clock.
- **Party support:** companions contribute on a real-time cadence, while damage and healing still resolve through campaign systems.
- **Progression:** damage, critical hits, weapon procs, effects, Fury, loot, XP, gold, quests and encounter completion continue through the canonical battle hooks.
- **Accessibility:** reduced motion continues to suppress optional visual movement; UI scale and gamepad support remain available.

## Save compatibility

New campaigns default to `action`. Existing `turn` and `realtime` combat values are normalized to `action` when settings are read. This preserves character saves, gear, story flags and rewards while replacing the command-and-response battle flow.

## Stances

| Stance | Effect |
|---|---|
| Balanced | none |
| Aggressive | +15% damage dealt, 15% less resistance |
| Defensive | -15% damage dealt, +20% resistance |

## Fury and Ember Burst

Fury fills from damage dealt and taken. At 100, Ember Burst becomes available through the class ability flow and applies its damage/effect package through the canonical combat resolver.

## Buffs, debuffs and conditions

Effects tick continuously on the action clock. Damage over time, healing over time and expiration are advanced during the encounter rather than waiting for a command turn.

## Remaining map-world integration

The current encounter arena is a dedicated top-down combat scene. A later field-combat phase can move enemies and hitboxes directly onto the roaming map, sharing tile collision and world coordinates. This PR does not claim that full seamless field-combat integration is complete.
