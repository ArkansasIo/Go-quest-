#!/usr/bin/env python3
"""
Draws the item pictures for the bag grid: original pixel art, 16 pixels per grid square, so
each picture matches its item's shape (a sword is 1x3 squares = 16x48 pixels).

    python3 tools/items/gen_item_icons.py      # writes public/res/items/*.png

Every sprite is drawn with simple shapes, then given a dark one-pixel outline.
"""
import math
import os
from PIL import Image, ImageDraw

OUT_DIR = os.path.join(os.path.dirname(__file__), '..', '..', 'public', 'res', 'items')
U = 16  # pixels per grid square

OUTLINE = (18, 14, 22, 255)
STEEL, STEEL_HI, STEEL_LO = (168, 176, 190, 255), (232, 238, 246, 255), (104, 112, 128, 255)
GOLD, GOLD_HI, GOLD_LO = (214, 168, 58, 255), (252, 222, 120, 255), (150, 108, 30, 255)
WOOD, WOOD_HI, WOOD_LO = (124, 82, 46, 255), (172, 122, 72, 255), (86, 56, 30, 255)
LEATHER, LEATHER_HI, LEATHER_LO = (142, 92, 54, 255), (184, 130, 82, 255), (96, 60, 36, 255)
CLOTH, CLOTH_HI, CLOTH_LO = (66, 88, 164, 255), (112, 140, 214, 255), (40, 54, 112, 255)
RED, RED_HI, RED_LO = (174, 40, 44, 255), (226, 84, 76, 255), (110, 20, 28, 255)
GEM_R, GEM_B, GEM_G, GEM_P = (220, 50, 70, 255), (70, 140, 250, 255), (60, 210, 110, 255), (180, 90, 240, 255)
WHITE = (255, 255, 255, 255)


def canvas(w, h):
    img = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    return img, ImageDraw.Draw(img)


def outline(img):
    """Adds a dark outline around every opaque pixel (4-neighbourhood)."""
    w, h = img.size
    src = img.load()
    out = img.copy()
    dst = out.load()
    for y in range(h):
        for x in range(w):
            if src[x, y][3]:
                continue
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                nx, ny = x + dx, y + dy
                if 0 <= nx < w and 0 <= ny < h and src[nx, ny][3] and src[nx, ny] != OUTLINE:
                    dst[x, y] = OUTLINE
                    break
    return out


def rect(d, x0, y0, x1, y1, c):
    if x1 >= x0 and y1 >= y0:
        d.rectangle([x0, y0, x1, y1], fill=c)


def line(d, pts, c, width=1):
    d.line(pts, fill=c, width=width)


# ------------------------------------------------------------------ weapons (16 x 48)

def hilt(d, y, guard=GOLD, guard_w=5, grip=LEATHER, grip_len=8, pommel=GOLD):
    rect(d, 8 - guard_w, y, 7 + guard_w, y + 1, guard)
    rect(d, 8 - guard_w, y, 7 + guard_w, y, GOLD_HI if guard == GOLD else STEEL_HI)
    rect(d, 7, y + 2, 8, y + 1 + grip_len, grip)
    for gy in range(y + 3, y + 1 + grip_len, 2):
        d.point((7, gy), LEATHER_LO)
    rect(d, 6, y + 2 + grip_len, 9, y + 3 + grip_len, pommel)


def blade(d, top, bottom, half, curve=0.0, tip=3):
    prev = None
    for y in range(top, bottom + 1):
        t = (y - top) / max(1, bottom - top)
        # a curved blade leans steadily out toward the tip and runs straight into the hilt
        off = int(round(curve * (1 - t) ** 1.7))
        w = half if y > top + tip else max(0, half - (top + tip - y))
        x0, x1 = 8 - w + off, 7 + w + off
        if x1 >= x0:
            # where the curve steps sideways, widen the row so the blade stays joined
            if prev is not None:
                x0, x1 = min(x0, prev[1]), max(x1, prev[0])
            rect(d, x0, y, x1, y, STEEL)
            d.point((x0, y), STEEL_HI)
            d.point((x1, y), STEEL_LO)
            prev = (8 - w + off, 7 + w + off)


def sword(half=1, length=30, curve=0.0, guard_w=5, top=2):
    img, d = canvas(U, 3 * U)
    blade(d, top, top + length, half, curve)
    hilt(d, top + length + 1, guard_w=guard_w)
    return img


def dagger():
    img, d = canvas(U, 3 * U)
    blade(d, 16, 31, 1)
    hilt(d, 32, guard_w=4, grip_len=6)
    return img


