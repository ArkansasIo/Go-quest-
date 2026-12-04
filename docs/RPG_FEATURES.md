# Talents, pets, wardrobe, loadouts, daily rewards and leaderboards

These six systems fill the biggest remaining gaps against typical RPGs and MMOs. In the
ADVENTURER menu (ENTER), find them here:

- **CHARACTER:** TALENTS, PETS, WARDROBE & DYES and GEAR LOADOUTS
- **DAILY REWARDS & RANKS:** the login calendar and the leaderboards

## Talent trees

There are three trees: OFFENSE, DEFENSE and UTILITY. Each tree has 5 tiers of 3 talents (45
talents in all), and each talent has 3 ranks.

**Points:** you get 1 point per level up to level 30, then 1 per 12 levels after that (87 at
level 720).

**Tiers:** a tier opens once you have spent 5 points per tier above it in that tree. Tier 2
needs 5 points in the tree, tier 3 needs 10, and so on.

**What the trees give:**

- **OFFENSE:** damage, accuracy, crit, crit damage, haste, life leech, and fire, cold,
  lightning, shadow and holy damage
- **DEFENSE:** HP, armour, resistance, block, dodge, saves, healing received and thorns
- **UTILITY:** XP, gold find, magic find, MP, haste, crit and healing

**Respec:** costs `50 + 10 x level` gold (at most 5000), at a trainer in any town.

Talents feed the same stat pipeline as gear, guild perks and spell schools.

## Pets

There are 40 pets: 15 common, 12 rare, 8 epic and 5 legendary. Each one is a small version of
a monster from the bestiary.

- **Summoning:** one pet can be summoned at a time. It follows you on the map, behind any
  party members.
- **Bonus:** the summoned pet gives one stat bonus that grows from level 1 to 25. For example,
  MIDAS goes from +8% to +40% gold find.
- **Levelling:** pets gain XP from your battles.
- **Getting pets:**
  - **Drops:** a pet you don't own yet can turn up after any fight. The chance is 2% for
    common, 0.8% rare, 0.3% epic and 0.1% legendary, and five times that from bosses.
  - **Eggs:** cost 600 gold in any town and hatch a pet you don't have, usually a common one.
  - **Daily rewards:** day 14 of the calendar is a free egg.

## Wardrobe and dyes

All of this is cosmetic:

- **Hero look:** switch between the 8 hero sprite styles for 50 gold.
- **Dyes:** 12 dyes for the armour plate and the weapon's glow on the map. You pay once per
  dye and can then reuse it freely. NO DYE restores the original colours.
- **Weapon look:** show any of 12 weapon classes on your hero; your real weapon still does
  the fighting.
- **Shield:** hide or show it on the map.

## Gear loadouts

There are 4 slots: BATTLE, DEFENSE, TREASURE and TRAVEL. SAVE CURRENT GEAR records everything
you're wearing, with each piece's rarity. EQUIP THIS SET puts every saved piece that is in
your pack back on in one step and lists any that are missing.

## Daily login calendar

You can claim one reward per real-world day. The calendar runs for 28 days and then starts
again:

- **Ordinary days:** gold, herbs, crafting materials or Valor
- **Day 7:** 25 Valor
- **Day 14:** a pet egg
- **Day 21:** 75 Valor
- **Day 28:** the title "Faithful"

**Streaks:** playing on consecutive days builds a streak worth +10 gold per day (up to +300
gold). Missing a day resets the streak but not the calendar.

A notice appears once per session when a reward is waiting.

## Leaderboards

There are six boards: level, combat power, Skyreach floor, towers cleared, arena rating and
achievements. On each one you are ranked among 99 simulated rivals. The field grows a little
every week, so holding your place takes real progress. Each board shows the top five, the
players around you and your rank.

## Code

All pure modules are tested in `rpgFeatures.spec.ts`.

- **Rules:** `aelmoor/talents.ts`, `pets.ts`, `wardrobe.ts`, `loginRewards.ts` and
  `leaderboards.ts`
- **Game wiring and menus:** `HeroSystems.ts`
- **Map drawing:** the pet follower is in `PartyTrail.ts`; dyes and weapon looks are in
  `heroGear.ts` and `PartyMember.ts`
