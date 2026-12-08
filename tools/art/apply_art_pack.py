"""
Puts the Aelmoor art pack into the game: the 16-bit style enemies, items, weapons, buildings
and heroes in art_source/artpack/ replace the older pictures.

    python3 tools/art/apply_art_pack.py

Reads   art_source/artpack/<group>/<name>.png   (one sprite per file, transparent background;
        art_source/artpack/sheets/ holds the rebuilt source sheets they were cut from)
Writes  public/res/monsters.png + public/res/enemyAtlas.json   every enemy and boss, each with a
                                                                hit-flash frame (<id>_damaged)
        public/res/items/<icon>.png                             bag pictures for weapons and trinkets
        public/res/tiles.png                                    the open world's terrain (gen_world_tiles.py),
                                                                towns, castles, dark keeps, chests
        public/res/aelmoor/portraits/look_<n>.png               the eight hero looks
        public/res/aelmoor/classes/<job>.jpg                    a painted figure for each starting class,
                                                                from art_source/classes/ (six figures,
                                                                their glow recoloured per class)

tiles.png is rebuilt from tools/art/gen_tiles.py's tileset every run. Run
tools/items/gen_item_icons.py first if you regenerate the item icons, then this script again. Needs Pillow and numpy. Deterministic.
"""
import json
import os
import sys

import numpy as np
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
PACK = os.path.join(ROOT, 'art_source', 'artpack')
RES = os.path.join(ROOT, 'public', 'res')


def sprite(name):
    return Image.open(os.path.join(PACK, name + '.png')).convert('RGBA')


# ------------------------------------------------------------------ colour helpers

def rgb_to_hsv(a):
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    mx = a.max(-1)
    mn = a.min(-1)
    d = mx - mn
    h = np.zeros_like(mx)
    m = d > 1e-6
    rm = m & (mx == r)
    gm = m & (mx == g) & ~rm
    bm = m & ~rm & ~gm
    h[rm] = ((g - b)[rm] / d[rm]) % 6
    h[gm] = (b - r)[gm] / d[gm] + 2
    h[bm] = (r - g)[bm] / d[bm] + 4
    h = h * 60
    s = np.where(mx > 1e-6, d / np.maximum(mx, 1e-6), 0)
    return h, s, mx


def hsv_to_rgb(h, s, v):
    c = v * s
    hp = (h % 360) / 60
    x = c * (1 - np.abs(hp % 2 - 1))
    z = np.zeros_like(h)
    conds = [(hp < 1), (hp < 2), (hp < 3), (hp < 4), (hp < 5), (hp <= 6)]
    vals = [(c, x, z), (x, c, z), (z, c, x), (z, x, c), (x, z, c), (c, z, x)]
    r = np.select(conds, [v_[0] for v_ in vals])
    g = np.select(conds, [v_[1] for v_ in vals])
    b = np.select(conds, [v_[2] for v_ in vals])
    m = v - c
    return np.stack([r + m, g + m, b + m], -1)


def dominant_hue(img):
    a = np.asarray(img).astype(float) / 255
    h, s, v = rgb_to_hsv(a[..., :3])
    w = s * a[..., 3] * (v > 0.15)
    ang = np.deg2rad(h)
    return np.rad2deg(np.arctan2((np.sin(ang) * w).sum(), (np.cos(ang) * w).sum())) % 360


def recolor(img, hue=None, sat=1.0, val=1.0, warm=0.0):
    """Turns a sprite's main colour to `hue` (degrees), keeping its shading."""
    if hue is None and sat == 1.0 and val == 1.0 and warm == 0.0:
        return img
    a = np.asarray(img).astype(float) / 255
    h, s, v = rgb_to_hsv(a[..., :3])
    if hue is not None:
        h = h + (hue - dominant_hue(img))
    rgb = hsv_to_rgb(h, np.clip(s * sat, 0, 1), np.clip(v * val, 0, 1))
    if warm:
        rgb = rgb + np.array([0.08, 0.04, -0.06]) * warm
    out = np.concatenate([np.clip(rgb, 0, 1), a[..., 3:]], -1)
    return Image.fromarray((out * 255).round().astype(np.uint8), 'RGBA')


