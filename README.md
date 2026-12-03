
# Lanterns of Aelmoor

An original fantasy RPG in TypeScript, built on DragonWarriorJS (a recreation of Dragon
Warrior for the NES). Recover the twelve pages of the Ember Codex across twelve regions,
then end the long night in Duskmoor.

**Play:** https://arkansasio.github.io/Go-quest-/

What's in the game, and how the world and content are generated, is described in
[docs/AELMOOR_WORLD.md](docs/AELMOOR_WORLD.md). Highlights:

* A 200x160 overworld: 6 kingdoms, 12 regions, 90 zones, 270 sub-zones, 14 biomes, and a world
  map (M) with region, kingdom and zone views
* 178 enterable places across the zones: villages, towns, towers, caves, mines, crypts,
  catacombs, forts, ruins, temples, watchtowers, farms and camps
* 13 towns, 12 region dungeons with a tyrant and Codex page each, 12 lantern shrines, an ending
* A campaign of 66 acts: 12 base acts and 9 expansions of 6 acts, with 420 main and 1,272 side
  quests, plus optional D20 (SRD 5.2.1-style) combat rules ([docs](docs/CAMPAIGN_AND_D20.md))
* Item levels and combat power, with recommended power on all content
* Levels 1-720 in 12 named tiers, with stat growth all the way and monsters that keep pace
* Rifts and timed greater rifts (tiers 1-150), 90 zone bosses and 14 biome arch-bosses
* WoW-style professions (8 primary, 3 gathering), a forge for tempering, masterworking and
  salvage, a rune forge, and boonstones ([docs](docs/RIFTS_FORGE_PROFESSIONS.md))
* The Gatehall's 90 instances (30 dungeons, 30 raids, 30 trials) and a 100-floor Tower of Trials
  with 7 ascensions that reach level 720
* 296 weapons in 23 classes, cloth/leather/chain/plate armour, 15 armour sets, accessories,
  and a 12-slot equipment screen
* 104 monsters, 12 spells learned by level, battle backdrops per biome
* 60 skill cores with fusion, weapon mastery for all 23 classes, a day/night cycle with weather,
  6 nightly field bosses, daily contracts and a bestiary with collection bonuses
* Original tiles, character sprites, backdrops, chiptune soundtrack and sound effects, all
  regenerable from `tools/`
* Character creation (name, 15 races, 16 starting classes, 8 looks), 5 save slots, and a title
  menu with Continue / New Game / Load Game / Delete Game
* Rebindable hotkeys (K)

## The original DragonWarriorJS

![Build](https://github.com/bobbylight/DragonWarriorJS/actions/workflows/build.yml/badge.svg)
![CodeQL](https://github.com/bobbylight/DragonWarriorJS/actions/workflows/codeql-analysis.yml/badge.svg)

Like it says on the tin.  This reproduction will try to be as authentic as
possible, warts and all.

I'm trying to use the GitHub issue tracker to track bugs and what I'm working on next.
But in general, what's done is:

* Map loading, motion, moving in and out of towns
* Collision detection
* Conversations with NPCs
* Buying goods from a shop
* Opening doors if you have a key
* Battles (attack only)
* Sound

What's currently being worked on (half-baked):

* Staying overnight at an inn
* Magic outside of battle

# To test this out

```bash
npm install
npm run dev
# View http://localhost:5173
```

# Editing the Map Data
The game is mostly data-driven. The maps are stored in [Tiled](https://www.mapeditor.org/)
JSON files (currently generated in Tiled 1.11.1). These files
all live in `public/res/maps`. Besides the tiles for the map, these JSON files also define
objects such as NPCs, treasure chests, stairs, and warps (to other maps). They also all
have a `logicFile` property that references a file in `src/app/dw/mapLogic`. This file
contains the actual logic for the map (currently limited to just NPC conversations, but in
the future could contain events, etc.).

You can run `npm run doc` to generate documentation for the classes in the game, but it
might be easier just to reverse engineer things, e.g. starting with the `logicFile` files.

All Tiled maps define the same layers:

* `tileLayer` - The actual map graphics.  Constitutes most of what you see.
* `tileLayer2` (optional) - A second layer of tiles.  Used for the inside
  of buildings with roofs in towns.  Where there are roofed buildings,
  `tileLayer` will render the roof tile, and `tileLayer2` will render the
  inside of the building.  This layer is omitted when it isn't needed.
* `collisionLayer` - Dictates which tiles are solid and which aren't.
  This layer is currently used for both `tileLayer` and `tileLayer2`.
  Solid tiles can be rendered with the `collision` tileset by entering
  a debug key combination in the game.
* `warpLayer` - A layer containing objects of `type` `warp`.  `warp`s are
  used to travel from map to map, and require the following custom
  properties:
  * `map` - The map to warp to
  * `row` - The row at which to place the hero
  * `col` - The column at which to place the hero
  * `dir` (optional) - The direction the hero should face.  Should be one
    of `north`, `east`, `south`, or `west`
* `npcLayer` - A layer containing objects of `type`s `npc`, `talkAcross`
  and `door`.
  * `npc` objects should have the following custom properties:
    * `type` - One of the values in [NpcType.ts](src/app/dw/NpcType.ts).
    Case is ignored.  The `name` property of each `npc` is used as a lookup
    for the NPCs conversation (see below).
    * `wanders` - Either `true` or `false`, depending on whether you want the
    NPC to move
    * `dir` (optional) - The direction the NPC should initially face.  Should
    be one of `north`, `east`, `south`, or `west`.  Note you don't usually
    need to set this unless `wanders` is `false` and you want them to face a
    direction other than `south`.
  * `talkAcross` is an object type in `npcLayer` used to mark solid tiles the
    hero should be able to talk over, such as tables to chat with a merchant.
    Objects of type `talkAcross` currently have no custom properties.
  * The `door` object type denotes a door that can be opened with a key.
    They have the following custom properties:
    * `replacementTileIndex` - The tile that should replace the door tile once
      the door has been opened.
* `enemyTerritoryLayer` (optional) - If defined, this layer describes enemy
  groups.  A non-empty tile type denotes an enemy group that the hero may
  randomly fight when stepping in it.  If this layer does not exist, no
  random battles occur in the map (e.g. in towns).

The Tiled project lives in `public/res/maps`.

# Editing NPC Conversations
NPCs as defined in `npcLayer` above have their conversations defined in "map
logic" files that live in
[src/app/dw/mapLogic](src/app/dw/mapLogic).
There is one map logic file per map.  They all follow the same pattern.  Essentially, an object maps
each `npc`'s `name` property to a generator function that returns the
[NpcText](src/app/dw/mapLogic/MapLogic.ts#L33)
(i.e., the conversation that NPC will have with the hero) for that NPC. This function is passed the
`game` instance so that it can dynamically return different values depending on how far along the
player is.

The `NpcText` itself can be simple or complex, depending on how complex the NPCs conversation
with the hero should be. Essentially, it can be:

* A string, in which case the NPC says just that. This is the simple case
* An array of strings, in which case each string is rendered, but the user
  has to press a key to advance the conversation between each string
* An array containing a mixture of strings and
  [ConversationSegmentArgs](src/app/dw/ConversationSegment.ts#L49), which allow for
  logic in a conversation (question/answer, give/take money, etc.).  This type
  of conversation data is complex, but should be pretty understandable by reading
  the code what is possible and what each property does.
* A `ConversationTemplate`, which is just shorthand for common conversation types.
  It saves us from having to duplicate the purchasing/conversation logic in each
  map. This is used for things like innkeepers and merchants.

