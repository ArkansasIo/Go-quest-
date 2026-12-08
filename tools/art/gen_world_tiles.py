"""
Repaints the open world's terrain in the dark-fantasy style of art_source/dark/ (palette from
style.jpg: deep void shadows, moss and emerald glow, frost steel, antique gold, arcane purple),
drawn the 16-bit way of the art pack: six-step colour ramps, dark outlines, top-left rim light,
tufted grass with stray arcane motes, shaded tree crowns with shadows, lit crags, dark water.

Used by tools/art/apply_art_pack.py, which paints these tiles into public/res/tiles.png
(after tools/art/gen_tiles.py) before placing the pack's towns and castles on the new grass.
Landmark tiles drawn on the old grass (villages, ports, shrines...) get the new grass under them.

    python3 tools/art/gen_world_tiles.py --preview   (writes a preview of the new terrain)
"""
import os
import sys

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(__file__))
import gen_tiles as G  # noqa: E402
from pixel import (canvas, darker, fill, hline, line, mask_ellipse, mask_poly, outline_mask, paint_mask, put,  # noqa: E402
                   rgb, rng, to_image, value_noise, vline)

# ------------------------------------------------------------------ the art pack's palette
R = {
    # the dark-fantasy palette (art_source/dark/style.jpg): deep void shadows, moss and emerald
    # glow, frost steel, antique gold and arcane purple
    'grass': [rgb(c) for c in ('0f1a14', '1a2a1c', '263b25', '34502e', '4c6c3a', '86a65a')],
    'leaf': [rgb(c) for c in ('080f0e', '0f1d18', '182c22', '22402c', '345c38', '62905a')],
    'trunk': [rgb(c) for c in ('140c0a', '2a1a12', '46301e')],
    'stone': [rgb(c) for c in ('0c0d14', '1c2030', '30384c', '4c5670', '76829c', 'b8c4d8')],
    'water': [rgb(c) for c in ('070c22', '0e1838', '162452', '20346e', '3a5498', '9cb6ec')],
    'deep': [rgb(c) for c in ('04061a', '080e2a', '0e163c', '161f52', '263274', '7488cc')],
    'sand': [rgb(c) for c in ('2c2214', '4a3a22', '6c5630', '8c7442', 'b0965a', 'dcc386')],
    'snow': [rgb(c) for c in ('4a5470', '66718e', '8a95b0', 'aab4cc', 'cfd7e8', 'f2f5fb')],
    'swamp': [rgb(c) for c in ('0a100e', '141e18', '1e2c20', '2c3c28', '3e5032', '627048')],
    'murk': [rgb(c) for c in ('0c1418', '142026', '1e3036', '2e4a4c')],
    'jungle': [rgb(c) for c in ('061410', '0c2218', '143422', '1e4a2c', '30683a', '5a9850')],
    'clay': [rgb(c) for c in ('220e0c', '3a1814', '56241c', '783426', '9a4c32', 'c47a52')],
}
# arcane motes and night blooms instead of meadow flowers
FLOWERS = [rgb(c) for c in ('d8b04a', 'b07ae0', '7ad0c8', 'c83a4a', '9cb6ec', 'e8d6a0')]


def t16():
    return canvas(16, 16)


def ramp_ground(ramp, seed, lo=0.32, hi=0.68, scale=4):
    """Soft blotches of three middle tones, with a light speckle."""
    a = t16()
    fill(a, ramp[2])
    n = value_noise(16, 16, scale, seed)
    r = rng(seed + 'sp')
    for y in range(16):
        for x in range(16):
            if n[y, x] < lo:
                put(a, x, y, ramp[1])
            elif n[y, x] > hi:
                put(a, x, y, ramp[3])
            if r.random() < 0.05:
                put(a, x, y, ramp[4] if n[y, x] > 0.5 else ramp[1])
    return a


