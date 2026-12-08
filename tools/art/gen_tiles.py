"""
Generates public/res/tiles.png: the original Aelmoor 16x16 tileset.

Layout (24 columns, 15 rows, 1px spacing, 360 tiles). Indices 0-47 keep the meaning the
existing Tiled maps rely on (floors, walls, doors, overworld terrain); 48-71 are the
water/shore autotiles used by tools/world/gen_world.py; 72+ are new biome, landmark and
dungeon tiles. See TILE_NAMES at the bottom (also written to tools/art/tile_index.json).

Run:  python3 tools/art/gen_tiles.py
"""
import json
import os
import sys

from PIL import Image

sys.path.insert(0, os.path.dirname(__file__))
from pixel import *  # noqa: E402,F401,F403

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))

# --------------------------------------------------------------------------- palette
P = {
    'grass': rgb('5a8c3e'), 'grass_d': rgb('3f6e34'), 'grass_l': rgb('7aaa4e'), 'grass_h': rgb('a0c460'),
    'leaf_dd': rgb('163d33'), 'leaf_d': rgb('1e523c'), 'leaf': rgb('2c6c48'), 'leaf_l': rgb('468a54'), 'leaf_h': rgb('6eaa5c'),
    'trunk': rgb('4e3424'), 'trunk_l': rgb('6e4c30'),
    'water_dd': rgb('163a6e'), 'water_d': rgb('1f4f8f'), 'water': rgb('2a66ac'), 'water_l': rgb('4a8ccc'), 'foam': rgb('d8ecf4'),
    'sand': rgb('dcc48c'), 'sand_d': rgb('c0a46c'), 'sand_l': rgb('f0dcaa'),
    'rock_dd': rgb('2e3244'), 'rock_d': rgb('4a5064'), 'rock': rgb('6c7488'), 'rock_l': rgb('9aa2b6'), 'snow': rgb('e8eef6'),
    'hill': rgb('7a9a50'), 'hill_d': rgb('5a7a40'), 'hill_l': rgb('9cba64'),
    'swamp': rgb('44563a'), 'swamp_d': rgb('344630'), 'swamp_w': rgb('3c5a56'), 'reed': rgb('8a8a44'),
    'snow_s': rgb('aebcd4'), 'snow_d': rgb('c8d4e6'), 'snow_l': rgb('f6faff'),
    'ice': rgb('a8d2e8'), 'ice_l': rgb('d0ecf8'), 'ice_d': rgb('7eb2d6'),
    'ash': rgb('5e5856'), 'ash_d': rgb('46423f'), 'ash_l': rgb('7a706a'),
    'lava': rgb('e66024'), 'lava_l': rgb('ffaa3c'), 'lava_d': rgb('a82a1e'),
    'blight': rgb('56465f'), 'blight_d': rgb('3f3450'), 'blight_l': rgb('6e5c7c'),
    'dusk': rgb('2c2848'), 'dusk_d': rgb('1e1c34'), 'dusk_l': rgb('463e68'), 'glow': rgb('8c6ebe'), 'glow_l': rgb('c4a8f0'),
    'gold': rgb('d8b048'), 'gold_l': rgb('f8d66e'), 'gold_d': rgb('9c7428'), 'ember': rgb('f08c32'),
    'stone': rgb('6e7080'), 'stone_d': rgb('50525e'), 'stone_l': rgb('8e909e'), 'mortar': rgb('3a3a46'),
    'brick': rgb('7a4a3a'), 'brick_d': rgb('5a3428'), 'brick_l': rgb('9a6248'),
    'wood': rgb('7c5434'), 'wood_d': rgb('5a3a22'), 'wood_l': rgb('9c7048'),
    'cloth': rgb('8c2c34'), 'cloth_l': rgb('b44450'), 'cloth_d': rgb('5e1c24'),
    'teal': rgb('1e4a4c'), 'teal_l': rgb('2e6a68'), 'teal_d': rgb('123234'),
    'black': rgb('0c0c14'), 'white': rgb('f4f4f0'), 'crystal': rgb('8ad2e6'), 'crystal_l': rgb('d4f6ff'), 'crystal_d': rgb('4a8cb4'),
    'jungle': rgb('2e7a3a'), 'jungle_l': rgb('4ea44a'), 'jungle_d': rgb('1a5228'),
    'red_rock': rgb('b4583a'), 'red_rock_d': rgb('86402e'), 'red_rock_l': rgb('d27a52'),
    'bone': rgb('d8d0b8'), 'bone_d': rgb('a8a088'),
}


def t16():
    return canvas(16, 16)


# --------------------------------------------------------------------------- ground textures
def ground(base, dark, light, seed, density=0.18, hi=None, hi_density=0.04):
    a = t16()
    fill(a, base)
    r = rng(seed)
    speckle(a, [dark], density, r)
    speckle(a, [light], density * 0.6, r)
    if hi:
        speckle(a, [hi], hi_density, r)
    return a


def grass(seed='grass'):
    a = ground(P['grass'], P['grass_d'], P['grass_l'], seed, 0.12)
    r = rng(seed + 'blades')
    for _ in range(5):
        x, y = r.randrange(1, 15), r.randrange(2, 15)
        put(a, x, y, P['grass_h'])
        put(a, x, y - 1, P['grass_l'])
    return a


def meadow():
    a = grass('meadow')
    r = rng('flowers')
    for _ in range(6):
        x, y = r.randrange(1, 15), r.randrange(1, 15)
        c = r.choice([rgb('f4e070'), rgb('f0f0ec'), rgb('e88aa8'), rgb('9cc8f0')])
        put(a, x, y, c)
    return a


def sand(seed='sand'):
    a = ground(P['sand'], P['sand_d'], P['sand_l'], seed, 0.14)
    return a