def twinblade():
    img, d = canvas(U, 3 * U)
    blade(d, 1, 16, 1)
    rect(d, 4, 17, 11, 18, GOLD)
    rect(d, 7, 19, 8, 28, LEATHER)
    rect(d, 4, 29, 11, 30, GOLD)
    for y in range(31, 46):  # second blade pointing down
        w = 1 if y < 43 else max(0, 1 - (y - 43))
        rect(d, 8 - w, y, 7 + w, y, STEEL)
        d.point((8 - w, y), STEEL_HI)
    return img


def thrusting():
    img, d = canvas(U, 3 * U)
    rect(d, 7, 1, 8, 33, STEEL)
    line(d, [(7, 1), (7, 33)], STEEL_HI)
    d.ellipse([3, 33, 12, 38], fill=GOLD)  # cup guard
    d.ellipse([5, 34, 10, 37], fill=GOLD_LO)
    rect(d, 7, 39, 8, 44, LEATHER)
    rect(d, 6, 45, 9, 46, GOLD)
    return img


def haft(d, top=4, bottom=46, x=7):
    rect(d, x, top, x + 1, bottom, WOOD)
    line(d, [(x, top), (x, bottom)], WOOD_HI)
    rect(d, x, bottom - 1, x + 1, bottom, STEEL_LO)


