"""
Generates the Aelmoor overworld: public/res/maps/overworld.json and public/res/world.json.

The original 124x100 continent is kept tile-for-tile as the heartland (Elderwood, Thornwood,
Greypeak, Sandspire) and eight new regions are grown around it. Every land tile is tagged
with its region (zoneLayer), terrain or frontier areas decide its biome, water gets proper shore
autotiles, and collision/encounter layers are rebuilt from the terrain.

Run:  python3 tools/world/gen_world.py
The output is plain Tiled JSON, so it can still be opened and hand-edited in Tiled.
"""
import json
import math
import os
import random
from collections import deque

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
MAPS = os.path.join(ROOT, 'public', 'res', 'maps')
SRC_MAP = os.path.join(os.path.dirname(__file__), 'heartland_source.json')

W, H = 200, 160

# ---------------------------------------------------------------- tile ids (0-based)
T = dict(
    stone=0, wall=1, keep=24, town=25, grass=26, forest=27, hills=28, mountain=29, cave=30, stairs=31,
    desert=32, swamp=33, bridge=34, dark_keep=35, hills_alt=40,
    water=48, deep=68, reef=69,
    snow=72, snow_forest=73, snow_hills=74, ice=75, snow_mountain=76, jungle=77, jungle_floor=78,
    ash=79, lava=80, volcanic_mountain=81, obsidian_hills=82, dead_forest=83, blight=84, graves=85,
    crystals=86, beach=87, reef_rocks=88, briar=89, badlands=90, dunes=91, dusk_ground=92, dusk_forest=93,
    dusk_barrier=94, lantern_shrine=95, ruined_tower=96, sand_spire=97, village=98, port_town=99,
    ice_palace=100, forge=101, temple=102, barrow=103, crystal_city=104, dusk_citadel=105, frozen_lake=106,
    meadow=107, snow_town=108, marsh_reeds=109, mangrove=110, swamp_town=111,
)
WATER_TILES = {T['water'], T['deep'], T['reef']} | set(range(48, 72))
SOLID_TERRAIN = {T['mountain'], T['snow_mountain'], T['volcanic_mountain'], T['crystals'], T['dusk_barrier'],
                 T['reef_rocks'], 41} | WATER_TILES
# Terrain -> biome id (the TS game uses the same mapping, see world.ts BIOME_BY_TILE)
BIOME_BY_TILE = {
    T['grass']: 'grassland', 38: 'grassland', T['meadow']: 'grassland',
    T['forest']: 'forest', 39: 'forest', T['briar']: 'forest',
    T['hills']: 'hills', T['hills_alt']: 'hills', T['obsidian_hills']: 'volcanic',
    T['mountain']: 'mountain', 41: 'mountain',
    T['desert']: 'desert', 44: 'desert', T['dunes']: 'desert', T['badlands']: 'badlands',
    T['swamp']: 'swamp', T['marsh_reeds']: 'swamp', T['mangrove']: 'swamp',
    T['snow']: 'tundra', T['snow_forest']: 'tundra', T['snow_hills']: 'tundra', T['ice']: 'tundra',
    T['snow_mountain']: 'tundra', T['frozen_lake']: 'tundra',
    T['jungle']: 'jungle', T['jungle_floor']: 'jungle',
    T['ash']: 'volcanic', T['lava']: 'volcanic', T['volcanic_mountain']: 'volcanic',
    T['dead_forest']: 'blight', T['blight']: 'blight', T['graves']: 'blight', T['crystals']: 'crystal',
    T['beach']: 'coast', T['dusk_ground']: 'dusk', T['dusk_forest']: 'dusk',
}

# ---------------------------------------------------------------- regions (order is the zone index)
REGIONS = [
    dict(id='elderwood', name='ELDERWOOD', biome='forest', levels=[1, 5], act=1),
    dict(id='hollowmere', name='HOLLOWMERE', biome='swamp', levels=[3, 8], act=2),
    dict(id='thornwood', name='THORNWOOD', biome='forest', levels=[6, 10], act=3),
    dict(id='greypeak', name='GREYPEAK PASS', biome='mountain', levels=[8, 12], act=4),
    dict(id='sandspire', name='SANDSPIRE', biome='desert', levels=[10, 14], act=5),
    dict(id='saltreach', name='SALTREACH COAST', biome='coast', levels=[12, 16], act=6),
    dict(id='emberwaste', name='EMBERWASTE', biome='volcanic', levels=[14, 18], act=7),
    dict(id='frostmarch', name='FROSTMARCH', biome='tundra', levels=[16, 20], act=8),
    dict(id='verdantdeep', name='VERDANT DEEP', biome='jungle', levels=[18, 22], act=9),
    dict(id='ashenbarrows', name='ASHEN BARROWS', biome='blight', levels=[20, 24], act=10),
    dict(id='silverhaven', name='SILVERHAVEN', biome='crystal', levels=[22, 26], act=11),
    dict(id='duskmoor', name='DUSKMOOR', biome='dusk', levels=[25, 30], act=12),
]
RIDX = {r['id']: i for i, r in enumerate(REGIONS)}

# Existing activity entrances are fixed so regenerating the overworld preserves saved locations.
ACTIVITY_ENTRANCES = [
    ('elderwood', 21, 30, 'GOBLIN WARREN INSTANCE', 22, 29, 'THE GOBLIN WARCAMP'),
    ('hollowmere', 103, 50, 'DROWNED SHRINE INSTANCE', 104, 49, 'THE DROWNED CATHEDRAL'),
    ('thornwood', 19, 18, 'BRIAR HOLLOW INSTANCE', 20, 17, 'THE THORN COURT'),
    ('greypeak', 19, 80, 'STONEKIN DEEP INSTANCE', 20, 79, "THE STORM GIANT'S HALL"),
    ('sandspire', 43, 112, 'BONE CRYPT INSTANCE', 44, 111, 'THE SAND KINGDOM'),
    ('saltreach', 89, 137, "WRECKERS' COVE INSTANCE", 90, 136, "THE KRAKEN'S MAW"),
    ('emberwaste', 77, 186, 'MOLTEN FORGE INSTANCE', 78, 185, 'THE CINDERHEART CALDERA'),
    ('frostmarch', 13, 176, 'RIME PALACE INSTANCE', 14, 175, 'THE RIME DYNASTY'),
    ('verdantdeep', 145, 100, 'IDOL TEMPLE INSTANCE', 146, 99, 'THE WORLD ROOT'),
    ('ashenbarrows', 147, 40, "KINGS' BARROW INSTANCE", 148, 39, 'THE BARROW KINGS'),
    ('silverhaven', 148, 155, 'CRYSTAL VAULT INSTANCE', 149, 154, 'THE SILVER CITADEL'),
    ('duskmoor', 137, 194, 'DUSK CITADEL INSTANCE', 138, 195, 'THE ETERNAL NIGHT'),
]

