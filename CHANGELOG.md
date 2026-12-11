## Unreleased

* **Top-down action combat becomes the only battle mode:** new and existing saves use the real-time action arena. Legacy turn-based and gauge settings are migrated automatically.
* **Directional combat feedback:** shields guard only attacks from the direction faced, and successful weapon hits apply knockback.
* **Weapon combo chain:** consecutive light attacks build a three-hit chain with rising damage and a larger finisher arc; heavy attacks act as wider area finishers and reset the chain.
* **Combat controls:** movement, weapon swings, heavy attacks, guard, dodge, combat arts and potions are documented for keyboard and controller play.

# Changelog

Lanterns of Aelmoor, by ArkansasIo. Built on the Arklight Engine.

## Unreleased

* **Realm server checks cloud saves:** a save must follow the game's rules (whole-number level
  1-720, enough XP for that level, gold and bag sizes in range) and the same hero can gain at
  most 5 levels plus one a minute between uploads. The slot list is read from the save itself.
* **Verified season claims:** the realm keeps its own copy of each account's season progress,
  capped by how fast the game can earn it, and checks weekly quests, event caches, pass tiers
  and (new) journey chapters against it. Ranking scores are worked out by the realm, not sent by
  the game. When the realm refuses a claim, the game no longer grants it locally.
* **Replay-safe economy:** auction listings, purchases, cancellations, proceeds and season claims
  accept an `Idempotency-Key`, so a retried request does not count twice. Every movement of gold,
  items and seasonal rewards goes into a hash-chained `ledger.log`; players can read their own
  entries and staff can verify the chain.
* **Auction house:** listed items must be small plain data, listings are rate-limited and the
  seller name is the signed-in account. The realm leaderboard cannot show a level above the
  account's best checked cloud save.
* **ACTION battles:** a third combat mode (COMBAT SETTINGS > MODE) for ARPG-style fights in
  real time: move freely, hold Z to attack, X to dodge, 1-4 for thy combat arts on cooldowns and H
  for a potion, against the foe and its pack. Foes telegraph their blows with red circles to step
  out of. Damage and rewards use the classic rules.
* **Scheduled server jobs:** the realm server runs its housekeeping on cron schedules (UTC):
  hourly backups, expired sessions, auction expiry every minute, season-close snapshots, old
  Idempotency-Keys, expired invites, a nightly audit/ledger chain check and the world-server
  registry. Each can be moved or turned off with `GBQ_CRON_<JOB>`; staff can list them and run
  one now. The MySQL backend deletes expired sessions hourly the same way.
* **World server** (`npm run server:world`): live worlds run on their own processes after the
  realm server. The realm hands out one-use signed join tickets and lists a world as online only
  while a world server reports it. The world server checks movement, shows each player the 7
  nearest players on their map (plus recent contacts), keeps say local, and routes direct
  messages anywhere in the world. In game: **MULTIPLAYER > JOIN A WORLD**.
* **Season claim history** for players and support (`GET /api/season/history`).
* **Realm server storage is crash-safe:** `realm.json` is synced to disk before it replaces the
  old file (also on shutdown), copied to `backups/` at start and by the hourly backup job, and a damaged file is
  kept aside and restored from the newest backup instead of being overwritten by an empty realm.
* **MySQL backend matches the game again:** cloud saves get the same rule checks and level-gain
  limit (new `hero_progress` table), season claims are checked against server progress (new
  `season_progress` table) in a per-account transaction, ranking scores are worked out by the
  server, `/api/season/progress` and `/api/season/history` exist, CORS allows `Idempotency-Key`,
  and expired sessions are deleted hourly. Existing databases gain the new columns at startup.
* **Magic Keys** cost 53 gold, and 83 in the remote cities. Map loading accepts Magic Key chests
  and names the map when chest or hidden-item data is bad. New lines for the Tantegel prison
  guard, prisoner and old man.

## 1.12.0

* **Combat arts:** 36 arts (18 physical, 18 casting) from level 1 to 100. Equip 4; they recharge
  over a few turns and sit under SKILL and on the skill bar.
* **Job specializations:** two for each of the 29 jobs, from level 10.
* **Gear tiers and rank stars:** 23 tiers by item level with implicit stats, tier powers and
  guards; up to 12 rank stars per worn slot (F to SSS); gear and power levels in gear details.
