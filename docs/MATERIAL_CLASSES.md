# Material classes

The game has 125 crafting materials. Each one has a **class**, a **subclass** and a
**grade**: 5 classes x 5 subclasses x 5 grades. You can browse them all in ADVENTURER >
CRAFTING > MATERIAL CODEX.

| Class | Subclasses | Where they come from |
|---|---|---|
| MINERAL | Ore, Gemstone, Stone, Crystal, Salt | Mining |
| BOTANICAL | Herb, Timber, Fiber, Bloom, Fungus | Herbalism |
| CREATURE | Hide, Bone, Scale, Fang, Ichor | Skinning and monster drops |
| ARCANE | Essence, Dust, Shard, Spirit, Void | Bosses (essence, dust), night fights (spirit), SKYREACH (void, shard) |
| REFINED | Ingot, Plank, Cloth, Leather, Alloy | The refinery |

**Grades:** CRUDE, FINE, SUPERIOR, EXQUISITE and LEGENDARY. The grade you find depends on the
content level where you are: Fine from level 60, Superior from 160, Exquisite from 300 and
Legendary from 480.

Every material has its own name. Ore, for example, goes from Copper Ore to Iron Ore, Mithral
Ore, Adamant Ore and Celestium Ore. Alloy goes from Bronze to Steel, Truesilver, Dragonsteel
and Starmetal.

## Sources

- **Gathering:** each mining, herbalism or skinning attempt also turns up 1-2 classed
  materials. The first subclass in the profession's list is common and the last one is rare,
  and there is a 6% chance of a grade higher than usual.
- **Monsters:** 30% of victories drop a creature part (or spirit at night, void or shard in
  SKYREACH).
- **Bosses:** always drop 2 arcane materials, with a 25% chance of a higher grade.

## Refinery

Each recipe uses inputs of the same grade as the output and costs gold per craft (base cost x
grade).

| Output | Inputs | Gold per grade |
|---|---|---|
| Ingot | 3 ore + 1 salt | 10 |
| Plank | 2 timber | 6 |
| Cloth | 3 fiber | 8 |
| Leather | 2 hide + 1 salt | 8 |
| Alloy | 2 ingot + 1 crystal | 20 |

## Transmute

Turn any 3 of a material into 1 of the next grade in the same subclass, up to Legendary.

## Forge gear

Ten patterns turn refined materials (plus a gemstone or essence for jewellery) into a new
piece of gear for a slot. The forged piece's level and rarity rise with the grade of the
materials:

| Grade | Rarity | Gear level |
|---|---|---|
| Crude | Uncommon | 5 |
| Fine | Rare | 11 |
| Superior | Epic | 17 |
| Exquisite | Legendary | 23 |
| Legendary | Mythic | 30 |

| Pattern | Inputs |
|---|---|
| Weapon | 3 ingot, 1 plank, 1 leather |
| Body armour | 2 alloy, 2 leather, 1 cloth |
| Shield | 2 ingot, 2 plank |
| Helm | 2 ingot, 1 leather |
| Gauntlets | 2 leather, 1 ingot |
| Greaves | 2 leather, 1 cloth |
| Cloak | 3 cloth |
| Belt | 2 leather |
| Ring | 1 alloy, 1 gemstone |
| Amulet | 1 alloy, 1 gemstone, 1 essence |

The 90 older materials (9 families x 10 tiers) and the special ones (rift shard, starsteel,
arch ember) still work as before for the existing profession recipes. The classed materials
are kept in the same material bag.

## Code

- `src/app/dw/aelmoor/materialClasses.ts`: the catalogue, sources, refining, transmuting and
  forging
- `src/app/dw/MaterialCodex.ts`: gathering and battle hooks, and the menus
- Tests: `materialClasses.spec.ts`
