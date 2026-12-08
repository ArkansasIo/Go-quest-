import contextlib
from collections import deque
import hashlib
import importlib.util
import io
import json
import os
import tempfile
import unittest
from pathlib import Path

from PIL import Image


ROOT = Path(__file__).resolve().parents[2]
SPEC = importlib.util.spec_from_file_location('gen_world', ROOT / 'tools/world/gen_world.py')
generator = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(generator)


class WorldGenerationTest(unittest.TestCase):
    def test_regeneration_preserves_existing_world_and_adds_reachable_frontiers(self):
        with tempfile.TemporaryDirectory() as temp:
            res = Path(temp) / 'public/res'
            maps = res / 'maps'
            maps.mkdir(parents=True)
            original_root, original_maps = generator.ROOT, generator.MAPS
            try:
                generator.ROOT = temp
                generator.MAPS = os.fspath(maps)
                with contextlib.redirect_stdout(io.StringIO()):
                    generator.main()
            finally:
                generator.ROOT, generator.MAPS = original_root, original_maps

            for path in ('world.json', 'maps/overworld.json', 'maps/area_tiles.json'):
                with self.subTest(path=path):
                    with (res / path).open() as generated, (ROOT / 'public/res' / path).open() as checked_in:
                        self.assertEqual(json.load(generated), json.load(checked_in))

            world = json.loads((res / 'world.json').read_text())
            overworld = json.loads((res / 'maps/overworld.json').read_text())
            layers = {layer['name']: layer for layer in overworld['layers']}
            with Image.open(res / 'area_colors.png') as generated, Image.open(ROOT / 'public/res/area_colors.png') as checked_in:
                self.assertEqual(generated.size, (305, 288))
                self.assertEqual(generated.tobytes(), checked_in.tobytes())

            def digest(value):
                return hashlib.sha256(json.dumps(value, sort_keys=True, separators=(',', ':')).encode()).hexdigest()

            # Snapshots from the original world: legacy IDs, anchors, sites, and all warps.
            legacy_zones = [{k: v for k, v in zone.items() if k != 'tiles'} for zone in world['zones'][:90]]
            self.assertEqual(digest(legacy_zones), '2ecdf7fae422163c8de1a58c951840791d6e2534e1b8ff8481d164af0f0ce26f')
            self.assertEqual(digest(world['sites'][:178]), 'dff419fbf4f4d2c59b22f8a2653ed60f11a151722d0cf5e74413bfd78fa7e9f9')
            self.assertEqual(digest(world['landmarks']), 'a6d9323b1ebb122e71f8a2d3b5e649128bf93baab8c2ba2daf80a182177b712d')
            warps = layers['warpLayer']['objects']
            self.assertEqual(digest(warps[:241]), '71f70da529476102e9f54981cca7f616131255518afacfa4e752ce239ef58117')
            self.assertEqual(len(world['zones']), 102)
            self.assertEqual(len(world['sites']), 190)
            self.assertEqual(len({warp['id'] for warp in warps}), len(warps))

            width, height = world['width'], world['height']
            collision = layers['collisionLayer']['data']
            area = layers['areaLayer']['data']
            for zone, site, region in zip(world['zones'][90:], world['sites'][178:], world['regions']):
                with self.subTest(region=region['id']):
                    self.assertEqual(zone['region'], region['id'])
                    self.assertEqual(site['zone'], zone['index'])
                    self.assertEqual(site['map'], f"site{site['id']}")
                    self.assertTrue(site['lore'])
                    self.assertEqual([sub['index'] for sub in zone['subZones']],
                                     list(range(zone['index'] * 3, zone['index'] * 3 + 3)))
                    home = next(lm for lm in world['landmarks'] if lm['region'] == region['id'] and lm['kind'] in ('town', 'keep'))
                    start = (home['row'], home['col'])
                    queue = deque([start])
                    reachable = {start}
                    while queue:
                        row, col = queue.popleft()
                        for dr, dc in ((-1, 0), (0, 1), (1, 0), (0, -1)):
                            point = (row + dr, col + dc)
                            if (0 <= point[0] < height and 0 <= point[1] < width and point not in reachable
                                    and collision[point[0] * width + point[1]] == 0):
                                reachable.add(point)
                                queue.append(point)
                    for point in [(site['row'], site['col'])] + [(s['row'], s['col']) for s in zone['subZones']]:
                        self.assertIn(point, reachable)
                    for sub in zone['subZones']:
                        self.assertEqual(area[sub['row'] * width + sub['col']], 446 + sub['index'])
                    self.assertTrue(any(w['x'] == site['col'] * 16 and w['y'] == site['row'] * 16
                                        and any(p['name'] == 'map' and p['value'] == site['map'] for p in w['properties'])
                                        for w in warps))


if __name__ == '__main__':
    unittest.main()