def tuft(a, x, y, ramp):
    """A little grass tuft: dark root, two lit blades and a bright tip."""
    put(a, x, y, ramp[0])
    put(a, x - 1, y - 1, ramp[3])
    put(a, x + 1, y - 1, ramp[4])
    put(a, x, y - 1, ramp[1])
    put(a, x, y - 2, ramp[5])


def grass(seed='grass', flowers=0):
    a = ramp_ground(R['grass'], seed)
    r = rng(seed + 'tufts')
    for _ in range(5):
        tuft(a, r.randrange(2, 14), r.randrange(3, 15), R['grass'])
    if r.random() < 0.35:
        put(a, r.randrange(1, 15), r.randrange(1, 15), rgb('9a6ad8'))
    for _ in range(flowers):
        x, y = r.randrange(1, 15), r.randrange(1, 15)
        c = r.choice(FLOWERS)
        put(a, x, y, c)
        put(a, x, y + 1, R['grass'][0])
    return a


def shade_round(a, m, ramp, outline, light=(-0.6, -0.8)):
    """Shades a round mask in four tones from a top-left light, outlined."""
    ys, xs = np.nonzero(m)
    if not len(xs):
        return
    cx, cy = xs.mean(), ys.mean()
    rx = max(1.0, (xs.max() - xs.min()) / 2)
    ry = max(1.0, (ys.max() - ys.min()) / 2)
    for y, x in zip(ys, xs):
        d = ((x - cx) / rx) * light[0] + ((y - cy) / ry) * light[1]
        tone = 4 if d > 0.55 else 3 if d > 0.1 else 2 if d > -0.45 else 1
        put(a, int(x), int(y), ramp[tone])
    paint_mask(a, outline_mask(m), outline)


def tree(a, cx, cy, r, seed, ramp=None, ground_dark=None):
    ramp = ramp or R['leaf']
    # its shadow on the ground, then the trunk, then the crown
    sh = mask_ellipse(16, 16, cx + 0.8, cy + r * 0.95, r * 0.95, r * 0.45)
    if ground_dark is not None:
        paint_mask(a, sh & (np.random.default_rng(1).random((16, 16)) < 0.9), ground_dark)
    vline(a, int(cx), int(cy + r * 0.4), int(cy + r * 1.05), R['trunk'][1])
    put(a, int(cx) + 1, int(cy + r * 0.7), R['trunk'][2])
    m = mask_ellipse(16, 16, cx, cy, r, r * 0.92)
    shade_round(a, m, ramp, ramp[0])
    rr = rng(seed)
    ys, xs = np.nonzero(m)
    # sunlit leaf clusters toward the light, dark notches toward the shade
    for _ in range(4):
        i = rr.randrange(len(xs))
        x, y = int(xs[i]), int(ys[i])
        if x < cx and y < cy:
            put(a, x, y, ramp[5])
            put(a, x + 1, y, ramp[4])
        elif x > cx and y > cy - 1:
            put(a, x, y, ramp[1])


def forest(seed='forest', ground_fn=grass, ramp=None):
    a = ground_fn(seed + 'g')
    gd = R['grass'][0] if ground_fn is grass else None
    tree(a, 8, 4.6, 3.6, seed + '3', ramp, gd)
    tree(a, 4.3, 8.8, 3.9, seed + '1', ramp, gd)
    tree(a, 11.8, 9.6, 3.9, seed + '2', ramp, gd)
    return a


def mound(a, cx, base, w, h, ramp, outline):
    pts = [(cx - w, base), (cx - w * 0.75, base - h * 0.55), (cx - w * 0.35, base - h * 0.95), (cx, base - h),
           (cx + w * 0.4, base - h * 0.9), (cx + w * 0.8, base - h * 0.5), (cx + w, base)]
    m = mask_poly(16, 16, pts)
    shade_round(a, m, ramp, outline, light=(-0.7, -0.7))
    # a lit rim along the crest
    ys, xs = np.nonzero(m)
    for x in range(16):
        col = ys[xs == x]
        if len(col) and x < cx + w * 0.3:
            put(a, x, int(col.min()), ramp[5])
    return m


