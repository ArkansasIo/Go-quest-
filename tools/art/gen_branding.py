#!/usr/bin/env python3
"""Generates the Arklight Engine and ArkansasIo branding art.

Outputs:
  public/res/branding/arklight_logo.png      64x64 pixel-art engine emblem (drawn in game at x2-x4)
  public/res/branding/arkansasio_logo.png    studio wordmark with a small emblem
  docs/images/arklight_engine.png            banner for the README and docs

Text uses the game's own 8x9 bitmap font (public/res/font_8x9.png) so the logos match the UI.
Run: python3 tools/art/gen_branding.py
"""
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
FONT = Image.open(ROOT / 'public/res/font_8x9.png').convert('RGBA')

# palette
OUT = (24, 18, 30, 255)
IRON = (74, 82, 104, 255)
IRON_HI = (128, 140, 168, 255)
GOLD = (216, 176, 72, 255)
GOLD_HI = (248, 220, 120, 255)
GLASS = (60, 40, 30, 255)
FLAME = [(255, 244, 176, 255), (255, 200, 80, 255), (240, 120, 40, 255), (190, 60, 30, 255)]
GLOW = (255, 170, 60, 70)
CLEAR = (0, 0, 0, 0)


def emblem() -> Image.Image:
    """A lantern inside a cog ring: the Arklight emblem."""
    s = 64
    img = Image.new('RGBA', (s, s), CLEAR)
    px = img.load()
    cx, cy = 31.5, 33.5
    # warm glow
    for y in range(s):
        for x in range(s):
            d = ((x - cx) ** 2 + (y - cy) ** 2) ** 0.5
            if d < 22:
                a = int(90 * (1 - d / 22))
                px[x, y] = (255, 170, 60, a)
    # cog ring with 8 teeth
    import math
    for y in range(s):
        for x in range(s):
            dx, dy = x - cx, y - cy
            d = (dx * dx + dy * dy) ** 0.5
            ang = math.atan2(dy, dx)
            tooth = (math.cos(ang * 8) > 0.55)
            outer = 29 if tooth else 25.5
            if 22 <= d <= outer:
                edge = d > outer - 1.2 or d < 23
                hi = dy < -4 and not edge
                px[x, y] = OUT if edge else (IRON_HI if hi else IRON)
    # lantern: hook, cap, glass, base
    def rect(x0, y0, x1, y1, c):
        for yy in range(y0, y1 + 1):
            for xx in range(x0, x1 + 1):
                px[xx, yy] = c
    rect(30, 12, 33, 13, OUT)          # hook
    rect(29, 14, 34, 14, OUT)
    rect(26, 15, 37, 18, OUT)          # cap outline
    rect(27, 16, 36, 17, GOLD)
    rect(28, 16, 35, 16, GOLD_HI)
    rect(25, 19, 38, 44, OUT)          # body outline
    rect(26, 20, 37, 43, GLASS)
    for yy in range(20, 44):           # gold frame bars
        px[26, yy] = GOLD
        px[37, yy] = GOLD
        px[31, yy] = GOLD if yy % 6 == 0 else px[31, yy]
    rect(24, 44, 39, 47, OUT)          # base
    rect(25, 45, 38, 46, GOLD)
    rect(25, 45, 38, 45, GOLD_HI)
    # flame
    flame = [
        '....33....',
        '...3223...',
        '..322223..',
        '..321123..',
        '.32111123.',
        '.32100123.',
        '.32100123.',
        '.32110123.',
        '..321123..',
        '...3223...',
        '....33....',
    ]
    for j, row in enumerate(flame):
        for i, ch in enumerate(row):
            if ch != '.':
                px[27 + i, 24 + j * 2] = FLAME[int(ch)]
                px[27 + i, 25 + j * 2 if 25 + j * 2 < 44 else 24 + j * 2] = FLAME[int(ch)]
    return img


def text(msg: str, color=(244, 230, 192, 255), shadow=OUT) -> Image.Image:
    """Renders text with the game font (8x9 cells), with a 1px drop shadow."""
    w = len(msg) * 8 + 1
    img = Image.new('RGBA', (w, 10), CLEAR)
    for i, ch in enumerate(msg):
        idx = ord(ch) - 32
        if idx < 0 or idx >= 96:
            continue
        col, row = idx % 8, idx // 8
        glyph = FONT.crop((col * 9, row * 10, col * 9 + 8, row * 10 + 9))
        g = glyph.load()
        for y in range(9):
            for x in range(8):
                if g[x, y][3] > 0 and g[x, y][0] > 128:
                    img.putpixel((i * 8 + x + 1, y + 1), shadow)
        for y in range(9):
            for x in range(8):
                if g[x, y][3] > 0 and g[x, y][0] > 128:
                    img.putpixel((i * 8 + x, y), color)
    return img


def scale(img: Image.Image, n: int) -> Image.Image:
    return img.resize((img.width * n, img.height * n), Image.NEAREST)


def main():
    out = ROOT / 'public/res/branding'
    out.mkdir(parents=True, exist_ok=True)
    e = emblem()
    e.save(out / 'arklight_logo.png')

    # studio wordmark: small emblem + ArkansasIo
    word = text('ArkansasIo', GOLD_HI)
    studio = Image.new('RGBA', (32 + 4 + word.width, 32), CLEAR)
    studio.alpha_composite(e.resize((32, 32), Image.NEAREST), (0, 0))
    studio.alpha_composite(word, (36, 11))
    studio.save(out / 'arkansasio_logo.png')

    # README banner
    docs = ROOT / 'docs/images'
    docs.mkdir(parents=True, exist_ok=True)
    title = text('ARKLIGHT ENGINE', GOLD_HI)
    sub = text('by ArkansasIo', (200, 190, 170, 255))
    banner = Image.new('RGBA', (64 + 8 + max(title.width, sub.width) + 8, 64), (12, 14, 22, 255))
    banner.alpha_composite(e, (0, 0))
    banner.alpha_composite(title, (72, 20))
    banner.alpha_composite(sub, (72, 36))
    scale(banner, 3).save(docs / 'arklight_engine.png')
    print('wrote', out / 'arklight_logo.png', out / 'arkansasio_logo.png', docs / 'arklight_engine.png')


if __name__ == '__main__':
    main()