def dunes():
    a = sand('dunes')
    for y0 in (4, 11):
        for x in range(16):
            y = y0 + (1 if (x // 3) % 2 else 0)
            put(a, x, y, P['sand_d'])
            put(a, x, y - 1, P['sand_l'])
    return a


def snow(seed='snow'):
    a = ground(P['snow'], P['snow_d'], P['snow_l'], seed, 0.10)
    r = rng(seed + 's')
    for _ in range(3):
        x, y = r.randrange(1, 14), r.randrange(1, 15)
        hline(a, x, x + 2, y, P['snow_s'])
    return a


def ice():
    a = t16()
    fill(a, P['ice'])
    r = rng('ice')
    speckle(a, [P['ice_d']], 0.05, r)
    line(a, 2, 13, 9, 6, P['ice_l'])
    line(a, 3, 13, 10, 6, P['ice_l'])
    line(a, 10, 14, 14, 10, P['ice_l'])
    line(a, 9, 3, 12, 1, P['ice_d'])
    return a


def ash():
    a = ground(P['ash'], P['ash_d'], P['ash_l'], 'ash', 0.18)
    r = rng('embers')
    for _ in range(3):
        put(a, r.randrange(16), r.randrange(16), P['ember'])
    return a


def lava():
    a = t16()
    fill(a, P['lava'])
    n = value_noise(16, 16, 5, 'lava')
    for y in range(16):
        for x in range(16):
            v = n[y, x]
            if v > 0.68:
                put(a, x, y, P['lava_l'])
            elif v < 0.3:
                put(a, x, y, P['lava_d'])
            elif v < 0.36:
                put(a, x, y, rgb('2a1a18'))
    return a


def blight_ground():
    a = ground(P['blight'], P['blight_d'], P['blight_l'], 'blight', 0.18)
    r = rng('blightcracks')
    for _ in range(2):
        x, y = r.randrange(2, 12), r.randrange(2, 12)
        line(a, x, y, x + 3, y + 2, P['blight_d'])
        put(a, x + 1, y, P['glow'])
    return a


def dusk_ground():
    a = ground(P['dusk'], P['dusk_d'], P['dusk_l'], 'duskg', 0.2)
    r = rng('duskmotes')
    for _ in range(3):
        put(a, r.randrange(16), r.randrange(16), P['glow'])
    return a


def badlands():
    a = ground(P['red_rock'], P['red_rock_d'], P['red_rock_l'], 'mesa', 0.16)
    hline(a, 0, 15, 5, P['red_rock_d'])
    hline(a, 0, 15, 11, P['red_rock_d'])
    hline(a, 0, 15, 4, P['red_rock_l'])
    return a


def beach():
    a = sand('beach')
    r = rng('shells')
    for _ in range(3):
        put(a, r.randrange(16), r.randrange(16), P['white'])
    return a


def jungle_floor():
    a = ground(P['jungle'], P['jungle_d'], P['jungle_l'], 'jfloor', 0.16)
    r = rng('fern')
    for _ in range(4):
        x, y = r.randrange(2, 14), r.randrange(3, 14)
        put(a, x, y, P['leaf_h'])
        put(a, x - 1, y + 1, P['jungle_l'])
        put(a, x + 1, y + 1, P['jungle_l'])
    return a


def swamp():
    a = ground(P['swamp'], P['swamp_d'], P['grass_d'], 'swamp', 0.2)
    for (cx, cy, rx, ry) in ((5, 5, 4, 2.2), (11, 11, 3.5, 2)):
        m = mask_ellipse(16, 16, cx, cy, rx, ry)
        paint_mask(a, m, P['swamp_w'])
        paint_mask(a, inner_edge(m), P['swamp_d'])
    put(a, 4, 4, P['water_l'])
    put(a, 10, 10, P['water_l'])
    for x, y in ((13, 3), (2, 12), (8, 8)):
        vline(a, x, y, y + 2, P['reed'])
        put(a, x, y - 1, rgb('6a4a2a'))
    return a


def marsh_reeds():
    a = swamp()
    for x in range(1, 16, 3):
        vline(a, x, 9, 14, P['reed'])
        put(a, x, 8, rgb('6a4a2a'))
    return a


# --------------------------------------------------------------------------- vegetation
def tree_blob(a, cx, cy, r, base, light, dark, outline, seed):
    m = mask_ellipse(16, 16, cx, cy, r, r * 0.95)
    shade_mask(a, m, base, light, dark, outline=outline)
    rr = rng(seed)
    ys, xs = np.nonzero(m)
    for _ in range(3):
        i = rr.randrange(len(xs))
        put(a, int(xs[i]), int(ys[i]), light)


def forest(ground_fn=grass, base=None, light=None, dark=None, outline=None, seed='forest'):
    a = ground_fn()
    base = base or P['leaf']
    light = light or P['leaf_h']
    dark = dark or P['leaf_dd']
    outline = outline or P['leaf_dd']
    # trunks
    for x, y in ((4, 11), (11, 12), (8, 6)):
        vline(a, x, y, y + 2, P['trunk'])
    tree_blob(a, 4.5, 8.5, 3.6, base, light, dark, outline, seed + '1')
    tree_blob(a, 11.5, 9.5, 3.6, base, light, dark, outline, seed + '2')
    tree_blob(a, 8, 4.5, 3.4, base, light, dark, outline, seed + '3')
    return a


def pine(a, cx, base_y, h, body, light, dark, outline, snowy=False):
    pts = [(cx, base_y - h), (cx + 3.6, base_y), (cx - 3.6, base_y)]
    m = mask_poly(16, 16, pts)
    shade_mask(a, m, body, light, dark, light_dir=(-1, 0), outline=outline)
    if snowy:
        ys, xs = np.nonzero(m)
        for y, x in zip(ys, xs):
            if (y - (base_y - h)) % 3 == 0:
                put(a, int(x), int(y), P['snow_l'])
    vline(a, int(cx), base_y, base_y + 1, P['trunk'])


def snow_forest():
    a = snow('snowforest')
    pine(a, 4.5, 12, 9, P['leaf_d'], P['leaf_l'], P['leaf_dd'], P['leaf_dd'], snowy=True)
    pine(a, 11.5, 14, 10, P['leaf_d'], P['leaf_l'], P['leaf_dd'], P['leaf_dd'], snowy=True)
    return a


def dead_forest():
    a = blight_ground()
    for x0, y0, h in ((4, 14, 10), (11, 15, 11)):
        vline(a, x0, y0 - h, y0, rgb('2a2030'))
        vline(a, x0 + 1, y0 - h + 2, y0, rgb('4a3a52'))
        line(a, x0, y0 - h + 3, x0 - 3, y0 - h, rgb('2a2030'))
        line(a, x0 + 1, y0 - h + 5, x0 + 4, y0 - h + 2, rgb('2a2030'))
        line(a, x0, y0 - h + 7, x0 - 2, y0 - h + 5, rgb('2a2030'))
    return a


def dusk_forest():
    a = dusk_ground()
    for x0, y0, h in ((4, 14, 11), (11, 15, 12)):
        vline(a, x0, y0 - h, y0, P['black'])
        line(a, x0, y0 - h + 2, x0 - 3, y0 - h - 1, P['black'])
        line(a, x0, y0 - h + 4, x0 + 3, y0 - h + 1, P['black'])
        put(a, x0 - 3, y0 - h - 1, P['glow_l'])
        put(a, x0 + 3, y0 - h + 1, P['glow'])
    return a


def jungle():
    a = jungle_floor()
    for cx, cy in ((4, 6), (11, 5), (8, 11), (13, 12), (2, 12)):
        for dx, dy in ((-3, 1), (3, 1), (-2, -2), (2, -2), (0, -3)):
            line(a, cx, cy, cx + dx, cy + dy, P['jungle_l'])
        put(a, cx, cy, P['jungle_d'])
        for dx, dy in ((-3, 1), (3, 1)):
            put(a, cx + dx, cy + dy + 1, P['jungle_d'])
    return a


def mangrove():
    a = swamp()
    tree_blob(a, 8, 6, 4.5, P['jungle_d'], P['jungle_l'], P['leaf_dd'], P['leaf_dd'], 'mangrove')
    for x in (5, 8, 11):
        line(a, 8, 9, x, 14, P['trunk'])
    return a


def briar():
    a = grass('briar')
    for (cx, cy) in ((4, 5), (11, 4), (6, 11), (12, 11)):
        m = mask_ellipse(16, 16, cx, cy, 3.4, 2.8)
        shade_mask(a, m, rgb('3c5a2c'), rgb('5e7c3a'), rgb('243a1c'), outline=rgb('1c2a14'))
        put(a, cx - 1, cy - 1, rgb('c23a4a'))
        put(a, cx + 2, cy, rgb('1c2a14'))
    return a


# --------------------------------------------------------------------------- relief
def hills(ground_fn=grass, body=None, light=None, dark=None, seed='hills'):
    a = ground_fn()
    body, light, dark = body or P['hill'], light or P['hill_l'], dark or P['hill_d']
    for cx, base, w, h in ((5, 11, 5, 5), (11, 14, 5, 5)):
        pts = [(cx - w, base), (cx - w / 2, base - h + 1), (cx, base - h), (cx + w / 2, base - h + 1), (cx + w, base)]
        m = mask_poly(16, 16, pts)
        shade_mask(a, m, body, light, dark, light_dir=(-1, -1), outline=darker(dark, 0.7))
    return a


def mountain(ground_fn=grass, body=None, light=None, dark=None, cap=None, outline=None, seed='mtn'):
    a = ground_fn()
    body, light, dark = body or P['rock'], light or P['rock_l'], dark or P['rock_d']
    outline = outline or P['rock_dd']
    for cx, base, w, h in ((8, 15, 7.5, 13), (3, 15, 3.5, 7), (13, 15, 3.5, 8)):
        pts = [(cx - w, base), (cx, base - h), (cx + w, base)]
        m = mask_poly(16, 16, pts)
        paint_mask(a, m, body)
        ys, xs = np.nonzero(m)
        for y, x in zip(ys, xs):
            if x + 0.5 < cx:
                put(a, int(x), int(y), light if (x + y) % 5 else body)
            elif (x + y) % 4 == 0:
                put(a, int(x), int(y), dark)
            else:
                put(a, int(x), int(y), dark if x > cx + 1 else body)
            if cap and y < base - h + h * 0.38:
                put(a, int(x), int(y), cap if x + 0.5 < cx + 1 else P['snow_s'])
        paint_mask(a, outline_mask(m), outline)
    return a


def crystals():
    a = blight_ground()
    for cx, base, h in ((5, 14, 10), (10, 15, 12), (13, 12, 6)):
        pts = [(cx - 2, base), (cx - 2, base - h + 3), (cx, base - h), (cx + 2, base - h + 3), (cx + 2, base)]
        m = mask_poly(16, 16, pts)
        shade_mask(a, m, P['crystal'], P['crystal_l'], P['crystal_d'], light_dir=(-1, 0), outline=rgb('243c5c'))
    return a


def graves():
    a = blight_ground()
    for x, y in ((3, 6), (10, 4), (6, 12), (13, 11)):
        rect(a, x - 1, y - 2, x + 1, y + 1, P['stone_l'])
        put(a, x - 1, y - 2, P['stone'])
        put(a, x + 1, y - 2, P['stone'])
        hline(a, x - 1, x + 1, y + 1, P['stone_d'])
        put(a, x, y - 1, P['stone_d'])
        hline(a, x - 2, x + 2, y + 2, P['blight_d'])
    return a


def reef():
    a = water_open()
    for cx, cy in ((5, 6), (11, 10), (4, 12)):
        m = mask_ellipse(16, 16, cx, cy, 2.5, 2)
        shade_mask(a, m, P['rock'], P['rock_l'], P['rock_d'], outline=P['foam'])
    return a


# --------------------------------------------------------------------------- water + shore autotiles
def water_open(seed='water'):
    a = t16()
    fill(a, P['water'])
    n = value_noise(16, 16, 4, seed)
    for y in range(16):
        for x in range(16):
            if n[y, x] < 0.3:
                put(a, x, y, P['water_d'])
            elif n[y, x] > 0.72:
                put(a, x, y, P['water_l'])
    for x, y in ((3, 4), (10, 9), (6, 13)):
        hline(a, x, x + 2, y, P['water_l'])
        put(a, x + 1, y - 1, P['foam'])
    return a


SHORE_W = 3


def shore_tile(mask, corners=()):
    """mask bits: N=1, E=2, S=4, W=8 (sand along those edges); corners: 'ne','se','sw','nw' nubs."""
    a = water_open('w%d%s' % (mask, ''.join(corners)))
    sandc, foam = P['sand'], P['foam']

    def is_sand(x, y):
        if mask & 1 and y < SHORE_W:
            return True
        if mask & 4 and y > 15 - SHORE_W:
            return True
        if mask & 8 and x < SHORE_W:
            return True
        if mask & 2 and x > 15 - SHORE_W:
            return True
        for c in corners:
            cx = 0 if 'w' in c else 15
            cy = 0 if 'n' in c else 15
            if abs(x - cx) + abs(y - cy) < SHORE_W + 1:
                return True
        return False

    sm = np.zeros((16, 16), dtype=bool)
    for y in range(16):
        for x in range(16):
            sm[y, x] = is_sand(x, y)
    # wobble the edge a little
    r = rng('wob%d' % mask)
    for y in range(16):
        for x in range(16):
            if sm[y, x] and inner_edge(sm)[y, x] and r.random() < 0.25:
                sm[y, x] = False
    paint_mask(a, sm, sandc)
    rr = rng('sd%d' % mask)
    ys, xs = np.nonzero(sm)
    for y, x in zip(ys, xs):
        if rr.random() < 0.15:
            put(a, int(x), int(y), P['sand_d'])
    paint_mask(a, outline_mask(sm), foam)
    return a


# --------------------------------------------------------------------------- landmarks (overworld icons)
def keep_icon(ground_fn=grass, wall=None, roof=None, flag=None):
    a = ground_fn()
    wall = wall or P['stone_l']
    roof = roof or P['teal_l']
    flag = flag or P['gold']
    rect(a, 2, 7, 13, 14, wall)
    for x in range(2, 14, 2):
        put(a, x, 6, wall)
    rect(a, 2, 3, 4, 14, wall)
    rect(a, 11, 3, 13, 14, wall)
    for x in (2, 4, 11, 13):
        put(a, x, 2, wall)
    hline(a, 2, 13, 14, P['stone_d'])
    vline(a, 4, 3, 14, P['stone'])
    vline(a, 13, 3, 14, P['stone'])
    rect(a, 7, 10, 8, 14, P['wood_d'])
    put(a, 7, 9, P['wood_d'])
    put(a, 8, 9, P['wood_d'])
    put(a, 3, 8, P['gold_l'])
    put(a, 12, 8, P['gold_l'])
    vline(a, 8, 1, 6, P['wood'])
    rect(a, 9, 1, 11, 2, flag)
    paint_mask(a, outline_mask(a[:, :, 3] > 0) & False, P['black'])
    for y in range(16):
        for x in range(16):
            pass
    hline(a, 5, 10, 7, roof)
    return a


def town_icon(ground_fn=grass, roof=None, wall=None):
    a = ground_fn()
    roof = roof or P['cloth']
    wall = wall or rgb('d8c8a8')
    for x0, y0 in ((1, 3), (8, 7)):
        pts = [(x0, y0 + 4), (x0 + 3.5, y0), (x0 + 7, y0 + 4)]
        m = mask_poly(16, 16, pts)
        shade_mask(a, m, roof, lighter(roof, 0.3), darker(roof), outline=P['black'])
        rect(a, x0 + 1, y0 + 4, x0 + 6, y0 + 7, wall)
        rect(a, x0 + 3, y0 + 5, x0 + 4, y0 + 7, P['wood_d'])
        put(a, x0 + 2, y0 + 5, P['gold_l'])
        hline(a, x0 + 1, x0 + 6, y0 + 8, P['black'])
    return a


def cave_entrance(ground_fn=grass, rock=None):
    a = ground_fn()
    rock = rock or P['rock']
    m = mask_ellipse(16, 16, 8, 11, 7.5, 7)
    m[15, :] = False
    shade_mask(a, m, rock, P['rock_l'], P['rock_d'], outline=P['rock_dd'])
    hole = mask_ellipse(16, 16, 8, 13, 3.5, 4)
    paint_mask(a, hole, P['black'])
    return a


def stairs_icon(ground_fn=grass):
    a = ground_fn()
    rect(a, 3, 3, 12, 13, P['stone_d'])
    for i, y in enumerate(range(4, 13, 2)):
        rect(a, 4 + i, y, 11, y, P['stone_l'])
        hline(a, 4 + i, 11, y + 1, P['mortar'])
    return a


def bridge():
    a = water_open('bridge')
    rect(a, 0, 3, 15, 12, P['wood'])
    for x in range(0, 16, 3):
        vline(a, x, 3, 12, P['wood_d'])
    hline(a, 0, 15, 3, P['wood_l'])
    hline(a, 0, 15, 12, P['wood_d'])
    hline(a, 0, 15, 2, P['trunk'])
    hline(a, 0, 15, 13, P['trunk'])
    return a


def dark_keep():
    a = blight_ground()
    rect(a, 3, 5, 12, 14, P['dusk_l'])
    rect(a, 6, 1, 9, 14, P['dusk'])
    put(a, 6, 0, P['dusk'])
    put(a, 9, 0, P['dusk'])
    for x in (3, 5, 10, 12):
        put(a, x, 4, P['dusk_l'])
    rect(a, 7, 10, 8, 14, P['black'])
    put(a, 7, 4, P['glow_l'])
    put(a, 8, 6, P['glow'])
    put(a, 4, 8, P['glow'])
    put(a, 11, 8, P['glow'])
    return a


def lantern_shrine(ground_fn=grass):
    a = ground_fn()
    rect(a, 4, 11, 11, 14, P['stone_l'])
    hline(a, 4, 11, 14, P['stone_d'])
    vline(a, 7, 4, 11, P['stone_d'])
    vline(a, 8, 4, 11, P['stone'])
    rect(a, 6, 2, 9, 5, P['gold_d'])
    rect(a, 7, 3, 8, 4, P['lava_l'])
    put(a, 7, 1, P['gold'])
    put(a, 8, 1, P['gold'])
    for dx, dy in ((-3, 0), (4, 0), (0, -3), (0, 4), (-2, -2), (3, -2)):
        put(a, 7 + dx, 3 + dy, rgb('fff0a0'))
    return a


def tower_icon(ground_fn=grass, body=None):
    a = ground_fn()
    body = body or P['stone']
    rect(a, 5, 3, 10, 14, body)
    vline(a, 5, 3, 14, P['stone_l'])
    vline(a, 10, 3, 14, P['stone_d'])
    for x in (5, 7, 9):
        rect(a, x, 1, x, 2, body)
    rect(a, 7, 10, 8, 14, P['black'])
    put(a, 7, 6, P['black'])
    rect(a, 3, 13, 4, 14, P['rock_d'])
    rect(a, 11, 12, 12, 14, P['rock_d'])
    return a


def spire_icon():
    a = sand('spire')
    pts = [(2, 15), (8, 1), (14, 15)]
    m = mask_poly(16, 16, pts)
    shade_mask(a, m, P['sand_d'], P['sand_l'], rgb('8c6c40'), light_dir=(-1, 0), outline=rgb('5c4428'))
    rect(a, 7, 11, 8, 14, P['black'])
    for y in range(4, 15, 3):
        hline(a, 8 - (y - 1) * 6 // 14 + 1, 8 + (y - 1) * 6 // 14 - 1, y, rgb('9c7c48'))
    return a


def port_icon():
    a = town_icon(beach, roof=P['water_d'])
    vline(a, 13, 1, 6, P['wood_d'])
    rect(a, 11, 1, 12, 4, P['white'])
    return a


def ice_palace():
    a = snow('icepal')
    for cx, h in ((4, 9), (8, 13), (12, 9)):
        pts = [(cx - 2, 15), (cx - 2, 15 - h + 3), (cx, 15 - h), (cx + 2, 15 - h + 3), (cx + 2, 15)]
        m = mask_poly(16, 16, pts)
        shade_mask(a, m, P['ice'], P['ice_l'], P['ice_d'], light_dir=(-1, 0), outline=rgb('3a6c94'))
    rect(a, 7, 12, 8, 15, rgb('1c3858'))
    return a


def forge_icon():
    a = ash()
    pts = [(1, 15), (6, 4), (10, 4), (15, 15)]
    m = mask_poly(16, 16, pts)
    shade_mask(a, m, P['ash_d'], P['ash_l'], rgb('2a2624'), outline=rgb('1a1614'))
    rect(a, 6, 3, 10, 5, P['lava'])
    hline(a, 7, 9, 3, P['lava_l'])
    rect(a, 7, 11, 9, 15, P['lava_d'])
    put(a, 8, 12, P['lava_l'])
    put(a, 7, 1, P['ash_l'])
    put(a, 9, 0, P['ash_l'])
    return a


def temple_icon():
    a = jungle_floor()
    for i, (x0, x1, y) in enumerate(((2, 13, 12), (3, 12, 9), (5, 10, 6), (6, 9, 3))):
        rect(a, x0, y, x1, y + 2, rgb('8a8a6a') if i % 2 else rgb('a4a27c'))
        hline(a, x0, x1, y + 2, rgb('5c5a44'))
    rect(a, 7, 12, 8, 14, P['black'])
    put(a, 3, 10, P['jungle_l'])
    put(a, 12, 7, P['jungle_l'])
    return a


def barrow_icon():
    a = blight_ground()
    m = mask_ellipse(16, 16, 8, 13, 7.5, 6.5)
    m[15, :] = False
    shade_mask(a, m, rgb('4c5a3c'), rgb('6a7a4c'), rgb('2e3a26'), outline=rgb('1e2618'))
    rect(a, 6, 10, 9, 14, P['stone_d'])
    rect(a, 7, 11, 8, 14, P['black'])
    hline(a, 5, 10, 9, P['stone_l'])
    return a


def crystal_city():
    a = grass('ccity')
    for cx, h in ((3, 8), (8, 13), (13, 9), (6, 6), (11, 7)):
        pts = [(cx - 1.5, 15), (cx - 1.5, 15 - h + 2), (cx, 15 - h), (cx + 1.5, 15 - h + 2), (cx + 1.5, 15)]
        m = mask_poly(16, 16, pts)
        shade_mask(a, m, P['white'], P['crystal_l'], P['crystal'], light_dir=(-1, 0), outline=P['crystal_d'])
    return a


def dusk_citadel():
    a = dusk_ground()
    for cx, h in ((3, 9), (8, 15), (13, 10)):
        rect(a, cx - 2, 16 - h, cx + 2, 15, P['black'])
        put(a, cx - 2, 15 - h, P['black'])
        put(a, cx + 2, 15 - h, P['black'])
        put(a, cx, 18 - h, P['glow_l'])
    rect(a, 7, 12, 8, 15, P['glow'])
    return a


def dusk_barrier():
    a = bridge()
    for y in range(16):
        for x in range(16):
            if (x + y) % 3 == 0:
                put(a, x, y, P['glow'] + ())
            elif (x - y) % 4 == 0:
                put(a, x, y, P['dusk'])
    rect(a, 0, 0, 15, 0, P['glow_l'])
    rect(a, 0, 15, 15, 15, P['glow_l'])
    return a


def frozen_lake():
    a = ice()
    rect(a, 0, 0, 15, 0, P['snow'])
    return a


# --------------------------------------------------------------------------- interiors
def brick_floor(base=None, dark=None, light=None):
    base, dark, light = base or P['brick'], dark or P['brick_d'], light or P['brick_l']
    a = t16()
    fill(a, base)
    for row in range(4):
        y = row * 4
        hline(a, 0, 15, y + 3, dark)
        off = 0 if row % 2 == 0 else 4
        for x in range(off, 16, 8):
            vline(a, x, y, y + 2, dark)
        hline(a, 0, 15, y, light)
    return a


def stone_floor(base=None, dark=None, light=None):
    base, dark, light = base or P['stone'], dark or P['stone_d'], light or P['stone_l']
    a = t16()
    fill(a, base)
    for y in (0, 8):
        hline(a, 0, 15, y, dark)
    for x in (0, 8):
        vline(a, x, 0, 15, dark)
    for (x, y) in ((1, 1), (9, 9), (9, 1), (1, 9)):
        hline(a, x, x + 6, y, light)
        vline(a, x, y, y + 6, light)
    r = rng('sf%s' % str(base))
    speckle(a, [dark], 0.05, r)
    return a


def block_wall(base=None, dark=None, light=None, mortar=None, seed='wall'):
    base, dark, light = base or P['stone_d'], dark or P['rock_dd'], light or P['stone']
    mortar = mortar or P['mortar']
    a = t16()
    fill(a, mortar)
    for row in range(4):
        y = row * 4
        off = 0 if row % 2 == 0 else 4
        for x0 in range(-8 + off, 16, 8):
            rect(a, max(0, x0), y, min(15, x0 + 6), y + 2, base)
            hline(a, max(0, x0), min(15, x0 + 6), y, light)
            put(a, min(15, x0 + 6), y + 2, dark)
    r = rng(seed)
    speckle(a, [dark], 0.04, r)
    return a


def rough_wall():
    a = t16()
    fill(a, P['rock_d'])
    n = value_noise(16, 16, 4, 'rough')
    for y in range(16):
        for x in range(16):
            v = n[y, x]
            put(a, x, y, P['rock'] if v > 0.6 else (P['rock_dd'] if v < 0.3 else P['rock_d']))
    for x, y in ((3, 3), (10, 6), (6, 11), (13, 13)):
        put(a, x, y, P['rock_l'])
    return a


def counter():
    a = brick_floor()
    rect(a, 0, 3, 15, 12, P['wood'])
    hline(a, 0, 15, 3, P['wood_l'])
    hline(a, 0, 15, 12, P['wood_d'])
    hline(a, 0, 15, 13, P['black'])
    for x in (3, 12):
        vline(a, x, 4, 11, P['wood_d'])
    return a


def chest(base_fn=brick_floor):
    a = base_fn()
    rect(a, 2, 5, 13, 13, P['wood'])
    rect(a, 2, 5, 13, 8, P['wood_l'])
    hline(a, 2, 13, 8, P['wood_d'])
    rect(a, 2, 5, 2, 13, P['gold_d'])
    rect(a, 13, 5, 13, 13, P['gold_d'])
    hline(a, 2, 13, 5, P['gold'])
    hline(a, 2, 13, 13, P['black'])
    rect(a, 7, 8, 8, 10, P['gold_l'])
    put(a, 7, 10, P['gold_d'])
    return a


def door(barred=False):
    a = t16()
    fill(a, P['stone_d'])
    rect(a, 2, 1, 13, 15, P['wood'])
    for x in (5, 8, 11):
        vline(a, x, 2, 15, P['wood_d'])
    hline(a, 2, 13, 1, P['wood_l'])
    for y in (4, 11):
        hline(a, 2, 13, y, P['rock_dd'])
    put(a, 11, 8, P['gold_l'])
    if barred:
        for x in (4, 7, 10, 13):
            vline(a, x, 1, 15, P['rock_dd'])
    return a


def stairs(down=True):
    a = t16()
    fill(a, P['black'])
    for i in range(5):
        y = 2 + i * 3
        x0 = 1 + i if down else 6 - i
        rect(a, x0, y, 14 - (0 if down else i), y + 1, P['stone_l'] if down else P['stone'])
        hline(a, x0, 14, y + 2, P['stone_d'])
    return a


def carpet():
    a = t16()
    fill(a, P['cloth'])
    vline(a, 0, 0, 15, P['gold'])
    vline(a, 15, 0, 15, P['gold'])
    vline(a, 1, 0, 15, P['cloth_d'])
    vline(a, 14, 0, 15, P['cloth_d'])
    for y in range(0, 16, 4):
        put(a, 7, y + 1, P['gold_d'])
        put(a, 8, y + 1, P['gold_d'])
        put(a, 6, y + 2, P['cloth_l'])
        put(a, 9, y + 2, P['cloth_l'])
    return a


def sign(kind):
    a = brick_floor()
    rect(a, 1, 2, 14, 12, P['wood_d'])
    rect(a, 2, 3, 13, 11, P['wood'])
    hline(a, 2, 13, 3, P['wood_l'])
    vline(a, 3, 12, 15, P['wood_d'])
    vline(a, 12, 12, 15, P['wood_d'])
    if kind == 'weapon':
        line(a, 4, 10, 11, 4, P['stone_l'])
        line(a, 5, 10, 11, 5, P['white'])
        line(a, 4, 7, 7, 10, P['gold'])
    elif kind == 'inn':
        rect(a, 4, 6, 11, 9, P['white'])
        rect(a, 4, 5, 6, 7, P['cloth_l'])
        hline(a, 4, 11, 10, P['wood_d'])
        put(a, 4, 10, P['wood_d'])
        put(a, 11, 10, P['wood_d'])
    elif kind == 'armor':
        m = mask_poly(16, 16, [(4, 4), (11, 4), (11, 8), (7.5, 11.5), (4, 8)])
        shade_mask(a, m, P['stone_l'], P['white'], P['stone'], outline=P['rock_dd'])
        vline(a, 7, 5, 9, P['cloth'])
        hline(a, 5, 10, 6, P['cloth'])
    elif kind == 'item':
        m = mask_ellipse(16, 16, 7.5, 8, 3.5, 3)
        shade_mask(a, m, P['sand_d'], P['sand_l'], P['wood_d'], outline=P['wood_d'])
        hline(a, 6, 9, 4, P['wood_d'])
        put(a, 7, 8, P['gold_l'])
    elif kind == 'smith':
        rect(a, 4, 6, 11, 8, P['rock_d'])
        rect(a, 6, 9, 9, 10, P['rock_d'])
        hline(a, 3, 12, 6, P['rock_l'])
        line(a, 9, 3, 12, 5, P['wood_l'])
    return a


def hearth():
    a = block_wall()
    rect(a, 3, 5, 12, 15, P['black'])
    rect(a, 2, 4, 13, 4, P['stone_l'])
    for x, y, c in ((6, 13, 'lava'), (8, 12, 'lava_l'), (9, 13, 'lava'), (7, 11, 'ember'), (7, 14, 'lava_d'), (10, 14, 'lava_d')):
        put(a, x, y, P[c])
    put(a, 8, 13, P['lava_l'])
    return a


def barrier_floor():
    a = t16()
    fill(a, P['dusk'])
    for y in range(16):
        for x in range(16):
            if (x + y) % 4 == 0 or (x - y) % 4 == 0:
                put(a, x, y, P['glow'])
    return a


def cave_floor():
    a = ground(rgb('2a2a30'), rgb('1e1e24'), rgb('3a3a42'), 'cavef', 0.2)
    return a


def gravel():
    return ground(P['stone_d'], P['rock_dd'], P['stone'], 'gravel', 0.4)


def void_tile():
    a = t16()
    fill(a, P['black'])
    return a


def shield_sign():
    return sign('armor')


def themed(floor_base, floor_d, floor_l, seed, crack=None):
    a = ground(floor_base, floor_d, floor_l, seed, 0.18)
    if crack:
        line(a, 3, 4, 7, 8, crack)
        line(a, 7, 8, 6, 12, crack)
    return a


def throne():
    a = carpet()
    rect(a, 3, 2, 12, 13, P['gold_d'])
    rect(a, 4, 6, 11, 11, P['cloth'])
    rect(a, 4, 1, 11, 5, P['gold'])
    put(a, 4, 0, P['gold_l'])
    put(a, 7, 0, P['gold_l'])
    put(a, 11, 0, P['gold_l'])
    hline(a, 3, 12, 13, P['black'])
    return a


def altar():
    a = stone_floor()
    rect(a, 3, 7, 12, 13, P['stone_l'])
    hline(a, 3, 12, 13, P['stone_d'])
    rect(a, 5, 3, 10, 7, P['teal'])
    rect(a, 6, 4, 9, 6, P['teal_l'])
    hline(a, 5, 10, 3, P['gold'])
    put(a, 7, 2, P['lava_l'])
    put(a, 8, 1, P['gold_l'])
    return a


def lantern_post():
    a = stone_floor()
    vline(a, 7, 6, 15, P['rock_dd'])
    vline(a, 8, 6, 15, P['rock_d'])
    rect(a, 5, 1, 10, 6, P['gold_d'])
    rect(a, 6, 2, 9, 5, P['lava_l'])
    put(a, 7, 3, rgb('fff4c0'))
    return a


def pillar():
    a = stone_floor()
    rect(a, 4, 1, 11, 15, P['stone_l'])
    vline(a, 4, 1, 15, P['white'])
    vline(a, 11, 1, 15, P['stone_d'])
    hline(a, 3, 12, 1, P['stone_l'])
    hline(a, 3, 12, 15, P['stone_d'])
    return a


def bookshelf():
    a = t16()
    fill(a, P['wood_d'])
    for y in (1, 6, 11):
        hline(a, 1, 14, y + 4, P['wood_l'])
        x = 1
        r = rng('books%d' % y)
        while x < 14:
            c = r.choice([P['cloth'], P['teal_l'], P['gold_d'], P['jungle'], P['dusk_l']])
            vline(a, x, y, y + 3, c)
            x += 1
    return a


def barrels():
    a = stone_floor()
    for cx in (5, 11):
        m = mask_ellipse(16, 16, cx, 9, 3.5, 5)
        shade_mask(a, m, P['wood'], P['wood_l'], P['wood_d'], outline=P['black'])
        for y in (6, 12):
            hline(a, cx - 3, cx + 3, y, P['rock_d'])
    return a


def bed():
    a = wood_floor()
    rect(a, 2, 1, 13, 14, P['wood_d'])
    rect(a, 3, 2, 12, 13, P['white'])
    rect(a, 3, 6, 12, 13, P['cloth'])
    hline(a, 3, 12, 6, P['cloth_l'])
    rect(a, 4, 2, 11, 4, P['snow_l'])
    return a


def table():
    a = wood_floor()
    m = mask_ellipse(16, 16, 8, 8, 6, 5)
    shade_mask(a, m, P['wood'], P['wood_l'], P['wood_d'], outline=P['black'])
    put(a, 6, 7, P['white'])
    put(a, 10, 8, P['gold'])
    return a


def wood_floor():
    a = t16()
    fill(a, P['wood'])
    for y in range(0, 16, 4):
        hline(a, 0, 15, y, P['wood_d'])
        off = (y // 4) * 5 % 16
        vline(a, off, y + 1, y + 3, P['wood_d'])
        hline(a, 0, 15, y + 1, P['wood_l'])
    return a


def cobble():
    a = t16()
    fill(a, P['stone_d'])
    for y0 in range(0, 16, 4):
        off = 0 if (y0 // 4) % 2 == 0 else 2
        for x0 in range(-4 + off, 16, 4):
            rect(a, max(0, x0 + 0), y0, min(15, x0 + 2), y0 + 2, P['stone'])
            put(a, max(0, x0), y0, P['stone_l'])
    return a


def path_grass():
    a = grass('path')
    rect(a, 5, 0, 10, 15, P['sand_d'])
    vline(a, 5, 0, 15, P['sand'])
    speckle(a, [P['sand']], 0.2, rng('pth'), (6, 0, 10, 15))
    return a


def fountain():
    a = cobble()
    m = mask_ellipse(16, 16, 8, 8, 7, 6)
    shade_mask(a, m, P['stone_l'], P['white'], P['stone_d'], outline=P['rock_dd'])
    paint_mask(a, mask_ellipse(16, 16, 8, 8, 5, 4), P['water_l'])
    vline(a, 8, 3, 8, P['foam'])
    put(a, 7, 4, P['foam'])
    put(a, 9, 4, P['foam'])
    return a


def statue():
    a = cobble()
    rect(a, 4, 11, 11, 14, P['stone'])
    m = mask_poly(16, 16, [(6, 11), (6, 5), (8, 2), (10, 5), (10, 11)])
    shade_mask(a, m, P['stone_l'], P['white'], P['stone_d'], outline=P['rock_dd'])
    put(a, 8, 1, P['gold'])
    return a


def flowers():
    a = grass('fbed')
    rect(a, 1, 4, 14, 12, rgb('5a3a26'))
    r = rng('fb')
    for y in range(5, 12, 2):
        for x in range(2, 14, 2):
            put(a, x + (y // 2) % 2, y, r.choice([rgb('f4e070'), rgb('e88aa8'), rgb('f0f0ec'), P['cloth_l']]))
            put(a, x, y + 1, P['grass_d'])
    return a


def fence():
    a = grass('fence')
    hline(a, 0, 15, 6, P['wood_l'])
    hline(a, 0, 15, 10, P['wood'])
    for x in (2, 7, 12):
        rect(a, x, 4, x + 1, 13, P['wood'])
        put(a, x, 4, P['wood_l'])
    return a


def roof():
    a = t16()
    fill(a, P['cloth_d'])
    for y in range(0, 16, 3):
        off = 0 if (y // 3) % 2 == 0 else 2
        for x in range(off, 16, 4):
            rect(a, x, y, min(15, x + 2), y + 1, P['cloth'])
            put(a, x, y, P['cloth_l'])
    return a


def well():
    a = grass('well')
    m = mask_ellipse(16, 16, 8, 9, 6, 5)
    shade_mask(a, m, P['stone_l'], P['white'], P['stone_d'], outline=P['rock_dd'])
    paint_mask(a, mask_ellipse(16, 16, 8, 9, 3.5, 2.5), P['black'])
    vline(a, 3, 2, 8, P['wood'])
    vline(a, 12, 2, 8, P['wood'])
    hline(a, 3, 12, 2, P['wood_l'])
    return a


def ship_deck():
    a = wood_floor()
    for y in (3, 11):
        hline(a, 0, 15, y, rgb('3a2614'))
    return a


def hull_wall():
    a = t16()
    fill(a, P['wood_d'])
    for y in range(0, 16, 3):
        hline(a, 0, 15, y, P['trunk'])
        hline(a, 0, 15, y + 1, P['wood'])
    m = mask_ellipse(16, 16, 8, 8, 2.5, 2.5)
    paint_mask(a, m, P['gold_d'])
    paint_mask(a, mask_ellipse(16, 16, 8, 8, 1.5, 1.5), P['water_dd'])
    return a


def water_channel():
    a = water_open('channel')
    rect(a, 0, 0, 15, 1, P['stone_d'])
    rect(a, 0, 14, 15, 15, P['stone_d'])
    return a


def page_pedestal():
    a = altar()
    rect(a, 5, 3, 10, 7, P['bone'])
    vline(a, 7, 3, 7, P['bone_d'])
    put(a, 9, 5, P['lava_l'])
    return a


# --------------------------------------------------------------------------- registry
T = {}


def reg(i, name, fn):
    T[i] = (name, fn)


# 0-23: interiors (meanings the existing maps rely on)
reg(0, 'stone_floor', stone_floor)
reg(1, 'wall', lambda: block_wall())
reg(2, 'counter_block', counter)
reg(3, 'brick_floor', brick_floor)
reg(4, 'chest', chest)
reg(5, 'door', door)
reg(6, 'stairs_down', lambda: stairs(True))
reg(7, 'stairs_up', lambda: stairs(False))
reg(8, 'royal_carpet', carpet)
reg(9, 'sign_weapons', lambda: sign('weapon'))
reg(10, 'sign_inn', lambda: sign('inn'))
reg(11, 'cave_floor', cave_floor)
reg(12, 'gravel', gravel)
reg(13, 'counter', counter)
reg(14, 'hearth', hearth)
reg(15, 'brick_floor_alt', lambda: brick_floor(P['brick_d'], rgb('3e2418'), P['brick']))
reg(16, 'chest_alt', lambda: chest(stone_floor))
reg(17, 'barred_door', lambda: door(True))
reg(18, 'stairs_down_alt', lambda: stairs(True))
reg(19, 'stairs_up_alt', lambda: stairs(False))
reg(20, 'barrier_floor', barrier_floor)
reg(21, 'sign_armor', shield_sign)
reg(22, 'sign_inn_alt', lambda: sign('inn'))
reg(23, 'void', void_tile)
# 24-47: overworld terrain and icons
reg(24, 'keep', keep_icon)
reg(25, 'town', town_icon)
reg(26, 'grass', grass)
reg(27, 'forest', forest)
reg(28, 'hills', hills)
reg(29, 'mountain', mountain)
reg(30, 'cave', cave_entrance)
reg(31, 'stairs_shrine', stairs_icon)
reg(32, 'desert', sand)
reg(33, 'swamp', swamp)
reg(34, 'bridge', bridge)
reg(35, 'dark_keep', dark_keep)
reg(36, 'keep_alt', lambda: keep_icon(roof=P['cloth']))
reg(37, 'town_alt', lambda: town_icon(roof=P['teal_l']))
reg(38, 'grass_alt', lambda: grass('grass2'))
reg(39, 'forest_alt', lambda: forest(seed='forest2', base=P['leaf_l'], light=P['grass_h']))
reg(40, 'hills_alt', lambda: hills(seed='hills2'))
reg(41, 'mountain_alt', lambda: mountain(seed='mtn2'))
reg(42, 'cave_alt', lambda: cave_entrance(sand))
reg(43, 'stairs_shrine_alt', lambda: stairs_icon(sand))
reg(44, 'desert_alt', lambda: sand('sand2'))
reg(45, 'swamp_alt', marsh_reeds)
reg(46, 'bridge_alt', bridge)
reg(47, 'dark_keep_alt', dark_keep)
# 48-63: water with sand on the masked edges (N=1 E=2 S=4 W=8); 64-67 inner corners
for m in range(16):
    reg(48 + m, 'water' if m == 0 else 'shore_%d' % m, (lambda mm=m: (lambda: shore_tile(mm) if mm else water_open()))())
for i, c in enumerate(('ne', 'se', 'sw', 'nw')):
    reg(64 + i, 'shore_corner_' + c, (lambda cc=c: (lambda: shore_tile(0, (cc,))))())
reg(68, 'deep_water', lambda: ground(P['water_dd'], P['water_d'], P['water'], 'deep', 0.15))
reg(69, 'reef', reef)
reg(70, 'water_alt', lambda: water_open('water2'))
reg(71, 'ice_water', lambda: ground(P['ice_d'], P['water_d'], P['ice'], 'icew', 0.2))
# 72+: biomes
reg(72, 'snow', snow)
reg(73, 'snow_forest', snow_forest)
reg(74, 'snow_hills', lambda: hills(snow, P['snow_d'], P['snow_l'], P['snow_s']))
reg(75, 'ice', ice)
reg(76, 'snow_mountain', lambda: mountain(snow, P['rock'], P['rock_l'], P['rock_d'], cap=P['snow_l']))
reg(77, 'jungle', jungle)
reg(78, 'jungle_floor', jungle_floor)
reg(79, 'ash', ash)
reg(80, 'lava', lava)
reg(81, 'volcanic_mountain', lambda: mountain(ash, P['ash_d'], P['ash_l'], rgb('2a2624'), cap=P['lava'], outline=rgb('1a1614')))
reg(82, 'obsidian_hills', lambda: hills(ash, rgb('3a3440'), rgb('5a5266'), rgb('241e2a')))
reg(83, 'dead_forest', dead_forest)
reg(84, 'blight', blight_ground)
reg(85, 'graves', graves)
reg(86, 'crystals', crystals)
reg(87, 'beach', beach)
reg(88, 'reef_rocks', reef)
reg(89, 'briar', briar)
reg(90, 'badlands', badlands)
reg(91, 'dunes', dunes)
reg(92, 'dusk_ground', dusk_ground)
reg(93, 'dusk_forest', dusk_forest)
reg(94, 'dusk_barrier', dusk_barrier)
reg(95, 'lantern_shrine', lantern_shrine)
reg(96, 'ruined_tower', tower_icon)
reg(97, 'sand_spire', spire_icon)
reg(98, 'village', lambda: town_icon(roof=P['gold_d']))
reg(99, 'port_town', port_icon)
reg(100, 'ice_palace', ice_palace)
reg(101, 'forge', forge_icon)
reg(102, 'temple', temple_icon)
reg(103, 'barrow', barrow_icon)
reg(104, 'crystal_city', crystal_city)
reg(105, 'dusk_citadel', dusk_citadel)
reg(106, 'frozen_lake', frozen_lake)
reg(107, 'meadow', meadow)
reg(108, 'snow_town', lambda: town_icon(snow, roof=P['teal']))
reg(109, 'marsh_reeds', marsh_reeds)
reg(110, 'mangrove', mangrove)
reg(111, 'swamp_town', lambda: town_icon(swamp, roof=P['wood']))
# 112+: dungeon / interior themes
reg(112, 'ice_floor', lambda: themed(P['ice'], P['ice_d'], P['ice_l'], 'icef'))
reg(113, 'ice_wall', lambda: block_wall(P['ice_d'], rgb('3a6c94'), P['ice_l'], rgb('2a4c6c'), 'icew'))
reg(114, 'lava_rock_floor', lambda: themed(P['ash_d'], rgb('2a2624'), P['ash'], 'lrf', P['lava']))
reg(115, 'volcanic_wall', lambda: block_wall(rgb('3a3230'), rgb('1a1614'), P['ash'], rgb('140e0c'), 'vw'))
reg(116, 'mud_floor', lambda: themed(P['swamp'], P['swamp_d'], P['reed'], 'mudf'))
reg(117, 'mossy_wall', lambda: block_wall(rgb('4a5a44'), rgb('243020'), rgb('6a7a4c'), rgb('1e2618'), 'mw'))
reg(118, 'sand_floor', lambda: themed(P['sand_d'], rgb('9c8458'), P['sand'], 'sf'))
reg(119, 'sandstone_wall', lambda: block_wall(rgb('b49464'), rgb('7c6440'), P['sand_l'], rgb('5c4428'), 'ssw'))
reg(120, 'bone_floor', lambda: themed(rgb('4a4440'), rgb('322e2c'), P['bone_d'], 'bf', P['bone']))
reg(121, 'crypt_wall', lambda: block_wall(rgb('3c3a44'), rgb('1c1a24'), rgb('5c5a66'), rgb('121018'), 'cw'))
reg(122, 'crystal_floor', lambda: themed(P['crystal_d'], rgb('2c5a7c'), P['crystal'], 'cf'))
reg(123, 'crystal_wall', lambda: block_wall(P['crystal'], P['crystal_d'], P['crystal_l'], rgb('243c5c'), 'crw'))
reg(124, 'dusk_floor', lambda: themed(P['dusk'], P['dusk_d'], P['dusk_l'], 'df', P['glow']))
reg(125, 'dusk_wall', lambda: block_wall(P['dusk_l'], P['dusk_d'], P['glow'], P['black'], 'dw'))
reg(126, 'temple_floor', lambda: stone_floor(rgb('8a8a6a'), rgb('5c5a44'), rgb('a4a27c')))
reg(127, 'vine_wall', lambda: block_wall(rgb('6a6a50'), rgb('3a3a28'), rgb('8a8a6a'), P['jungle_d'], 'vnw'))
reg(128, 'ship_deck', ship_deck)
reg(129, 'hull_wall', hull_wall)
reg(130, 'throne', throne)
reg(131, 'page_pedestal', page_pedestal)
reg(132, 'lantern_post', lantern_post)
reg(133, 'carpet', carpet)
reg(134, 'water_channel', water_channel)
reg(135, 'pillar', pillar)
reg(136, 'bookshelf', bookshelf)
reg(137, 'barrels', barrels)
reg(138, 'bed', bed)
reg(139, 'table', table)
reg(140, 'sign_items', lambda: sign('item'))
reg(141, 'sign_smith', lambda: sign('smith'))
reg(142, 'fountain', fountain)
reg(143, 'statue', statue)
reg(144, 'flower_bed', flowers)
reg(145, 'fence', fence)
reg(146, 'roof', roof)
reg(147, 'cobble', cobble)
reg(148, 'wood_floor', wood_floor)
reg(149, 'path', path_grass)
reg(150, 'well', well)
reg(151, 'altar', altar)
reg(152, 'snow_floor', lambda: snow('snowfloor'))
reg(153, 'jungle_ground', jungle_floor)
reg(154, 'grave_floor', graves)
reg(155, 'dusk_glow_floor', barrier_floor)


def build():
    cols, rows = 24, 15
    sheet = Image.new('RGB', (cols * 17 - 1, rows * 17 - 1), (8, 8, 16))
    names = {}
    filler = void_tile()
    for i in range(cols * rows):
        name, fn = T.get(i, ('unused', lambda: filler))
        tile = to_image(fn()).convert('RGB')
        sheet.paste(tile, ((i % cols) * 17, (i // cols) * 17))
        if name != 'unused':
            names[i] = name
    out = os.path.join(ROOT, 'public', 'res', 'tiles.png')
    sheet.save(out)
    with open(os.path.join(os.path.dirname(__file__), 'tile_index.json'), 'w') as f:
        json.dump(names, f, indent=1)
    print('wrote', out, len(names), 'named tiles')
    return sheet


if __name__ == '__main__':
    s = build()
    if '--preview' in sys.argv:
        s.resize((s.width * 3, s.height * 3), Image.NEAREST).save('/home/claude/scratch/tiles_new.png')