def hills(seed='hills', ground_fn=grass, ramp=None):
    a = ground_fn(seed + 'g')
    ramp = ramp or R['grass']
    mound(a, 5, 11, 5, 5.5, ramp, ramp[0])
    mound(a, 11, 14.5, 5, 5.5, ramp, ramp[0])
    put(a, 2, 14, R['stone'][3])
    put(a, 3, 14, R['stone'][2])
    return a


def crag(a, cx, base, w, h, cap=None):
    s = R['stone']
    pts = [(cx - w, base), (cx - w * 0.35, base - h * 0.62), (cx - 0.5, base - h), (cx + 0.5, base - h),
           (cx + w * 0.45, base - h * 0.55), (cx + w, base)]
    m = mask_poly(16, 16, pts)
    ys, xs = np.nonzero(m)
    for y, x in zip(ys, xs):
        left = x + 0.5 < cx
        tone = 4 if left and (x + y) % 3 else 3 if left else 1 if (x * 3 + y) % 5 == 0 else 2
        put(a, int(x), int(y), s[tone])
        if cap is not None and y < base - h + h * 0.36:
            put(a, int(x), int(y), cap[5] if left else cap[3])
    # ridge highlight from the peak down the lit side, and a crack on the shaded side
    line(a, int(cx), int(base - h), int(cx - w * 0.35), int(base - h * 0.62), s[5] if cap is None else cap[5])
    line(a, int(cx + 1), int(base - h * 0.7), int(cx + 2), int(base - 2), s[1])
    paint_mask(a, outline_mask(m), s[0])


def mountain(seed='mtn', ground_fn=grass, cap=None):
    a = ground_fn(seed + 'g')
    crag(a, 3, 15, 3.6, 7.5, cap)
    crag(a, 13, 15, 3.6, 8.5, cap)
    crag(a, 8, 15, 7.5, 13.5, cap)
    return a


def water(seed='water', ramp=None):
    ramp = ramp or R['water']
    a = t16()
    fill(a, ramp[2])
    n = value_noise(16, 16, 4, seed)
    for y in range(16):
        for x in range(16):
            if n[y, x] < 0.3:
                put(a, x, y, ramp[1])
            elif n[y, x] > 0.7:
                put(a, x, y, ramp[3])
    r = rng(seed + 'waves')
    for _ in range(3):
        x, y = r.randrange(1, 12), r.randrange(2, 15)
        hline(a, x, x + 3, y, ramp[4])
        hline(a, x + 1, x + 2, y + 1, ramp[1])
        put(a, x + 1, y - 1, ramp[5])
    return a


def sand(seed='sand'):
    a = ramp_ground(R['sand'], seed, 0.3, 0.7, 3)
    r = rng(seed + 'p')
    for _ in range(2):
        x, y = r.randrange(2, 14), r.randrange(2, 14)
        put(a, x, y, R['stone'][3])
        put(a, x + 1, y, R['stone'][2])
        put(a, x, y + 1, R['sand'][0])
    return a


