# Backlog systems (1.9.0)

All 49 items from the feature backlog (the gaps against WoW, Throne and Liberty and Diablo IV)
are in the game. They live in four pure modules with tests and four controllers:

| Part | Pure module | Controller | Menu |
| --- | --- | --- | --- |
| 1. Combat, progression, items | `aelmoor/combatPlus.ts` | `CombatPlus.ts` | CHARACTER > COMBAT & PROGRESS |
| 2. Endgame and world | `aelmoor/endgame.ts` | `Endgame.ts` | ENDGAME & WORLD |
| 3. Social, multiplayer, economy | `aelmoor/social.ts` | `Social.ts` (+ `Multiplayer.ts`) | SOCIAL & ECONOMY |
| 4. Interface, platform, story | `aelmoor/interfaceKit.ts` | `UiSystems.ts` | INTERFACE & STORY |

Every controller keeps its state on the story (`story.combatPlus`, `story.endgame`,
`story.social`, `story.ui`), so it saves with the hero. Each one adds its passive bonuses
through `DwGame.externalMods()`.

## 1. Combat, progression and items

* **Skill bar:** 8 slots for job/racial abilities, school spells and classic spells. In battle,
  keys **1-8** cast them. Skills rank up with use, to rank 5 (+8% power per rank). The rank
  boosts all damage the skill deals.
* **Weapon swap:** set a second weapon. While carried, its family adds half its bonus. **Q** in
  battle swaps weapons as a free action, and the next hit deals 30% more.
* **Paragon board:** one point per 4 levels past 60. There are five boards of 20 nodes each
  (normal, magic, rare and legendary); the other boards open once the starting board has 10
  nodes. Each board has a glyph socket. The 10 glyphs drop from keystone dungeons and level up
  to 21.
* **Legendary aspects:** salvaging Legendary (rarity 6) or better gear extracts its slot's
  aspect into the codex (25 aspects). Imprinting an aspect on a slot costs 400 gold.
* **Item traits:** each slot has a trait from level 0 to 5. Raise it by feeding copies of the
  worn piece.
* **Difficulty tiers:** six tiers, from Adventurer to Torment III, unlocked by level. Each tier
  makes every foe tougher and adds XP, gold and magic find. This is separate from the
  instance-only WORLD TIER.
* **Talent loadouts:** three saved talent specs. Switch between them in towns.
* **Class mechanics:** 8 archetypes mapped from the 29 jobs: combo points, rage, minions,
  arcane charges, holy power, spirit boons, bulwark and hunter focus. Each action builds a
  charge, and at full the mechanic fires. The charges show on the battle screen.
* **Elixirs and incense:** one of each at a time. Each lasts a set number of fights.
* **Damage numbers and combat log:** floating numbers for both sides (blue for damage from a
  co-op ally) and the last 60 log lines.
* **Hardcore:** chosen at level 1 only. A death deletes the save (arena duels excepted).

## 2. Endgame and world

* **Keystone dungeons:** 6 dungeons, each with 4 packs and a boss, against a real-time timer.
  Weekly affixes rotate. Finishing well inside the timer raises the key by 2, in time by 1,
  and over time lowers it by 1. Runs drop gear and glyphs.
* **Raid, THE SUNDERED CITADEL:** 5 bosses in order, on 4 difficulties (Story, Normal, Heroic,
  Mythic). Each boss locks for the week (reset on Tuesday). The final boss gives a title.
* **Weekly vault:** three rows (dungeons, raid, world) with 9 slots. Slots filled this week
  open after the reset.
* **Bloodtide:** for 45 minutes of every even real-world hour, overworld victories give
  cinders. Spend them on coffers.
* **The Gauntlet:** endless waves, each 12% stronger, with a champion and a chest every 5th
  wave. Thou healest 25% between waves.
* **Shrines:** a 6% chance after an overworld fight. A shrine gives one of six buffs for a few
  fights.
* **Strongholds:** 6, one per region, each taken in 3 stages. Liberating one gives a permanent
  boon.
