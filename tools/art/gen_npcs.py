"""
Draws the NPC walking sprites in the dark-fantasy look of art_source/dark/ (deep void black,
antique gold, blood crimson, arcane purple, frost steel, emerald glow; warm key light from the
upper left, a cold rim light on the right edge, gold trim and glowing eyes and lanterns).

  public/res/npcs.png    one row per NPC type, 8 frames of 16 x 16 (S0 S1 E0 E1 N0 N1 W0 W1),
                         1 px gaps, the teal key colour as background

Rows must stay in the order of src/app/dw/NpcType.ts. Outfits follow the armour sets of the
reference sheets (iron, knight, cloth, royal, rogue, ranger, paladin, dark, void).

Run:  python3 tools/art/gen_npcs.py
"""
import os
import sys

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(__file__))
from pixel import canvas, mix, outline_mask, rgb  # noqa: E402

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
KEY = (0, 128, 128, 255)  # sheet background; pixel (0,0) is treated as transparent by the game

# ------------------------------------------------------------------ palette
OUT = rgb('0b0910')        # deep void black outline
WARM = rgb('ffe6b4')       # lantern key light
COOL = rgb('241c3c')       # shadow hue
RIM = rgb('9ab8e0')        # cold rim light
GOLD = rgb('c9a24a')
CRIMSON = rgb('8a1c28')
ARCANE = rgb('5a2e94')
FROST = rgb('42597c')
EMERALD = rgb('1f6a3c')
SHADOW = rgb('3c3a46')
STEEL = rgb('5c6272')
IRON = rgb('34363f')
LEATHER = rgb('5a3a24')
IVORY = rgb('d8cfb8')
SKIN = rgb('e2b48a')
SKIN_DARK = rgb('a8744c')
WOOD = rgb('5c3c22')
BLADE = rgb('c8d2e0')


def opaque(c):
    return tuple(int(v) for v in c[:3]) + (255,)


def ramp(c):
    """Four tones of a material: lit (warm), mid, shade (cool), deep."""
    return dict(
        L=opaque(mix(mix(c, WARM, 0.28), (255, 255, 255, 255), 0.08)),
        M=opaque(c),
        D=opaque(mix(mix(c, COOL, 0.35), (0, 0, 0, 255), 0.22)),
        X=opaque(mix(c, OUT, 0.6)),
    )


class Px:
    """A 16 x 16 sprite with per-pixel material tags, so the lighting can be applied at the end."""

    def __init__(self):
        self.c = canvas(16, 16)
        self.fixed = np.zeros((16, 16), dtype=bool)  # glows, eyes and outlines keep their colour

    def put(self, x, y, c, fixed=False):
        if 0 <= x < 16 and 0 <= y < 16 and c is not None:
            self.c[y, x] = opaque(c)
            self.fixed[y, x] = fixed

    def rect(self, x0, y0, x1, y1, c, fixed=False):
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                self.put(x, y, c, fixed)

    def hline(self, x0, x1, y, c, fixed=False):
        self.rect(x0, y, x1, y, c, fixed)

    def vline(self, x, y0, y1, c, fixed=False):
        self.rect(x, y0, x, y1, c, fixed)

    def at(self, x, y):
        return 0 <= x < 16 and 0 <= y < 16 and self.c[y, x, 3] > 0


