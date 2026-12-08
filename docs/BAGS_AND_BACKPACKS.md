# Bags, backpacks and the vault grid

Carried gear and the personal vault are Diablo-style grids. Items take up a shape of squares,
and live in bags and backpacks equipped like WoW bag slots.

| Container | Grid | Squares | Slots |
| --- | --- | --- | --- |
| Bag | 5 x 8 | 40 | 6 |
| Backpack | 10 x 8 | 80 | 8 |

The vault has its own 6 bag and 8 backpack slots.

**Item shapes:** weapon 1x3, body armour and cloak 2x3, shield, helm, gauntlets and greaves 2x2,
belt 2x1, ring and amulet 1x1. Vault stacks (materials, gems, runes) take 1x1.

**Getting more room:** item merchants sell bags (from 400 gold) and backpacks (from 2,500
gold). Each one costs twice the last. Bankers sell vault bags and backpacks.

**A new hero** starts with one bag and one backpack (120 squares). **Older saves** get enough
bags to hold everything they carry. Old pack upgrades become bags, and old vault tabs become
vault backpacks. Nothing is lost: an item that ever has no room stays held, and the screen
warns about it.

## The grid screen
GEAR > BAGS & BACKPACKS (GRID), or BANK > VAULT GRID.

- Arrows move. **Z** picks an item up; **Z** again puts it down. The outline is green where it
  fits and red where it doesn't.
- **Q / E** change bag. **S** sorts, biggest first. **W** wears the item (bags only). **X**
  puts a held item back, or closes.
- The top bar shows the 6 bag and 8 backpack slots. The right panel shows the item's name,
  grade, power or defense, bonuses and size.

## Code
| File | What it holds |
| --- | --- |
| `aelmoor/gridInventory.ts` | Grids, shapes, fitting, moving, sorting, adding and removing bags |
| `GridInventory.ts` | Keeps the layout in step with the armory and vault; room checks; buying bags |
| `BagsState.ts` | The grid screen |

The armory and the vault list stay the source of truth. Layouts are synced whenever they are
read, so gear added or removed anywhere else just appears or disappears.

## Look and item pictures
The screen uses the game's own style: black boxes with the white border and corner dots, and
the pixel font. Items are outlined in their rarity colour.

Each item shows a picture from `public/res/items/`, drawn at 16 pixels per grid square so it
matches the item's shape. There are 49 original pixel-art pictures: one per weapon class (23),
chest, helm, gauntlets and boots in cloth, leather, chain and plate (16), plus shield, cloak,
belt, amulet, ring, material, gem, rune, boonstone and potion. To redraw them, run
`python3 tools/items/gen_item_icons.py`. `aelmoor/itemIcons.ts` picks the picture for each item.
