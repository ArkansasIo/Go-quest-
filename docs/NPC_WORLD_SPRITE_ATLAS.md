# NPC and World Sprite Atlas

This update adds a supplemental, original pixel-art atlas for Lanterns of Aelmoor.

## Contents

- NPC portraits: herbalist, elven archer, dwarf blacksmith, crystal wizard, town guard, traveling merchant, priestess, shadow rogue.
- Monsters: green slime, shield skeleton, red-eyed bat, dire wolf, hooded bandit, fire elemental.
- World objects: treasure chest and rune shrine.

## Runtime integration

The atlas is loaded by `LoadingState` as `npcWorldSprites`; its metadata is loaded as `npcWorldSpriteAtlas`. Each cell is 96 × 128 pixels in an 8-column, 2-row layout. The atlas is supplemental: it does not replace the existing animated 16 × 16 directional NPC walking sheet or change its row ordering.

## Files

- `public/res/aelmoor/npc_world_sprites.svg`
- `public/res/aelmoor/npc_world_sprites.json`
