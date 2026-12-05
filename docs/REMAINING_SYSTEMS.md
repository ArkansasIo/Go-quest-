# Combat arts, gear tiers, specializations, guild operations, chat box and HUD (1.12.0)

Several design pages describe features from an earlier plain-JavaScript version. These are the
ones the TypeScript game was still missing, built into the game.

## Combat arts (`aelmoor/combatArts.ts`, `GearProgress.ts`)

* **36 arts:** 18 physical and 18 casting, unlocking from level 1 to 100.
* **Groups:** each job reaches two art groups (blade, brute, agile, arcane, divine, primal or
  shadow).
* **Loadout and battle:** equip up to 4 in COMBAT & PROGRESS > COMBAT ARTS. In battle they
  appear under SKILL as `NAME ART` and can go on the skill bar. They recharge over a few turns
  instead of being once per battle.
* **Riders:** bleed, burn, stun, slow and the like. Execute arts double damage below half
  health, drain arts heal thee, and nova arts are big heals.

## Job specializations (`aelmoor/specializations.ts`)

* Every one of the 29 jobs has two specializations, chosen from level 10.
* Each gives a passive and a signature: combat arts of one group deal 20% more.
* Changing specialization is free in any town.

## Gear tiers and rank stars (`aelmoor/gearTiers.ts`)

* **Tiers:** item level sets one of 23 tiers, from CRUDE (1) to DAWNFORGED (670). Each tier adds
  implicit stats by slot: weapon, armour or trinket.
* **Tier powers and guards:** a weapon's tier power can afflict the foe when thou dealest
  damage, with an 8% + 0.6% per tier chance. Armour's tier guard (fortify, regen, thornskin,
  barrier or bless) can trigger when thou art hit, with a 6% + 0.5% per tier chance.
* **Rank stars:** each worn slot takes up to 12 stars. The rank band (F to SSS) follows item
  level. Stars 1-5 always succeed; from the 6th, a failure costs a star.
* **Gear details** show the tier, the stars, a 4-digit gear level and a 6-digit power level.

## Guild operations (`aelmoor/guildOps.ts`, `GuildOps.ts`)

These are under GUILD > OPERATIONS.

* **War:** declare war on one of five rival guilds for 500 gold from the guild bank. The war
  lasts three days.
  * Every fight scores: 1 a kill, 15 a boss, 20 a keystone, 25 a battleground and 60 a siege.
  * Thy guildmates add a daily share on top.
  * A win pays guild XP and bank gold.
* **Calendar:** five weekly guild events (raid night, crafting circle, grand hunt, tourney and
  war muster), each giving a bonus while it runs, on local time.
* **Upgrades:** five upgrades with 5 ranks each, bought from the guild bank. Their bonuses
  apply to every member.
* **Audit log:** wars, upgrades and declarations are written to the guild log.

## Chat box (`ChatBox.ts`, `aelmoor/chatRules.ts`)

* **Opening:** press **/** to open it. It can also be toggled in INTERFACE & STORY.
* **Frame:** it can be dragged, resized, and reset with a double-click on the title bar. It
  fades when idle.
* **Channels:** sticky channels (say, party, trade, lfg and guild). Click the label to change
  channel.
* **Live switching:** typing `/p `, `/g ` or `/w NAME ` at the start of the box switches
  channel.
* **Whispers:** `/w NAME message` whispers, and `/r` replies. Click a name in the log to
  whisper that player. A WHISPERS tab marks unread whispers.
* **Other commands:** `/who`, `/roll`, `/clear` and `/help`.
* **Keys:** UP and DOWN step through the last 40 lines sent; TAB completes commands and names.
* Chat is sent over the multiplayer link and also shows the realm and multiplayer log.

## Hero tags and the modern HUD

* **Hero tags:** every hero gets a tag (`ASH#4821`), unique across this browser's saves. It is
  shown in INTERFACE & STORY and on the HUD.
* **Modern HUD** (`ModernHud.ts`): an optional panel beside the canvas showing the tag, level,
  HP, MP and XP bars, gold, location, party frames and the tracked quest. Turn it on in
  INTERFACE & STORY.

## Fixes

* **Blocked spawn:** NPCs added to hand-made maps are never placed where they would cut off part
  of the map. A new NPC had boxed in the spawn in Brecconary.
* **Text boxes:** the controller layer no longer takes keys (such as Escape) away from text
  boxes.
