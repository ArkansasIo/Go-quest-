# World systems

This covers boss mechanics, world events, the WANTED board, faction services, guilds,
housing, the mailbox and the adventure journal. All of it runs in the browser and is kept in
the save file. The other adventurers (guildmates, event helpers) are simulated.

Where to find each system, from the ADVENTURER menu (ENTER):

- **WORLD & TRAVEL** → WORLD EVENTS & WANTED, and ADVENTURE JOURNAL
- **GUILD, HOME & MAIL** → GUILD, HOUSING, MAILBOX and FACTION SERVICES

## Boss mechanics

Every boss gets mechanics chosen from its name, so the same boss always fights the same way.
Field, region and zone bosses get 2 mechanics, arch-bosses and raid bosses get 3, and the
Dusk King gets all 6. The battle screen shows the boss's state above it (for example PHASE 2,
ENRAGE IN 3, BARRIER 40 or CHARGING!).

| Mechanic | What it does | How to answer it |
|---|---|---|
| PHASES | +15% strength at 66% and again at 33% health | Save Ember Burst for the last phase |
| ENRAGE | +50% strength after 10 turns (12 for arch and raid bosses, 14 for the Dusk King) | Burst it down before the timer |
| CRUSHING BLOW | Spends a turn gathering power, then strikes for 2.5x | GUARD on the strike (you take 35% of it), or stun it while it charges |
| BARRIER | At half health, a barrier worth 15% of its max health | Weapon hits, skills and the party's strikes go into the barrier; spells, damage over time and thorns pass through it |
| LIFE DRAIN | Heals for 30% of the damage it deals | Guard and keep your health high |
| FRENZY | Below 25% health, +10% damage each turn | Healers, get ready for the end |

In group fights, a standing tank takes the crushing blow instead of you.

## World events

The in-game day is split into six 4-hour windows. About two windows in three bring an event
to one region:

| Event | Goal | Foes in that region | Rewards |
|---|---|---|---|
| INVASION | Defeat 15 | +30% strength, twice as many fights | x1.2 |
| RIFT STORM | Defeat 10 | +50% strength | x1.5 |
| CARAVAN | Defeat 8 | Normal strength, more fights | x1 |
| TREASURE RUSH | Gather 6 | Fewer fights | x1 |
| BLOOD MOON | Defeat 12 (night windows only) | +60% strength, twice as many fights | x1.8 |

- **Shared goal:** other adventurers chip in, so the goal fills faster than you could fill it
  alone.
- **Payout:** gold, XP and Valor, based on your share of the goal: GOLD for half or more,
  SILVER for a quarter or more, BRONZE otherwise.
- **Extras:** the guild gets XP and a thank-you letter with Valor arrives in your mailbox.
- **Notice and schedule:** when an event starts, a status line and a sound announce it. The
  SCHEDULE screen shows the next four events.

## WANTED board

Three named elites are posted each day, each in a region near your level. Each fight in that
region has a 1-in-10 chance of being the target. A target is 1.8 to 2.4 times stronger than
its base monster. Defeating it pays gold, XP and 8 Valor, and counts toward the guild's
bounty goal.

## Faction services

- **Reputation from fighting:** each victory in a faction's region gives 8 reputation, or 60
  for a boss. Kill reputation stops at Revered; quests and championing keep counting past it.
- **Tabards:** buy one from a faction's quartermaster once you are Friendly. While you wear
  it, every victory anywhere also gives that faction 5 reputation, or 40 for a boss.
- **Quartermaster goods:**

  | Standing | Goods |
  |---|---|
  | Friendly | Tabard, faction supplies |
  | Honored | Rare gear |
  | Revered | Mythic gear |
  | Exalted | A title, Divine gear |

- **Discounts:** town vendors take 5%, 10%, 15% or 20% off for Friendly, Honored, Revered or
  Exalted standing with the faction that holds the region.

## Guild

- **Founding:** costs 500 gold; pick from a list of generated names.
- **Recruits:** six new recruits are offered each day, up to 40 members. Members can be
  promoted from Initiate to Member, Veteran and Officer, demoted back, or removed.
- **Guild level:** goes up to 25. Guild XP comes from:
  - battles: 3, or 25 for a boss
  - world events: 40
  - weekly goals
  - your guildmates: each member adds guild XP every day (officers count double) and 4 gold to
    the bank, for up to 7 days you were away
- **Perks:** 12 perks unlock by guild level, covering XP, gold find, magic find, resistance,
  damage, crit and healing. They apply automatically.
- **Weekly goals:** three goals each week, such as slaying monsters, clearing instances,
  completing world events, crafting items or collecting bounties. Your guildmates help, and
  claiming a goal pays gold into the guild bank and to your mailbox.
- **Guild bank:** deposit or withdraw gold. Disbanding the guild returns the bank's gold to
  you.

## Housing

A house costs 1,200 gold, in any town or village. You then build and upgrade four rooms, each
up to level 3:

| Room | Effect |
|---|---|
| BEDROOM | Rest at home for free: full health and magic, plus WELL RESTED (+10% XP) for 5 fights per room level |
| GARDEN | Herbs every day; materials from level 2 |
| WORKSHOP | 2 crafting materials per level, every day |
| TROPHY HALL | +1% damage for every 5 bosses you have slain, capped at 3% per level |

Daily harvests build up for at most 3 days.

## Mailbox

Letters come from the guild, event organisers and others, sometimes with gold, Valor or
materials attached. Each attachment can be collected once. The mailbox holds 30 letters, and
the oldest collected letter is removed first. The hub menu shows a count of unread letters.

## Adventure journal

The journal has an entry for every dungeon, trial, tower and raid you can reach, plus each
arch-boss. An entry shows the boss's mechanics with tips for each role, the fight count,
group sizes, loot rarity bonuses, the first-clear chest, how often you have cleared it, and
the raid lockout.

## Code

All pure modules are tested: `encounters.spec.ts` and `worldSystems.spec.ts`.

- **Rules modules:** `aelmoor/encounters.ts`, `worldEvents.ts`, `guild.ts`, `housing.ts`,
  `mail.ts` and `factionServices.ts`
- **Game wiring:** `WorldEvents.ts` and `Community.ts`. Guild perks, WELL RESTED and the
  trophy hall join the stat pipeline through `Extended.externalMods`.
- **Menus:** `CommunityMenus.ts`
- **Battle hooks:** `BattleState.ts` (boss mechanics, barrier, drain, the encounter status
  line, and the victory hooks)
