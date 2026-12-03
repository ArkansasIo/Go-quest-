"""
Small pixel-art toolkit shared by the Aelmoor asset generators.

Everything is deterministic (seeded), so re-running a generator always produces the
same images. Images are numpy uint8 arrays of shape (h, w, 4) until saved.
"""
import math
import random

import numpy as np
from PIL import Image

Color = tuple


def rgb(hex_str: str) -> Color:
    hex_str = hex_str.lstrip('#')
    return tuple(int(hex_str[i:i + 2], 16) for i in (0, 2, 4)) + (255,)


def canvas(w: int = 16, h: int = 16, color: Color = (0, 0, 0, 0)) -> np.ndarray:
    a = np.zeros((h, w, 4), dtype=np.uint8)
    a[:, :] = color
    return a


def rng(seed) -> random.Random:
    return random.Random(str(seed))


def put(a, x, y, c):
    h, w = a.shape[:2]
    if 0 <= x < w and 0 <= y < h and c is not None:
        if len(c) == 4 and c[3] < 255:
            if c[3] == 0:
                return
            alpha = c[3] / 255
            a[y, x, :3] = (a[y, x, :3] * (1 - alpha) + np.array(c[:3]) * alpha).astype(np.uint8)
            a[y, x, 3] = max(a[y, x, 3], c[3])
        else:
            a[y, x] = c


def fill(a, c):
    a[:, :] = c


def rect(a, x0, y0, x1, y1, c):
    """Filled rectangle, inclusive coordinates."""
    for y in range(y0, y1 + 1):
        for x in range(x0, x1 + 1):
            put(a, x, y, c)


def hline(a, x0, x1, y, c):
    for x in range(x0, x1 + 1):
        put(a, x, y, c)


def vline(a, x, y0, y1, c):
    for y in range(y0, y1 + 1):
        put(a, x, y, c)


def line(a, x0, y0, x1, y1, c):
    dx, dy = abs(x1 - x0), -abs(y1 - y0)
    sx, sy = (1 if x0 < x1 else -1), (1 if y0 < y1 else -1)
    err = dx + dy
    while True:
        put(a, x0, y0, c)
        if x0 == x1 and y0 == y1:
            break
        e2 = 2 * err
        if e2 >= dy:
            err += dy
            x0 += sx
        if e2 <= dx:
            err += dx
            y0 += sy


def speckle(a, colors, density, r: random.Random, region=None):
    h, w = a.shape[:2]
    x0, y0, x1, y1 = region or (0, 0, w - 1, h - 1)
    for y in range(y0, y1 + 1):
        for x in range(x0, x1 + 1):
            if r.random() < density:
                put(a, x, y, r.choice(colors))


def mask_ellipse(w, h, cx, cy, rx, ry):
    m = np.zeros((h, w), dtype=bool)
    for y in range(h):
        for x in range(w):
            if ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1:
                m[y, x] = True
    return m


def mask_poly(w, h, pts):
    """Point-in-polygon mask for a list of (x, y) vertices."""
    m = np.zeros((h, w), dtype=bool)
    n = len(pts)
    for y in range(h):
        for x in range(w):
            px, py = x + 0.5, y + 0.5
            inside = False
            j = n - 1
            for i in range(n):
                xi, yi = pts[i]
                xj, yj = pts[j]
                if (yi > py) != (yj > py) and px < (xj - xi) * (py - yi) / (yj - yi + 1e-9) + xi:
                    inside = not inside
                j = i
            m[y, x] = inside
    return m


def paint_mask(a, m, c):
    ys, xs = np.nonzero(m)
    for y, x in zip(ys, xs):
        put(a, int(x), int(y), c)


def outline_mask(m):
    """Pixels just outside a mask (4-neighbourhood)."""
    h, w = m.shape
    o = np.zeros_like(m)
    for y in range(h):
        for x in range(w):
            if m[y, x]:
                continue
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                nx, ny = x + dx, y + dy
                if 0 <= nx < w and 0 <= ny < h and m[ny, nx]:
                    o[y, x] = True
                    break
    return o