def drop_specks(img, share=0.03):
    """Removes stray bits of neighbouring sprites: pieces under `share` of the sprite."""
    from scipy import ndimage
    a = np.asarray(img).copy()
    mask = a[..., 3] > 40
    lab, n = ndimage.label(ndimage.binary_dilation(mask, iterations=1))
    if n <= 1:
        return img
    sizes = ndimage.sum(mask, lab, range(1, n + 1))
    keep = np.isin(lab, [i + 1 for i, z in enumerate(sizes) if z >= share * mask.sum()])
    a[..., 3] = np.where(keep, a[..., 3], 0)
    out = Image.fromarray(a, 'RGBA')
    return out.crop(out.getbbox())


def close_gaps(img):
    """Closes empty columns left inside a sprite where the old tiles cut it."""
    a = np.asarray(img)
    occ = (a[..., 3] > 40).any(0)
    idx = np.where(occ)[0]
    keep = np.ones(a.shape[1], bool)
    for lo, hi in zip(idx[:-1], idx[1:]):
        if 1 < hi - lo <= 7:
            keep[lo + 1:hi] = False
    return Image.fromarray(a[:, keep], 'RGBA')


MAX_FOE_H = 72  # pixels; the battle screen draws foes at 3x and up to 2x more


def fit_battlefield(img):
    """Shrinks the very largest foes (dragons, the Dusk King) so they stay under the message window."""
    if img.height <= MAX_FOE_H:
        return img
    s = MAX_FOE_H / img.height
    out = img.resize((round(img.width * s), MAX_FOE_H), Image.LANCZOS)
    a = np.asarray(out).copy()
    a[..., 3] = np.where(a[..., 3] > 96, 255, 0)
    return Image.fromarray(a, 'RGBA')


def flash(img):
    """The hit frame: the sprite blazing white-hot."""
    a = np.asarray(img).astype(float)
    a[..., :3] = a[..., :3] * 0.35 + 255 * 0.65
    return Image.fromarray(a.astype(np.uint8), 'RGBA')


# ------------------------------------------------------------------ enemies