# ------------------------------------------------------------------ the NPCs
# frame: torso ('tunic', 'plate', 'robe', 'apron', 'stripes'), build ('normal', 'small', 'stout')
NPCS = [
    ('SOLDIER_GRAY', dict(torso='plate', body=IRON, metal=STEEL, tabard=SHADOW, trim=GOLD, head='helm', legs=IRON, boots=OUT, prop='spear')),
    ('SOLDIER_RED', dict(torso='plate', body=IRON, metal=STEEL, tabard=CRIMSON, trim=GOLD, head='helm', plume=CRIMSON, legs=IRON, boots=OUT, prop='spear')),
    ('MAN_BLUE', dict(torso='tunic', body=FROST, trim=LEATHER, belt=GOLD, head='hair', hair=rgb('3a2618'), legs=rgb('2c2a34'), boots=LEATHER)),
    ('WOMAN_BLUE', dict(torso='robe', body=rgb('2c3a6a'), trim=GOLD, head='long', hair=rgb('7a3a22'), legs=rgb('2c3a6a'), boots=OUT)),
    ('MERCHANT_GREEN', dict(torso='tunic', body=EMERALD, trim=GOLD, belt=LEATHER, head='hat', hat=rgb('4a3020'), hair=rgb('2a1c14'), legs=rgb('3a2a1e'), boots=LEATHER, prop='pack')),
    ('OLD_MAN_GRAY', dict(torso='robe', body=SHADOW, trim=rgb('8a8494'), head='bald', hair=rgb('d8d8e0'), beard=rgb('e8e8ee'), legs=SHADOW, boots=OUT, prop='staff')),
    ('KING', dict(torso='robe', body=CRIMSON, trim=GOLD, head='crown', hair=rgb('dcdce4'), beard=rgb('ececf2'), legs=CRIMSON, boots=OUT, cape=rgb('5a1220'), ermine=True)),
    ('ELDER', dict(torso='robe', body=IVORY, trim=GOLD, head='hood', hood=rgb('a89c80'), beard=rgb('f0f0f4'), legs=IVORY, boots=OUT, prop='lantern_staff')),
    ('PRIEST', dict(torso='robe', body=rgb('e6e0d0'), trim=GOLD, stole=GOLD, head='hood', hood=rgb('e6e0d0'), legs=rgb('e6e0d0'), boots=OUT, prop='holy')),
    ('CHILD', dict(torso='tunic', body=rgb('a0742c'), trim=LEATHER, belt=LEATHER, head='hair', hair=rgb('6a3e1e'), legs=rgb('3a2a1e'), boots=LEATHER, build='small')),
    ('SMITH', dict(torso='apron', body=rgb('4a3a34'), apron=LEATHER, trim=rgb('8a6a3a'), head='bald', hair=rgb('2a1a10'), beard=rgb('2e1e14'), legs=rgb('2c2a30'), boots=OUT, prop='hammer', bare_arms=True)),
    ('SAILOR', dict(torso='stripes', body=rgb('d8d2c0'), trim=rgb('283c6a'), head='bandana', hat=CRIMSON, hair=rgb('2a1a10'), legs=rgb('283c6a'), boots=OUT)),
    ('NOMAD', dict(torso='robe', body=rgb('a88a5a'), trim=rgb('7a2a22'), head='wrap', hood=rgb('bfa070'), veil=rgb('7a2a22'), legs=rgb('a88a5a'), boots=OUT, skin=SKIN_DARK)),
    ('STONEKIN', dict(torso='plate', body=IRON, metal=rgb('6a6458'), tabard=rgb('6a4a2a'), trim=GOLD, head='bald', hair=rgb('a03c1c'), beard=rgb('c25428'), legs=IRON, boots=OUT, prop='axe', build='stout')),
    ('FENFOLK', dict(torso='robe', body=rgb('2a4a2c'), trim=rgb('6ab070'), head='hood', hood=rgb('1e3a22'), legs=rgb('2a4a2c'), boots=OUT, skin=rgb('8aa070'), eyes=rgb('c8f070'))),
    ('GATEKEEPER', dict(torso='plate', body=rgb('241a34'), metal=rgb('3e2e5c'), tabard=ARCANE, trim=GOLD, head='greathelm', visor=rgb('b080ff'), legs=rgb('241a34'), boots=OUT, prop='halberd', cape=rgb('1a1028'))),
    ('NOBLE', dict(torso='robe', body=rgb('7a8eae'), trim=rgb('dce6f4'), head='circlet', hair=rgb('e4e4ee'), legs=rgb('7a8eae'), boots=OUT, sash=GOLD)),
    ('BOSS_SHADE', dict(torso='robe', body=rgb('1c1630'), trim=ARCANE, head='hood', hood=rgb('120e20'), legs=rgb('1c1630'), boots=OUT, eyes=rgb('e070ff'), shade=True)),
    ('BOSS_BEAST', dict(beast=True)),
    ('BOSS_ROYAL', dict(torso='plate', body=rgb('1e1a24'), metal=rgb('3a3346'), tabard=rgb('3a1a4a'), trim=GOLD, head='crown', hair=rgb('140e18'), legs=rgb('1e1a24'), boots=OUT, cape=rgb('4a1030'), eyes=rgb('ff4a6a'), prop='voidblade', skin=rgb('7c7488'))),
]