def inner_edge(m):
    """Mask pixels that touch the outside (4-neighbourhood)."""
    h, w = m.shape
    e = np.zeros_like(m)
    for y in range(h):
        for x in range(w):
            if not m[y, x]:
                continue
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                nx, ny = x + dx, y + dy
                if not (0 <= nx < w and 0 <= ny < h) or not m[ny, nx]:
                    e[y, x] = True
                    break
    return e


def shade_mask(a, m, base, light, dark, light_dir=(-1, -1), outline=None):
    """Fills a mask with a lit body: light on the light_dir side, dark on the other."""
    paint_mask(a, m, base)
    h, w = m.shape
    lx, ly = light_dir
    for y in range(h):
        for x in range(w):
            if not m[y, x]:
                continue
            # neighbour toward the light missing -> lit edge
            nx, ny = x + lx, y + ly
            if not (0 <= nx < w and 0 <= ny < h) or not m[ny, nx]:
                put(a, x, y, light)
            nx, ny = x - lx, y - ly
            if not (0 <= nx < w and 0 <= ny < h) or not m[ny, nx]:
                put(a, x, y, dark)
    if outline is not None:
        paint_mask(a, outline_mask(m), outline)


def blit(dst, src, x, y):
    h, w = src.shape[:2]
    for yy in range(h):
        for xx in range(w):
            p = src[yy, xx]
            if p[3] > 0:
                put(dst, x + xx, y + yy, tuple(int(v) for v in p))


def to_image(a) -> Image.Image:
    return Image.fromarray(a, 'RGBA')


def from_image(img: Image.Image) -> np.ndarray:
    return np.array(img.convert('RGBA'))


def mix(c1, c2, t):
    return tuple(int(round(c1[i] * (1 - t) + c2[i] * t)) for i in range(3)) + (255,)


def darker(c, f=0.75):
    return tuple(int(v * f) for v in c[:3]) + (255,)


def lighter(c, f=0.25):
    return tuple(int(v + (255 - v) * f) for v in c[:3]) + (255,)


def dither_gradient(a, top, bottom, region=None):
    """Vertical two-colour ordered-dither gradient."""
    bayer = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]
    h, w = a.shape[:2]
    x0, y0, x1, y1 = region or (0, 0, w - 1, h - 1)
    span = max(1, y1 - y0)
    for y in range(y0, y1 + 1):
        t = (y - y0) / span
        for x in range(x0, x1 + 1):
            th = (bayer[y % 4][x % 4] + 0.5) / 16
            put(a, x, y, bottom if t > th else top)


def value_noise(w, h, scale, seed):
    """Smooth 0..1 value noise, tileable at the canvas size."""
    r = rng(seed)
    gw, gh = max(1, int(math.ceil(w / scale))), max(1, int(math.ceil(h / scale)))
    grid = [[r.random() for _ in range(gw)] for _ in range(gh)]
    out = np.zeros((h, w))
    for y in range(h):
        for x in range(w):
            fx, fy = x / scale, y / scale
            x0, y0 = int(fx) % gw, int(fy) % gh
            x1, y1 = (x0 + 1) % gw, (y0 + 1) % gh
            tx, ty = fx - int(fx), fy - int(fy)
            tx, ty = tx * tx * (3 - 2 * tx), ty * ty * (3 - 2 * ty)
            a = grid[y0][x0] * (1 - tx) + grid[y0][x1] * tx
            b = grid[y1][x0] * (1 - tx) + grid[y1][x1] * tx
            out[y, x] = a * (1 - ty) + b * ty
    return out


def quantize_to(img: Image.Image, palette_colors, transparent_below=128) -> Image.Image:
    """Maps every opaque pixel to the nearest palette colour (for downscaled art)."""
    a = from_image(img)
    pal = np.array([c[:3] for c in palette_colors], dtype=np.int32)
    h, w = a.shape[:2]
    for y in range(h):
        for x in range(w):
            if a[y, x, 3] < transparent_below:
                a[y, x] = (0, 0, 0, 0)
                continue
            d = ((pal - a[y, x, :3].astype(np.int32)) ** 2).sum(axis=1)
            a[y, x, :3] = pal[int(d.argmin())]
            a[y, x, 3] = 255
    return to_image(a)
