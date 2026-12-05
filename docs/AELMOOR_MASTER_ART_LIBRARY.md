# Aelmoor master art library

This branch adds three original, transparent SVG sprite atlases and machine-readable coordinate manifests. All artwork uses a shared 8-bit fantasy palette with crisp, nearest-neighbour-friendly edges.

## Atlases

| Atlas | Canvas / cells | Coverage |
|---|---:|---|
| `master_asset_atlas.svg` | 512×512 / 64×64 | 16 monster and boss designs, 8 weapons, 12 armor pieces, 4 accessories, 8 consumables, 8 gems/materials and 1 treasure chest, plus named variants |
| `world_tiles_atlas.svg` | 256×256 / 32×32 | 64 terrain, floor, wall, vegetation, mining, lighting, door, stair and world-prop tiles |
| `effects_ui_atlas.svg` | 512×512 / 64×64 | 20 combat effects and 44 HUD, currency, crafting, profession, navigation, party, dungeon and progression icons |

Each atlas has a matching JSON manifest with cell coordinates and stable IDs. The loader registers all three atlases and their manifests as `masterAssetAtlas`, `worldTilesAtlas`, and `effectsUiAtlas`.

## Existing Aelmoor art

- Four title/campaign SVG illustrations: title background, hero, Dusk King and codex.
- Seventeen 112×81 battle backgrounds: fourteen biome backdrops plus dungeon, cave and tower.
- Modern HUD palette and equipment pixel-detail refinements.
- Existing hero and NPC sprite sheets remain loaded by the original game path.

## Important integration boundary

The new atlases are loaded and their manifests are available to game systems. This is the source-art and lookup layer; it does not yet mean every catalog item, monster, equipment slot, animation state, map tile or UI button has been replaced with a unique production sprite. The next implementation passes should wire individual atlas cells into the corresponding renderers and expand the atlases with class-specific character animation, mount, NPC, boss-phase, building-interior, gathering-resource and profession-item art.

## Asset IDs

Use the JSON manifests rather than hard-coding cell positions. Each record contains `id`, `category`, `x`, `y`, `width` and `height`. Canvas dimensions and grid geometry are declared at the top level.
