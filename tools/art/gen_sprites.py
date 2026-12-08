"""
Generates original character sprites and battle backdrops:

  public/res/hero.png                  the lantern-bearer, 8 frames (S0 S1 W0 W1 N0 N1 E0 E1)
  public/res/npcs.png                  one row per NPC type, 8 frames (S0 S1 E0 E1 N0 N1 W0 W1)
  public/res/backdrops/<biome>.png     112x81 battle backdrops, one per biome

Run:  python3 tools/art/gen_sprites.py
"""
import os
import sys

from PIL import Image

sys.path.insert(0, os.path.dirname(__file__))
from pixel import *  # noqa: E402,F401,F403

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
KEY = (0, 128, 128, 255)  # sheet background; pixel (0,0) is treated as transparent by the game

SKIN = rgb('f0c08c')
SKIN_D = rgb('c48a5c')
OUT = rgb('141018')

# body: dict of colours and options
TYPES = [
    # existing rows (0-6) keep their order
    ('SOLDIER_GRAY', dict(body=rgb('8e94a4'), trim=rgb('5c6070'), head='helm', helm=rgb('aab0c0'), legs=rgb('4a4e5c'), prop='spear')),
    ('SOLDIER_RED', dict(body=rgb('b03a3a'), trim=rgb('d8b048'), head='helm', helm=rgb('aab0c0'), legs=rgb('4a4e5c'), prop='spear')),
    ('MAN_BLUE', dict(body=rgb('3a64a8'), trim=rgb('274478'), head='hair', hair=rgb('6a4424'), legs=rgb('4a3a2a'))),
    ('WOMAN_BLUE', dict(body=rgb('4a7cc0'), trim=rgb('2e5490'), head='long', hair=rgb('c08a3c'), legs=rgb('4a7cc0'), dress=True)),
    ('MERCHANT_GREEN', dict(body=rgb('3e8a4a'), trim=rgb('d8b048'), head='hat', hat=rgb('6a4a2a'), hair=rgb('3a2a1a'), legs=rgb('4a3a2a'))),
    ('OLD_MAN_GRAY', dict(body=rgb('8a8a92'), trim=rgb('5a5a62'), head='bald', hair=rgb('e8e8e8'), beard=rgb('f0f0f0'), legs=rgb('5a5a62'), prop='staff', dress=True)),
    ('KING', dict(body=rgb('8c2c34'), trim=rgb('d8b048'), head='crown', hair=rgb('e0e0e0'), beard=rgb('e8e8e8'), legs=rgb('8c2c34'), dress=True, cape=rgb('5e1c24'))),
    # new rows
    ('ELDER', dict(body=rgb('e8e2d0'), trim=rgb('d8b048'), head='hood', hood=rgb('d8d0bc'), beard=rgb('f4f4f4'), legs=rgb('e8e2d0'), dress=True, prop='lantern_staff')),
    ('PRIEST', dict(body=rgb('f0eee6'), trim=rgb('2e6a68'), head='hood', hood=rgb('2e6a68'), legs=rgb('f0eee6'), dress=True)),
    ('CHILD', dict(body=rgb('e0a040'), trim=rgb('a06a20'), head='hair', hair=rgb('8a5a2a'), legs=rgb('4a3a2a'), small=True)),
    ('SMITH', dict(body=rgb('6a4a32'), trim=rgb('3a2a1a'), head='bald', hair=rgb('2a1a10'), beard=rgb('3a2a1a'), legs=rgb('3a3a44'), prop='hammer')),
    ('SAILOR', dict(body=rgb('e8eef6'), trim=rgb('2a4c8c'), head='bandana', hat=rgb('c23a3a'), hair=rgb('2a1a10'), legs=rgb('2a4c8c'), stripes=True)),
    ('NOMAD', dict(body=rgb('d8b47a'), trim=rgb('a0703a'), head='wrap', hood=rgb('c8a068'), legs=rgb('a0703a'), dress=True)),
    ('STONEKIN', dict(body=rgb('6c7488'), trim=rgb('d8b048'), head='bald', hair=rgb('a04a24'), beard=rgb('c0602c'), legs=rgb('4a5064'), stout=True, prop='axe')),
    ('FENFOLK', dict(body=rgb('4a6a3a'), trim=rgb('2a3a20'), head='hood', hood=rgb('3c5a2c'), legs=rgb('3a4a2a'))),
    ('GATEKEEPER', dict(body=rgb('3e2e5a'), trim=rgb('d8b048'), head='helm', helm=rgb('5a4a7a'), legs=rgb('2a2040'), prop='spear', cape=rgb('2a1a3a'))),
    ('NOBLE', dict(body=rgb('c8d4e6'), trim=rgb('8ad2e6'), head='long', hair=rgb('e8e8f4'), legs=rgb('c8d4e6'), dress=True)),
    ('BOSS_SHADE', dict(body=rgb('2a2244'), trim=rgb('8c6ebe'), head='hood', hood=rgb('1a1430'), legs=rgb('1a1430'), dress=True, eyes=rgb('ff5a8a'), shadow=True)),
    ('BOSS_BEAST', dict(beast=True, body=rgb('4a3a2a'), trim=rgb('8a6a3a'), eyes=rgb('ffd040'))),
    ('BOSS_ROYAL', dict(body=rgb('3a2a4a'), trim=rgb('d8b048'), head='crown', hair=rgb('1a1020'), legs=rgb('2a1a3a'), dress=True, cape=rgb('5a1a3a'), eyes=rgb('ff5a8a'))),
]