# ------------------------------------------------------------------ parts
def geometry(spec):
    build = spec.get('build', 'normal')
    if build == 'small':
        return dict(hy=4, by=10, ly=13, tx0=5, tx1=10)
    if build == 'stout':
        return dict(hy=2, by=8, ly=13, tx0=3, tx1=12)
    return dict(hy=1, by=7, ly=12, tx0=4, tx1=11)


def draw_legs(p, spec, g, facing, frame):
    legs, boots = ramp(spec['legs']), spec.get('boots', OUT)
    ly = g['ly']
    if spec['torso'] == 'robe':
        # the hem: a skirt widening to the ground, one foot peeking out with each step
        top = g['by'] + 3
        for y in range(top, 15):
            spread = (y - top) // 2
            x0, x1 = g['tx0'] - spread, g['tx1'] + spread
            if facing in ('E', 'W'):
                x0, x1 = 5 - spread // 2, 10 + spread // 2
            p.hline(x0, x1, y, legs['M'])
            p.put(x0, y, legs['L'])
            p.put(x1, y, legs['D'])
        hem = 14
        x0 = (g['tx0'] - (hem - top) // 2) if facing not in ('E', 'W') else 5 - (hem - top) // 4
        x1 = (g['tx1'] + (hem - top) // 2) if facing not in ('E', 'W') else 10 + (hem - top) // 4
        p.hline(x0, x1, hem, spec['trim'])
        if spec.get('shade'):
            # a tattered, smoking hem instead of feet
            for x in range(x0, x1 + 1, 2):
                p.put(x, 15, ramp(spec['body'])['D'])
            return
        if facing in ('S', 'N'):
            p.put(6 if frame == 0 else 9, 15, boots)
        else:
            p.put(7 if frame == 0 else 9, 15, boots)
        return
    if facing in ('S', 'N'):
        for i, x0 in enumerate((5, 9)):
            lift = 1 if i != frame else 0
            y0, y1 = ly, 14 - lift
            p.rect(x0, y0, x0 + 1, y1, legs['M'])
            p.put(x0, y0, legs['L'])
            p.hline(x0, x0 + 1, y1 + 1, boots)
    else:
        # side view: a stride on frame 0, legs together on frame 1
        if frame == 0:
            p.rect(6, ly, 7, 14, legs['D'])
            p.hline(5, 6, 15, boots)
            p.rect(8, ly, 9, 14, legs['M'])
            p.hline(9, 10, 15, boots)
        else:
            p.rect(7, ly, 8, 14, legs['M'])
            p.hline(7, 9, 15, boots)


def draw_torso(p, spec, g, facing, frame):
    body = ramp(spec['body'])
    by, tx0, tx1 = g['by'], g['tx0'], g['tx1']
    bottom = g['ly'] - (0 if spec['torso'] != 'robe' else -2)
    side = facing in ('E', 'W')
    if side:
        tx0, tx1 = max(tx0, 5), min(tx1, 10)
    # cape behind the body (all of it seen from the back)
    if spec.get('cape'):
        cape = ramp(spec['cape'])
        if facing == 'N':
            p.rect(tx0 - 1, by, tx1 + 1, 14, cape['M'])
            p.vline(tx0 - 1, by, 14, cape['L'])
            p.vline(tx1 + 1, by, 14, cape['D'])
            p.hline(tx0, tx1, 14, cape['D'])
        elif side:
            p.rect(4 if facing == 'E' else 9, by + 1, 6 if facing == 'E' else 11, 14 - frame, cape['M'])
        else:
            p.vline(tx0 - 1, by + 1, 13, cape['D'])
            p.vline(tx1 + 1, by + 1, 13, cape['D'])
    p.rect(tx0, by, tx1, bottom, body['M'])
    p.vline(tx0, by, bottom, body['L'])
    p.vline(tx1, by, bottom, body['D'])
    torso = spec['torso']
    if torso == 'plate':
        metal = ramp(spec['metal'])
        # pauldrons
        if not side:
            p.rect(tx0 - 1, by, tx0 + 1, by + 1, metal['M'])
            p.rect(tx1 - 1, by, tx1 + 1, by + 1, metal['D'])
            p.put(tx0 - 1, by, metal['L'])
            p.put(tx0, by, metal['L'])
            p.put(tx1 - 1, by, metal['L'])
            p.hline(tx0 - 1, tx0 + 1, by + 2, spec['trim'])
            p.hline(tx1 - 1, tx1 + 1, by + 2, spec['trim'])
            # breastplate and tabard
            p.rect(tx0 + 2, by, tx1 - 2, by + 1, metal['M'])
            p.put(tx0 + 2, by, metal['L'])
            tab = ramp(spec['tabard'])
            p.rect(6, by + 2, 9, bottom, tab['M'])
            p.vline(6, by + 2, bottom, tab['L'])
            p.vline(9, by + 2, bottom, tab['D'])
            p.hline(tx0, tx1, by + 3, spec['trim'])
            if facing == 'S':
                p.put(7, by + 2, spec['trim'])
                p.put(8, by + 2, spec['trim'])
        else:
            p.rect(6, by, 9, by + 1, metal['M'])
            p.put(6, by, metal['L'])
            p.hline(6, 9, by + 2, spec['trim'])
            tab = ramp(spec['tabard'])
            fx = 9 if facing == 'E' else 6
            p.vline(fx, by + 2, bottom, tab['M'])
    elif torso == 'apron':
        ap = ramp(spec['apron'])
        if facing != 'N':
            x0, x1 = (6, 9) if not side else ((8, 10) if facing == 'E' else (5, 7))
            p.rect(x0, by + 1, x1, bottom + 1, ap['M'])
            p.vline(x0, by + 1, bottom + 1, ap['L'])
            p.hline(x0, x1, by + 1, spec['trim'])
        else:
            p.hline(tx0, tx1, by + 3, ap['D'])
    elif torso == 'stripes':
        for y in range(by + 1, bottom + 1, 2):
            p.hline(tx0, tx1, y, spec['trim'])
    else:
        # tunic or robe: a collar and a belt or sash
        if facing == 'S':
            p.put(7, by, spec['trim'])
            p.put(8, by, spec['trim'])
        belt = spec.get('belt', spec.get('sash', spec['trim']))
        p.hline(tx0, tx1, by + 3, belt)
        if facing == 'S' and spec.get('belt'):
            p.put(7, by + 3, GOLD)
        if spec.get('stole') and facing == 'S':
            p.vline(6, by, 14, spec['stole'])
            p.vline(9, by, 14, spec['stole'])
        if spec.get('ermine'):
            # the white ermine collar with black flecks
            p.hline(tx0, tx1, by, rgb('f2f0ea'))
            p.put(tx0 + 1, by, OUT)
            p.put(tx1 - 2, by, OUT)


def draw_arms(p, spec, g, facing, frame):
    body = ramp(spec['body'])
    if spec['torso'] == 'plate':
        body = ramp(spec['metal'])
    skin = spec.get('skin', SKIN)
    sleeve = ramp(skin) if spec.get('bare_arms') else body
    by, tx0, tx1 = g['by'], g['tx0'], g['tx1']
    if facing in ('S', 'N'):
        swing = (0, 1) if frame == 0 else (1, 0)
        for x, s, tone in ((tx0 - 1, swing[0], 'L'), (tx1 + 1, swing[1], 'D')):
            p.rect(x, by + 1, x, by + 3 + s, sleeve[tone])
            p.put(x, by + 4 + s, skin)
    else:
        ax = 7 if facing == 'E' else 8
        dx = (1 if facing == 'E' else -1) * (1 if frame == 0 else 0)
        p.rect(ax, by + 1, ax, by + 3, sleeve['D'])
        p.put(ax + dx, by + 4, skin)


def draw_head(p, spec, g, facing, frame):
    hy = g['hy']
    skin_r = ramp(spec.get('skin', SKIN))
    hair = ramp(spec.get('hair', rgb('2a1c14')))
    eye = spec.get('eyes')
    glow_eyes = eye is not None
    eye = eye or OUT
    side = facing in ('E', 'W')
    head = spec['head']

    # the face: x 5..10, rows hy..hy+5, rounded
    def face():
        p.rect(5, hy + 1, 10, hy + 4, skin_r['M'])
        p.hline(6, 9, hy, skin_r['M'])
        p.hline(6, 9, hy + 5, skin_r['M'])
        p.vline(10, hy + 1, hy + 4, skin_r['D'])
        p.put(9, hy + 5, skin_r['D'])
        p.put(5, hy + 1, skin_r['L'])

    face()
    if side:
        # nose and a single eye toward the facing; hair at the back of the head
        p.put(11, hy + 3, skin_r['M'])
        p.put(9, hy + 2, eye, fixed=glow_eyes)
    elif facing == 'S':
        p.put(6, hy + 2, eye, fixed=glow_eyes)
        p.put(9, hy + 2, eye, fixed=glow_eyes)
        p.put(7, hy + 4, skin_r['D'])

    def hair_top(rows):
        p.hline(6, 9, hy - 1, hair['M'])
        p.put(6, hy - 1, hair['L'])
        p.rect(5, hy, 10, hy + rows - 1, hair['M'])
        p.hline(5, 7, hy, hair['L'])
        p.vline(10, hy, hy + rows - 1, hair['D'])

    if head in ('hair', 'long', 'crown', 'circlet', 'hat', 'bandana'):
        hair_top(1 if facing == 'S' else 2)
        if facing == 'S':
            p.put(5, hy + 1, hair['M'])
            p.put(10, hy + 1, hair['D'])
        if side:
            p.rect(5, hy, 7, hy + 4, hair['M'])
            p.vline(5, hy, hy + 4, hair['D'])
        if facing == 'N':
            p.rect(5, hy, 10, hy + 5, hair['M'])
            p.vline(5, hy, hy + 5, hair['L'])
            p.vline(10, hy, hy + 5, hair['D'])
        if head in ('long', 'circlet'):
            if facing == 'S':
                p.vline(4, hy + 1, hy + 7, hair['L'])
                p.vline(11, hy + 1, hy + 7, hair['D'])
            elif side:
                p.rect(4, hy + 1, 6, hy + 7, hair['M'])
                p.vline(4, hy + 1, hy + 7, hair['D'])
            else:
                p.rect(4, hy + 1, 11, hy + 8, hair['M'])
                p.vline(4, hy + 1, hy + 8, hair['L'])
                p.vline(11, hy + 1, hy + 8, hair['D'])
        if head == 'circlet':
            p.hline(5, 10, hy, rgb('dce6f4'))
            if facing == 'S':
                p.put(7, hy, rgb('7ad0ff'), fixed=True)
                p.put(8, hy, rgb('7ad0ff'), fixed=True)
        if head == 'crown':
            # a gold band on the brow with three points above it
            gold = ramp(spec['trim'])
            p.hline(5, 10, hy, gold['M'])
            p.put(5, hy, gold['L'])
            p.put(10, hy, gold['D'])
            p.hline(5, 10, hy - 1, OUT)
            for x in (5, 7, 8, 10) if facing != 'N' else (5, 7, 10):
                p.put(x, hy - 1, gold['L'])
            if facing == 'S':
                p.put(7, hy, CRIMSON, fixed=True)
                p.put(8, hy, CRIMSON, fixed=True)
        if head == 'hat':
            hat = ramp(spec['hat'])
            p.hline(3, 12, hy + 1, hat['M'])
            p.hline(3, 12, hy + 1, hat['D']) if facing == 'N' else None
            p.rect(5, hy - 1, 10, hy, hat['M'])
            p.hline(5, 7, hy - 1, hat['L'])
            p.hline(5, 10, hy, GOLD)
        if head == 'bandana':
            band = ramp(spec['hat'])
            p.rect(5, hy - 1, 10, hy, band['M'])
            p.hline(5, 7, hy - 1, band['L'])
            if facing in ('N',) or side:
                bx = 4 if facing != 'W' else 11
                p.put(bx if facing != 'N' else 7, hy + 1, band['D'])
                p.put(bx if facing != 'N' else 8, hy + 2, band['D'])
    elif head == 'bald':
        p.put(6, hy, skin_r['L'])
        if facing == 'N':
            p.hline(5, 10, hy + 3, hair['M'])
            p.hline(5, 10, hy + 4, hair['D'])
        elif side:
            p.rect(5, hy + 2, 6, hy + 3, hair['M'])
        else:
            p.put(5, hy + 2, hair['M'])
            p.put(10, hy + 2, hair['D'])
    elif head in ('helm', 'greathelm'):
        metal = ramp(spec.get('metal', STEEL))
        p.rect(5, hy - 1, 10, hy + 3, metal['M'])
        p.hline(6, 9, hy - 2, metal['M'])
        p.hline(5, 7, hy - 1, metal['L'])
        p.vline(10, hy - 1, hy + 3, metal['D'])
        p.vline(7 if facing != 'W' else 8, hy - 2, hy + 3, spec['trim']) if facing == 'N' else None
        if head == 'greathelm':
            p.rect(5, hy + 4, 10, hy + 5, metal['M'])
            p.vline(10, hy + 4, hy + 5, metal['D'])
        if facing == 'S':
            visor = spec.get('visor')
            if visor:
                p.hline(6, 9, hy + 2, visor, fixed=True)
            else:
                p.hline(6, 9, hy + 1, OUT)
                p.put(6, hy + 2, eye, fixed=glow_eyes)
                p.put(9, hy + 2, eye, fixed=glow_eyes)
            p.put(7, hy - 2, spec['trim'])
            p.put(8, hy - 2, spec['trim'])
        elif side:
            visor = spec.get('visor')
            p.hline(8, 10, hy + 2, visor or OUT, fixed=bool(visor))
            p.put(6, hy - 2, spec['trim'])
        if spec.get('plume'):
            plume = ramp(spec['plume'])
            if side:
                p.hline(4, 7, hy - 3, plume['M'])
                p.put(4, hy - 2, plume['D'])
            else:
                p.vline(7, hy - 3, hy - 2, plume['L'])
                p.vline(8, hy - 3, hy - 2, plume['M'])
    elif head in ('hood', 'wrap'):
        hood = ramp(spec['hood'])
        p.rect(4, hy, 11, hy + 6, hood['M'])
        p.hline(5, 10, hy - 1, hood['M'])
        p.hline(5, 7, hy - 1, hood['L'])
        p.vline(4, hy, hy + 6, hood['L'])
        p.vline(11, hy, hy + 6, hood['D'])
        if facing == 'S':
            # the face in the hood's shadow
            dark = spec.get('shade')
            p.rect(6, hy + 1, 9, hy + 4, rgb('0e0a18') if dark else skin_r['M'])
            p.hline(6, 9, hy + 1, hood['X'])
            if not dark:
                p.vline(9, hy + 2, hy + 4, skin_r['D'])
            p.put(6, hy + 2, eye, fixed=glow_eyes)
            p.put(9, hy + 2, eye, fixed=glow_eyes)
            if head == 'wrap':
                p.hline(6, 9, hy + 4, spec['veil'])
                p.hline(6, 9, hy + 3, ramp(spec['veil'])['L'])
        elif side:
            dark = spec.get('shade')
            p.rect(8, hy + 1, 10, hy + 4, rgb('0e0a18') if dark else skin_r['M'])
            p.put(9, hy + 2, eye, fixed=glow_eyes)
            if head == 'wrap':
                p.hline(8, 11, hy + 3, spec['veil'])
                p.hline(8, 11, hy + 4, ramp(spec['veil'])['D'])
        if facing == 'N':
            p.vline(7, hy, hy + 6, hood['D'])
    # beards over the chin
    if spec.get('beard') and facing != 'N':
        beard = ramp(spec['beard'])
        if facing == 'S':
            p.rect(6, hy + 4, 9, hy + 6, beard['M'])
            p.put(6, hy + 4, beard['L'])
            p.vline(9, hy + 4, hy + 6, beard['D'])
            p.hline(7, 8, hy + 7, beard['M'])
            if spec.get('build') == 'stout':
                # stonekin braids
                p.put(7, hy + 8, spec['trim'])
        else:
            bx = 8 if facing == 'E' else 6
            p.rect(bx, hy + 4, bx + 2, hy + 6, beard['M'])
            p.put(bx + (2 if facing == 'E' else 0), hy + 7, beard['D'])


def draw_prop(p, spec, g, facing, frame, front):
    """front: drawn after the body (props in the near hand); otherwise behind it."""
    prop = spec.get('prop')
    if not prop:
        return
    near = facing in ('S', 'E')
    if prop == 'pack':
        pack = ramp(LEATHER)
        if facing == 'N' and front:
            p.rect(5, g['by'], 10, g['by'] + 4, pack['M'])
            p.hline(5, 10, g['by'], pack['L'])
            p.vline(10, g['by'], g['by'] + 4, pack['D'])
            p.hline(6, 9, g['by'] + 2, GOLD)
        elif facing == 'S' and front:
            p.vline(5, g['by'], g['by'] + 2, pack['D'])
            p.vline(10, g['by'], g['by'] + 2, pack['D'])
        elif facing in ('E', 'W') and not front:
            x0 = 3 if facing == 'E' else 9
            p.rect(x0, g['by'], x0 + 3, g['by'] + 4, pack['M'])
            p.vline(x0, g['by'], g['by'] + 4, pack['L'])
        return
    if front != near and facing != 'N':
        return
    if facing == 'N' and front:
        return
    x = {'S': 13, 'E': 12, 'N': 2, 'W': 3}[facing]
    hand_y = g['by'] + 4
    wood = ramp(WOOD)
    if prop in ('spear', 'halberd'):
        p.vline(x, 1, 15, wood['M'])
        p.vline(x, 0, 2, BLADE)
        p.put(x, 0, rgb('f0f4fa'))
        if prop == 'halberd':
            blade = ramp(rgb('8a92a8'))
            p.rect(x + 1 if facing != 'W' else x - 2, 2, x + 2 if facing != 'W' else x - 1, 4, blade['M'])
            p.put(x + 1 if facing != 'W' else x - 1, 2, blade['L'])
        p.put(x, 3, GOLD)
    elif prop in ('staff', 'lantern_staff', 'holy'):
        p.vline(x, 3, 15, wood['M'])
        if prop == 'staff':
            p.rect(x - 1, 2, x, 3, wood['L'])
        elif prop == 'lantern_staff':
            gold = ramp(GOLD)
            p.put(x, 0, gold['M'])
            p.rect(x - 1, 1, x + 1, 3, gold['D'])
            p.put(x, 2, rgb('ffd25a'), fixed=True)
            p.put(x, 1, rgb('fff0b0'), fixed=True)
        else:
            gold = ramp(GOLD)
            p.hline(x - 1, x + 1, 2, gold['L'])
            p.vline(x, 0, 3, gold['L'])
            p.put(x, 1, rgb('fff4c8'), fixed=True)
    elif prop == 'hammer':
        p.vline(x, hand_y - 3, hand_y + 1, wood['M'])
        steel = ramp(STEEL)
        p.rect(x - 1, hand_y - 4, x + 1, hand_y - 3, steel['M'])
        p.put(x - 1, hand_y - 4, steel['L'])
        p.put(x + 1, hand_y - 3, rgb('ff8a3a'), fixed=True)  # still hot from the forge
    elif prop == 'axe':
        p.vline(x, hand_y - 4, hand_y + 1, wood['M'])
        blade = ramp(rgb('9aa2b4'))
        bx0 = x + 1 if facing in ('S', 'E') else x - 2
        p.rect(bx0, hand_y - 4, bx0 + 1, hand_y - 2, blade['M'])
        p.put(bx0, hand_y - 4, blade['L'])
    elif prop == 'voidblade':
        glow = rgb('c070ff')
        p.vline(x, hand_y - 7, hand_y - 1, glow, fixed=True)
        p.put(x, hand_y - 8, rgb('f0d0ff'), fixed=True)
        p.hline(x - 1, x + 1, hand_y, GOLD)
        p.put(x, hand_y + 1, OUT)


def light(p):
    """Outline, then the cold rim light on the right edges, the reference sheets' signature."""
    filled = p.c[:, :, 3] > 0
    ys, xs = np.nonzero(outline_mask(filled))
    for y, x in zip(ys, xs):
        p.put(int(x), int(y), OUT, fixed=True)
    for y in range(16):
        for x in range(15):
            if filled[y, x] and not p.fixed[y, x] and not filled[y, x + 1]:
                p.c[y, x] = opaque(mix(tuple(p.c[y, x]), RIM, 0.38))


def humanoid(spec, facing, frame):
    if facing == 'W':
        return mirror(humanoid(spec, 'E', frame))
    p = Px()
    g = geometry(spec)
    draw_prop(p, spec, g, facing, frame, front=False)
    draw_legs(p, spec, g, facing, frame)
    draw_torso(p, spec, g, facing, frame)
    draw_arms(p, spec, g, facing, frame)
    draw_head(p, spec, g, facing, frame)
    draw_prop(p, spec, g, facing, frame, front=True)
    light(p)
    return p


def beast(facing, frame):
    """The abyssal hound: black hide, gold-tipped horns and spines, burning red eyes."""
    if facing == 'W':
        return mirror(beast('E', frame))
    p = Px()
    hide = ramp(rgb('2a2230'))
    horn = ramp(GOLD)
    eye = rgb('ff3a3a')
    step = frame % 2
    if facing in ('S', 'N'):
        p.rect(3, 6, 12, 12, hide['M'])
        p.hline(4, 11, 5, hide['M'])
        p.vline(3, 6, 12, hide['L'])
        p.vline(12, 6, 12, hide['D'])
        for i, x in enumerate((3, 5, 10, 12)):
            lift = 1 if (i % 2) == step else 0
            p.vline(x, 12, 14 - lift, hide['D'])
            p.put(x, 15 - lift, OUT)
        if facing == 'S':
            p.rect(5, 3, 10, 8, hide['M'])
            p.vline(10, 3, 8, hide['D'])
            p.put(6, 5, eye, fixed=True)
            p.put(9, 5, eye, fixed=True)
            p.hline(6, 9, 8, rgb('e8e0c8'))
            p.put(7, 8, OUT)
        else:
            for x in range(4, 12, 2):
                p.put(x, 4, horn['M'])
        for x0, dx in ((4, -1), (11, 1)):
            p.put(x0, 3, horn['M'])
            p.put(x0 + dx, 2, horn['L'])
            p.put(x0 + dx, 1, horn['L'])
    else:
        p.rect(2, 7, 11, 11, hide['M'])
        p.hline(2, 11, 7, hide['L'])
        p.hline(2, 11, 11, hide['D'])
        p.rect(10, 4, 14, 8, hide['M'])
        p.put(13, 5, eye, fixed=True)
        p.hline(12, 14, 8, rgb('e8e0c8'))
        p.put(11, 3, horn['M'])
        p.put(10, 2, horn['L'])
        p.put(9, 1, horn['L'])
        for x in range(3, 10, 2):
            p.put(x, 6, horn['M'])
        legs = (2, 4, 9, 11)
        for i, x in enumerate(legs):
            fwd = (1 if (i % 2) == step else 0)
            p.vline(x + fwd, 12, 14, hide['D'])
            p.put(x + fwd, 15, OUT)
        p.put(1, 8, hide['D'])
        p.put(0, 7, hide['D'])
    light(p)
    return p


def mirror(p):
    q = Px()
    q.c = p.c[:, ::-1].copy()
    q.fixed = p.fixed[:, ::-1].copy()
    # keep the rim light on the right after mirroring
    filled = q.c[:, :, 3] > 0
    for y in range(16):
        for x in range(16):
            if filled[y, x] and not q.fixed[y, x]:
                lhs = x > 0 and filled[y, x - 1]
                rhs = x < 15 and filled[y, x + 1]
                if not lhs and rhs:
                    q.c[y, x] = opaque(mix(tuple(q.c[y, x]), (0, 0, 0, 255), 0.15))
    return q


ORDER = [('S', 0), ('S', 1), ('E', 0), ('E', 1), ('N', 0), ('N', 1), ('W', 0), ('W', 1)]


def frame_of(spec, facing, frame):
    p = beast(facing, frame) if spec.get('beast') else humanoid(spec, facing, frame)
    return p.c


def build():
    img = Image.new('RGBA', (8 * 17, len(NPCS) * 17), KEY)
    for r, (_, spec) in enumerate(NPCS):
        for c, (facing, frame) in enumerate(ORDER):
            a = frame_of(spec, facing, frame)
            tile = Image.new('RGBA', (16, 16), KEY)
            tile.alpha_composite(Image.fromarray(a, 'RGBA'))
            img.paste(tile, (c * 17, r * 17))
    out = os.path.join(ROOT, 'public', 'res', 'npcs.png')
    img.convert('RGB').save(out)
    print('npc rows:', [n for n, _ in NPCS])
    return img


if __name__ == '__main__':
    build()