# Appended in region order so existing zone and site identifiers remain stable.
STORY_FRONTIERS = [
    ('elderwood', 'LANTERNROOT GLADE', ('OATH TREE', 'FIREFLY CLEARING', 'OLD PACT PATH'),
     'The first lantern keepers met beneath the oath tree. Gruk sends scouts to steal their old lamps.'),
    ('hollowmere', 'SILTSONG FEN', ('REED CHOIR', 'SUNKEN BOARDWALK', 'STILLWATER POOL'),
     'Silt sings beneath the flooded shrine. We mark the safe boards for families seeking their missing children.'),
    ('thornwood', 'THORNBOUND GARDENS', ('BRIAR GATE', 'WILD ROSE WALK', 'CROWNED COPSE'),
     'The Briarqueen claims every rose as her subject. Her thorns have swallowed the old road.'),
    ('greypeak', 'OATHBREAKER HEIGHTS', ('CAIRN ROAD', 'SPLINTERED RIDGE', 'STONE OATH'),
     'Khalvorn shattered the mountain oath. Our cairns remember the miners who held the pass.'),
    ('sandspire', 'BURIED SUN REACH', ('DRIFTING TOMBS', 'MIRAGE TRACK', 'BONE DUNES'),
     'The crypt trembles at night. The Dune Devourer follows the light buried beneath the sand.'),
    ('saltreach', 'FALSELIGHT SHORE', ('WRECKER WATCH', 'FOAM CUT', 'BROKEN BEACON'),
     'Verra lights false beacons along this coast. We relight the true ones whenever the wreckers leave.'),
    ('emberwaste', 'CINDER OATHFIELDS', ('ASHEN ROAD', 'COOLING VEINS', 'FORGE WATCH'),
     'The Molten Forge once armed the Lantern Pact. Pyrrhax turned its hearth against its makers.'),
    ('frostmarch', 'RIMEBOUND MARCH', ('FROZEN TRACK', 'PALE SHELTER', 'WINTER WATCH'),
     'Isvara sends silent soldiers across the snow. We guide survivors toward Rimehollow.'),
    ('verdantdeep', 'ROOTWHISPER WILDS', ('VINE CROSSING', 'IDOL SHADE', 'CANOPY FALL'),
     'The Old Idol wakes in the temple. The roots carry its whisper far beyond the ruins.'),
    ('ashenbarrows', 'MOURNER OATHLANDS', ('CROW PATH', 'FORGOTTEN CAIRN', 'GREY VIGIL'),
     'Vael Morrow sought a life without end. The barrow dead now walk where their families mourn.'),
    ('silverhaven', 'MIRRORFALL REACH', ('SHARD GARDEN', 'PALE REFLECTION', 'GLASS PATH'),
     'Serrin promises safety in her mirrors. Some reflections show the darkness gathering beyond them.'),
    ('duskmoor', 'LASTLIGHT APPROACH', ('NIGHT ROAD', 'DIM VIGIL', 'CITADEL SHADOW'),
     'Eleven pages brought us this far. Beyond the dark road, the Dusk King holds the final light.'),
]

# These frontiers use area-defined biomes rather than changing legacy terrain tile IDs.
FRONTIER_BIOMES = {
    'elderwood': 'lanternwood',
    'hollowmere': 'siltsong',
    'silverhaven': 'mirrorglass',
}

# New landmasses: centre, radii, noise seed
BLOBS = {
    'hollowmere': [((96, 34), 18, 28), ((104, 52), 10, 14)],
    'saltreach': [((92, 118), 12, 22), ((100, 140), 8, 10), ((86, 98), 6, 7)],
    'emberwaste': [((84, 174), 26, 22)],
    'frostmarch': [((28, 164), 22, 30)],
    'verdantdeep': [((134, 96), 20, 32)],
    'ashenbarrows': [((136, 32), 20, 28)],
    'silverhaven': [((134, 150), 18, 17)],
    'duskmoor': [((138, 186), 20, 12)],
    'tower': [((88, 72), 4, 5)],
}

r0 = random.Random('aelmoor-world')