def figure(spec, facing, frame):
    """Draws one 16x16 frame. facing: 'S', 'N', 'E', 'W'."""
    a = canvas(16, 16)
    if spec.get('beast'):
        return beast(spec, facing, frame)
    small = spec.get('small')
    stout = spec.get('stout')
    top = 4 if small else 1
    hx0, hx1 = 5, 10
    # legs
    step = frame % 2
    legs = spec['legs']
    if spec.get('dress'):
        pts = [(4, 15), (5, 9), (11, 9), (12, 15)]
        m = mask_poly(16, 16, pts)
        shade_mask(a, m, spec['body'], lighter(spec['body'], 0.2), darker(spec['body']), outline=OUT)
        hline(a, 5, 10, 14, spec['trim'])
        if step:
            put(a, 6, 15, OUT)
        else:
            put(a, 9, 15, OUT)
    else:
        lx = [(6, 7), (9, 10)]
        for i, (x0, x1) in enumerate(lx):
            dy = 0 if (i == step) else -1
            rect(a, x0, 12 + dy, x1, 14 + dy, legs)
            hline(a, x0, x1, 15 + dy, OUT)
    # cape behind
    if spec.get('cape') and facing != 'S':
        rect(a, 4, top + 7, 11, 13, spec['cape'])
    # torso
    tw = (3, 12) if stout else (4, 11)
    m = mask_poly(16, 16, [(tw[0], top + 7), (tw[1] + 1, top + 7), (tw[1] + 1, 12 if not small else 13), (tw[0], 12 if not small else 13)])
    shade_mask(a, m, spec['body'], lighter(spec['body'], 0.25), darker(spec['body']), outline=None)
    if spec.get('stripes'):
        for y in range(top + 8, 12, 2):
            hline(a, tw[0], tw[1], y, spec['trim'])
    else:
        hline(a, tw[0], tw[1], 11 if not small else 12, spec['trim'])
        if facing == 'S':
            vline(a, 7, top + 7, 11, spec['trim'])
    # arms
    arm_y = top + 8
    if facing in ('S', 'N'):
        rect(a, tw[0] - 1, arm_y, tw[0] - 1, arm_y + 3 - step, spec['body'])
        rect(a, tw[1] + 1, arm_y, tw[1] + 1, arm_y + 2 + step, spec['body'])
        put(a, tw[0] - 1, arm_y + 4 - step, spec.get('skin', SKIN))
        put(a, tw[1] + 1, arm_y + 3 + step, spec.get('skin', SKIN))
    else:
        ax = 8 if facing == 'E' else 7
        rect(a, ax, arm_y, ax, arm_y + 3, darker(spec['body'], 0.85))
        put(a, ax + (1 if facing == 'E' else -1) * step, arm_y + 4, spec.get('skin', SKIN))
    # head
    hy0 = top
    skin = spec.get('skin', SKIN)
    hm = mask_ellipse(16, 16, 7.5, hy0 + 3.5, 3.2, 3.4)
    paint_mask(a, hm, skin)
    head = spec.get('head')
    hair = spec.get('hair', rgb('3a2a1a'))
    if head in ('hair', 'long', 'bald', 'crown', 'bandana', 'hat'):
        if head != 'bald':
            hmask = mask_ellipse(16, 16, 7.5, hy0 + 2.4, 3.4, 2.6)
            if facing == 'S':
                hmask[hy0 + 3:, :] = False
            paint_mask(a, hmask, hair)
            if head == 'long' and facing == 'N':
                rect(a, 4, hy0 + 3, 11, hy0 + 7, hair)
            elif head == 'long' and facing == 'E':
                rect(a, 4, hy0 + 2, 6, hy0 + 7, hair)
            elif head == 'long' and facing == 'W':
                rect(a, 9, hy0 + 2, 11, hy0 + 7, hair)
            elif head == 'long':
                vline(a, 4, hy0 + 3, hy0 + 7, hair)
                vline(a, 11, hy0 + 3, hy0 + 7, hair)
        else:
            if facing != 'S':
                hline(a, 5, 10, hy0 + 4, hair)
        if head == 'crown':
            hline(a, 5, 10, hy0, spec['trim'])
            for x in (5, 7, 10):
                put(a, x, hy0 - 1 if hy0 > 0 else 0, rgb('f8d66e'))
        if head == 'bandana':
            hline(a, 4, 11, hy0 + 1, spec['hat'])
            hline(a, 4, 11, hy0, spec['hat'])
        if head == 'hat':
            hline(a, 3, 12, hy0 + 1, spec['hat'])
            rect(a, 5, hy0 - 1 if hy0 > 0 else 0, 10, hy0, spec['hat'])
    elif head == 'helm':
        hmask = mask_ellipse(16, 16, 7.5, hy0 + 3, 3.6, 3.4)
        hmask[hy0 + 5:, :] = False
        shade_mask(a, hmask, spec['helm'], lighter(spec['helm'], 0.3), darker(spec['helm']))
        put(a, 7, hy0 - 1 if hy0 > 0 else 0, spec['trim'])
        put(a, 8, hy0 - 1 if hy0 > 0 else 0, spec['trim'])
    elif head in ('hood', 'wrap'):
        hood = spec['hood']
        hmask = mask_ellipse(16, 16, 7.5, hy0 + 3.6, 4.0, 4.0)
        inner = mask_ellipse(16, 16, 7.5, hy0 + 4.4, 2.4, 2.4)
        for y in range(16):
            for x in range(16):
                if hmask[y, x] and not (inner[y, x] and facing == 'S'):
                    put(a, x, y, hood)
                if hmask[y, x] and facing in ('E', 'W') and inner[y, x]:
                    xx = x + (1 if facing == 'E' else -1)
                    if 0 <= xx < 16 and not inner[y, xx]:
                        put(a, x, y, SKIN if not spec.get('shadow') else rgb('100c1c'))
        if spec.get('shadow') and facing == 'S':
            paint_mask(a, inner, rgb('100c1c'))
    # face
    if facing == 'S':
        ey = hy0 + 4
        eye = spec.get('eyes', OUT)
        put(a, 6, ey, eye)
        put(a, 9, ey, eye)
        if spec.get('beard'):
            rect(a, 6, ey + 2, 9, ey + 4, spec['beard'])
            put(a, 7, ey + 5, spec['beard'])
    elif facing in ('E', 'W'):
        ex = 9 if facing == 'E' else 6
        put(a, ex, hy0 + 4, spec.get('eyes', OUT))
        if spec.get('beard'):
            bx = 8 if facing == 'E' else 6
            rect(a, bx, hy0 + 6, bx + 1, hy0 + 8, spec['beard'])
    # props
    prop = spec.get('prop')
    px = 13 if facing in ('S', 'E') else 2
    if facing == 'N':
        px = 2
    if prop == 'spear':
        vline(a, px, 1, 14, rgb('8a6a3a'))
        put(a, px, 0, rgb('d8dce6'))
        put(a, px, 1, rgb('d8dce6'))
    elif prop in ('staff', 'lantern_staff'):
        vline(a, px, 3, 15, rgb('7c5434'))
        if prop == 'lantern_staff':
            rect(a, px - 1, 1, px + 1, 3, rgb('d8b048'))
            put(a, px, 2, rgb('ffcc44'))
    elif prop == 'hammer':
        vline(a, px, 8, 13, rgb('7c5434'))
        rect(a, px - 1, 7, px + 1, 8, rgb('4a5064'))
    elif prop == 'axe':
        vline(a, px, 6, 13, rgb('7c5434'))
        rect(a, px - 2, 6, px - 1, 8, rgb('aab0c0'))
    # outline everything
    body = a[:, :, 3] > 0
    paint_mask(a, outline_mask(body), OUT)
    return a