def axe(double=False, big=False):
    img, d = canvas(U, 3 * U)
    haft(d, 3)
    h = 9 if big else 7
    d.polygon([(7, 4), (1, 3 + 0), (0, 4 + h // 2), (1, 4 + h), (7, 4 + h - 2)], fill=STEEL)
    line(d, [(1, 3), (0, 4 + h // 2), (1, 4 + h)], STEEL_HI)
    if double:
        d.polygon([(8, 4), (14, 3), (15, 4 + h // 2), (14, 4 + h), (8, 4 + h - 2)], fill=STEEL)
        line(d, [(14, 3), (15, 4 + h // 2), (14, 4 + h)], STEEL_LO)
    return img


def hammer(big=False):
    img, d = canvas(U, 3 * U)
    haft(d, 5)
    if big:
        rect(d, 1, 1, 14, 11, STEEL)
        rect(d, 1, 1, 14, 2, STEEL_HI)
        rect(d, 1, 10, 14, 11, STEEL_LO)
        rect(d, 6, 3, 9, 9, STEEL_LO)
    else:
        rect(d, 3, 3, 12, 9, STEEL)
        rect(d, 3, 3, 12, 4, STEEL_HI)
        rect(d, 3, 9, 12, 9, STEEL_LO)
    return img


def flail():
    img, d = canvas(U, 3 * U)
    rect(d, 7, 30, 8, 45, WOOD)
    rect(d, 6, 28, 9, 29, STEEL_LO)
    for i, y in enumerate(range(13, 28, 3)):  # chain links
        d.ellipse([6 + (i % 2), y, 8 + (i % 2), y + 2], outline=STEEL)
    d.ellipse([3, 3, 12, 12], fill=STEEL)
    d.ellipse([4, 4, 7, 7], fill=STEEL_HI)
    for sx, sy in ((7, 1), (7, 13), (1, 7), (13, 7), (3, 3), (11, 3), (3, 11), (11, 11)):
        d.point((sx, sy), STEEL_LO)
    return img


def spear():
    img, d = canvas(U, 3 * U)
    haft(d, 12)
    d.polygon([(7, 0), (10, 6), (8, 12), (7, 12), (5, 6)], fill=STEEL)
    line(d, [(7, 0), (5, 6), (7, 12)], STEEL_HI)
    rect(d, 6, 12, 9, 13, GOLD)
    return img


def halberd():
    img, d = canvas(U, 3 * U)
    haft(d, 4)
    d.polygon([(7, 0), (8, 0), (8, 5), (7, 5)], fill=STEEL)
    d.polygon([(8, 5), (14, 3), (15, 9), (13, 14), (8, 12)], fill=STEEL)
    line(d, [(14, 3), (15, 9), (13, 14)], STEEL_HI)
    d.polygon([(7, 7), (3, 9), (7, 10)], fill=STEEL_LO)
    return img


def reaper():
    img, d = canvas(U, 3 * U)
    haft(d, 2)
    for i in range(12):  # curved blade sweeping left from the top
        x = 7 - i
        y = 2 + int(round(0.09 * i * i))
        rect(d, x, y, x, y + 2, STEEL)
        d.point((x, y), STEEL_HI)
    rect(d, 6, 2, 9, 4, STEEL_LO)
    return img


def staff():
    img, d = canvas(U, 3 * U)
    haft(d, 9)
    d.ellipse([3, 1, 12, 10], fill=GOLD_LO)
    d.ellipse([4, 2, 11, 9], fill=GEM_B)
    d.ellipse([5, 3, 7, 5], fill=WHITE)
    return img


def seal():
    img, d = canvas(U, 3 * U)
    rect(d, 7, 18, 8, 44, WOOD)
    d.ellipse([1, 2, 14, 17], fill=GOLD)
    d.ellipse([3, 4, 12, 15], fill=GOLD_LO)
    rect(d, 7, 5, 8, 14, GOLD_HI)  # a holy cross
    rect(d, 4, 8, 11, 9, GOLD_HI)
    return img


def whip():
    img, d = canvas(U, 3 * U)
    rect(d, 6, 33, 9, 45, LEATHER)
    rect(d, 5, 32, 10, 33, GOLD)
    for cx, cy, r in ((8, 22, 6), (8, 14, 5), (8, 7, 4)):
        d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=LEATHER, width=2)
    return img


def fist():
    img, d = canvas(U, 3 * U)
    rect(d, 3, 14, 12, 30, LEATHER)
    rect(d, 3, 14, 12, 19, STEEL)
    for x in (3, 6, 9):
        rect(d, x, 12, x + 2, 14, STEEL_HI)
    rect(d, 4, 30, 11, 34, LEATHER_LO)
    return img


def claw():
    img, d = canvas(U, 3 * U)
    rect(d, 3, 22, 12, 34, LEATHER)
    rect(d, 3, 22, 12, 24, STEEL_LO)
    for x in (4, 7, 10):
        for y in range(6, 22):
            d.point((x + (22 - y) // 8 - 1, y), STEEL)
            d.point((x + (22 - y) // 8, y), STEEL_HI if y % 3 else STEEL)
    return img


def bow():
    img, d = canvas(U, 3 * U)
    d.arc([-6, 1, 12, 46], start=-80, end=80, fill=WOOD, width=3)
    d.arc([-6, 1, 12, 46], start=-80, end=80, fill=WOOD_HI, width=1)
    line(d, [(4, 3), (4, 44)], (230, 230, 230, 255))
    rect(d, 10, 20, 12, 27, LEATHER)
    return img


def crossbow():
    img, d = canvas(U, 3 * U)
    rect(d, 6, 8, 9, 44, WOOD)
    line(d, [(6, 8), (6, 44)], WOOD_HI)
    d.arc([0, 6, 15, 22], start=180, end=360, fill=STEEL, width=2)
    line(d, [(1, 13), (14, 13)], (230, 230, 230, 255))
    rect(d, 7, 2, 8, 12, STEEL_HI)
    rect(d, 5, 34, 10, 36, STEEL_LO)
    return img


WEAPONS = {
    'straight_sword': lambda: sword(1, 30),
    'curved_sword': lambda: sword(2, 30, curve=5),
    'katana': lambda: sword(1, 32, curve=3, guard_w=3),
    'greatsword': lambda: sword(2, 30, guard_w=6),
    'colossal_sword': lambda: sword(3, 31, guard_w=7, top=1),
    'thrusting_sword': thrusting,
    'twinblade': twinblade,
    'dagger': dagger,
    'axe': lambda: axe(),
    'greataxe': lambda: axe(double=True, big=True),
    'hammer': lambda: hammer(),
    'great_hammer': lambda: hammer(big=True),
    'flail': flail,
    'spear': spear,
    'halberd': halberd,
    'reaper': reaper,
    'staff': staff,
    'sacred_seal': seal,
    'whip': whip,
    'fist': fist,
    'claw': claw,
    'bow': bow,
    'crossbow': crossbow,
}

# ------------------------------------------------------------------ armour by weight

ARMOR_COLORS = {
    'cloth': (CLOTH, CLOTH_HI, CLOTH_LO),
    'leather': (LEATHER, LEATHER_HI, LEATHER_LO),
    'chain': (STEEL, STEEL_HI, STEEL_LO),
    'plate': ((190, 196, 208, 255), STEEL_HI, STEEL_LO),
}


def texture(d, box, weight, lo, hi):
    x0, y0, x1, y1 = box
    if weight == 'chain':
        for y in range(y0, y1 + 1, 2):
            for x in range(x0 + (y // 2) % 2, x1 + 1, 2):
                d.point((x, y), lo)
    elif weight == 'leather':
        for y in range(y0 + 2, y1, 4):
            for x in range(x0 + 1, x1, 2):
                d.point((x, y), lo)
    elif weight == 'plate':
        line(d, [(x0 + 2, y0 + 1), (x0 + 2, y1 - 1)], hi)


def chest(weight):
    base, hi, lo = ARMOR_COLORS[weight]
    img, d = canvas(2 * U, 3 * U)
    bottom = 46 if weight == 'cloth' else 42
    d.polygon([(4, 8), (11, 4), (20, 4), (27, 8), (28, 18), (24, 20), (23, bottom), (8, bottom), (7, 20), (3, 18)], fill=base)
    d.polygon([(12, 4), (19, 4), (15, 10)], fill=(0, 0, 0, 0))  # neck
    texture(d, (8, 10, 23, bottom - 1), weight, lo, hi)
    line(d, [(4, 8), (11, 4)], hi)
    line(d, [(8, 22), (8, bottom)], hi)
    line(d, [(23, 22), (23, bottom)], lo)
    if weight == 'plate':
        rect(d, 8, 22, 23, 23, GOLD)
        line(d, [(15, 11), (15, 21)], STEEL_HI)
        rect(d, 3, 8, 8, 13, base)
        rect(d, 23, 8, 28, 13, base)
    elif weight == 'cloth':
        rect(d, 8, 26, 23, 28, RED)
    else:
        rect(d, 8, 30, 23, 31, LEATHER_LO if weight == 'leather' else LEATHER)
        rect(d, 14, 29, 17, 32, GOLD)
    return img


def helm(weight):
    base, hi, lo = ARMOR_COLORS[weight]
    img, d = canvas(2 * U, 2 * U)
    if weight == 'cloth':
        d.polygon([(16, 2), (27, 14), (26, 28), (6, 28), (5, 14)], fill=base)
        d.ellipse([10, 11, 21, 24], fill=(40, 30, 40, 255))
        line(d, [(16, 2), (5, 14)], hi)
    elif weight == 'leather':
        d.chord([5, 5, 26, 28], start=180, end=360, fill=base)
        rect(d, 5, 16, 26, 18, lo)
        texture(d, (7, 7, 24, 15), weight, lo, hi)
    elif weight == 'chain':
        d.ellipse([5, 3, 26, 30], fill=base)
        d.ellipse([10, 10, 21, 25], fill=(40, 30, 40, 255))
        texture(d, (6, 4, 25, 9), weight, lo, hi)
    else:
        d.rounded_rectangle([6, 3, 25, 29], radius=6, fill=base)
        rect(d, 9, 13, 22, 14, (20, 16, 24, 255))  # visor slit
        line(d, [(15, 4), (15, 28)], hi)
        rect(d, 13, 18, 18, 19, lo)
        d.point((8, 6), STEEL_HI)
    return img


def gauntlets(weight):
    base, hi, lo = ARMOR_COLORS[weight]
    img, d = canvas(2 * U, 2 * U)
    rect(d, 8, 4, 23, 18, base)          # hand
    for x in (8, 12, 16, 20):            # fingers
        rect(d, x, 1, x + 2, 5, base)
        d.point((x, 1), hi)
    rect(d, 3, 9, 7, 15, base)           # thumb
    rect(d, 7, 18, 24, 29, lo if weight != 'cloth' else base)  # cuff
    line(d, [(7, 18), (24, 18)], hi)
    texture(d, (8, 6, 23, 17), weight, lo, hi)
    if weight == 'plate':
        rect(d, 8, 9, 23, 10, STEEL_HI)
    return img


def boots(weight):
    base, hi, lo = ARMOR_COLORS[weight]
    img, d = canvas(2 * U, 2 * U)
    for x0 in (2, 17):  # a pair, side by side
        rect(d, x0, 3, x0 + 8, 22, base)
        rect(d, x0, 22, x0 + 12, 28, base)
        rect(d, x0, 27, x0 + 12, 29, lo)
        line(d, [(x0, 3), (x0, 27)], hi)
        texture(d, (x0 + 1, 5, x0 + 7, 21), weight, lo, hi)
        if weight == 'plate':
            rect(d, x0, 12, x0 + 8, 13, STEEL_HI)
    return img


# ------------------------------------------------------------------ the rest

def shield():
    img, d = canvas(2 * U, 2 * U)
    d.polygon([(4, 3), (27, 3), (27, 15), (16, 30), (4, 15)], fill=RED)
    d.polygon([(6, 5), (25, 5), (25, 15), (16, 27), (6, 15)], fill=RED_LO)
    rect(d, 15, 6, 16, 22, GOLD_HI)
    rect(d, 9, 11, 22, 12, GOLD_HI)
    line(d, [(4, 3), (27, 3)], STEEL_HI)
    line(d, [(4, 3), (4, 15)], STEEL_HI)
    return img


def cloak():
    img, d = canvas(2 * U, 3 * U)
    d.polygon([(10, 3), (21, 3), (28, 44), (16, 46), (3, 44)], fill=RED)
    for x in (10, 16, 22):
        line(d, [(x - 1 + (x - 16) // 4, 8), (x + (x - 16) // 3, 44)], RED_LO)
    rect(d, 9, 2, 22, 6, (60, 40, 30, 255))  # collar
    d.ellipse([13, 3, 18, 8], fill=GOLD)
    line(d, [(10, 4), (3, 44)], RED_HI)
    return img


def belt():
    img, d = canvas(2 * U, U)
    rect(d, 1, 5, 30, 10, LEATHER)
    line(d, [(1, 5), (30, 5)], LEATHER_HI)
    for x in range(4, 30, 4):
        d.point((x, 8), LEATHER_LO)
    rect(d, 12, 3, 19, 12, GOLD)
    rect(d, 14, 5, 17, 10, LEATHER_LO)
    return img


def amulet():
    img, d = canvas(U, U)
    d.arc([2, 0, 13, 11], start=180, end=360, fill=GOLD, width=1)
    line(d, [(2, 5), (7, 10)], GOLD)
    line(d, [(13, 5), (8, 10)], GOLD)
    d.polygon([(7, 8), (10, 11), (7, 15), (4, 11)], fill=GEM_R)
    d.point((6, 10), WHITE)
    return img


def ring():
    img, d = canvas(U, U)
    d.ellipse([3, 5, 12, 14], outline=GOLD, width=2)
    d.polygon([(7, 1), (10, 4), (7, 7), (4, 4)], fill=GEM_B)
    d.point((6, 3), WHITE)
    return img


def material():
    img, d = canvas(U, U)
    d.polygon([(7, 1), (13, 6), (11, 13), (5, 13), (2, 6)], fill=(70, 160, 70, 255))
    line(d, [(7, 3), (7, 14)], (40, 100, 40, 255))
    line(d, [(7, 6), (10, 4)], (40, 100, 40, 255))
    line(d, [(7, 9), (4, 7)], (40, 100, 40, 255))
    return img


def gem():
    img, d = canvas(U, U)
    d.polygon([(4, 3), (11, 3), (14, 7), (7, 14), (1, 7)], fill=GEM_P)
    d.polygon([(4, 3), (11, 3), (9, 7), (6, 7)], fill=(222, 170, 255, 255))
    line(d, [(1, 7), (14, 7)], (120, 50, 180, 255))
    return img


def rune():
    img, d = canvas(U, U)
    d.rounded_rectangle([2, 1, 13, 14], radius=3, fill=STEEL_LO)
    line(d, [(7, 3), (7, 12)], (120, 220, 255, 255))
    line(d, [(7, 6), (10, 3)], (120, 220, 255, 255))
    line(d, [(7, 8), (4, 11)], (120, 220, 255, 255))
    return img


def boonstone():
    img, d = canvas(U, U)
    d.ellipse([1, 2, 14, 14], fill=(90, 70, 120, 255))
    d.ellipse([4, 5, 11, 11], fill=(250, 210, 90, 255))
    d.point((6, 6), WHITE)
    return img


def supply():
    img, d = canvas(U, U)
    rect(d, 6, 1, 9, 4, WOOD)
    d.ellipse([2, 4, 13, 15], fill=(200, 40, 60, 255))
    d.ellipse([4, 6, 7, 9], fill=(255, 140, 150, 255))
    return img


OTHERS = {'shield': shield, 'cloak': cloak, 'belt': belt, 'amulet': amulet, 'ring': ring,
          'material': material, 'gem': gem, 'rune': rune, 'boonstone': boonstone, 'supply': supply}


def all_icons():
    icons = {f'weapon_{k}': f for k, f in WEAPONS.items()}
    for weight in ARMOR_COLORS:
        icons[f'armor_{weight}'] = (lambda w=weight: chest(w))
        icons[f'helm_{weight}'] = (lambda w=weight: helm(w))
        icons[f'gauntlets_{weight}'] = (lambda w=weight: gauntlets(w))
        icons[f'greaves_{weight}'] = (lambda w=weight: boots(w))
    icons.update(OTHERS)
    return icons


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    icons = all_icons()
    for name, draw in icons.items():
        outline(draw()).save(os.path.join(OUT_DIR, f'{name}.png'))
    print(f'wrote {len(icons)} item pictures to {os.path.normpath(OUT_DIR)}')


if __name__ == '__main__':
    main()