E = 'enemies/'
# atlas id -> (sprite, target hue or None, saturation, brightness)
ENEMIES = {
    'Slime': (E + 'slime', 185, 1, 1), 'RedSlime': (E + 'slime', 8, 1, 1), 'MetalSlime': (E + 'slime', None, 0.12, 1.15),
    'Drakee': (E + 'bat', 38, 1, 1.05), 'Magidrakee': (E + 'bat', 195, 1, 1.05), 'Drakeema': (E + 'bat', 110, 0.9, 1),
    'Ghost': (E + 'goblin', None, 1, 1), 'Magician': (E + 'skeleton', None, 1, 1), 'Scorpion': (E + 'fiend_red', None, 1, 1),
    'Druin': (E + 'treant', None, 1, 1), 'Poltergeist': (E + 'goblin_shaman', None, 1, 1), 'Droll': (E + 'ghoul', None, 1, 1),
    'Skeleton': (E + 'skeleton', None, 0.8, 1.05), 'Warlock': (E + 'knight_skeleton', None, 1, 1),
    'MetalScorpion': (E + 'fiend_red', None, 0.1, 1.05), 'Wolf': (E + 'wolf', None, 1, 1), 'Wraith': (E + 'reaper', None, 1, 1),
    'Specter': (E + 'goblin_knight', None, 1, 1), 'Wolflord': (E + 'wolf', 20, 0.45, 0.85), 'Druinlord': (E + 'treant', 25, 1.1, 1),
    'Drollmagi': (E + 'ghoul_armored', None, 1, 1), 'Wyvern': (E + 'demon_winged', 40, 0.7, 1.05),
    'RogueScorpion': (E + 'fiend_red', 175, 0.9, 1), 'WraithKnight': (E + 'knight_skeleton', 120, 0.5, 0.85),
    'Golem': (E + 'golem_flesh', 12, 1.2, 0.95), 'Goldman': (E + 'golem_sand', 45, 1.4, 1.1), 'Knight': (E + 'golem_stone', None, 1, 1),
    'Magiwyvern': (E + 'demon_winged', 28, 1, 1.05), 'ShadeKnight': (E + 'knight_steel', 275, 1.6, 0.8),
    'DemonKnight': (E + 'knight_steel', 275, 1.6, 0.8),
    'Werewolf': (E + 'wolf', 200, 0.6, 1.1), 'GreenDragon': (E + 'dragon_red', 110, 0.9, 0.95), 'Starwyvern': (E + 'demon_winged', 48, 1.3, 1.15),
    'Wizard': (E + 'mage_dark', None, 1, 1), 'AxeKnight': (E + 'knight_steel', None, 1, 1), 'BlueDragon': (E + 'dragon_red', 215, 1, 1),
    'Stoneman': (E + 'golem_stone', None, 0.15, 0.95), 'ArmoredKnight': (E + 'knight_steel', 42, 0.9, 1.05),
    'RedDragon': (E + 'dragon_red', None, 1, 1), 'Dragonlord': (E + 'knight_dark', None, 1, 1),
    'DragonlordForm2': (E + 'knight_dark', 350, 1.2, 1),
    'BogOoze': (E + 'slime', 80, 0.7, 0.8), 'MireWisp': (E + 'bat', 95, 0.7, 0.75), 'FenHag': (E + 'mage_dark', 100, 0.8, 1),
    'BriarHound': (E + 'wolf', 70, 0.5, 0.9), 'ThornSprite': (E + 'imp_red', 105, 1, 1), 'CragGoblin': (E + 'goblin', None, 0.35, 0.95),
    'SnowSerpent': (E + 'demon_winged', 205, 0.35, 1.25), 'DuneStinger': (E + 'fiend_red', 38, 0.8, 1.05),
    'Mummy': (E + 'zombie', 40, 0.3, 1.15), 'TideOoze': (E + 'slime', 170, 1, 0.95), 'Wrecker': (E + 'goblin_knight', 210, 1, 1),
    'Deckhand': (E + 'zombie', 175, 0.8, 0.95), 'CoralSerpent': (E + 'demon_winged', 350, 0.8, 1.15), 'StormWisp': (E + 'bat', 220, 1.2, 1.15),
    'SaltShade': (E + 'ghoul', None, 0.25, 1.2), 'MagmaOoze': (E + 'slime', 22, 1.2, 1.05), 'Salamander': (E + 'imp_red', 25, 1.1, 1.05),
    'ForgeGolem': (E + 'golem_flesh', 5, 0.8, 0.7), 'AshHound': (E + 'wolf', 15, 0.4, 0.6), 'FlameStinger': (E + 'fiend_red', 28, 1.2, 1.1),
    'EmberSmith': (E + 'goblin_shaman', 10, 1.1, 1), 'RimeOoze': (E + 'slime', 200, 0.35, 1.25), 'FrostTroll': (E + 'golem_sand', 200, 0.6, 1.1),
    'IceWarden': (E + 'knight_steel', 195, 1.2, 1.15), 'WinterWyrm': (E + 'dragon_red', 200, 0.35, 1.25), 'SnowWraith': (E + 'reaper', 200, 0.8, 1.15),
    'FrostWolf': (E + 'wolf', 205, 0.8, 1.15), 'JungleOoze': (E + 'slime', 120, 1, 0.95), 'VineHorror': (E + 'treant', 100, 1.1, 0.9),
    'IdolGuard': (E + 'golem_sand', None, 1, 1), 'Raptor': (E + 'gargoyle', 95, 1, 1), 'TempleStinger': (E + 'fiend_red', 48, 1.2, 1.1),
    'Shaman': (E + 'goblin_shaman', 270, 0.9, 0.95), 'BarrowWight': (E + 'ghoul_armored', 140, 0.4, 0.9),
    'BoneColossus': (E + 'knight_skeleton', None, 0.4, 1.1), 'GraveHound': (E + 'wolf', 280, 0.4, 0.7), 'LichAcolyte': (E + 'mage_dark', 160, 0.9, 1),
    'Mourner': (E + 'ghoul', 215, 0.9, 1), 'CryptKnight': (E + 'knight_skeleton', 30, 0.6, 0.9), 'CrystalOoze': (E + 'slime', 300, 1, 1.1),
    'Sentinel': (E + 'golem_stone', 190, 0.9, 1.1), 'Courtier': (E + 'gargoyle', None, 1, 1), 'PrismWyrm': (E + 'dragon_red', 300, 0.9, 1.1),
    'MirrorKnight': (E + 'knight_steel', None, 0.15, 1.25), 'Glassfang': (E + 'wolf', 180, 1, 1.2), 'DuskOoze': (E + 'slime', 275, 1, 0.7),
    'NightKnight': (E + 'knight_dark', 235, 1, 0.9), 'Shadowwyrm': (E + 'dragon_red', 275, 0.8, 0.6), 'Gloomlord': (E + 'demon_winged', 280, 1, 0.85),
    'DuskHound': (E + 'wolf', 275, 0.6, 0.75), 'Eclipse': (E + 'golem_stone', 280, 0.8, 0.7), 'KingGruk': (E + 'goblin_knight', 45, 1.2, 1.05),
    'GrandmaSilt': (E + 'mage_dark', 30, 0.6, 0.95), 'Briarqueen': (E + 'treant', 340, 0.9, 1.05), 'Khalvorn': (E + 'dragon_red', 15, 1.1, 0.9),
    'DuneDevourer': (E + 'demon_winged', 35, 0.8, 0.9), 'CaptainVerra': (E + 'goblin_knight', 175, 1, 1), 'Pyrrhax': (E + 'demon_winged', None, 1.1, 1.05),
    'Isvara': (E + 'mage_dark', 195, 1, 1.15), 'OldIdol': (E + 'golem_sand', 48, 1.3, 1.1), 'VaelMorrow': (E + 'reaper', 280, 1, 0.9),
    'Serrin': (E + 'gargoyle', 330, 1, 1.05), 'DuskKing': (E + 'knight_dark', None, 1, 1.05), 'DuskKingUnbound': (E + 'knight_dark', 345, 1.3, 1),
}