def beast(spec, facing, frame):
    a = canvas(16, 16)
    body = mask_ellipse(16, 16, 8, 10, 6.5, 4.5)
    head = mask_ellipse(16, 16, 8 + (3 if facing == 'E' else -3 if facing == 'W' else 0), 6, 3.5, 3.2)
    m = body | head
    shade_mask(a, m, spec['body'], spec['trim'], darker(spec['body']))
    for x in (3, 12) if frame % 2 else (4, 11):
        vline(a, x, 13, 15, darker(spec['body']))
    if facing != 'N':
        cx = 8 + (3 if facing == 'E' else -3 if facing == 'W' else 0)
        put(a, cx - 1, 6, spec['eyes'])
        put(a, cx + 1, 6, spec['eyes'])
    for x in (5, 10):
        put(a, x, 2, rgb('e8e0c8'))
        put(a, x, 3, rgb('e8e0c8'))
    paint_mask(a, outline_mask(a[:, :, 3] > 0), OUT)
    return a


# Appearance options for the character creator (one sheet row each). Keep in sync with
# src/app/dw/aelmoor/creation.ts HERO_LOOKS.
HERO_LOOKS = [
    dict(body=rgb('1e5a5c'), cape=rgb('123a3c'), head='hair', hair=rgb('6a3a1c')),
    dict(body=rgb('8c2c34'), cape=rgb('5e1c24'), head='hair', hair=rgb('1e1a1a')),
    dict(body=rgb('2e6a3a'), cape=rgb('1a4224'), head='long', hair=rgb('e0c060')),
    dict(body=rgb('5a3a7a'), cape=rgb('3a2450'), head='long', hair=rgb('e8e8f0')),
    dict(body=rgb('2a3e7a'), cape=rgb('1a2850'), head='hair', hair=rgb('c0482c')),
    dict(body=rgb('b4925a'), cape=rgb('7a6034'), head='hair', hair=rgb('1a1414'), skin=rgb('a8744c')),
    dict(body=rgb('2a2a34'), cape=rgb('16161e'), head='long', hair=rgb('c8ccd8'), skin=rgb('e8c8b0')),
    dict(body=rgb('9c7428'), cape=rgb('6a4c18'), head='long', hair=rgb('8a3a1a'), skin=rgb('7c5034')),
]


