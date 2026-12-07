# Lanterns of Aelmoor — Game Design Document

- **Genre:** fantasy role-playing adventure
- **Platform:** web browser
- **Engine:** Arklight Engine, built on DragonWarriorJS
**Status:** evolving game design; implementation details belong to the code and the current
[world guide](AELMOOR_WORLD.md)

## High concept

When the sun fails over Duskmoor, the Ember Codex is scattered across Aelmoor. The player
becomes an adventurer carrying one of the last working lanterns. They must cross a world
falling into darkness, recover the twelve Codex pages from twelve regional tyrants, and bring
the journey to its conclusion in Duskmoor.

**Player promise:** set out from a safe village, discover what lies beyond the road, grow
stronger through hard-won victories, and see the world respond as the campaign advances.

## Design pillars

1. **A readable classic adventure.** Overhead exploration, clear routes, concise dialogue, and
   command-driven encounters keep the fundamentals approachable.
2. **A world that rewards curiosity.** Towns, landmarks, hidden items, side activities, and
   optional challenges give players reasons to leave the main road.
3. **Progress with a purpose.** Character growth, equipment, spells, and collected Codex pages
   connect moment-to-moment play with the larger campaign.
4. **A cohesive lantern-lit identity.** The setting, pixel-inspired presentation, music, and
   interface support a warm world at the edge of a spreading darkness.
5. **Flexible play.** Keyboard, gamepad, mouse, and touch input plus configurable controls and
   accessibility settings let players choose how to play.

## Audience and play experience

The game is for players who enjoy retro role-playing games, exploration, tactical preparation,
and a guided fantasy story. It is designed to work in short visits as well as longer
campaign sessions. Important objectives are introduced through dialogue and the Codex, while
optional locations and systems offer additional depth.

## Core gameplay loop

```text
Prepare in a settlement
        ↓
Choose a destination and explore
        ↓
Talk, search, complete objectives, and fight
        ↓
Earn experience, currency, and equipment
        ↓
Recover, improve the adventurer, and continue
        ↓
Defeat a region tyrant and recover a Codex page
```

The loop alternates between safe hubs and dangerous routes. The player learns about nearby
places from inhabitants, chooses when to explore optional content, and returns to services
to recover or improve their character.

## Campaign and world

The opening takes place in Elderwood. The campaign sends the player through twelve regions,
each with a local identity, escalating challenges, and a tyrant guarding one page of the
Ember Codex. The Dusk Bridge and the final confrontation are gated by campaign progress.

The world map supports regional navigation and discovery. Towns provide services and
conversations; caves, towers, and dungeons provide combat, treasure, and campaign objectives.
The [world guide](AELMOOR_WORLD.md) is the source for current region names, locations, map
structure, and implemented content.

### Narrative themes

- Keeping hope alive through community and small acts of courage
- Choosing what to protect as familiar places change
- The difference between containing darkness and understanding it
- An adventurer's growth from a local newcomer to a figure who can challenge the Dusk King

## Player and progression

Players create an adventurer by choosing a name, race, starting class, and appearance. During
the campaign they improve through experience and level growth, equipment, spells, skills, and
other unlockable systems. The intended progression rhythm is:

1. Learn a region's threats and find the route to its key locations.
2. Gain enough strength and resources to face deeper challenges.
3. Defeat the region tyrant and receive a meaningful campaign reward.
4. Use new abilities and knowledge in the next region.

The exact starting options and progression systems are documented in the
[world guide](AELMOOR_WORLD.md) and implemented in `src/app/dw/aelmoor/` and related game
systems.

## Encounters and challenge

Combat is presented through a dedicated battle state. Players select actions from the game's
combat interface, using their available attacks, spells, items, and abilities. Enemies and
bosses create different preparation and equipment demands. The game also offers a real-time
combat mode; see [Controls](CONTROLS.md) for its in-game setting and input.

Challenge should come from understanding the encounter, using the character's tools, and
making progress through the world—not from hiding essential instructions or blocking the
player without a way to recover.

## Presentation and interaction

- The game runs in a browser and renders through a canvas-based game engine.
- Keyboard is the baseline input; gamepad, mouse, and touch are also supported.
- Menus and dialogue are designed for readable, direct interaction.
- The game includes configurable bindings and accessibility options; see
  [Accessibility](ACCESSIBILITY.md).
- Music and sound support the mood of the title screen, regions, and encounters.

## Persistence

The game supports multiple character save slots in browser storage. Save management, loading,
deletion, and account/realm-related data are implemented in the game runtime. The current save
format and behavior are defined by `src/app/dw/AdventureLog.ts`; avoid documenting planned
server persistence as shipped functionality.

## Scope and implementation status

This GDD communicates the intended player experience; it is not an authoritative feature
checklist. Use the code, tests, and current [world guide](AELMOOR_WORLD.md) to verify specific
behavior. Several other files in `docs/` are design notes inherited from earlier project
iterations or describe proposals. They are not guarantees that those features exist in the
current build.

## Success criteria

- A new player understands the central goal and can start exploring without outside help.
- Regional exploration, character growth, and Codex recovery reinforce one another.
- The player can complete the main campaign through clear and fair progression.
- Core play is practical across supported input devices and accessibility settings.
- Documentation describes implemented behavior honestly and distinguishes ideas from shipped
  systems.
