# Weapon mastery 1-200 and trading

The code is in these files:
* `src/app/dw/aelmoor/mastery.ts`: mastery trees
* `src/app/dw/aelmoor/features.ts`: mastery levels
* `src/app/dw/aelmoor/trading.ts`: the trading rules
* `src/app/dw/Trading.ts`: trading in the game
* `src/app/dw/TradeMenus.ts`: the trade, arena and mastery menus

## Weapon mastery (Throne and Liberty style)

Each of the 23 weapon classes levels from 1 to 200 as the hero wins battles with it. Mastery
XP per win is half the monster's experience. The level curve is `30 x level²`, so level 200
needs 1,200,000 mastery XP.

* **Passive bonus:** +1% damage per level up to 30, then +0.5% per level, plus +1 attack every
  3 levels. Perks at levels 5-30 still apply.
* **Mastery points:** one per level, spent in that weapon's own tree. Find it under CHARACTER >
  WEAPON MASTERY, or under MASTERY in the codex.

| Branch | Tier 1 | Tier 1 | Tier 2 (10 pts) | Tier 3 (25 pts) |
|---|---|---|---|---|
| Offense | Weapon Power +1% dmg | Precision +0.25% crit | Ferocity +2% crit dmg | Swiftness +0.5% haste |
| Defense | Endurance +12 HP | Bulwark +0.25% resist | Parry +0.25% block | Footwork +0.25% dodge |
| Utility | Bloodletting +0.1% leech | Fortune +1.5% magic find | Insight +0.5% XP | Retaliation +5 thorns |

* **Ranks:** each node has 20 ranks, 240 ranks in all, so 200 points force a build.
* **Specializations:** at levels 50, 100, 150 and 200 the weapon offers a choice of two,
  themed by its family: blades, heavy, brute, polearm, exotic, ranged or arcane. That makes
  56 specializations, for example Duelist or Bladedancer, Executioner or Bulwark Stance,
  Sniper or Windrunner, Archmage or Saint.
* **Respec:** a reset refunds all points for 50 gold + 25 per point spent.

## Trading

### Valor (PvE) and Honor (PvP)

* **Valor:** rift guardians give 10+, arch-bosses 25, zone bosses 5, instance, tower and site
  guardians 4, story bosses 20, and quests 5 for a main quest or 2 for a side quest.
* **Honor:** arena duels give 10 + rating/200 for a win and 2 for a loss.
* **Valor vendor:** keystones, rift shards, starsteel, arch embers, boonstone caches and gear
  caches.
* **Honor vendor:** Gladiator gear and boonstones, arch embers, keystones, and the titles
  Gladiator and Champion of the Arena (the Champion title needs 2000 rating).
* **Exchange:**
  * Valor or Honor into gold (the gold rate grows with level)
  * 20 Valor into 10 Honor
  * 10 Honor into 15 Valor

  The spread means converting back and forth always loses a little.

### The market

The market is an auction house stocked by other adventurers, with 14 listings a day of:
* materials of the hero's tier
* rift shards, starsteel and arch embers
* gear
* boonstones
* gems and runes

Listings that are good deals compared with market value are shown in green. To sell, the hero
lists materials, armory gear, boonstones, gems or runes at 80%-200% of market value; up to 10
listings at a time.

Each in-game hour a listing may sell, with a chance of 35% x (value / price)², between 2% and
90%. Sales go to the mailbox, less a 5% fee. Cancelling a listing returns the item.

### Trade codes (player to player)

Trade codes let two real players trade with no server:
1. **Giving:** pack an item (or 100 or 1000 gold) into a code like `AEL-...`. This takes the
   item from the sender, copies the code to the clipboard and prints it in the console.
2. **Redeeming:** the other player chooses REDEEM A CODE and pastes it.

Each code carries a checksum against tampering and can be redeemed once per save.

### PvP arena

Talk to the Arena Master in the Gatehall.
* **Rivals:** eight rival adventurers each day, near the hero's level and rating. Their stats
  come from the hero's own (attack, defense, HP and agility, scaled by the rival's edge), so
  duels are even.
* **Rules:** both duellists start fresh. Losing is a yield (the hero keeps 1 HP), not a death.
* **Rating:** Elo, K = 32, starting at 1000. Ranks are Bronze, then Silver at 1200, Gold at
  1400, Platinum at 1600, Diamond at 1800 and Champion at 2000.
* **Limit:** each rival can be beaten once a day.

### Where to find it

* **Quartermaster** (Gatehall): the market, vendors, exchange and trade codes.
* **Arena Master** (Gatehall): duels and the Honor vendor.
* **Menus:** ADVENTURER (H) > TRADE & ARENA, and CHARACTER > WEAPON MASTERY.