def hero_spec(look=0):
    base = dict(trim=rgb('d8b048'), legs=rgb('3a2a1a'), prop='lantern')
    base.update(HERO_LOOKS[look])
    return base


def hero_frame(facing, frame, look=0):
    spec = hero_spec(look)
    a = figure(spec, facing, frame)
    # the lantern in hand (always visible)
    lx = 13 if facing in ('S', 'E') else 2
    ly = 10 + frame % 2
    rect(a, lx - 1, ly, lx + 1, ly + 2, rgb('9c7428'))
    put(a, lx, ly + 1, rgb('ffd25a'))
    put(a, lx, ly - 1, rgb('9c7428'))
    for (dx, dy) in ((-2, 1), (2, 1), (0, 4)):
        put(a, lx + dx, ly + dy, (255, 220, 120, 140))
    return a


def sheet(rows, order):
    cols = 8
    img = Image.new('RGBA', (cols * 17, len(rows) * 17), KEY)
    for r, frames_fn in enumerate(rows):
        for c, (facing, frame) in enumerate(order):
            f = to_image(frames_fn(facing, frame))
            bg = Image.new('RGBA', (16, 16), KEY)
            bg.alpha_composite(f)
            img.paste(bg, (c * 17, r * 17))
    return img


def build_characters():
    hero_order = [('S', 0), ('S', 1), ('W', 0), ('W', 1), ('N', 0), ('N', 1), ('E', 0), ('E', 1)]
    npc_order = [('S', 0), ('S', 1), ('E', 0), ('E', 1), ('N', 0), ('N', 1), ('W', 0), ('W', 1)]
    hero = sheet([(lambda f, fr, lk=lk: hero_frame(f, fr, lk)) for lk in range(len(HERO_LOOKS))], hero_order)
    # keep the classic 256x256 canvas size
    full = Image.new('RGBA', (256, 256), KEY)
    full.paste(hero, (0, 0))
    full.convert('RGB').save(os.path.join(ROOT, 'public', 'res', 'hero.png'))
    rows = [(lambda f, fr, s=spec: figure(s, f, fr)) for _, spec in TYPES]
    npcs = sheet(rows, npc_order)
    npcs.convert('RGB').save(os.path.join(ROOT, 'public', 'res', 'npcs.png'))
    print('npc rows:', [t for t, _ in TYPES])
    big = npcs.resize((npcs.width * 3, npcs.height * 3), Image.NEAREST)
    big.save('/home/claude/scratch/npcs_new.png') if os.path.isdir('/home/claude/scratch') else None
    hero.resize((hero.width * 4, hero.height * 4), Image.NEAREST).save('/home/claude/scratch/hero_new.png') if os.path.isdir('/home/claude/scratch') else None