def dunes(seed='dunes'):
    a = sand(seed)
    for y0 in (4, 11):
        for x in range(16):
            y = y0 + (1 if (x // 4) % 2 else 0)
            put(a, x, y, R['sand'][1])
            put(a, x, y - 1, R['sand'][4])
    return a


def swamp(seed='swamp'):
    a = ramp_ground(R['swamp'], seed)
    for cx, cy, rx in ((5, 5, 3.4), (11, 11, 3.2)):
        pool = mask_ellipse(16, 16, cx, cy, rx, rx * 0.6)
        paint_mask(a, pool, R['murk'][1])
        put(a, int(cx) - 1, int(cy) - 1, R['murk'][3])
        paint_mask(a, outline_mask(pool), R['swamp'][0])
    for x, y in ((2, 12), (13, 4), (8, 14)):
        vline(a, x, y - 2, y, R['swamp'][4])
        put(a, x, y - 3, R['clay'][3])
    return a


def snow(seed='snow'):
    a = ramp_ground(R['snow'], seed, 0.3, 0.7)
    r = rng(seed + 'd')
    for _ in range(3):
        x, y = r.randrange(1, 13), r.randrange(2, 15)
        hline(a, x, x + 2, y, R['snow'][1])
        hline(a, x, x + 2, y - 1, R['snow'][5])
    return a


def pine(a, cx, base, h, snowy=False):
    ramp = R['leaf']
    for layer in range(3):
        top = base - h + layer * h / 3.4
        w = 1.8 + layer * 1.1
        m = mask_poly(16, 16, [(cx, top), (cx + w, top + h / 2.6), (cx - w, top + h / 2.6)])
        shade_round(a, m, ramp, ramp[0], light=(-1, 0))
        if snowy:
            ys, xs = np.nonzero(m)
            for y, x in zip(ys, xs):
                if y == ys.min() + 1 or (y - ys.min()) % 3 == 0 and x < cx:
                    put(a, int(x), int(y), R['snow'][5])
    vline(a, int(cx), base, base + 1, R['trunk'][1])


def snow_forest(seed='snowforest'):
    a = snow(seed)
    pine(a, 4.5, 12, 10, True)
    pine(a, 11.5, 14, 11, True)
    return a


def jungle(seed='jungle'):
    a = ramp_ground(R['jungle'], seed + 'g')
    for cx, cy, rr in ((4, 5, 3.3), (11.5, 4.5, 3.2), (7.5, 11, 3.6), (13, 12.5, 2.6)):
        tree(a, cx, cy, rr, seed + str(cx), R['jungle'])
    return a


def beach(seed='beach'):
    a = sand(seed)
    for x in range(16):
        y = 12 + (1 if (x // 3) % 2 else 0)
        for yy in range(y, 16):
            put(a, x, yy, R['water'][3] if yy > y else R['water'][5])
    return a


def badlands(seed='badlands'):
    a = ramp_ground(R['clay'], seed, 0.3, 0.7)
    for y in (5, 11):
        hline(a, 0, 15, y, R['clay'][1])
        hline(a, 0, 15, y - 1, R['clay'][4])
    return a


def bridge(seed='bridge'):
    a = water(seed)
    wood = [rgb(c) for c in ('2e1a0e', '50321c', '774c2a', '9c6a3c', 'c08a52')]
    for y in range(2, 14):
        hline(a, 0, 15, y, wood[2] if y % 3 else wood[1])
        put(a, (y * 5) % 16, y, wood[3])
    hline(a, 0, 15, 2, wood[4])
    hline(a, 0, 15, 1, wood[0])
    hline(a, 0, 15, 14, wood[0])
    for x in (1, 7, 14):
        put(a, x, 1, wood[3])
        put(a, x, 14, wood[1])
    return a


def cave(seed='cave', ground_fn=grass):
    a = ground_fn(seed + 'g')
    crag(a, 8, 15, 8, 13)
    m = mask_ellipse(16, 16, 8, 12.5, 3.4, 3.6)
    m[14:] = m[14:] | mask_ellipse(16, 16, 8, 14, 3.4, 2)[14:]
    paint_mask(a, m, R['stone'][0])
    paint_mask(a, outline_mask(m) & (np.arange(16)[:, None] < 13), R['stone'][4])
    return a


# ------------------------------------------------------------------ which tile gets what

def terrain():
    """{tile index: 16x16 RGBA array} for every repainted terrain tile."""
    out = {
        26: grass('grass'), 38: grass('grass_alt'), 107: grass('meadow', flowers=7),
        27: forest('forest'), 39: forest('forest_alt'),
        28: hills('hills'), 40: hills('hills_alt'),
        29: mountain('mtn'), 41: mountain('mtn_alt'),
        30: cave('cave'), 42: cave('cave_alt'),
        32: sand('desert'), 44: sand('desert_alt'), 91: dunes(), 87: beach(), 90: badlands(),
        33: swamp('swamp'), 45: swamp('swamp_alt'),
        34: bridge('bridge'), 46: bridge('bridge_alt'),
        48: water('water'), 70: water('water_alt'), 68: water('deep', R['deep']),
        72: snow('snow'), 73: snow_forest(), 74: hills('snowhills', snow, R['snow']),
        76: mountain('snowmtn', snow, R['snow']),
        77: jungle(), 78: ramp_ground(R['jungle'], 'jfloor'),
    }
    # the shore autotiles: the existing layout, with the new water and sand
    G.water_open = lambda seed='water': water(seed)
    for k, ramp in (('sand', 3), ('sand_d', 1), ('foam', 5)):
        G.P[k] = R['sand'][ramp] if k != 'foam' else R['water'][5]
    for i in range(49, 68):
        out[i] = G.T[i][1]()
    return out


# landmark tiles painted over the old grass, snow or swamp: the new ground goes under them
LANDMARK_GROUNDS = {
    'grass': ([24, 25, 31, 35, 47, 95, 96, 97, 98, 99, 101, 102, 103], 26),
    'grass_alt': ([36, 37, 43], 38),
    'snow': ([100, 108], 72),
    'swamp': ([111], 33),
}


def regrounded(tile, old_ground, new_ground):
    """Swaps a landmark's old ground pixels for the new ground tile's."""
    t = np.asarray(tile).copy()
    old = {tuple(c) for c in np.asarray(old_ground).reshape(-1, 4)[:, :3]}
    new = np.asarray(new_ground)
    for y in range(16):
        for x in range(16):
            if tuple(t[y, x, :3]) in old:
                t[y, x] = new[y, x]
    return Image.fromarray(t, 'RGBA')


def base_sheet() -> Image.Image:
    """tools/art/gen_tiles.py's tileset, rendered fresh (the starting point for every repaint)."""
    cols, rows = 24, 15
    sheet = Image.new('RGBA', (cols * 17 - 1, rows * 17 - 1), (8, 8, 16, 255))
    filler = G.void_tile()
    for i in range(cols * rows):
        _, fn = G.T.get(i, ('unused', lambda: filler))
        sheet.paste(to_image(fn()).convert('RGBA'), ((i % cols) * 17, (i // cols) * 17))
    return sheet


def paint(tiles: Image.Image) -> list[int]:
    """Repaints the terrain (and the ground under landmarks) in a tiles.png image, in place."""
    def box(i):
        return (i % 24) * 17, (i // 24) * 17

    olds = {}
    for name, (_, src) in LANDMARK_GROUNDS.items():
        x, y = box(src)
        olds[name] = tiles.crop((x, y, x + 16, y + 16)).convert('RGBA')
    new = {i: to_image(a).convert('RGBA') for i, a in terrain().items()}
    for name, (idxs, src) in LANDMARK_GROUNDS.items():
        for i in idxs:
            x, y = box(i)
            cell = tiles.crop((x, y, x + 16, y + 16)).convert('RGBA')
            tiles.paste(regrounded(cell, olds[name], new[src]), (x, y))
    for i, im in new.items():
        x, y = box(i)
        tiles.paste(im, (x, y))
    return sorted(new)


if __name__ == '__main__':
    t = terrain()
    keys = sorted(t)
    sheet = Image.new('RGBA', (12 * 17, ((len(keys) + 11) // 12) * 17), (255, 0, 255, 255))
    for n, i in enumerate(keys):
        sheet.paste(to_image(t[i]), ((n % 12) * 17, (n // 12) * 17))
    if '--preview' in sys.argv:
        sheet.resize((sheet.width * 4, sheet.height * 4), Image.NEAREST).save('/tmp/world_tiles_preview.png')
        print('preview: /tmp/world_tiles_preview.png')