def pack(images, width=1024, pad=2):
    """Shelf-packs sprites into one sheet. Returns the sheet and {id: (x, y, w, h)}."""
    order = sorted(images, key=lambda k: -images[k].height)
    x = y = pad
    shelf = 0
    pos = {}
    for k in order:
        im = images[k]
        if x + im.width + pad > width:
            x = pad
            y += shelf + pad
            shelf = 0
        pos[k] = (x, y, im.width, im.height)
        x += im.width + pad
        shelf = max(shelf, im.height)
    sheet = Image.new('RGBA', (width, y + shelf + pad), (0, 0, 0, 0))
    for k, (px, py, w, h) in pos.items():
        sheet.alpha_composite(images[k], (px, py))
    return sheet, pos


def build_enemies():
    old = json.load(open(os.path.join(RES, 'enemyAtlas.json')))
    ids = [i['id'] for i in old['images'] if not i['id'].endswith('_damaged')]
    missing = [i for i in ids if i not in ENEMIES]
    if missing:
        raise SystemExit(f'no art for enemies: {missing}')
    images = {}
    for eid in ids:
        name, hue, sat, val = ENEMIES[eid]
        im = fit_battlefield(recolor(close_gaps(drop_specks(sprite(name))), hue, sat, val))
        images[eid] = im
        images[eid + '_damaged'] = flash(im)
    # some foes borrow a hit frame under another name (enemies.json damagedImage): give each its own
    order = [i for eid in ids for i in (eid, eid + '_damaged')]
    foes = json.load(open(os.path.join(RES, 'enemies.json')))
    for foe in foes.values():
        hit = foe['damagedImage']
        if hit not in images and foe['image'] in images:
            images[hit] = images[foe['image'] + '_damaged']
            order.append(hit)
    sheet, pos = pack(images)
    sheet.save(os.path.join(RES, 'monsters.png'), optimize=True)
    atlas = {'firstPixelIsTranslucent': True, 'images': [
        {'id': k, 'dim': f'{x},{y},{w},{h}'} for k in order for x, y, w, h in [pos[k]]]}
    with open(os.path.join(RES, 'enemyAtlas.json'), 'w') as f:
        json.dump(atlas, f, indent=1)
        f.write('\n')
    return len(ids), sheet.size


# ------------------------------------------------------------------ bag pictures

def largest_part(img):
    """Keeps the biggest connected shape (drops slivers of neighbouring sprites)."""
    from scipy import ndimage
    a = np.asarray(img).copy()
    mask = a[..., 3] > 40
    lab, n = ndimage.label(ndimage.binary_dilation(mask, iterations=2))
    if n <= 1:
        return img
    sizes = ndimage.sum(mask, lab, range(1, n + 1))
    keep = lab == (int(np.argmax(sizes)) + 1)
    a[..., 3] = np.where(keep, a[..., 3], 0)
    out = Image.fromarray(a, 'RGBA')
    return out.crop(out.getbbox())