# ------------------------------------------------------------------ backdrops
BACKDROPS = {
    # sky top, sky bottom, far, mid, ground, accent
    'grassland': ('5a8cc8', 'b8d8f0', '6a8aa8', '4a7a40', '5a8c3e', 'a0c460'),
    'forest': ('1c2a48', '3a5a6c', '24403c', '1e523c', '2c4a2c', '6eaa5c'),
    'hills': ('6a9ad0', 'c8e0f0', '8aa0b8', '6a8a48', '7a9a50', 'a0c460'),
    'mountain': ('4a6a9a', 'a8c0dc', '6c7488', '4a5064', '5a6070', 'e8eef6'),
    'desert': ('d8904a', 'f4d4a0', 'c08050', 'b4583a', 'dcc48c', 'f0dcaa'),
    'badlands': ('c06040', 'f0b080', 'a04a30', '86402e', 'b4583a', 'd27a52'),
    'swamp': ('2a3a3a', '5a6a5a', '34463a', '2a3a2a', '44563a', '8a8a44'),
    'coast': ('4a8cd0', 'c0e4f4', '2a66ac', '4a8ccc', 'dcc48c', 'f4f4f0'),
    'volcanic': ('2a1414', '8a3020', '3a3230', '2a2624', '46423f', 'e66024'),
    'tundra': ('7a9ac8', 'e0ecf8', 'aebcd4', 'c8d4e6', 'e8eef6', 'f6faff'),
    'jungle': ('1a3a2a', '4a7a4a', '1a5228', '2e7a3a', '2a5a2a', '4ea44a'),
    'blight': ('1e1a2a', '4a3a5a', '3f3450', '2a2238', '56465f', '8c6ebe'),
    'crystal': ('3a5a8a', 'c4e8f8', '8ad2e6', '4a8cb4', 'b8c8d8', 'd4f6ff'),
    'dusk': ('0c0a18', '2c2848', '1e1c34', '141228', '2c2848', 'c4a8f0'),
    'lanternwood': ('182c32', '6a7750', '344d32', '285238', '3b5832', 'f6c95d'),
    'siltsong': ('20373e', '708b83', '395c56', '34574b', '4b6657', 'a4d0b4'),
    'mirrorglass': ('272c57', 'c0b9e8', '777bb4', '7b8cc1', 'aebbd7', 'f4deff'),
    'dungeon': ('0c0c14', '1e1e2a', '2a2a36', '1a1a24', '3a3a46', '6c7488'),
    'cave': ('0a0a0e', '1a1a20', '2a2a30', '1e1e24', '34343c', '5a5a66'),
    'tower': ('141030', '3a2a5a', '4a4060', '2a2440', '5a5470', 'd8b048'),
}