def noise2(seed):
    rr = random.Random(seed)
    grid = [[rr.random() for _ in range(W // 6 + 3)] for _ in range(H // 6 + 3)]

    def f(y, x):
        fy, fx = y / 6, x / 6
        y0, x0 = int(fy), int(fx)
        ty, tx = fy - y0, fx - x0
        ty, tx = ty * ty * (3 - 2 * ty), tx * tx * (3 - 2 * tx)
        a = grid[y0][x0] * (1 - tx) + grid[y0][x0 + 1] * tx
        b = grid[y0 + 1][x0] * (1 - tx) + grid[y0 + 1][x0 + 1] * tx
        return a * (1 - ty) + b * ty
    return f


N1, N2, N3 = noise2('n1'), noise2('n2'), noise2('n3')


def load_heartland():
    with open(SRC_MAP) as f:
        m = json.load(f)
    layers = {l['name']: l for l in m['layers']}
    return m, layers


def main():
    from PIL import Image, ImageDraw

    src, L = load_heartland()
    sw, sh = src['width'], src['height']
    terrain = [[T['water']] * W for _ in range(H)]
    region = [[-1] * W for _ in range(H)]

    # ---- heartland copy
    for y in range(sh):
        for x in range(sw):
            g = L['tileLayer']['data'][y * sw + x] - 1
            if g in range(48, 72):
                g = T['water']
            terrain[y][x] = g
            if g not in WATER_TILES:
                if x >= 92:
                    region[y][x] = RIDX['sandspire']
                elif x >= 58:
                    region[y][x] = RIDX['greypeak']
                elif x < 27 and y < 27:
                    region[y][x] = RIDX['thornwood']
                else:
                    region[y][x] = RIDX['elderwood']

    # ---- heartland flavour by region
    for y in range(sh):
        for x in range(sw):
            g, rg = terrain[y][x], region[y][x]
            n = N1(y, x)
            if rg == RIDX['thornwood'] and g == T['forest'] and n > 0.45:
                terrain[y][x] = T['briar']
            elif rg == RIDX['elderwood'] and g == T['grass'] and n > 0.72:
                terrain[y][x] = T['meadow']
            elif rg == RIDX['greypeak'] and g in (T['hills'], T['hills_alt']) and n > 0.55:
                terrain[y][x] = T['snow_hills']
            elif rg == RIDX['greypeak'] and g == T['mountain'] and n > 0.6:
                terrain[y][x] = T['snow_mountain']
            elif rg == RIDX['sandspire'] and g == T['desert']:
                terrain[y][x] = T['dunes'] if n > 0.55 else T['desert']
            elif rg == RIDX['sandspire'] and g == T['grass'] and n > 0.62:
                terrain[y][x] = T['badlands']

    # ---- grow new lands
    def blob_mask(cy, cx, ry, rx, seed):
        nz = noise2(seed)
        cells = []
        for y in range(max(1, cy - ry - 6), min(H - 1, cy + ry + 6)):
            for x in range(max(1, cx - rx - 6), min(W - 1, cx + rx + 6)):
                d = ((y - cy) / ry) ** 2 + ((x - cx) / rx) ** 2
                if d < 0.55 + 0.6 * nz(y, x):
                    cells.append((y, x))
        return cells

    for rid, blobs in BLOBS.items():
        for i, ((cy, cx), ry, rx) in enumerate(blobs):
            for (y, x) in blob_mask(cy, cx, ry, rx, rid + str(i)):
                if region[y][x] == -1 and terrain[y][x] in WATER_TILES:
                    terrain[y][x] = T['grass']
                    region[y][x] = RIDX.get(rid, RIDX['saltreach'] if rid == 'tower' else 0)
                    if rid == 'tower':
                        region[y][x] = RIDX['saltreach']

    # ---- paint biomes on new lands
    def paint(rid, fn):
        idx = RIDX[rid]
        for y in range(H):
            for x in range(sw if False else 0, W):
                if region[y][x] == idx and (y >= sh or x >= sw or (y, x) in NEW):
                    terrain[y][x] = fn(y, x, N1(y, x), N2(y, x), N3(y, x))

    global NEW
    NEW = set()
    for y in range(H):
        for x in range(W):
            if region[y][x] >= 0 and (y >= sh or x >= sw):
                NEW.add((y, x))

    def elev(y, x, n1, n2):
        return n1 * 0.7 + n2 * 0.3

    paint('hollowmere', lambda y, x, a, b, c: T['marsh_reeds'] if a > 0.62 else T['mangrove'] if b > 0.62 else
          T['swamp'] if (a + c) / 2 > 0.36 else T['forest'] if c > 0.6 else T['grass'])
    paint('saltreach', lambda y, x, a, b, c: T['hills'] if a > 0.68 else T['forest'] if b > 0.55 else
          T['meadow'] if c > 0.75 else T['grass'])
    paint('emberwaste', lambda y, x, a, b, c: T['volcanic_mountain'] if a > 0.74 else T['lava'] if b > 0.74 else
          T['obsidian_hills'] if a > 0.6 else T['ash'])
    paint('frostmarch', lambda y, x, a, b, c: T['snow_mountain'] if a > 0.75 else T['snow_forest'] if b > 0.6 else
          T['ice'] if c > 0.72 else T['snow_hills'] if a > 0.6 else T['snow'])
    paint('verdantdeep', lambda y, x, a, b, c: T['jungle'] if a > 0.42 else T['swamp'] if b > 0.75 else
          T['hills'] if c > 0.78 else T['jungle_floor'])
    paint('ashenbarrows', lambda y, x, a, b, c: T['graves'] if b > 0.7 else T['dead_forest'] if a > 0.55 else
          T['obsidian_hills'] if c > 0.75 else T['blight'])
    paint('silverhaven', lambda y, x, a, b, c: T['crystals'] if a > 0.78 else T['forest'] if b > 0.64 else
          T['meadow'] if c > 0.55 else T['grass'])
    paint('duskmoor', lambda y, x, a, b, c: T['dusk_forest'] if a > 0.52 else T['crystals'] if b > 0.8 else
          T['dusk_ground'])

    # beaches on coastal tiles of new grass/meadow land (Saltreach and Silverhaven especially)
    def is_water(y, x):
        return not (0 <= y < H and 0 <= x < W) or terrain[y][x] in WATER_TILES

    for (y, x) in list(NEW):
        rg = region[y][x]
        if rg in (RIDX['saltreach'], RIDX['silverhaven'], RIDX['verdantdeep']) and terrain[y][x] not in SOLID_TERRAIN:
            if any(is_water(y + dy, x + dx) for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                terrain[y][x] = T['beach']

    # ---- connectors: land bridges (walkable bridge tiles over water)
    def bridge_line(y0, x0, y1, x1):
        """Straight-ish L path of bridge tiles over water between two points; land stays land."""
        path = []
        y, x = y0, x0
        while x != x1:
            path.append((y, x))
            x += 1 if x1 > x else -1
        while y != y1:
            path.append((y, x))
            y += 1 if y1 > y else -1
        path.append((y1, x1))
        for (py, px) in path:
            if terrain[py][px] in WATER_TILES:
                terrain[py][px] = T['bridge']
                if region[py][px] == -1:
                    region[py][px] = -2  # bridge: inherits nearest region below
            elif terrain[py][px] in SOLID_TERRAIN:
                terrain[py][px] = T['grass'] if region[py][px] != RIDX['emberwaste'] else T['ash']

    def nearest_land(y, x, rid):
        best = None
        idx = RIDX[rid]
        for yy in range(H):
            for xx in range(W):
                if region[yy][xx] == idx and terrain[yy][xx] not in SOLID_TERRAIN:
                    d = (yy - y) ** 2 + (xx - x) ** 2
                    if best is None or d < best[0]:
                        best = (d, yy, xx)
        return best[1], best[2]

    def connect(a, b, via=None):
        """Bridge between the closest walkable tiles of two regions (optionally near a hint)."""
        hy, hx = via
        ay, ax = nearest_land(hy, hx, a)
        by, bx = nearest_land(hy, hx, b)
        bridge_line(ay, ax, by, bx)
        return (ay, ax, by, bx)

    connect('elderwood', 'hollowmere', (77, 34))
    connect('sandspire', 'saltreach', (78, 108))
    connect('hollowmere', 'saltreach', (90, 66))
    connect('saltreach', 'emberwaste', (86, 146))
    connect('emberwaste', 'frostmarch', (56, 170))
    connect('saltreach', 'verdantdeep', (110, 116))
    connect('verdantdeep', 'ashenbarrows', (128, 60))
    connect('verdantdeep', 'silverhaven', (134, 126))
    connect('hollowmere', 'ashenbarrows', (112, 34))
    tower_link = connect('hollowmere', 'saltreach', (72, 88))  # passes the tower isle
    # Duskmoor: the Dusk Bridge, sealed by a barrier until the eleven pages are found
    dy0, dx0, dy1, dx1 = connect('silverhaven', 'duskmoor', (140, 168))
    barrier = None
    path_tiles = [(y, x) for y in range(H) for x in range(W) if terrain[y][x] == T['bridge'] and 150 <= x <= 178 and 125 <= y <= 155]
    if path_tiles:
        path_tiles.sort(key=lambda p: p[1])
        barrier = path_tiles[len(path_tiles) // 2]
        terrain[barrier[0]][barrier[1]] = T['dusk_barrier']

    # bridges inherit region of the nearest land
    for y in range(H):
        for x in range(W):
            if region[y][x] == -2:
                best = None
                for r in range(1, 12):
                    for yy in range(y - r, y + r + 1):
                        for xx in range(x - r, x + r + 1):
                            if 0 <= yy < H and 0 <= xx < W and region[yy][xx] >= 0:
                                best = region[yy][xx]
                                break
                        if best is not None:
                            break
                    if best is not None:
                        break
                region[y][x] = best if best is not None else 0

    # ---- landmarks
    landmarks = []
    warps = []

    def walkable(y, x):
        return 0 <= y < H and 0 <= x < W and terrain[y][x] not in SOLID_TERRAIN and terrain[y][x] != T['bridge']

    def find_spot(rid, near, avoid=()):
        """Walkable tile of the region nearest to a hint, away from other landmarks."""
        idx = RIDX[rid]
        best = None
        for y in range(2, H - 2):
            for x in range(2, W - 2):
                if region[y][x] != idx or not walkable(y, x):
                    continue
                if any(abs(y - ly) + abs(x - lx) < 10 for (ly, lx) in avoid):
                    continue
                # need at least 3 walkable neighbours so the hero can step off
                if sum(walkable(y + dy, x + dx) for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1))) < 3:
                    continue
                d = (y - near[0]) ** 2 + (x - near[1]) ** 2
                if best is None or d < best[0]:
                    best = (d, y, x)
        return best[1], best[2]

    placed = []

    def landmark(name, kind, rid, tile, near=None, at=None, warp_map=None, warp_row=1, warp_col=1, warp_dir=None):
        y, x = at if at else find_spot(rid, near, placed)
        terrain[y][x] = tile
        placed.append((y, x))
        lm = dict(name=name, kind=kind, region=rid, row=y, col=x)
        if warp_map:
            lm['map'] = warp_map
            props = [dict(name='map', type='string', value=warp_map), dict(name='row', type='string', value=str(warp_row)),
                     dict(name='col', type='string', value=str(warp_col))]
            if warp_dir:
                props.append(dict(name='dir', type='string', value=warp_dir))
            warps.append(dict(name=name, type='warp', x=x * 16, y=y * 16, width=16, height=16, properties=props))
        elif kind == 'shrine':
            warps.append(dict(name=name, type='shrine', x=x * 16, y=y * 16, width=16, height=16,
                              properties=[dict(name='region', type='string', value=rid)]))
        landmarks.append(lm)
        return y, x

    # existing heartland warps, kept exactly
    for o in L['warpLayer']['objects']:
        props = {p['name']: p['value'] for p in o.get('properties', [])}
        y, x = o['y'] // 16, o['x'] // 16
        names = {'garinham': ('BRIARWICK', 'town', 'thornwood'), 'erdricksCave1': ('GOBLIN WARREN', 'dungeon', 'elderwood'),
                 'brecconary': ('ELDERWOOD VILLAGE', 'town', 'elderwood'), 'tantegelCastle': ('LANTERNHOLD KEEP', 'keep', 'elderwood'),
                 'kol': ('KOLVANE OASIS', 'town', 'sandspire')}
        nm, kind, rid = names[props['map']]
        placed.append((y, x))
        landmarks.append(dict(name=nm, kind=kind, region=rid, row=y, col=x, map=props['map']))
        o2 = dict(o)
        o2['name'] = nm
        warps.append(o2)

    # entrances for the generated towns / dungeons (row/col inside those maps are filled by the game)
    TOWN_TILE = dict(hollowmere=T['swamp_town'], greypeak=T['village'], saltreach=T['port_town'], emberwaste=T['village'],
                     frostmarch=T['snow_town'], verdantdeep=T['village'], ashenbarrows=T['village'],
                     silverhaven=T['crystal_city'], duskmoor=T['village'])
    TOWN_NAME = dict(hollowmere='FENWICK', greypeak='STONEKIN HOLD', saltreach='SALTREACH PORT', emberwaste='CINDERHOLD',
                     frostmarch='RIMEHOLLOW', verdantdeep='TANGLEROOT', ashenbarrows='BARROWGATE',
                     silverhaven='SILVERHAVEN CITY', duskmoor='LAST LIGHT CAMP')
    DUNGEON = dict(elderwood=None,
                   hollowmere=('DROWNED SHRINE', T['ruined_tower']), thornwood=('BRIAR HOLLOW', T['cave']),
                   greypeak=('STONEKIN DEEP', T['cave']), sandspire=('BONE CRYPT', T['sand_spire']),
                   saltreach=("WRECKERS' COVE", T['cave']), emberwaste=('MOLTEN FORGE', T['forge']),
                   frostmarch=('RIME PALACE', T['ice_palace']), verdantdeep=('IDOL TEMPLE', T['temple']),
                   ashenbarrows=("KINGS' BARROW", T['barrow']), silverhaven=('CRYSTAL VAULT', T['crystal_city']),
                   duskmoor=('DUSK CITADEL', T['dusk_citadel']))
    HINTS = dict(hollowmere=((92, 30), (104, 50)), greypeak=((40, 72), (20, 80)), saltreach=((96, 104), (90, 138)),
                 emberwaste=((80, 160), (78, 186)), frostmarch=((40, 150), (14, 176)), verdantdeep=((122, 124), (146, 100)),
                 ashenbarrows=((120, 22), (148, 40)), silverhaven=((132, 146), (150, 156)), duskmoor=((144, 180), (138, 194)),
                 thornwood=(None, (20, 18)), sandspire=(None, (44, 112)))
    for rid in [r['id'] for r in REGIONS]:
        h = HINTS.get(rid)
        if rid in TOWN_NAME:
            landmark(TOWN_NAME[rid], 'town', rid, TOWN_TILE[rid], near=h[0], warp_map=rid + 'Town')
        if DUNGEON.get(rid):
            nm, tile = DUNGEON[rid]
            landmark(nm, 'dungeon', rid, tile, near=h[1], warp_map=rid + 'Dungeon1')

    # lantern shrines: one per region (heal, record, homeward point)
    SHRINE_HINT = dict(elderwood=(58, 40), hollowmere=(98, 40), thornwood=(10, 24), greypeak=(30, 64),
                       sandspire=(30, 100), saltreach=(124, 84), emberwaste=(96, 176), frostmarch=(30, 166),
                       verdantdeep=(132, 106), ashenbarrows=(130, 34), silverhaven=(148, 136), duskmoor=(140, 178))
    for rid, hint in SHRINE_HINT.items():
        landmark('LANTERN SHRINE OF ' + REGIONS[RIDX[rid]]['name'], 'shrine', rid, T['lantern_shrine'], near=hint)

    # the Tower of Trials (100 floors) and the Gatehall (90 instances)
    landmark('TOWER OF TRIALS', 'tower', 'saltreach', T['ruined_tower'], near=(88, 72), warp_map='tower1')
    landmark('THE GATEHALL', 'gatehall', 'elderwood', T['dark_keep'], near=(66, 44), warp_map='gatehall')


    # ---- kingdoms, 90 zones and 270 sub-zones
    KINGDOMS = [
        dict(id='lanternhold', name='KINGDOM OF LANTERNHOLD', regions=['elderwood', 'thornwood'], capital='LANTERNHOLD KEEP'),
        dict(id='stonekin', name='STONEKIN DOMINION', regions=['greypeak', 'sandspire'], capital='STONEKIN HOLD'),
        dict(id='fenmarch', name='PRINCIPALITY OF FENMARCH', regions=['hollowmere', 'ashenbarrows'], capital='FENWICK'),
        dict(id='saltreach', name='FREE PORTS OF SALTREACH', regions=['saltreach', 'verdantdeep'], capital='SALTREACH PORT'),
        dict(id='concord', name='EMBER-RIME CONCORD', regions=['emberwaste', 'frostmarch'], capital='CINDERHOLD'),
        dict(id='crystal', name='CRYSTAL THRONE', regions=['silverhaven', 'duskmoor'], capital='SILVERHAVEN CITY'),
    ]
    ZONE_TOTAL = 90
    PREFIX = dict(
        elderwood=['Mist', 'Fern', 'Oak', 'Willow', 'Amber', 'Hollow', 'Lantern', 'Dew', 'Moss', 'Hearth', 'Bell', 'Hart'],
        hollowmere=['Reed', 'Murk', 'Heron', 'Silt', 'Toad', 'Lily', 'Drown', 'Peat', 'Eel', 'Gloam'],
        thornwood=['Thorn', 'Briar', 'Rose', 'Bramble', 'Fey', 'Sloe', 'Hawthorn', 'Nettle'],
        greypeak=['Grey', 'Crag', 'Iron', 'Eagle', 'Oath', 'Flint', 'Storm', 'Anvil', 'Cairn', 'High'],
        sandspire=['Sun', 'Dune', 'Spire', 'Mirage', 'Scorch', 'Jackal', 'Nomad', 'Ochre', 'Oasis', 'Bone'],
        saltreach=['Salt', 'Gull', 'Tide', 'Wreck', 'Kelp', 'Pearl', 'Driftwood', 'Anchor', 'Brine'],
        emberwaste=['Ember', 'Cinder', 'Ash', 'Slag', 'Magma', 'Soot', 'Pyre', 'Brand', 'Furnace'],
        frostmarch=['Frost', 'Rime', 'Winter', 'Hoar', 'Glacier', 'Snow', 'Ice', 'Wolf', 'Pale'],
        verdantdeep=['Vine', 'Idol', 'Canopy', 'Jade', 'Orchid', 'Root', 'Serpent', 'Monkey', 'Emerald'],
        ashenbarrows=['Barrow', 'Grave', 'Mourn', 'Crow', 'Bone', 'Wight', 'Hollow', 'Lich', 'Pall'],
        silverhaven=['Silver', 'Glass', 'Prism', 'Mirror', 'Star', 'Opal', 'Glimmer', 'Crystal'],
        duskmoor=['Dusk', 'Night', 'Shadow', 'Starless', 'Eclipse', 'Umbral', 'Gloam'],
    )
    SUFFIX = dict(
        forest=['wood', 'weald', 'grove', 'thicket', 'holt'], grassland=['fields', 'meadow', 'downs', 'leas', 'vale'],
        hills=['hills', 'knolls', 'rise', 'tor'], mountain=['crags', 'peaks', 'spine', 'heights'],
        desert=['sands', 'dunes', 'waste', 'flats'], badlands=['mesa', 'canyons', 'badlands'],
        swamp=['fen', 'mire', 'bog', 'marsh'], coast=['strand', 'shore', 'cove', 'reach'],
        volcanic=['cinders', 'scorch', 'caldera', 'barrens'], tundra=['frostfield', 'snows', 'expanse', 'taiga'],
        jungle=['tangle', 'canopy', 'deep', 'wilds'], blight=['barrows', 'gloom', 'wastes', 'graves'],
        crystal=['glimmer', 'shards', 'prism fields'], dusk=['moor', 'shade', 'reach'],
    )
    zone_of = [[-1] * W for _ in range(H)]
    sub_of = [[-1] * W for _ in range(H)]
    region_tiles = {}
    for y in range(H):
        for x in range(W):
            if region[y][x] >= 0 and terrain[y][x] not in WATER_TILES and terrain[y][x] != T['bridge']:
                region_tiles.setdefault(region[y][x], []).append((y, x))
    total = sum(len(v) for v in region_tiles.values())
    alloc = {r: max(4, round(ZONE_TOTAL * len(t) / total)) for r, t in region_tiles.items()}
    while sum(alloc.values()) > ZONE_TOTAL:
        r = max(alloc, key=lambda k: alloc[k] / len(region_tiles[k]))
        alloc[r] -= 1
    while sum(alloc.values()) < ZONE_TOTAL:
        r = min(alloc, key=lambda k: alloc[k] / len(region_tiles[k]))
        alloc[r] += 1

    def kmeans(points, k, seed):
        rr = random.Random(seed)
        cents = [rr.choice(points)]
        while len(cents) < k:  # farthest-point init
            far = max(points, key=lambda p: min((p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2 for c in cents))
            cents.append(far)
        cents = [list(c) for c in cents]
        assign = [0] * len(points)
        for _ in range(8):
            for i, p in enumerate(points):
                assign[i] = min(range(k), key=lambda j: (p[0] - cents[j][0]) ** 2 + (p[1] - cents[j][1]) ** 2)
            for j in range(k):
                mem = [points[i] for i in range(len(points)) if assign[i] == j]
                if mem:
                    cents[j] = [sum(m[0] for m in mem) / len(mem), sum(m[1] for m in mem) / len(mem)]
        return assign, cents

    zones = []
    used_names = set()
    town_by_region = {}
    for lm in landmarks:
        if lm['kind'] in ('town', 'keep'):
            town_by_region.setdefault(lm['region'], (lm['row'], lm['col']))
    for ridx in sorted(region_tiles):
        rid = REGIONS[ridx]['id']
        pts = region_tiles[ridx]
        k = alloc[ridx]
        assign, cents = kmeans(pts, k, 'zones:' + rid)
        lo, hi = REGIONS[ridx]['levels']
        home = town_by_region.get(rid, (cents[0][0], cents[0][1]))
        maxd = max(math.hypot(c[0] - home[0], c[1] - home[1]) for c in cents) or 1
        order = sorted(range(k), key=lambda j: math.hypot(cents[j][0] - home[0], cents[j][1] - home[1]))
        rnd = random.Random('names:' + rid)
        for rank, j in enumerate(order):
            mem = [pts[i] for i in range(len(pts)) if assign[i] == j]
            if not mem:
                continue
            zid = len(zones)
            counts = {}
            for (y, x) in mem:
                b = BIOME_BY_TILE.get(terrain[y][x])
                if b:
                    counts[b] = counts.get(b, 0) + 1
            biome = max(counts, key=counts.get) if counts else REGIONS[ridx]['biome']
            name = ''
            for _ in range(40):
                name = f"{rnd.choice(PREFIX[rid])}{rnd.choice(SUFFIX.get(biome, ['lands']))}".upper()
                if name not in used_names:
                    break
            used_names.add(name)
            d = math.hypot(cents[j][0] - home[0], cents[j][1] - home[1]) / maxd
            zlo = round(lo + (hi - lo) * d * 0.7)
            zone = dict(id=f'z{zid}', index=zid, name=name, region=rid, biome=biome, levels=[zlo, min(hi + 2, zlo + 3)],
                        row=round(cents[j][0]), col=round(cents[j][1]), tiles=len(mem), subZones=[])
            for (y, x) in mem:
                zone_of[y][x] = zid
            # 3 sub-zones named by compass position
            sub_assign, sub_cents = kmeans(mem, 3 if len(mem) >= 9 else 1, f'sub:{zid}')
            for si, sc in enumerate(sub_cents):
                dy, dx = sc[0] - cents[j][0], sc[1] - cents[j][1]
                if abs(dy) < 2 and abs(dx) < 2:
                    part = 'CENTRAL'
                elif abs(dy) > abs(dx):
                    part = 'NORTHERN' if dy < 0 else 'SOUTHERN'
                else:
                    part = 'WESTERN' if dx < 0 else 'EASTERN'
                sub_idx = zid * 3 + si
                zone['subZones'].append(dict(id=f'z{zid}s{si}', index=sub_idx, name=f'{part} {name}', row=round(sc[0]), col=round(sc[1])))
            for i, (y, x) in enumerate(mem):
                sub_of[y][x] = zid * 3 + sub_assign[i]
            zones.append(zone)
    # bridges and other non-land tiles take the nearest zone of their region
    for y in range(H):
        for x in range(W):
            if region[y][x] >= 0 and zone_of[y][x] < 0:
                best = None
                for r in range(1, 10):
                    for yy in range(max(0, y - r), min(H, y + r + 1)):
                        for xx in range(max(0, x - r), min(W, x + r + 1)):
                            if zone_of[yy][xx] >= 0:
                                best = (yy, xx)
                                break
                        if best:
                            break
                    if best:
                        break
                if best:
                    zone_of[y][x] = zone_of[best[0]][best[1]]
                    sub_of[y][x] = sub_of[best[0]][best[1]]

    # ---- sites: villages, towns, towers, underground areas and buildings in every zone
    SITE_TILE = dict(village=T['village'], town=T['town'], tower=T['ruined_tower'], cave=T['cave'], mine=42, crypt=T['barrow'],
                     catacomb=T['barrow'], fort=36, ruin=47, temple=T['temple'], watchtower=T['ruined_tower'], lighthouse=T['ruined_tower'],
                     farm=37, camp=T['village'])
    BIOME_VILLAGE = dict(tundra=T['snow_town'], swamp=T['swamp_town'], crystal=T['crystal_city'])
    WORDS = dict(
        village=['Hamlet', 'Village', 'Steading', 'Crossing'], town=['Town', 'Market', 'Bridge'],
        tower=['Tower', 'Spire', 'Watch', 'Obelisk'], cave=['Cave', 'Grotto', 'Hollow'], mine=['Mine', 'Delve', 'Pit'],
        crypt=['Crypt', 'Tomb', 'Ossuary'], catacomb=['Catacombs', 'Undercroft', 'Vaults'], fort=['Fort', 'Bastion', 'Garrison'],
        ruin=['Ruins', 'Remnant', 'Shell'], temple=['Temple', 'Sanctum', 'Chapel'], watchtower=['Watchtower', 'Lookout'],
        lighthouse=['Lighthouse', 'Beacon'], farm=['Farm', 'Homestead', 'Orchard'], camp=['Camp', 'Caravan', 'Outpost'],
    )
    sites = []
    taken = set(placed)

    def site_spot(zid, near):
        best = None
        for y in range(max(2, near[0] - 14), min(H - 2, near[0] + 15)):
            for x in range(max(2, near[1] - 14), min(W - 2, near[1] + 15)):
                if zone_of[y][x] != zid or not walkable(y, x):
                    continue
                if any(abs(y - ly) + abs(x - lx) < 6 for (ly, lx) in taken):
                    continue
                if sum(walkable(y + dy, x + dx) for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1))) < 3:
                    continue
                d = (y - near[0]) ** 2 + (x - near[1]) ** 2
                if best is None or d < best[0]:
                    best = (d, y, x)
        return (best[1], best[2]) if best else None

    has_town = set()
    for lm in landmarks:
        if lm['kind'] in ('town', 'keep'):
            z = zone_of[lm['row']][lm['col']]
            has_town.add(z)
            lm['zone'] = z
        elif 0 <= lm['row'] < H:
            lm['zone'] = zone_of[lm['row']][lm['col']]
    rs = random.Random('sites')
    for zone in zones:
        zid = zone['index']
        if zone['region'] == 'duskmoor':
            kinds = ['ruin', 'crypt'] if zid % 2 else ['camp', 'tower']
        else:
            first = 'town' if zid % 7 == 3 else 'village' if zid not in has_town and zid % 2 == 0 else \
                ('lighthouse' if zone['biome'] == 'coast' else rs.choice(['fort', 'ruin', 'temple', 'watchtower', 'farm', 'camp']))
            second = ['cave', 'mine', 'crypt', 'catacomb', 'tower'][zid % 5] if zid % 3 != 1 else rs.choice(['ruin', 'farm', 'temple', 'tower'])
            kinds = [first, second]
        for n, kind in enumerate(kinds):
            off = (-4, -4) if n == 0 else (4, 4)
            spot = site_spot(zid, (zone['row'] + off[0], zone['col'] + off[1])) or site_spot(zid, (zone['row'], zone['col']))
            if not spot:
                continue
            y, x = spot
            sid = len(sites)
            name = f"{zone['name'].split()[0].title()} {rs.choice(WORDS[kind])}".upper()
            floors = 0
            if kind == 'tower':
                floors = 3 + zid % 3
            elif kind in ('cave', 'mine', 'crypt', 'catacomb'):
                floors = 2 + zid % 2
            tile = BIOME_VILLAGE.get(zone['biome'], SITE_TILE[kind]) if kind == 'village' else SITE_TILE[kind]
            terrain[y][x] = tile
            taken.add((y, x))
            mapname = f'site{sid}' + ('_f1' if floors else '')
            site = dict(id=sid, kind=kind, name=name, zone=zid, region=zone['region'], row=y, col=x,
                        level=sum(zone['levels']) // 2, floors=floors, biome=zone['biome'], map=mapname)
            sites.append(site)
            warps.append(dict(name=name, type='warp', x=x * 16, y=y * 16, width=16, height=16,
                              properties=[dict(name='map', type='string', value=mapname), dict(name='row', type='string', value='1'),
                                          dict(name='col', type='string', value='1')]))
    print('zones:', len(zones), 'sub-zones:', sum(len(z['subZones']) for z in zones), 'sites:', len(sites),
          {k: sum(1 for s in sites if s['kind'] == k) for k in WORDS})

    first_activity = len(warps)
    for rid, dungeon_row, dungeon_col, dungeon_name, raid_row, raid_col, raid_name in ACTIVITY_ENTRANCES:
        for kind, row, col, name in (
                ('dungeon', dungeon_row, dungeon_col, dungeon_name),
                ('raid', raid_row, raid_col, raid_name)):
            mapname = f'zoneactivity_{rid}_{kind}'
            if not walkable(row, col) or any(w['x'] == col * 16 and w['y'] == row * 16 for w in warps):
                raise ValueError(f'Activity entrance is blocked or occupied: {mapname} at {row},{col}')
            landmarks.append(dict(name=name, kind=kind, region=rid, row=row, col=col, map=mapname))
            warps.append(dict(name=name, type='warp', x=col * 16, y=row * 16, width=16, height=16,
                              properties=[dict(name='map', type='string', value=mapname), dict(name='row', type='string', value='1'),
                                          dict(name='col', type='string', value='1')]))

    # Add small frontiers after the original world and sites have been assigned their IDs.
    # Keep every existing landmark and zone anchor in its original area.
    protected = {(lm['row'], lm['col']) for lm in landmarks}
    protected.update((site['row'], site['col']) for site in sites)
    for zone in zones:
        protected.add((zone['row'], zone['col']))
        protected.update((sub['row'], sub['col']) for sub in zone['subZones'])
    taken.update((lm['row'], lm['col']) for lm in landmarks)

    for rid, name, sub_names, lore in STORY_FRONTIERS:
        home = town_by_region[rid]
        reachable = {home}
        queue = deque([home])
        while queue:
            y, x = queue.popleft()
            for dy, dx in ((-1, 0), (0, 1), (1, 0), (0, -1)):
                point = (y + dy, x + dx)
                if (0 <= point[0] < H and 0 <= point[1] < W and point not in reachable
                        and terrain[point[0]][point[1]] not in SOLID_TERRAIN):
                    reachable.add(point)
                    queue.append(point)
        candidates = []
        for y, x in region_tiles[RIDX[rid]]:
            if not (2 <= y < H - 2 and 2 <= x < W - 2) or not walkable(y, x) or (y, x) not in reachable:
                continue
            if any(abs(y - py) + abs(x - px) < 3 for py, px in taken):
                continue
            if (y, x) in protected:
                continue
            if sum(walkable(y + dy, x + dx) for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1))) < 3:
                continue
            candidates.append((y, x))
        preferred = REGIONS[RIDX[rid]]['biome']
        candidates.sort(key=lambda p: (
            BIOME_BY_TILE.get(terrain[p[0]][p[1]]) != preferred,
            zones[zone_of[p[0]][p[1]]]['biome'] != preferred,
            p,
        ))
        area = []
        for start in candidates:
            original_zone = zone_of[start[0]][start[1]]
            queue = deque([start])
            seen = {start}
            while queue and len(area) < 48:
                y, x = queue.popleft()
                if (zone_of[y][x] != original_zone or region[y][x] != RIDX[rid] or not walkable(y, x)
                        or (y, x) in protected):
                    continue
                area.append((y, x))
                for dy, dx in ((-1, 0), (0, 1), (1, 0), (0, -1)):
                    neighbour = (y + dy, x + dx)
                    if (0 <= neighbour[0] < H and 0 <= neighbour[1] < W and neighbour not in seen
                            and abs(neighbour[0] - start[0]) + abs(neighbour[1] - start[1]) <= 8):
                        seen.add(neighbour)
                        queue.append(neighbour)
            if len(area) >= 18:
                break
            area = []
        if len(area) < 18:
            raise ValueError(f'No safe frontier site found in {rid}')

        zid = len(zones)
        parent = zones[original_zone]
        assign, centres = kmeans(area, 3, f'frontier:{rid}')
        subs = []
        for i, centre in enumerate(centres):
            members = [point for point, group in zip(area, assign) if group == i and point != start]
            if not members:
                raise ValueError(f'Frontier sub-zone is empty: {rid} {i}')
            row, col = min(members, key=lambda p: (p[0] - centre[0]) ** 2 + (p[1] - centre[1]) ** 2)
            subs.append(dict(id=f'z{zid}s{i}', index=zid * 3 + i, name=sub_names[i], row=row, col=col))
        for (y, x), group in zip(area, assign):
            zone_of[y][x] = zid
            sub_of[y][x] = zid * 3 + group
        parent['tiles'] -= len(area)
        biome = FRONTIER_BIOMES.get(rid, parent['biome'])
        zones.append(dict(id=f'z{zid}', index=zid, name=name, region=rid, biome=biome,
                          levels=parent['levels'][:], row=start[0], col=start[1], tiles=len(area), subZones=subs))

        y, x = start
        sid = len(sites)
        site_name = f'{name} WATCH'
        mapname = f'site{sid}'
        terrain[y][x] = SITE_TILE['watchtower']
        taken.add((y, x))
        sites.append(dict(id=sid, kind='watchtower', name=site_name, zone=zid, region=rid, row=y, col=x,
                          level=sum(parent['levels']) // 2, floors=0, biome=biome, map=mapname, lore=lore))
        warps.append(dict(name=site_name, type='warp', x=x * 16, y=y * 16, width=16, height=16,
                          properties=[dict(name='map', type='string', value=mapname), dict(name='row', type='string', value='1'),
                                      dict(name='col', type='string', value='1')]))

    # ---- shore autotiles
    final = [row[:] for row in terrain]

    def land(y, x):
        if not (0 <= y < H and 0 <= x < W):
            return False
        return terrain[y][x] not in WATER_TILES and terrain[y][x] != T['bridge']

    for y in range(H):
        for x in range(W):
            if terrain[y][x] != T['water']:
                continue
            mask = (1 if land(y - 1, x) else 0) | (2 if land(y, x + 1) else 0) | (4 if land(y + 1, x) else 0) | (8 if land(y, x - 1) else 0)
            if mask:
                final[y][x] = 48 + mask
            else:
                corner = None
                if land(y - 1, x + 1):
                    corner = 64
                elif land(y + 1, x + 1):
                    corner = 65
                elif land(y + 1, x - 1):
                    corner = 66
                elif land(y - 1, x - 1):
                    corner = 67
                if corner:
                    final[y][x] = corner
                else:
                    # open sea far from land is deep
                    near = any(land(y + dy, x + dx) for dy in range(-4, 5) for dx in range(-4, 5))
                    final[y][x] = T['water'] if near else T['deep']

    # ---- layers
    COLL_GID, TERR_GID, ZONE_GID, AREA_GID = 361, 370, 434, 446
    tile_data, coll, terr, zone, area = [], [], [], [], []
    town_spots = [(lm['row'], lm['col'], lm['region']) for lm in landmarks if lm['kind'] in ('town', 'keep')]
    for y in range(H):
        for x in range(W):
            g = final[y][x]
            tile_data.append(g + 1)
            solid = g in SOLID_TERRAIN or g in range(48, 72) or g == T['deep']
            coll.append(COLL_GID if solid else 0)
            rg = region[y][x]
            zone.append(ZONE_GID + rg if rg >= 0 else 0)
            area.append(AREA_GID + sub_of[y][x] if sub_of[y][x] >= 0 else 0)
            if solid or rg < 0 or g in (T['bridge'],):
                terr.append(0)
                continue
            # band 0 near the region's town, band 1 further out
            d = min([abs(y - ty) + abs(x - tx) for (ty, tx, trid) in town_spots if RIDX[trid] == rg] or [99])
            band = 0 if d < 16 else 1
            terr.append(TERR_GID + rg * 2 + band)

    def tl(name, data, visible=True, lid=1):
        return dict(data=data, height=H, width=W, id=lid, name=name, opacity=1, type='tilelayer', visible=visible, x=0, y=0)

    npc_objs = [o for o in L['npcLayer']['objects']]
    for i, o in enumerate(warps):
        # Object 317 was reserved when the activity entrances were originally added.
        o['id'] = 100 + i + (1 if i >= first_activity else 0)
        o.setdefault('rotation', 0)
        o.setdefault('visible', True)
    out = dict(
        compressionlevel=-1, width=W, height=H, infinite=False, orientation='orthogonal', renderorder='right-down',
        tiledversion='1.11.2', version='1.11', type='map', tilewidth=16, tileheight=16,
        nextlayerid=9, nextobjectid=101 + len(warps),
        properties=[dict(name='logicFile', type='string', value='overworld'),
                    dict(name='music', type='string', value='MUSIC_OVERWORLD')],
        tilesets=[dict(firstgid=1, source='tileset_tiles.json'), dict(firstgid=COLL_GID, source='collision_tiles.json'),
                  dict(firstgid=TERR_GID, source='enemy_territory_tiles.json'), dict(firstgid=ZONE_GID, source='zone_tiles.json'),
                  dict(firstgid=AREA_GID, source='area_tiles.json')],
        layers=[
            tl('tileLayer', tile_data, True, 1),
            tl('collisionLayer', coll, False, 2),
            dict(draworder='topdown', id=3, name='warpLayer', objects=warps, opacity=1, type='objectgroup', visible=True, x=0, y=0),
            dict(draworder='topdown', id=4, name='npcLayer', objects=npc_objs, opacity=1, type='objectgroup', visible=True, x=0, y=0),
            tl('enemyTerritoryLayer', terr, False, 5),
            tl('zoneLayer', zone, False, 6),
            tl('areaLayer', area, False, 7),
        ],
    )
    with open(os.path.join(MAPS, 'overworld.json'), 'w') as f:
        json.dump(out, f, separators=(',', ':'))

    world = dict(
        width=W, height=H,
        regions=REGIONS,
        biomeByTile={str(k): v for k, v in BIOME_BY_TILE.items()},
        landmarks=landmarks,
        duskBarrier=dict(row=barrier[0], col=barrier[1]) if barrier else None,
        kingdoms=KINGDOMS,
        zones=zones,
        sites=sites,
    )
    with open(os.path.join(ROOT, 'public', 'res', 'world.json'), 'w') as f:
        json.dump(world, f, indent=1)

    # zone tileset (12 colours, for viewing regions in Tiled)
    zone_ts = dict(columns=4, image='../zone_colors.png', imageheight=50, imagewidth=67, margin=0, name='zones', spacing=1,
                   tilecount=12, tiledversion='1.11.2', tileheight=16, tilewidth=16, type='tileset', version='1.11')
    with open(os.path.join(MAPS, 'zone_tiles.json'), 'w') as f:
        json.dump(zone_ts, f, indent=1)
    # area tileset (one tint per sub-zone)
    n_sub = len(zones) * 3
    cols = 18
    rows_ = (n_sub + cols - 1) // cols
    area_ts = dict(columns=cols, image='../area_colors.png', imageheight=rows_ * 17 - 1, imagewidth=cols * 17 - 1, margin=0,
                   name='areas', spacing=1, tilecount=n_sub, tiledversion='1.11.2', tileheight=16, tilewidth=16, type='tileset',
                   version='1.11')
    with open(os.path.join(MAPS, 'area_tiles.json'), 'w') as f:
        json.dump(area_ts, f, indent=1)
    aimg = Image.new('RGBA', (cols * 17 - 1, rows_ * 17 - 1), (0, 0, 0, 0))
    ad = ImageDraw.Draw(aimg)
    ar = random.Random('areacolors')
    for i in range(n_sub):
        x0, y0 = (i % cols) * 17, (i // cols) * 17
        ad.rectangle([x0, y0, x0 + 15, y0 + 15], fill=(ar.randrange(40, 255), ar.randrange(40, 255), ar.randrange(40, 255), 120))
    aimg.save(os.path.join(ROOT, 'public', 'res', 'area_colors.png'))
    img = Image.new('RGBA', (67, 50), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    cols = [(80, 160, 80), (70, 110, 90), (40, 110, 50), (140, 140, 160), (220, 190, 120), (90, 170, 210),
            (220, 90, 40), (220, 235, 250), (40, 150, 60), (120, 90, 140), (150, 220, 240), (70, 50, 120)]
    for i, c in enumerate(cols):
        x, y = (i % 4) * 17, (i // 4) * 17
        d.rectangle([x, y, x + 15, y + 15], fill=c + (160,))
    img.save(os.path.join(ROOT, 'public', 'res', 'zone_colors.png'))

    # summary
    counts = {}
    for y in range(H):
        for x in range(W):
            if region[y][x] >= 0:
                counts[REGIONS[region[y][x]]['id']] = counts.get(REGIONS[region[y][x]]['id'], 0) + 1
    print('regions:', counts)
    print('landmarks:', len(landmarks), 'barrier:', barrier)
    return final, region


if __name__ == '__main__':
    main()