* **Guild operations:** wars against rival guilds, a weekly guild calendar, guild-bank upgrades
  and an audit log.
* **Chat box:** sticky channels, slash commands, whispers and replies, history, TAB completion
  and clickable names (press /).
* **Hero tags** (NAME#1234) and an optional **modern HUD** beside the game.
* **Fixed:** an NPC could box in the spawn in the starting town. NPCs are no longer placed
  where they would cut off part of a map.
* **Fixed:** the controller layer no longer takes keys away from text boxes.
* The design docs now point to the real TypeScript files.

## 1.11.0

* **World items of Yggdrasil:** the 78 world items are now in the game, six on each of
  thirteen worlds along the world tree. Hunt each one: find its signs, defeat its guardian, then
  return to its keeper. Only one hero per realm may hold each item. Every item has a
  world-class passive and a power (E in battle, once per fight): strike, aegis, bind, erasure,
  renewal or a daily transmutation. Spent consumables and the items of fallen hardcore heroes
  return to the world. Find them in the YGGDRASIL WORLD ITEMS menu, or ask the Yggdrasil
  Archivist in any town.

## 1.10.0

* **Accounts:** create an account, log in, or play as a guest from the title screen. Passwords
  are salted and hashed. Account settings cover renaming, changing the password, claiming
  guest saves and deleting the account. Account-wide progress is kept per account.
* **Realms, like an MMO's realm list:** six realms (Normal, PvP, RP, Hardcore and Seasonal) with
  their own rules, plus private realms by name. Each row shows live population and how many of
  thy characters are there. Characters belong to an account on a realm, and entering a realm
  joins its players.
* **The systems in the world:** an auctioneer, flight master, battlemaster, keystone warden, pet
  tamer, mercenary captain, mission steward, artisan, lorekeeper, barber and holiday herald in
  every town (some in villages too). Stronghold gates and the day's elite stand on the
  overworld.
* Placeholder NPCs now work: real lines, and merchants that sell supplies.

## 1.9.0

Every item of the feature backlog is in the game (docs/BACKLOG_SYSTEMS.md):

* **Combat & progress:** an 8-slot skill bar (keys 1-8) whose skills rank up with use; weapon
  swap (Q); a paragon board with glyphs; legendary aspects; item traits; six difficulty tiers;
  talent loadouts; class mechanics for all 29 jobs; elixirs and incense; floating damage
  numbers and a combat log; hardcore mode.
* **Endgame & world:** keystone dungeons with weekly affixes and a timer; a five-boss raid on
  four difficulties with weekly lockouts; the weekly vault; the Bloodtide; the Gauntlet;
  shrines; strongholds; battlegrounds with honor and rating; weather that affects combat;
  seven holidays; daily world quests; a flight master; shapeshift forms (F in battle).
* **Social & economy:** a trade window, co-op battles, chat channels and whispers, war mode, a
  group finder and auction listings, all over the multiplayer link; plus guild sieges,
  profession specializations and crafting orders, pet expeditions, mercenaries with rapport,
  account-wide progress, pet battles and follower missions.
* **Interface & story:** a quest tracker with objective arrows; a minimap; item compare and a
  loot filter; extra core keys and gamepad support; save export and import; a tutorial;
  moral choices with alignment; cutscenes; an appearance editor with auras; photo mode; a lore
  codex; menus in five languages.

## 1.8.0

* **Real multiplayer, no server:** connect browser to browser by swapping an INVITE code and a
  REPLY code (WebRTC), or open a local room across tabs. Up to four players.
* See other players on the map with name tags and emotes; chat; party up so each other's
  heroes fight beside you with their real stats; send gold; duel for arena rating.

## 1.7.0

* **Talent trees:** Offense, Defense and Utility, 5 tiers of 3 talents with 3 ranks each;
  points from levels; respec in towns.
* **Pets:** 40 collectible pets (common to legendary) from drops, eggs and the login calendar.
  The summoned pet follows thee on the map, levels to 25 and grants a growing bonus.
* **Wardrobe:** change thy hero look, dye armour and weapon glow (12 dyes), show another weapon
  class, hide the shield.
* **Gear loadouts:** save and swap four equipment sets.
* **Daily login calendar:** 28 days of rewards with streak bonuses.
* **Leaderboards:** six boards against simulated rivals.

## 1.6.0

* **90 spell schools** in 9 classes (Elemental, Divine, Shadow, Nature, Arcane, Mind, Blood,
  Celestial, Primal). Each school has an element, a primary stat, two substats and three
  spells (NOVICE, ADEPT, MASTER): 270 spells across 5 types (damage, healing, enhance, curse,
  control) and 22 subtypes.
* Attune up to three schools; their spells join the battle SPELL menu and cost MP. Casting
  levels a school from 1 to 30, unlocks its higher ranks, and grants its substats for good.

## 1.5.0

* **SKYREACH, the floating fortress:** an island castle drifting over the heart of Aelmoor,
  drawn in the sky with its shadow below. The sky anchor lifts thee up to 50 floors in five
  tiers (verdant, sunscorched, frozen, crystal, starfall), from level 16 to 720. Every floor
  has a sky-town (gatekeeper, inn, merchant, herald), open fields and a labyrinth with a
  guardian on the stairs up. Every tenth guardian is a tier lord with a title; floor 50 holds
  the Sky Sovereign.
* **18 world towers:** the tower instances now stand on the world map as spires with wardens,
  6-11 floors each and a boss on top.
* **125 material classes:** mineral, botanical, creature, arcane and refined classes, 5
  subclasses each, 5 grades each. They come from gathering, monsters and bosses; refine,
  transmute and forge gear from them in the new MATERIAL CODEX.

## 1.4.0

* **Boss mechanics:** every boss has 2-6 mechanics chosen from its name: PHASES, ENRAGE,
  CRUSHING BLOW (GUARD to take 35%, or stun it while it charges), BARRIER, LIFE DRAIN and
  FRENZY. Their state shows above the boss in battle.
* **World events:** invasions, rift storms, caravans, treasure rushes and blood moons come to
  one region at a time on the in-game clock. Each has a shared goal, with gold, XP and Valor
  paid by contribution tier.
* **WANTED board:** three named elites a day, each hiding in a region's fights, with bounties.
* **Faction services:** reputation from fighting in a faction's region, tabards to champion a
  faction anywhere, quartermasters with standing-gated gear and titles, and vendor discounts
  in the faction's towns.
* **Guild:** found a guild, recruit and rank members, level it to 25 for 12 perks, keep a
  guild bank, and finish weekly goals; guildmates earn XP while thou art away.
* **Housing:** a house in any town with a bedroom (rest and WELL RESTED), a garden and a
  workshop (daily materials) and a trophy hall (damage from bosses slain).
* **Mailbox** for rewards, and an **adventure journal** with every instance boss's mechanics,
  role tips, loot and lockouts.

## 1.3.0

* **Open-world party:** travel with up to three allies. They follow thee on the map with
  their own looks and gear, fight beside thee in every battle, and add 10% experience each.
  Foes grow tougher to match.
* **Group Finder:** a daily board of adventurers looking for a party (tanks, healers and
  damage dealers), plus thy hired companions. QUICK PARTY fills a balanced party at once.
* **Group content:** dungeons for 4 (or 6), trials and towers for 6 (or 4 or 12), and raids
  for 12 (or 6). The finder seats 1-2 tanks, 1-3 healers and the rest damage dealers around
  thy own role, with a ready check on item level.
* **Group battles:** tanks draw the foe's attacks, healers mend thee and the group, damage
  dealers strike every round, bosses cleave anyone who misses the mechanic. Allies can be
  knocked out; if all fall thou fightest on alone. The battle screen shows every member's
  health.
* **Rewards:** Valor for each clear, a need/greed roll on the boss's drop with better rarity
  in bigger groups, and adventurers who may become friends to invite again.
* The other adventurers are simulated: the game runs in the browser with no server.
* **Soundtrack:** 42 music tracks (31 new): a theme for each region, night and riding themes,
  port, mountain, desert and village towns, cave, crypt, ruin, ice, fire and sunken dungeons,
  the Gatehall, group dungeons, raids, trials, the tower and rifts, and battle themes for
  night, the arena, raid bosses, arch-bosses and the Dusk King. New tracks stream in after the
  title screen; a similar track plays until one has loaded.
* **Sound:** 24 new sound effects and 3 new jingles (level up, quest complete, achievement),
  cued by events and by menu messages.
* **Audio settings:** master, music and effects volume, mute, a Music Room of every track
  heard, and a sound test (ADVENTURER > AUDIO & MUSIC). Settings are kept in the browser.

## 1.2.0

* **Gear on the hero:** the map sprite now shows the worn weapon (shaped by weapon family:
  blades, heavy blades, axes and hammers, polearms, claws, bows, staves), the armour (metal
  by tier, shoulder plates from tier 6, a crest from tier 10, rarity trim) and the shield.
* **Menus:** every menu and submenu sizes itself to its longest entry. ENTER opens the
  ADVENTURER menu while walking and confirms in menus and dialogs, alongside Z.
* **Combat modes:** turn-based or real-time (active time battle), with gauges driven by
  agility and haste, three speeds and auto-battle.
* **Stances:** Balanced, Aggressive and Defensive.
* **Fury:** a gauge that fills in battle and unleashes EMBER BURST, which strikes for triple
  damage and cleanses debuffs.
* **Foe debuffs:** monsters inflict burning, venom, frostbite, bleeding, weakness or shock.
* **Battle display:** the time and Fury gauges, plus buffs and debuffs, are shown during battle.

* **Rarity:** grades 1-9 (Poor to Divine) on every gear piece, with a colour for each. Rarity
  scales stats, item level and price. Drops, crafts and vendor stock roll it.
* **Inventory:** a pack of 40-100 pieces, with a rarity filter and categories for items,
  materials, gems, runes, boonstones and supplies.
* **Bank and vault:** a Banker in every town and village. The bank pays daily interest, and
  the vault is shared across towns, with up to 6 tabs.
* **Vendors:** daily rarity-graded stock from weaponsmiths and armourers, item merchants with
  supplies and pack upgrades, selling, sell-all-Poor, and buyback.

## 1.1.1

* **Fix:** the game no longer sticks on "Loading..." in browsers that cannot decode a sound,
  such as Safari before 18.4, which has no OGG support. The engine's loader waited forever
  for any sound that failed to decode.
  * Sounds now load separately, using AAC (.m4a) copies where OGG is unsupported.
  * A sound that fails is skipped.
  * Sounds that are still loading after 15 seconds finish in the background.
* **Loading screen:** if loading stalls, the screen now names the files it is waiting for, and
  shows any startup error instead of hanging silently.

## 1.1.0

* **Weapon mastery:** levels 1-200 for every weapon class, a point tree (three branches,
  twelve nodes, 20 ranks each), specializations at 50, 100, 150 and 200, and a respec.
* **Trading:**
  * Valor from PvE content and Honor from the PvP arena, with a vendor for each and an exchange
  * a daily market stocked by simulated players, with listings, sales over time and a mailbox
  * trade codes for player-to-player trading
* **PvP arena:** eight daily rivals with stats matched to the hero, Elo rating, ranks from
  Bronze to Champion, and losses that are yields rather than deaths.

## 1.0.0

* **Branding:** ArkansasIo studio card and Arklight Engine splash, plus version and build info
  on the title screen, the ABOUT screen, the page footer and the console.
* **Campaign:** 66 acts: 12 base acts and 9 expansions of 6 acts. There are 420 main quests
  and 1,272 side quests, with a quest log and act titles.
* **D20 combat:** optional rules in SRD 5.2.1 style: attack rolls against AC, saving throws,
  advantage and a death save.
* **Power:** item levels, combat power, and recommended power on all content.
* **World map:** a biome view, category filters, a legend and place details. The 90
  instance gates now stand in the world.
* **Rifts:** normal and timed greater rifts, tiers 1-150.
* **Forge:** tempering, masterworking and salvage, plus a rune forge and boonstones.
* **Professions:** WoW-style, 8 primary and 3 gathering.
* **Bosses:** 90 zone bosses and 14 biome arch-bosses.

## 0.9.x (earlier work, merged in PR #3)

* **Levels:** levels 1-720 in 12 tiers, paragon stat growth and Tower ascensions.
* **Saves:** character creation, 5 save slots, Continue / Load / Delete.
* **World:** the Aelmoor world, with 6 kingdoms, 12 regions, 90 zones and 270 sub-zones.
* **Instances:** Gatehall instances and the Tower of Trials.
* **Gear and controls:** 12-slot gear, skill cores, weapon mastery, day and night, and
  rebindable keys.
