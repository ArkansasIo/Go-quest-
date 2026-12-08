# Aelmoor art direction

## Visual north star

Build an original high-fantasy adventure look with the tactile clarity of 16-bit pixel art and the scale, expressive silhouettes, and luminous environments of a modern party-based MMO. The mood moves from the warm refuge of a single lantern to the cold, starless reach of Duskmoor. Use genre-level inspiration only: no copied franchise characters, symbols, maps, UI, or audio.

## Story motifs and palette

- **The last lantern:** warm antique gold and ember orange; the player-facing focal light and the sign of hope.
- **The Ember Codex:** a dark teal-black book with eight school sigils, gold filigree, and page-edge fire; a recurring campaign emblem.
- **The Dusk King:** a distant, shadowless crowned figure in charcoal and muted violet; ominous and readable without gore.
- **Aelmoor:** forest teal, moss, slate blue, midnight indigo, and restrained gold highlights; biomes can introduce local accent colors without losing the shared world identity.

Prefer clean silhouettes, readable values at handheld scale, richly layered fantasy environments, and ornamental detail reserved for close focal points. Interface surfaces should be dark, quiet, and high contrast, with a persistent left-side navigation rail on wide layouts and a compact top navigation on narrow screens.

## Start screens

| Asset | Narrative role | Runtime use |
|---|---|---|
| `art_source/aelmoor/title_screen_source.png` | The white-haired knight lifts a lantern over the misty ruins of Aelmoor, the Ember Tree burning gold and the Dusk King under a red eclipse. | Source key art (16:9). |
| `public/res/aelmoor/title_screen.png` | The same, cropped to 1200 x 800 with its painted buttons softened. | Title screen; live NEW GAME / CONTINUE / OPTIONS / CREDITS buttons are drawn over it. |
| `public/res/aelmoor/menu_bg.png` | The same, with the logo and buttons frosted over. | Backdrop of the account, realm, start menu, options, hero creation and name screens. |

Rebuild both runtime images from the source with `python3 scripts/make-title-screen.py` (needs Pillow). The windows,
buttons, embers and lantern glow drawn over them live in `src/app/dw/ui/aelmoorTheme.ts`; bubbles use them with
`skin = 'aelmoor'`, and HTML panels with `openPanel({ theme: 'aelmoor', ... })`.

## Dark-fantasy redesign

Six painted reference sheets in `art_source/dark/` (UI, items, monsters and bosses, weapons and armour,
the master style sheet, the six classes) set the look: deep void black, antique gold, blood crimson,
arcane purple, frost steel and emerald glow, with rim light and magical glow. `python3 tools/art/apply_dark_assets.py`
turns them into:

| Output | What changes |
|---|---|
| `public/res/foes_hd.webp` + `foes_hd.json` | Every enemy and boss as painted art: 23 creatures (wolves, skeletons, goblins, orcs, spiders, imps, ghosts, knights, demons, the elites and the six named bosses) recoloured into families. Dark creatures keep the sheet's shadow as a smoky aura. Loaded at full size by `src/app/dw/hdFoes.ts` (outside the engine's pixel scaling), smoothed in battle, hit flashes made in the browser; the pixel-art foes remain as the fallback. The Dusk King is Seraphon, his unbound form Voralthax. |
| `public/res/items/` | Painted bag pictures for 21 weapon classes, potions, gems, ore, crystal, runes, rings, amulets and belts. |
| `public/res/aelmoor/ui/rarity_*.png` | The painted rarity borders, stretched around every bag item. |
| `public/res/aelmoor/ui/window_frame.png`, `window_crest.png` | The ornate gold frame of every start-screen window (built from its bottom-left corner so no corner shows a close button), and its crest on hero creation. |
| `public/res/aelmoor/scenes/*.jpg` | 16:9 illustrations for the new prologue before the title screen (`PrologueState`) and every in-game cutscene (by shot type: hills, castle, tower, fire, sea, stars), drawn with a slow camera drift. |
| `public/res/aelmoor/loading_bg.jpg` | The loading screen: the six heroes behind a gold progress bar, instead of the blue screen. |

