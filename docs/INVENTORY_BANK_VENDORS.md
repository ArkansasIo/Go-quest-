# Inventory, bank, vault, vendors and rarity

The code is in these files:
* `src/app/dw/aelmoor/rarity.ts`: rarity grades
* `src/app/dw/aelmoor/bank.ts`: the bank, vault and pack
* `src/app/dw/aelmoor/vendors.ts`: vendor stock and prices
* `src/app/dw/InventoryMenus.ts`: the inventory, bank and vendor menus

## Rarity 1-9

| Grade | Name | Stat multiplier | Item level | Price multiplier |
|---|---|---|---|---|
| 1 | Poor (grey) | x0.90 | -10 | x0.5 |
| 2 | Common (white) | x1.00 | +0 | x1 |
| 3 | Uncommon (green) | x1.08 | +15 | x1.5 |
| 4 | Rare (blue) | x1.16 | +30 | x2.5 |
| 5 | Epic (purple) | x1.25 | +45 | x4 |
| 6 | Legendary (orange) | x1.35 | +60 | x7 |
| 7 | Mythic (red) | x1.50 | +75 | x12 |
| 8 | Exalted (gold) | x1.65 | +90 | x20 |
| 9 | Divine (teal) | x1.80 | +105 | x35 |

* **Per piece:** every gear piece has its own grade, and it travels with the piece when worn,
  stored or traded.
* **Stats:** the multiplier applies to the piece's base attack or defense and its bonuses.
* **Rolling:** drops roll a grade. Bosses, rift guardians, arch-bosses, paragon levels and
  magic find push the roll higher. Crafted gear rolls higher when skill is well above the
  recipe.
* **Floors:** set pieces are at least Rare and legendaries at least Legendary.
* **Display:** names are drawn in their grade's colour in the pack, vault, vendor lists and
  equipment screen.

## Inventory (ADVENTURER > GEAR & INVENTORY > INVENTORY)

* **Pack:** gear sorted by rarity and item level, with a rarity filter. Pieces can be equipped,
  stored, discarded or inspected.
* **Other categories:** items, materials, gems and runes, boonstones, supplies, gold and bank
  balance, and a rarity guide.
* **Pack size:** holds 40 pieces. Item merchants sell BIGGER PACK upgrades of 10 slots each,
  up to 100. Gear found with a full pack goes to the vault.

## Bank and vault

A Banker stands in every town, city and village, and in the hand-made towns too. Find them in
the town square.

* **Bank:** deposit and withdraw gold. Banked gold earns 1% per in-game day, at most 5,000 a day.
* **Vault:** shared by every Banker. It holds gear (keeping its rarity), materials, gems, runes
  and boonstones; stacks share a slot.
* **Vault tabs:** the vault starts with one tab of 30 slots. More tabs cost 1000, then 4000,
  16000 and so on, up to 6 tabs.

## Vendors

The weaponsmith, armourer and item merchant in each generated town and village open a vendor
menu.

* **Daily stock:** the weaponsmith and armourer roll stock each in-game day for their town's
  tier: armour, shields, cloaks, belts, rings and amulets, mostly Common to Rare with the odd
  Epic. Price is base cost times the rarity multiplier.
* **Item merchant:** the town's items, supplies (bandages, elixirs, armour kits, rune oil) and
  pack upgrades.
* **Selling:** any gear sells for a quarter of its price. SELL ALL POOR clears junk in one go.
  BUYBACK holds the last 10 pieces sold.