def upright(img):
    """Stands a diagonal weapon on its point, for the tall weapon squares (drawn at 2x)."""
    big = img.resize((img.width * 4, img.height * 4), Image.NEAREST)
    rot = big.rotate(45, resample=Image.NEAREST, expand=True)
    rot = rot.crop(rot.getbbox())
    return rot.resize((max(1, rot.width // 2), max(1, rot.height // 2)), Image.NEAREST)


W = 'weapons/'
I = 'items/'
WEAPON_ICONS = {
    'straight_sword': W + 'sword_steel', 'curved_sword': W + 'sword_rose', 'katana': W + 'sword_long', 'greatsword': W + 'sword_flame',
    'colossal_sword': W + 'sword_royal', 'thrusting_sword': W + 'sword_long', 'twinblade': W + 'sword_rose', 'dagger': W + 'dagger_bronze',
    'axe': W + 'axe_battle', 'greataxe': W + 'axe_great', 'hammer': W + 'mace_gold', 'great_hammer': W + 'mace_gold', 'flail': W + 'mace_gold',
    'spear': W + 'spear', 'halberd': W + 'halberd', 'staff': W + 'staff_frost', 'sacred_seal': W + 'staff_sun', 'whip': W + 'whip',
    'bow': W + 'bow',
}
PLAIN_ICONS = {
    'gem': I + 'gem_ruby', 'ring': I + 'bracelet_bronze', 'amulet': I + 'ring_gold', 'material': I + 'ore_iron', 'rune': I + 'scroll_rune',
    'boonstone': I + 'crystal_jade', 'supply': I + 'potion_red',
}


def fit_canvas(img, w, h, scale):
    """Centres a sprite on a transparent canvas the shape of the item's squares (`scale` px per pixel)."""
    cw, ch = w * scale, h * scale
    s = min(cw / img.width, ch / img.height, 1.0)
    im = img if s >= 1 else img.resize((max(1, round(img.width * s)), max(1, round(img.height * s))), Image.NEAREST)
    out = Image.new('RGBA', (cw, ch), (0, 0, 0, 0))
    out.alpha_composite(im, ((cw - im.width) // 2, (ch - im.height) // 2))
    return out


def build_icons():
    done = []
    for cls, name in WEAPON_ICONS.items():
        path = os.path.join(RES, 'items', f'weapon_{cls}.png')
        w, h = 16, 48  # one square wide, three tall
        im = upright(largest_part(sprite(name)))
        # 4 canvas pixels per original pixel keeps the tall squares' shape with room for detail
        fit_canvas(im, w, h, 4).save(path, optimize=True)
        done.append(f'weapon_{cls}')
    for icon, name in PLAIN_ICONS.items():
        path = os.path.join(RES, 'items', f'{icon}.png')
        w, h = 16, 16  # one square
        fit_canvas(sprite(name), w, h, 2).save(path, optimize=True)
        done.append(icon)
    return done


# ------------------------------------------------------------------ world tiles

TILE_COLS = 24


def tile_box(t):
    return (t % TILE_COLS) * 17, (t // TILE_COLS) * 17


def small(img, size):
    """Shrinks a building to a map tile: averaged colours, a little extra contrast, a dark outline."""
    from PIL import ImageEnhance
    from scipy import ndimage
    s = (size - 2) / max(img.width, img.height)
    w, h = max(1, round(img.width * s)), max(1, round(img.height * s))
    im = ImageEnhance.Contrast(img.resize((w, h), Image.BOX)).enhance(1.35)
    a = np.asarray(im).copy()
    solid = a[..., 3] > 110
    a[..., 3] = np.where(solid, 255, 0)
    out = np.zeros((h + 2, w + 2, 4), np.uint8)
    out[1:-1, 1:-1] = a
    ring = ndimage.binary_dilation(np.pad(solid, 1)) & ~np.pad(solid, 1)
    out[ring] = (24, 18, 22, 255)
    return Image.fromarray(out, 'RGBA')


def build_tiles():
    path = os.path.join(RES, 'tiles.png')
    # start from gen_tiles.py's tileset, then repaint the open world (tools/art/gen_world_tiles.py)
    sys.path.insert(0, os.path.dirname(__file__))
    import gen_world_tiles
    tiles = gen_world_tiles.base_sheet()
    terrain = gen_world_tiles.paint(tiles)

    def ground(t):
        x, y = tile_box(t)
        return tiles.crop((x, y, x + 16, y + 16))

    def put(t, img, base):
        x, y = tile_box(t)
        cell = base.copy()
        cell.alpha_composite(img, ((16 - img.width) // 2, 16 - img.height))
        tiles.paste(cell, (x, y))

    grass, grass_alt = ground(26), ground(38)
    dark = Image.fromarray((np.asarray(grass).astype(float) * [0.5, 0.42, 0.62, 1]).astype(np.uint8), 'RGBA')
    keep = small(sprite('buildings/castle_keep'), 16)
    dark_keep = recolor(keep, 272, 0.9, 0.95)
    put(24, keep, grass)
    put(36, keep, grass_alt)
    put(35, dark_keep, dark)
    put(47, dark_keep, dark)
    put(25, small(sprite('buildings/house_red'), 15), grass)
    put(37, small(sprite('buildings/house_blue'), 15), grass_alt)
    chest = small(sprite('items/chest_gold'), 14)
    put(4, chest, ground(3))
    put(16, chest, ground(0))
    tiles.save(path, optimize=True)
    return [24, 25, 35, 36, 37, 47, 4, 16] + terrain


# ------------------------------------------------------------------ hero looks

# one portrait per HERO_LOOKS entry in src/app/dw/aelmoor/creation.ts, in order
PORTRAITS = ['hero_00', 'hero_19', 'hero_02', 'hero_09', 'hero_03', 'hero_26', 'hero_06', 'hero_14']


def build_portraits():
    out = os.path.join(RES, 'aelmoor', 'portraits')
    os.makedirs(out, exist_ok=True)
    for i, name in enumerate(PORTRAITS):
        sprite('characters/' + name).save(os.path.join(out, f'look_{i}.png'), optimize=True)
    return len(PORTRAITS)


# ------------------------------------------------------------------ class figures

# job id (src/app/dw/systems/jobs.ts) -> (figure in art_source/classes/, glow hue or None, glow saturation)
CLASS_ART = {
    'hero': ('blade_knight', None, 1.0), 'warden': ('blade_knight', 210, 0.15), 'berserker': ('blade_knight', 5, 1.1),
    'vanguard': ('abyssal_templar', None, 1.0), 'strider': ('shadow_ranger', None, 1.0), 'shade': ('void_assassin', None, 1.0),
    'ascetic': ('void_assassin', 30, 1.1), 'arcanist': ('dark_sorceress', 205, 1.1), 'wildblood': ('dark_sorceress', None, 1.0),
    'pactbound': ('dark_sorceress', 125, 1.0), 'cantor': ('shadow_ranger', 330, 1.0), 'chaplain': ('abyssal_templar', 200, 1.0),
    'verdant': ('shadow_ranger', 105, 1.0), 'necromancer': ('blood_necromancer', None, 1.0), 'summoner': ('blood_necromancer', 185, 1.0),
    'sunwarden': ('abyssal_templar', 24, 1.2),
}
# an overall tint, for the figures with little coloured light of their own
CLASS_TINT = {'chaplain': (0.86, 0.96, 1.18), 'sunwarden': (1.14, 1.0, 0.78), 'vanguard': (1.0, 1.0, 1.0)}


def recolor_glow(img, hue, sat):
    """Turns a figure's coloured light (not its gold or its shadows) to another colour."""
    if hue is None and sat == 1.0:
        return img
    a = np.asarray(img.convert('RGB')).astype(float) / 255
    h, s, v = rgb_to_hsv(a)
    glow = (s > 0.28) & ~((h > 9) & (h < 60)) & (v > 0.12)  # leaves gold and skin alone
    nh = np.where(glow, hue if hue is not None else h, h)
    ns = np.where(glow, np.clip(s * sat, 0, 1), s)
    rgb = hsv_to_rgb(nh, ns, v)
    return Image.fromarray((np.clip(rgb, 0, 1) * 255).round().astype(np.uint8), 'RGB')


def build_class_art():
    src = os.path.join(ROOT, 'art_source', 'classes')
    out = os.path.join(RES, 'aelmoor', 'classes')
    os.makedirs(out, exist_ok=True)
    for job, (figure, hue, sat) in CLASS_ART.items():
        im = recolor_glow(Image.open(os.path.join(src, figure + '.png')), hue, sat)
        tint = CLASS_TINT.get(job)
        if tint:
            im = Image.fromarray(np.clip(np.asarray(im.convert('RGB')).astype(float) * tint, 0, 255).astype(np.uint8))
        # fade the top edge into the dark so no trace of the sheet's heading shows
        a = np.asarray(im).astype(float)
        fade = np.clip(np.arange(a.shape[0]) / 40, 0, 1)[:, None, None]
        a = a * fade + np.array([10, 8, 12]) * (1 - fade)
        Image.fromarray(a.astype(np.uint8)).save(os.path.join(out, job + '.jpg'), quality=86, optimize=True)
    return len(CLASS_ART)


def main():
    n, size = build_enemies()
    print(f'enemies: {n} (+ hit frames) in monsters.png {size[0]}x{size[1]}')
    print('icons:', ', '.join(build_icons()))
    print('tiles:', build_tiles())
    print('portraits:', build_portraits())
    print('class figures:', build_class_art())


if __name__ == '__main__':
    main()