def backdrop(name, cols):
    w, h = 112, 81
    sky_t, sky_b, far, mid, ground_c, acc = (rgb(c) for c in cols)
    a = canvas(w, h)
    dither_gradient(a, sky_t, sky_b, (0, 0, w - 1, 44))
    r = rng(name)
    interior = name in ('dungeon', 'cave', 'tower')
    if interior:
        # arches / pillars
        for x0 in range(0, w, 28):
            rect(a, x0, 0, x0 + 5, 60, mid)
            vline(a, x0, 0, 60, far)
            for y in range(4, 60, 8):
                hline(a, x0, x0 + 5, y, far)
        for x in range(0, w):
            for y in range(0, 18):
                if ((x % 28) - 14) ** 2 / 196 + (y / 18) ** 2 > 1:
                    pass
        rect(a, 0, 58, w - 1, h - 1, ground_c)
        for y in range(60, h, 5):
            hline(a, 0, w - 1, y, far)
        if name == 'tower':
            for x in (14, 42, 70, 98):
                rect(a, x - 1, 30, x + 1, 34, acc)
                put(a, x, 29, rgb('fff0a0'))
        return a
    # stars at night-ish palettes
    if name in ('dusk', 'blight', 'forest', 'volcanic', 'lanternwood'):
        for _ in range(26):
            put(a, r.randrange(w), r.randrange(30), lighter(acc, 0.5))
    if name == 'dusk':
        m = mask_ellipse(w, h, 84, 14, 7, 7)
        paint_mask(a, m, rgb('3a2a5a'))
        paint_mask(a, outline_mask(m), acc)
    else:
        m = mask_ellipse(w, h, 88, 12, 5, 5)
        paint_mask(a, m, rgb('fff4c0') if name not in ('volcanic',) else rgb('ff8a4a'))
    # far ridge
    n = value_noise(w, 4, 14, name + 'far')
    for x in range(w):
        top = int(26 + n[1, x] * 16)
        if name in ('mountain', 'tundra', 'volcanic'):
            top = int(14 + n[1, x] * 26)
        vline(a, x, top, 50, far)
        if name in ('mountain', 'tundra') and top < 26:
            put(a, x, top, rgb('f6faff'))
            put(a, x, top + 1, rgb('f6faff'))
    # mid band
    n2 = value_noise(w, 4, 8, name + 'mid')
    for x in range(w):
        top = int(40 + n2[1, x] * 10)
        vline(a, x, top, 58, mid)
    # trees / features
    if name in ('forest', 'jungle', 'grassland', 'hills', 'swamp', 'lanternwood', 'siltsong'):
        for x0 in range(-4, w, 13 if name != 'grassland' else 26):
            cx = x0 + r.randrange(6)
            cy = 42 + r.randrange(6)
            tm = mask_ellipse(w, h, cx, cy, 6, 8)
            shade_mask(a, tm, mid, acc, darker(mid, 0.6))
            vline(a, cx, cy + 6, cy + 14, rgb('3a2a1a'))
            if name == 'lanternwood':
                rect(a, cx - 1, cy + 6, cx + 1, cy + 8, acc)
    elif name in ('crystal', 'mirrorglass'):
        for x0 in range(4, w, 16):
            pts = [(x0 - 3, 58), (x0, 34 + r.randrange(10)), (x0 + 3, 58)]
            colors = (rgb('8ad2e6'), rgb('d4f6ff'), rgb('4a8cb4')) if name == 'crystal' else (mid, acc, far)
            shade_mask(a, mask_poly(w, h, pts), *colors, light_dir=(-1, 0))
    elif name == 'blight':
        for x0 in range(6, w, 18):
            vline(a, x0, 34, 58, rgb('1a1424'))
            line(a, x0, 40, x0 - 5, 34, rgb('1a1424'))
            line(a, x0, 44, x0 + 4, 38, rgb('1a1424'))
    elif name == 'dusk':
        for x0 in (20, 56, 92):
            rect(a, x0 - 3, 22, x0 + 3, 58, rgb('0c0a18'))
            put(a, x0, 28, acc)
    elif name == 'volcanic':
        for x in range(w):
            if r.random() < 0.1:
                vline(a, x, 52, 58, rgb('e66024'))
    elif name in ('desert', 'badlands'):
        for x0 in (24, 80):
            rect(a, x0 - 4, 30, x0 + 4, 50, far)
            rect(a, x0 - 6, 28, x0 + 6, 30, mid)
    elif name == 'coast':
        for y in range(44, 58):
            for x in range(w):
                if (x + y * 3) % 11 == 0:
                    put(a, x, y, rgb('f4f4f0'))
    # ground
    rect(a, 0, 58, w - 1, h - 1, ground_c)
    speckle(a, [darker(ground_c, 0.8), lighter(ground_c, 0.2)], 0.12, r, (0, 58, w - 1, h - 1))
    hline(a, 0, w - 1, 58, darker(ground_c, 0.7))
    return a


def build_backdrops():
    out_dir = os.path.join(ROOT, 'public', 'res', 'backdrops')
    os.makedirs(out_dir, exist_ok=True)
    previews = []
    for name, cols in BACKDROPS.items():
        img = to_image(backdrop(name, cols)).convert('RGB')
        img.save(os.path.join(out_dir, name + '.png'))
        previews.append(img)
    if os.path.isdir('/home/claude/scratch'):
        grid = Image.new('RGB', (4 * 116, ((len(previews) + 3) // 4) * 85))
        for i, p in enumerate(previews):
            grid.paste(p, ((i % 4) * 116, (i // 4) * 85))
        grid.resize((grid.width * 2, grid.height * 2), Image.NEAREST).save('/home/claude/scratch/backdrops.png')
    # the default backdrop keeps its old name
    Image.open(os.path.join(out_dir, 'forest.png')).save(os.path.join(ROOT, 'public', 'res', 'battle_backgrounds.png'))
    print('backdrops:', list(BACKDROPS))


if __name__ == '__main__':
    build_characters()
    build_backdrops()