The open world's terrain (`tools/art/gen_world_tiles.py`) uses the same palette.

The NPC walking sprites (`public/res/npcs.png`) follow it too: `python3 tools/art/gen_npcs.py` draws all
20 types (16 x 16, front, side and back, two steps each) in the sheets' armour sets: soldiers in
blackened iron with gold trim (the red guard in a crimson tabard), the gatekeeper in arcane-purple plate
with a glowing visor, the king in crimson and ermine, the elder's lantern and the priest's gold sun
glowing, the smith's hammer still hot, the Shade with violet eyes and a smoking hem, the abyssal hound
with gold horns, and the Dusk King with a crown, red eyes and a void blade. Every sprite has a void-black
outline, warm light from the upper left and a cold rim light on its right edge.

## Art pack (enemies, items, weapons, buildings, heroes, classes)

The 16-bit art pack in `art_source/artpack/` holds 193 named sprites cut from five source sheets
(enemies, items, weapons, buildings, characters; the rebuilt sheets are in `art_source/artpack/sheets/`).
`art_source/classes/` holds six painted class figures cut from the "Shadows of the Abyss" character sheet.
`python3 tools/art/apply_art_pack.py` puts them into the game:

| Output | What changes |
|---|---|
| `public/res/monsters.png`, `enemyAtlas.json` | All 105 enemies and bosses. The 26 new monsters are recoloured into families (e.g. the slime is the Teal, Ember, Glimmer, Bog, Tide, Magma, Rime, Crystal and Dusk Oozes), each with a white-hot hit frame. Foes are at most 72 px tall so bosses fit under the battle window. |
| `public/res/items/` | Bag pictures for 19 weapon classes (stood upright for their tall squares) and gem, ring, amulet, material, rune, boonstone and supply. Helms, gauntlets, greaves, body armour, shields, cloaks and belts keep their old pictures (the pack's armour and shields were cut off in the source). |
| `public/res/tiles.png` | The open world's terrain repainted in the pack's style by `tools/art/gen_world_tiles.py` (grass, meadows, forests, hills, mountains, caves, desert, dunes, beach, badlands, swamp, bridges, water, deep water, every shoreline piece, snow, snowy forests, hills and peaks, jungle), with the new ground under the older landmark tiles; then the pack's towns, castles, dark keeps and treasure chests. |
| `public/res/aelmoor/portraits/` | A portrait for each of the eight hero looks, shown in hero creation with the walking sprite in its corner. |
| `public/res/aelmoor/classes/` | A painted figure for each of the 16 starting classes, shown as a card beside hero creation. The six figures are shared by archetype, their light recoloured per class (Hero: blue, Warrior: steel, Barbarian: red, Paladin/Priest/Cleric: the Templar in gold, silver and sun, Ranger/Bard/Druid: the Ranger in violet, rose and green, Rogue/Monk: the Assassin in violet and amber, Mage/Sorcerer/Warlock: the Sorceress in blue, violet and green, Necromancer/Summoner: red and teal). |

Mappings (which sprite and colour each enemy, icon, tile, look and class uses) are tables at the top
of each section of the script. Overworld hero sprites and town interiors are unchanged (NPCs are redrawn, see above): the pack's
heroes face forward only.

## First asset set

| Asset | Narrative role | Runtime use |
|---|---|---|
| `public/res/aelmoor/title_bg.png` | The lantern-bearer looks across Elderwood toward the citadel during the long night. | Former title background (no longer loaded). |
| `public/res/aelmoor/hero.png` | The newly chosen bearer of the lantern. | Former title-screen adventurer (no longer loaded). |
| `public/res/aelmoor/codex.png` | The eight schools bound in the Ember Codex. | Campaign emblem (ending screen). |
| `public/res/aelmoor/dusk_king.png` | The shadowless ruler at the heart of the prologue. | Former title-screen antagonist (no longer loaded). |

Keep the artwork separate from gameplay rules and world data. Future player, NPC, enemy, tile, and item assets should follow the same palette logic and be mapped to their actual story roles before replacing runtime sprites.