* **Battlegrounds:** 3 maps. Thou fightest the rival champions while the allies are
  simulated. Matches give honor, a rating and PvP ranks, and honor buys gear.
* **Weather in combat:** the overworld weather changes elemental damage, accuracy and dodge.
* **Holidays:** 7 festivals on the real calendar. Each has a bonus, a daily task, tokens, a
  title and treats.
* **World quests:** 4 a day: three slay quests and one elite.
* **Flight master:** fly between visited towns for gold.
* **Shapeshift forms:** Bear, Cat, Moonkin, Wolf and Wyrm. Shifter jobs know all of them;
  other jobs buy tomes. **F** in battle cycles forms.

## 3. Social, multiplayer and economy

These parts need a friend connected through MULTIPLAYER:

* **Trade window:** both players add items and gold, both lock, and the swap happens on each
  side. Any change unlocks both sides.
* **Co-op battles:** when a partied friend starts a fight, thou canst join the same foe. Each
  side's damage is sent over the link and lands on the other's enemy.
* **Chat channels and whispers:** /say, /party (sent to the party only), /trade, /lfg, /guild
  and private whispers.
* **War mode:** toggled in towns. It gives +10% XP and gold, and players in war mode can attack
  each other.
* **Group finder:** list thyself by role and activity, invite players who are listed, or form
  a quick group of NPC heroes.
* **Auction house:** daily NPC listings plus listings from connected players (the buyer pays,
  and the seller confirms). Thine own listings can also sell after fights. Sales pay out
  minus a 5% cut.

These parts are simulated or local:

* **Guild siege:** once a week, take the gate, walls and keep of a castle. Thy guild's
  simulated strength decides whether the line holds. A held castle gives a boon and daily
  tax.
* **Profession specializations and crafting orders:** 3 daily orders pay gold and renown.
  Renown gives specialization points at 50, 200 and 500, with two specializations per
  profession.
* **Pet expeditions:** send pets out for real-time minutes. They return with gold, materials
  and pet XP.
* **Mercenaries:** 4 hirable companions who join the party. Their rapport grows each fight and
  unlocks bonuses.
* **Account-wide progress:** heroes, titles, pets and forms are shared across saves through
  localStorage. Veteran heroes add an XP and gold bonus. CLAIM SHARED UNLOCKS copies them into
  the current hero.
* **Pet battles:** thy three best pets against 5 trainers, with ATTACK, SPECIAL or GUARD.
* **Follower missions:** recruit up to 6 followers with traits and send them on timed daily
  missions. Having the counter trait raises the success chance.

## 4. Interface, platform and story

* **Quest tracker and markers:** up to 3 quests at the top left (pin them in the tracker
  menu), with an arrow and distance to the next objective. **Y** toggles the tracker.
* **Minimap:** the overworld in biome colours, with towns, dungeons, the hero and quest
  markers. **N** toggles it.
* **Item compare and loot filter:** gear DETAILS compares item level, attack, defense and
  stats with what is worn. The loot filter sells drops below a rarity on the spot; set pieces
  are always kept.
* **Controls and gamepad:** add a second key for up, down, left, right, confirm, cancel and
  start. Standard gamepads work: the D-pad or left stick moves, A confirms, B cancels and
  START or Y opens the menu.
* **Save export and import:** a text code (with a download). Importing puts the save in a free
  slot.
* **Tutorial:** 10 one-time tips triggered by play. They can be turned off or replayed.
* **Stories and choices:** 7 moral tales with 2-3 choices each. Choices move thy alignment,
  which grants radiant power on one side and necrotic power and life-steal on the other.
* **Cutscenes:** illustrated, typewritten scenes at the start and at levels 10, 20 and 30.
  They can be replayed from the menu.
* **Appearance editor:** hero look, an aura under the hero, renaming, and the wardrobe and dyes.
* **Photo mode:** **O** hides the HUD. Six colour filters, and a screenshot download.
* **Lore codex:** 27 entries unlocked by level, places visited, foes slain and story flags.
* **Languages:** menus in English, Spanish, French, German and Portuguese. About 100 common
  menu words are translated; story text stays in English.
