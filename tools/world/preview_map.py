"""Renders a Tiled map JSON to a PNG with the game's tileset (debug helper).

python3 tools/world/preview_map.py public/res/maps/overworld.json out.png [scale]
"""
import json
import os
import sys

from PIL import Image, ImageDraw

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))


def render(path, out, scale=0.5, labels=True):
    m = json.load(open(path))
    ts = Image.open(os.path.join(ROOT, 'public', 'res', 'tiles.png')).convert('RGB')
    w, h = m['width'], m['height']
    img = Image.new('RGB', (w * 16, h * 16))
    layer = next(l for l in m['layers'] if l['name'] == 'tileLayer')
    cache = {}
    for i, g in enumerate(layer['data']):
        if not g or g > 360:
            continue
        t = g - 1
        if t not in cache:
            cache[t] = ts.crop(((t % 24) * 17, (t // 24) * 17, (t % 24) * 17 + 16, (t // 24) * 17 + 16))
        img.paste(cache[t], ((i % w) * 16, (i // w) * 16))
    img = img.resize((int(w * 16 * scale), int(h * 16 * scale)), Image.NEAREST)
    if labels:
        d = ImageDraw.Draw(img)
        for l in m['layers']:
            if l['type'] == 'objectgroup':
                for o in l['objects']:
                    x, y = o['x'] * scale, o['y'] * scale
                    d.rectangle([x, y, x + 16 * scale, y + 16 * scale], outline=(255, 0, 255))
                    d.text((x + 10, y - 2), o['name'][:14], fill=(255, 255, 0))
    img.save(out)


if __name__ == '__main__':
    render(sys.argv[1], sys.argv[2], float(sys.argv[3]) if len(sys.argv) > 3 else 0.5)
