"""
Generates the Aelmoor game data:

  public/res/enemies.json           every monster (Aelmoor names, stats by level)
  public/res/enemyTerritories.json  2 encounter groups per region (24)
  public/res/monsters.png           monster sheet: the existing art plus recoloured variants
  public/res/enemyAtlas.json        atlas for the sheet (boxes auto-fitted to the art)
  public/res/equipment.json         weapons, shields, body armour, helms, gauntlets, greaves
                                    and named armour sets (Elden-Ring style tiers)

Run:  python3 tools/content/gen_content.py
It always starts from the committed originals in tools/content/source/, so it can be re-run.
"""
import colorsys
import json
import math
import os
import random
import shutil

from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
RES = os.path.join(ROOT, 'public', 'res')
SRC = os.path.join(os.path.dirname(__file__), 'source')

# ------------------------------------------------------------------ helpers


def load_sources():
    os.makedirs(SRC, exist_ok=True)
    for f in ('enemies.json', 'enemyAtlas.json', 'monsters.png', 'equipment.json'):
        if not os.path.exists(os.path.join(SRC, f)):
            shutil.copy(os.path.join(RES, f), os.path.join(SRC, f))
    enemies = json.load(open(os.path.join(SRC, 'enemies.json')))
    atlas = json.load(open(os.path.join(SRC, 'enemyAtlas.json')))
    sheet = Image.open(os.path.join(SRC, 'monsters.png')).convert('RGBA')
    equipment = json.load(open(os.path.join(SRC, 'equipment.json')))
    return enemies, atlas, sheet, equipment


def fit_box(sheet, box):
    """Grow a box to cover every opaque pixel connected to it (fixes clipped atlas entries)."""
    x, y, w, h = box
    px = sheet.load()
    W, H = sheet.size
    seen = set()
    stack = [(xx, yy) for xx in range(x, min(W, x + w)) for yy in range(y, min(H, y + h)) if px[xx, yy][3] > 40]
    minx, miny, maxx, maxy = x + w, y + h, x, y
    if not stack:
        return box
    while stack:
        cx, cy = stack.pop()
        if (cx, cy) in seen:
            continue
        seen.add((cx, cy))
        minx, miny, maxx, maxy = min(minx, cx), min(miny, cy), max(maxx, cx), max(maxy, cy)
        if len(seen) > 20000:
            break
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                nx, ny = cx + dx, cy + dy
                if 0 <= nx < W and 0 <= ny < H and (nx, ny) not in seen and px[nx, ny][3] > 40:
                    # stay near the original box so neighbours on the sheet are not swallowed
                    if x - 24 <= nx <= x + w + 24 and y - 24 <= ny <= y + h + 24:
                        stack.append((nx, ny))
    return (minx, miny, maxx - minx + 1, maxy - miny + 1)


def recolor(img, hue=0.0, sat=1.0, val=1.0, tint=None):
    out = img.copy()
    p = out.load()
    for yy in range(out.height):
        for xx in range(out.width):
            r, g, b, a = p[xx, yy]
            if a == 0:
                continue
            h, s, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
            h = (h + hue / 360) % 1
            s = max(0, min(1, s * sat))
            v = max(0, min(1, v * val))
            r2, g2, b2 = colorsys.hsv_to_rgb(h, s, v)
            if tint:
                t = tint[3] if len(tint) > 3 else 0.35
                r2 = r2 * (1 - t) + tint[0] / 255 * t
                g2 = g2 * (1 - t) + tint[1] / 255 * t
                b2 = b2 * (1 - t) + tint[2] / 255 * t
            p[xx, yy] = (int(r2 * 255), int(g2 * 255), int(b2 * 255), a)
    return out


def silhouette(img, color=(226, 56, 28)):
    out = img.copy()
    p = out.load()
    for yy in range(out.height):
        for xx in range(out.width):
            if p[xx, yy][3] > 0:
                p[xx, yy] = color + (p[xx, yy][3],)
    return out


def scaled(img, f):
    return img.resize((max(1, int(img.width * f)), max(1, int(img.height * f))), Image.NEAREST)


def stats_for(level, kind='normal', rnd=None):
    """Monster stats by level on the classic 1-30 scale (Dragon Warrior-like curves)."""
    rnd = rnd or random.Random(level)
    strv = round(5 + level * 4.4)
    agi = round(3 + level * 3.3)
    hp = round(3 + level * 3.1 + (level / 6) ** 2)
    xp = max(1, round(0.8 * level ** 1.75))
    gp = max(1, round(1 + level * 4.6))
    if kind == 'boss':
        strv, agi, hp, xp, gp = round(strv * 1.25), round(agi * 1.1), round(hp * 3.4 + 20), xp * 8 + 40, gp * 6 + 100
    elif kind == 'tank':
        strv, hp, agi = round(strv * 0.9), round(hp * 1.6), round(agi * 0.7)
    elif kind == 'swift':
        strv, hp, agi = round(strv * 0.85), round(hp * 0.8), round(agi * 1.5)
    elif kind == 'caster':
        strv, hp = round(strv * 0.8), round(hp * 0.85)
    lo, hi = max(1, round(hp * 0.85)), max(1, round(hp * 1.05))
    return dict(str=strv, agility=agi, hp=[lo, hi] if hi > lo else hi, xp=xp, gp=[max(1, round(gp * 0.8)), gp])


# ------------------------------------------------------------------ monster names for the existing art
RENAME = {
    'Slime': 'Teal Ooze', 'RedSlime': 'Ember Ooze', 'Drakee': 'Lantern Wisp', 'Ghost': 'Goblin Raider',
    'Magician': 'Bone Squire', 'Magidrakee': 'Frost Wisp', 'Scorpion': 'Red Stinger', 'Druin': 'Thornling',
    'Poltergeist': 'Goblin Hexer', 'Droll': 'Howling Shade', 'Drakeema': 'Fen Wisp', 'Skeleton': 'Skeleton',
    'Warlock': 'Bone Warden', 'Metal Scorpion': 'Iron Stinger', 'Wolf': 'Moor Wolf', 'Wraith': 'Restless Bones',
    'MetalSlime': 'Glimmer Ooze', 'Specter': 'Goblin Chief', 'Wolflord': 'Dire Wolf', 'Druinlord': 'Briar Crawler',
    'Drollmagi': 'Wailing Shade', 'Wyvern': 'Sand Serpent', 'RogueScorpion': 'Reef Stinger', 'WraithKnight': 'Grave Knight',
    'Golem': 'Brick Golem', 'Goldman': 'Gilded Golem', 'Knight': 'Stonekin Brute', 'Magiwyvern': 'Dune Wyrm',
    'DemonKnight': 'Shade Knight', 'Werewolf': 'Rime Wolf', 'GreenDragon': 'Moss Drake', 'Starwyvern': 'Gold Wyrm',
    'Wizard': 'Lich Adept', 'AxeKnight': 'Stonekin Axeman', 'BlueDragon': 'Storm Drake', 'Stoneman': 'Stone Colossus',
    'ArmoredKnight': 'Ironclad Stonekin', 'RedDragon': 'Ember Drake', 'Dragonlord': 'The Dusk King',
    'DragonlordForm2': 'Dusk King Unbound',
}

# New monsters: key, name, base image, hue, sat, val, level, kind, ai, tint
NEW = [
    # Hollowmere / Thornwood / Greypeak / Sandspire flavour
    ('BogOoze', 'Bog Ooze', 'Slime', 70, 0.8, 0.8, 4, 'tank', 'attackOnly', None),
    ('MireWisp', 'Mire Wisp', 'Drakee', 90, 1.4, 0.8, 5, 'caster', 'halfHurtHalfAttack', None),
    ('FenHag', 'Fen Hag', 'Dragonlord', 80, 0.9, 0.9, 7, 'caster', '25Sleep50Hurt25Attack', None),
    ('BriarHound', 'Briar Hound', 'Wolf', 60, 0.8, 0.8, 8, 'swift', 'attackOnly', None),
    ('ThornSprite', 'Thorn Sprite', 'Drakeema', 100, 1.5, 0.9, 9, 'caster', 'drakeemaAi', None),
    ('CragGoblin', 'Crag Goblin', 'Ghost', 200, 0.4, 0.9, 10, 'normal', 'attackOnly', None),
    ('SnowSerpent', 'Snowpeak Serpent', 'Wyvern', 180, 0.3, 1.2, 11, 'normal', 'attackOnly', None),
    ('DuneStinger', 'Dune Stinger', 'Scorpion', 30, 0.7, 1.1, 12, 'swift', 'attackOnly', None),
    ('Mummy', 'Sand-Bound Dead', 'Skeleton', 40, 0.6, 1.0, 13, 'tank', 'attackOnly', (210, 190, 140, 0.4)),
    # Saltreach (12-16)
    ('TideOoze', 'Tide Ooze', 'Slime', 20, 1.2, 1.1, 12, 'tank', 'attackOnly', None),
    ('Wrecker', 'Wrecker Cutthroat', 'Knight', 190, 0.9, 1.0, 14, 'swift', 'stopSpellAi', None),
    ('Deckhand', 'Drowned Deckhand', 'WraithKnight', 160, 1.4, 0.9, 15, 'normal', 'wraithKnightAi', None),
    ('CoralSerpent', 'Coral Serpent', 'Wyvern', 300, 1.2, 1.0, 15, 'normal', 'attackOnly', None),
    ('StormWisp', 'Storm Wisp', 'Drakee', 200, 1.6, 1.1, 14, 'caster', 'halfHurtHalfAttack', None),
    ('SaltShade', 'Salt Shade', 'Droll', 180, 0.6, 1.0, 16, 'caster', 'specterAi', None),
    # Emberwaste (14-18)
    ('MagmaOoze', 'Magma Ooze', 'RedSlime', 10, 1.4, 1.2, 15, 'tank', 'attackOnly', None),
    ('Salamander', 'Cinder Salamander', 'GreenDragon', 280, 1.3, 1.1, 17, 'normal', 'greenDragonAi', None),
    ('ForgeGolem', 'Forge Golem', 'Stoneman', 15, 1.6, 1.0, 18, 'tank', 'attackOnly', (230, 110, 40, 0.3)),
    ('AshHound', 'Ash Hound', 'Wolflord', 0, 0.2, 0.7, 16, 'swift', 'attackOnly', (240, 120, 40, 0.15)),
    ('FlameStinger', 'Flame Stinger', 'Metal Scorpion', 20, 2.0, 1.4, 17, 'swift', 'attackOnly', None),
    ('EmberSmith', 'Ember Smith', 'AxeKnight', 330, 1.2, 0.9, 18, 'normal', 'axeKnightAi', None),
    # Frostmarch (16-20)
    ('RimeOoze', 'Rime Ooze', 'Slime', 0, 0.3, 1.3, 16, 'tank', 'attackOnly', (200, 230, 255, 0.3)),
    ('FrostTroll', 'Frost Troll', 'Golem', 190, 0.6, 1.2, 19, 'tank', 'attackOnly', None),
    ('IceWarden', 'Ice Warden', 'ArmoredKnight', 180, 0.8, 1.2, 20, 'normal', 'armoredKnightAi', None),
    ('WinterWyrm', 'Winter Wyrm', 'BlueDragon', 10, 0.4, 1.3, 20, 'normal', 'greenDragonAi', None),
    ('SnowWraith', 'Snow Wraith', 'Drollmagi', 190, 0.5, 1.1, 18, 'caster', 'stopSpellAi', None),
    ('FrostWolf', 'Frostfang', 'Werewolf', 190, 0.6, 1.25, 18, 'swift', 'attackOnly', None),
    # Verdant Deep (18-22)
    ('JungleOoze', 'Jungle Ooze', 'Slime', 120, 1.3, 0.9, 18, 'tank', 'attackOnly', None),
    ('VineHorror', 'Vine Horror', 'Druinlord', 30, 1.3, 1.0, 20, 'normal', 'druinlordAi', None),
    ('IdolGuard', 'Idol Guardian', 'Goldman', 60, 0.8, 0.9, 22, 'tank', 'attackOnly', None),
    ('Raptor', 'Jungle Raptor', 'GreenDragon', 40, 1.2, 1.0, 21, 'swift', 'greenDragonAi', None),
    ('TempleStinger', 'Temple Stinger', 'RogueScorpion', 80, 1.4, 1.0, 21, 'swift', 'attackOnly', None),
    ('Shaman', 'Deep Shaman', 'Specter', 90, 1.2, 1.0, 22, 'caster', 'wizardAi', None),
    # Ashen Barrows (20-24)
    ('BarrowWight', 'Barrow Wight', 'WraithKnight', 250, 0.7, 0.8, 22, 'normal', 'wraithKnightAi', None),
    ('BoneColossus', 'Bone Colossus', 'Stoneman', 0, 0.1, 1.2, 24, 'tank', 'attackOnly', (220, 210, 180, 0.4)),
    ('GraveHound', 'Grave Hound', 'Wolf', 250, 0.6, 0.6, 21, 'swift', 'attackOnly', None),
    ('LichAcolyte', 'Lich Acolyte', 'Wizard', 260, 1.2, 0.9, 23, 'caster', 'wizardAi', None),
    ('Mourner', 'Mourning Shade', 'Droll', 260, 1.0, 0.7, 22, 'caster', 'specterAi', None),
    ('CryptKnight', 'Crypt Knight', 'Magician', 240, 1.0, 0.8, 24, 'normal', 'armoredKnightAi', None),
    # Silverhaven (22-26)
    ('CrystalOoze', 'Crystal Ooze', 'MetalSlime', 170, 1.0, 1.2, 22, 'tank', '75Hurt25Attack', None),
    ('Sentinel', 'Crystal Sentinel', 'Stoneman', 180, 1.6, 1.3, 25, 'tank', 'attackOnly', None),
    ('Courtier', 'Pactbound Courtier', 'Dragonlord', 300, 1.0, 1.1, 24, 'caster', 'wizardAi', None),
    ('PrismWyrm', 'Prism Wyrm', 'Starwyvern', 160, 1.3, 1.2, 25, 'normal', 'starwyvernAi', None),
    ('MirrorKnight', 'Mirror Knight', 'ArmoredKnight', 170, 0.5, 1.3, 26, 'normal', 'armoredKnightAi', None),
    ('Glassfang', 'Glassfang', 'Werewolf', 170, 1.0, 1.3, 24, 'swift', 'attackOnly', None),
    # Duskmoor (25-30)
    ('DuskOoze', 'Dusk Ooze', 'Slime', 240, 1.2, 0.6, 25, 'tank', 'attackOnly', None),
    ('NightKnight', 'Knight of the Long Night', 'Knight', 250, 0.9, 0.6, 28, 'normal', 'stopSpellAi', None),
    ('Shadowwyrm', 'Shadow Wyrm', 'RedDragon', 250, 0.9, 0.7, 29, 'normal', 'redDragonAi', None),
    ('Gloomlord', 'Gloom Lord', 'Wizard', 240, 1.5, 0.7, 28, 'caster', 'wizardAi', None),
    ('DuskHound', 'Duskhound', 'Wolflord', 240, 1.3, 0.6, 27, 'swift', 'attackOnly', None),
    ('Eclipse', 'Eclipse Colossus', 'Golem', 240, 1.0, 0.6, 30, 'tank', 'attackOnly', None),
]

# Page bosses (the twelve tyrants) and the final form
BOSSES = [
    ('KingGruk', 'King Gruk', 'Specter', 0, 1.2, 1.0, 6, 'stopSpellAi', 1.6),
    ('GrandmaSilt', 'Grandma Silt', 'Dragonlord', 90, 1.1, 0.9, 9, 'wizardAi', 1.7),
    ('Briarqueen', 'The Briarqueen', 'Druinlord', 320, 1.4, 1.1, 11, 'druinlordAi', 2.2),
    ('Khalvorn', 'Khalvorn the Wyrm', 'Starwyvern', 190, 0.6, 1.2, 13, 'starwyvernAi', 1.9),
    ('DuneDevourer', 'The Dune Devourer', 'Magiwyvern', 20, 1.3, 1.1, 15, 'greenDragonAi', 2.0),
    ('CaptainVerra', 'Captain Verra', 'AxeKnight', 200, 1.1, 1.0, 17, 'axeKnightAi', 1.7),
    ('Pyrrhax', 'Pyrrhax, Lord of Embers', 'DragonlordForm2', 0, 1.2, 1.1, 19, 'redDragonAi', 1.0),
    ('Isvara', 'Isvara, Queen of Rime', 'Dragonlord', 190, 0.6, 1.4, 21, 'wizardAi', 1.8),
    ('OldIdol', 'The Old Idol', 'Goldman', 90, 1.3, 1.0, 23, 'attackOnly', 1.8),
    ('VaelMorrow', 'Vael Morrow the Lich', 'Wizard', 270, 1.3, 0.9, 25, 'wizardAi', 1.8),
    ('Serrin', 'Lady Serrin', 'Dragonlord', 300, 1.4, 1.2, 27, 'wizardAi', 1.8),
    ('DuskKing', 'The Dusk King', 'Dragonlord', 250, 1.3, 0.7, 30, 'dragonlord1Ai', 1.9),
]

# Encounter groups: [band 0 (near the town), band 1 (the wilds)] per region
TERRITORIES = [
    (['Slime', 'RedSlime', 'Drakee'], ['RedSlime', 'Drakee', 'Ghost', 'Magician']),
    (['Ghost', 'Magidrakee', 'BogOoze', 'Drakeema'], ['Druin', 'MireWisp', 'Poltergeist', 'FenHag']),
    (['Druin', 'Scorpion', 'Poltergeist', 'BriarHound'], ['Skeleton', 'Warlock', 'ThornSprite', 'Droll']),
    (['Skeleton', 'Warlock', 'CragGoblin', 'Wolf'], ['Metal Scorpion', 'Wolflord', 'SnowSerpent', 'Specter']),
    (['Metal Scorpion', 'Wraith', 'DuneStinger', 'Wyvern'], ['Mummy', 'Magiwyvern', 'Druinlord', 'WraithKnight']),
    (['TideOoze', 'StormWisp', 'RogueScorpion', 'Drollmagi'], ['Wrecker', 'Deckhand', 'CoralSerpent', 'SaltShade']),
    (['MagmaOoze', 'AshHound', 'FlameStinger', 'Knight'], ['Salamander', 'ForgeGolem', 'EmberSmith', 'GreenDragon']),
    (['RimeOoze', 'SnowWraith', 'FrostWolf', 'Werewolf'], ['FrostTroll', 'IceWarden', 'WinterWyrm', 'Starwyvern']),
    (['JungleOoze', 'Raptor', 'TempleStinger', 'VineHorror'], ['IdolGuard', 'Shaman', 'Wizard', 'AxeKnight']),
    (['GraveHound', 'Mourner', 'BarrowWight', 'DemonKnight'], ['LichAcolyte', 'BoneColossus', 'CryptKnight', 'BlueDragon']),
    (['CrystalOoze', 'Glassfang', 'Courtier', 'Stoneman'], ['Sentinel', 'PrismWyrm', 'MirrorKnight', 'ArmoredKnight']),
    (['DuskOoze', 'DuskHound', 'NightKnight', 'RedDragon'], ['Gloomlord', 'Shadowwyrm', 'Eclipse', 'NightKnight']),
]


def build_monsters():
    enemies, atlas, sheet, _ = load_sources()
    boxes = {}
    for i in atlas['images']:
        x, y, w, h = map(int, i['dim'].split(','))
        boxes[i['id']] = fit_box(sheet, (x, y, w, h))

    def crop(img_id):
        x, y, w, h = boxes[img_id]
        return sheet.crop((x, y, x + w, y + h))

    # the Shade Knight art on the restyled sheet is a black silhouette: rebuild it from the Stonekin Brute
    new_images = {'ShadeKnight': recolor(crop('Knight'), 250, 0.9, 0.55, (90, 60, 140, 0.25))}
    new_images['ShadeKnight_damaged'] = silhouette(new_images['ShadeKnight'])
    enemies['DemonKnight']['image'] = 'ShadeKnight'
    enemies['DemonKnight']['damagedImage'] = 'ShadeKnight_damaged'

    for key, e in enemies.items():
        if key in RENAME:
            e['name'] = RENAME[key]
        elif e['name'] in RENAME:
            e['name'] = RENAME[e['name']]
    enemies['Dragonlord']['shortName'] = 'Dusk King'
    enemies['DragonlordForm2']['shortName'] = 'Dusk King'

    for key, name, base, hue, sat, val, level, kind, ai, tint in NEW:
        img = recolor(crop(enemies[base]['image']), hue, sat, val, tint)
        new_images[key] = img
        new_images[key + '_damaged'] = silhouette(img)
        e = dict(name=name, image=key, damagedImage=key + '_damaged', ai=ai, dodge=2,
                 resist=dict(sleep=min(15, level // 3), stopSpell=7 if kind == 'caster' else 15, hurt=min(15, level // 4)))
        e.update(stats_for(level, kind))
        e['level'] = level
        enemies[key] = e

    for key, name, base, hue, sat, val, level, ai, scale in BOSSES:
        img = recolor(crop(enemies[base]['image']), hue, sat, val)
        if scale != 1.0:
            img = scaled(img, scale)
        if img.height > 96:
            img = scaled(img, 96 / img.height)
        new_images[key] = img
        new_images[key + '_damaged'] = silhouette(img)
        e = dict(name=name, image=key, damagedImage=key + '_damaged', ai=ai, dodge=1, boss=True,
                 resist=dict(sleep=15, stopSpell=12, hurt=12))
        e.update(stats_for(level, 'boss'))
        e['hp'] = e['hp'][1] if isinstance(e['hp'], list) else e['hp']
        e['level'] = level
        enemies[key] = e

    # The Dusk King's last form uses the title-screen art, reduced to a battle sprite
    dk_src = os.path.join(RES, 'aelmoor', 'dusk_king.png')
    if os.path.exists(dk_src):
        dk = Image.open(dk_src).convert('RGBA')
        bbox = dk.getbbox()
        dk = dk.crop(bbox)
        f = 92 / dk.height
        dk = dk.resize((max(1, int(dk.width * f)), 92), Image.LANCZOS)
        # clean alpha + posterize for a pixel look
        p = dk.load()
        for yy in range(dk.height):
            for xx in range(dk.width):
                r, g, b, a = p[xx, yy]
                if a < 110:
                    p[xx, yy] = (0, 0, 0, 0)
                else:
                    p[xx, yy] = (r // 24 * 24, g // 24 * 24, b // 24 * 24, 255)
        new_images['DuskKingUnbound'] = dk
        new_images['DuskKingUnbound_damaged'] = silhouette(dk)
        e = dict(name='The Dusk King Unbound', image='DuskKingUnbound', damagedImage='DuskKingUnbound_damaged',
                 ai='dragonlord2Ai', dodge=0, boss=True, resist=dict(sleep=15, stopSpell=15, hurt=15))
        e.update(stats_for(32, 'boss'))
        e['hp'] = 360
        e['str'] = 190
        e['level'] = 32
        enemies['DuskKingUnbound'] = e

    # ---- pack the sheet: originals keep their place, new art is shelved below
    pad = 2
    y0 = sheet.height + pad
    x, y, row_h = pad, y0, 0
    places = {}
    maxw = max(sheet.width, 640)
    for key, img in new_images.items():
        if x + img.width + pad > maxw:
            x, y, row_h = pad, y + row_h + pad, 0
        places[key] = (x, y)
        x += img.width + pad
        row_h = max(row_h, img.height)
    total_h = y + row_h + pad
    out = Image.new('RGBA', (maxw, total_h), (0, 0, 0, 0))
    out.paste(sheet, (0, 0))
    for key, img in new_images.items():
        out.paste(img, places[key], img)
    # the atlas treats pixel (0,0) as the transparent colour
    out.putpixel((0, 0), (0, 0, 0, 0))
    out.save(os.path.join(RES, 'monsters.png'))

    images = []
    for i in atlas['images']:
        bx = boxes[i['id']]
        images.append(dict(id=i['id'], dim='%d,%d,%d,%d' % bx))
    for key, img in new_images.items():
        px, py = places[key]
        images.append(dict(id=key, dim='%d,%d,%d,%d' % (px, py, img.width, img.height)))
    atlas['images'] = images
    json.dump(atlas, open(os.path.join(RES, 'enemyAtlas.json'), 'w'), indent=1)
    json.dump(enemies, open(os.path.join(RES, 'enemies.json'), 'w'), indent=1)

    terr = []
    for b0, b1 in TERRITORIES:
        for group in (b0, b1):
            for k in group:
                assert k in enemies, k
            terr.append(group)
    json.dump(terr, open(os.path.join(RES, 'enemyTerritories.json'), 'w'), indent=1)
    print('monsters:', len(enemies), 'atlas images:', len(images), 'sheet', out.size)
    return enemies


# ------------------------------------------------------------------ gear
# 23 weapon classes: (class, subclass, type, subtype, power mult, cost mult, speed, crit, requirement attrs, scaling)
WEAPON_CLASSES = [
    ('Dagger', 'Blade', 'One-Handed', 'Pierce', 0.75, 0.7, 5, 12, ('AGI',), {'AGI': 'A', 'STR': 'E'}),
    ('Straight Sword', 'Blade', 'One-Handed', 'Slash', 1.0, 1.0, 3, 5, ('STR', 'AGI'), {'STR': 'C', 'AGI': 'C'}),
    ('Thrusting Sword', 'Blade', 'One-Handed', 'Pierce', 0.95, 1.1, 4, 9, ('AGI',), {'AGI': 'B', 'STR': 'E'}),
    ('Curved Sword', 'Blade', 'One-Handed', 'Slash', 0.95, 1.0, 4, 7, ('AGI',), {'AGI': 'B', 'STR': 'D'}),
    ('Katana', 'Blade', 'Two-Handed', 'Slash', 1.05, 1.3, 3, 10, ('AGI',), {'AGI': 'B', 'STR': 'D'}),
    ('Twinblade', 'Blade', 'Dual', 'Slash', 1.0, 1.3, 4, 6, ('AGI',), {'AGI': 'B', 'STR': 'D'}),
    ('Greatsword', 'Heavy Blade', 'Two-Handed', 'Slash', 1.25, 1.4, 2, 4, ('STR',), {'STR': 'B', 'AGI': 'D'}),
    ('Colossal Sword', 'Heavy Blade', 'Two-Handed', 'Strike', 1.45, 1.8, 1, 3, ('STR',), {'STR': 'A', 'AGI': 'E'}),
    ('Axe', 'Cleaver', 'One-Handed', 'Slash', 1.05, 1.0, 3, 5, ('STR',), {'STR': 'B', 'AGI': 'E'}),
    ('Greataxe', 'Cleaver', 'Two-Handed', 'Slash', 1.35, 1.6, 1, 4, ('STR',), {'STR': 'A', 'AGI': 'E'}),
    ('Hammer', 'Blunt', 'One-Handed', 'Strike', 1.1, 1.1, 2, 4, ('STR',), {'STR': 'B', 'AGI': 'E'}),
    ('Flail', 'Blunt', 'One-Handed', 'Strike', 1.05, 1.1, 3, 6, ('STR', 'AGI'), {'STR': 'C', 'AGI': 'C'}),
    ('Great Hammer', 'Blunt', 'Two-Handed', 'Strike', 1.4, 1.7, 1, 3, ('STR',), {'STR': 'A', 'AGI': 'E'}),
    ('Spear', 'Polearm', 'Two-Handed', 'Pierce', 1.0, 1.0, 3, 6, ('AGI', 'STR'), {'AGI': 'C', 'STR': 'C'}),
    ('Halberd', 'Polearm', 'Two-Handed', 'Slash', 1.2, 1.4, 2, 5, ('STR', 'AGI'), {'STR': 'B', 'AGI': 'D'}),
    ('Reaper', 'Polearm', 'Two-Handed', 'Slash', 1.15, 1.4, 2, 8, ('AGI',), {'AGI': 'B', 'FAI': 'D'}),
    ('Whip', 'Flexible', 'One-Handed', 'Slash', 0.8, 0.9, 4, 7, ('AGI',), {'AGI': 'B', 'STR': 'E'}),
    ('Fist', 'Martial', 'Dual', 'Strike', 0.8, 0.8, 5, 8, ('STR', 'AGI'), {'STR': 'C', 'AGI': 'C'}),
    ('Claw', 'Martial', 'Dual', 'Slash', 0.82, 0.9, 5, 11, ('AGI',), {'AGI': 'A', 'STR': 'E'}),
    ('Bow', 'Ranged', 'Two-Handed', 'Pierce', 0.95, 1.1, 3, 9, ('AGI',), {'AGI': 'B', 'STR': 'E'}),
    ('Crossbow', 'Ranged', 'Two-Handed', 'Pierce', 1.05, 1.2, 2, 7, ('STR',), {'STR': 'C', 'AGI': 'D'}),
    ('Staff', 'Catalyst', 'Two-Handed', 'Magic', 0.85, 1.2, 2, 5, ('INT',), {'INT': 'A', 'STR': 'E'}),
    ('Sacred Seal', 'Catalyst', 'One-Handed', 'Holy', 0.85, 1.2, 2, 5, ('FAI',), {'FAI': 'A', 'INT': 'E'}),
]
AFFINITIES = [
    # name, effect id, chance, power bonus
    ('Heavy', None, 0, 0.08), ('Keen', None, 0, 0.04), ('Flame', 'fire', 0.25, 0.0), ('Frost', 'frost', 0.2, 0.0),
    ('Storm', 'lightning', 0.25, 0.0), ('Sacred', 'holy', 0.25, 0.0), ('Blood', 'bleed', 0.2, 0.0),
    ('Venom', 'poison', 0.25, 0.0), ('Dusk', 'magic', 0.25, 0.0),
]
TIERS = [
    # tier name prefix pool, base power, base cost, region level
    (['Rusted', 'Worn', 'Hunter\'s', 'Lantern'], 6, 90, 2),
    (['Fenwick', 'Mire-Steel', 'Reedcutter', 'Bogwarden'], 12, 260, 5),
    (['Briar', 'Thornbound', 'Warden\'s', 'Bramble'], 17, 600, 8),
    (['Stonekin', 'Greypeak', 'Crag', 'Oathbound'], 22, 1100, 10),
    (['Sandspire', 'Nomad', 'Sunscorched', 'Dune'], 27, 1800, 12),
    (['Saltreach', 'Corsair\'s', 'Tidewrought', 'Wrecker\'s'], 32, 2700, 14),
    (['Emberforged', 'Cinder', 'Magma-Tempered', 'Ashen'], 38, 4000, 16),
    (['Rimeborn', 'Frostmarch', 'Winterfang', 'Glacial'], 44, 5600, 18),
    (['Verdant', 'Idol-Carved', 'Jungleheart', 'Vinewoven'], 50, 7600, 20),
    (['Barrow-King\'s', 'Gravewrought', 'Mournful', 'Lichbane'], 57, 10000, 22),
    (['Silverhaven', 'Crystalline', 'Prismatic', 'Pactbreaker\'s'], 64, 13000, 24),
    (['Dawnforged', 'Last Lantern', 'Duskrender', 'Starfall'], 72, 17000, 27),
]

# Legendary "remembrance" weapons: one from each page boss
LEGENDARY_WEAPONS = [
    ('grukCleaver', "Gruk's Crown-Cleaver", 'Greataxe', 20, 'Heavy', None, 'KingGruk'),
    ('siltLadle', "Grandma Silt's Bone Ladle", 'Sacred Seal', 24, 'Venom', 'poison', 'GrandmaSilt'),
    ('thornCrown', 'Thorn Crown Rapier', 'Straight Sword', 30, 'Blood', 'bleed', 'Briarqueen'),
    ('khalvornFang', 'Khalvorn\'s Glacier Fang', 'Spear', 36, 'Frost', 'frost', 'Khalvorn'),
    ('redMaw', 'The Red Maw', 'Colossal Sword', 44, 'Heavy', None, 'DuneDevourer'),
    ('verraHook', "Verra's Wrecking Hook", 'Curved Sword', 46, 'Storm', 'lightning', 'CaptainVerra'),
    ('pyrrhaxBrand', 'Pyrrhax\'s Brand', 'Greatsword', 54, 'Flame', 'fire', 'Pyrrhax'),
    ('isvaraHeart', "Isvara's Frozen Heart", 'Staff', 56, 'Frost', 'frost', 'Isvara'),
    ('idolMaul', 'Idol-Breaker Maul', 'Hammer', 64, 'Heavy', None, 'OldIdol'),
    ('morrowScythe', 'Morrow\'s Codex Reaper', 'Reaper', 70, 'Dusk', 'magic', 'VaelMorrow'),
    ('serrinBlade', "Serrin's Pactblade", 'Katana', 76, 'Blood', 'bleed', 'Serrin'),
    ('dawnbringer', 'Dawnbringer, the Last Lantern', 'Straight Sword', 88, 'Sacred', 'holy', 'DuskKing'),
]

ARMOR_SETS = [
    # id, name, tier, theme words per piece (helm, body, gauntlets, greaves), bonus2, bonus4
    ('lanternbearer', 'Lanternbearer', 0, ('Hood', 'Coat', 'Gloves', 'Boots'), dict(hp=8), dict(hp=20, heal=10)),
    ('fenwalker', 'Fenwalker', 1, ('Mask', 'Wraps', 'Bracers', 'Waders'), dict(resist=4), dict(resist=10, dodge=3)),
    ('briarknight', 'Briar Knight', 2, ('Helm', 'Mail', 'Gauntlets', 'Greaves'), dict(acb=2), dict(acb=5, thorns=4)),
    ('stonekin', 'Stonekin Oathguard', 3, ('Greathelm', 'Plate', 'Gauntlets', 'Greaves'), dict(acb=3), dict(acb=7, hp=30)),
    ('nomad', 'Sand Nomad', 4, ('Veil', 'Robe', 'Wraps', 'Sandals'), dict(dodge=3), dict(dodge=7, haste=5)),
    ('corsair', 'Corsair', 5, ('Tricorne', 'Longcoat', 'Gloves', 'Boots'), dict(crit=3), dict(crit=7, gf=20)),
    ('emberlord', 'Emberlord', 6, ('Crown', 'Armor', 'Gauntlets', 'Greaves'), dict(dmg=6), dict(dmg=14, fire=15)),
    ('rimeguard', 'Rimeguard', 7, ('Helm', 'Plate', 'Gauntlets', 'Greaves'), dict(cold=10), dict(cold=20, acb=6)),
    ('idolwarden', 'Idol Warden', 8, ('Mask', 'Harness', 'Bracers', 'Leggings'), dict(leech=2), dict(leech=5, hp=40)),
    ('barrowking', 'Barrow King', 9, ('Crown', 'Regalia', 'Gauntlets', 'Greaves'), dict(necrotic=10), dict(necrotic=25, resist=10)),
    ('silverwarden', 'Silver Warden', 10, ('Circlet', 'Hauberk', 'Gauntlets', 'Greaves'), dict(mf=15), dict(mf=35, crit=6)),
    ('longnight', 'Long Night', 11, ('Helm', 'Armor', 'Gauntlets', 'Greaves'), dict(crit=5, dmg=6), dict(crit=10, critdmg=40, leech=4)),
    ('dawnward', 'Dawnward', 11, ('Halo', 'Vestments', 'Gloves', 'Sabatons'), dict(heal=15, hp=20), dict(heal=30, hp=60, resist=12)),
    ('gatewarden', 'Gatewarden', 6, ('Visor', 'Brigandine', 'Gauntlets', 'Greaves'), dict(xp=10), dict(xp=25, gf=25)),
    ('towerclimber', 'Tower Climber', 9, ('Helm', 'Plate', 'Gauntlets', 'Greaves'), dict(haste=6), dict(haste=12, dmg=10)),
]
SHIELDS = [
    ('Buckler', 0.6), ('Round Shield', 0.8), ('Heater Shield', 1.0), ('Kite Shield', 1.15), ('Tower Shield', 1.4),
]


def key_of(name):
    s = ''.join(ch for ch in name.title() if ch.isalnum())
    return s[0].lower() + s[1:]


def build_equipment():
    _, _, _, equipment = load_sources()
    weapons, armor, shields = equipment['weapons'], equipment['armor'], equipment['shields']
    # Aelmoor names for the classic gear (keys stay so old saves still load)
    for k, v in weapons.items():
        v.setdefault('class', 'Straight Sword')
        v.setdefault('scaling', 'STR')
        v.setdefault('tier', 0)
    weapons['erdricksSword']['displayName'] = "First Bearer's Sword"
    armor['erdricksArmor']['displayName'] = "First Bearer's Armor"
    for v in list(armor.values()) + list(shields.values()):
        v.setdefault('tier', 0)
    helms, gauntlets, greaves = {}, {}, {}
    rnd = random.Random('gear')

    for t, (prefixes, power, cost, lvl) in enumerate(TIERS):
        for ci, (cls, sub, wtype, dtype, pm, cm, speed, crit, reqs, scale) in enumerate(WEAPON_CLASSES):
            prefix = prefixes[(ci + t) % len(prefixes)]
            aff_name, effect, chance, bonus = AFFINITIES[(ci * 3 + t) % len(AFFINITIES)] if t >= 2 else ('Standard', None, 0, 0)
            name = f'{prefix} {cls}'
            k = key_of(name)
            rnd2 = random.Random(name)
            # substats: one rolled bonus, two from tier 6
            pool = ['crit', 'dmg', 'leech', 'haste', 'hit', 'critdmg']
            subs = {}
            for _ in range(1 + (t >= 5)):
                stat = rnd2.choice(pool)
                subs[stat] = subs.get(stat, 0) + max(1, round({'crit': 0.5, 'dmg': 1.5, 'leech': 0.3, 'haste': 0.6, 'hit': 0.8, 'critdmg': 3}[stat] * (t + 2)))
            subs['crit'] = subs.get('crit', 0) + crit // 3
            if speed >= 4:
                subs['haste'] = subs.get('haste', 0) + (speed - 3) * 3
            w = dict(displayName=name, power=max(1, round(power * pm * (1 + bonus))), baseCost=round(cost * cm),
                     tier=t + 1, level=lvl, scaling='/'.join(f'{a} {g}' for a, g in scale.items()), affinity=aff_name,
                     subclass=sub, weaponType=wtype, damageType=dtype, speed=speed, critRate=crit,
                     requirements={a: max(1, round(4 + t * 3.2)) for a in reqs}, attributeScaling=scale, mods=subs)
            w['class'] = cls
            if effect:
                w['effect'] = effect
                w['effectChance'] = chance
            weapons[k] = w
        shield_name, sm = SHIELDS[t % len(SHIELDS)]
        sname = f'{prefixes[0]} {shield_name}'
        shields[key_of(sname)] = dict(displayName=sname, defense=max(2, round((3 + t * 2.4) * sm)), baseCost=round(cost * 0.8),
                                      tier=t + 1, level=lvl)
        bname = f'{prefixes[1]} Chainmail' if t % 2 else f'{prefixes[1]} Plate'
        armor[key_of(bname)] = dict(displayName=bname, defense=round(4 + t * 4.2), baseCost=round(cost * 1.1), tier=t + 1, level=lvl)

    for sid, sname, t, pieces, b2, b4 in ARMOR_SETS:
        base_def = 3 + t * 2.6
        cost = TIERS[t][2]
        lvl = TIERS[t][3]
        slots = [('helm', helms, 0.45), ('armor', armor, 1.0), ('gauntlets', gauntlets, 0.35), ('greaves', greaves, 0.4)]
        for (slot, table, f), piece in zip(slots, pieces):
            name = f'{sname} {piece}'
            table[key_of(name)] = dict(displayName=name, defense=max(1, round(base_def * f * (1.6 if slot == 'armor' else 1))),
                                       baseCost=round(cost * (1.2 if slot == 'armor' else 0.6)), tier=t + 1, level=lvl, set=sid)
    by_class = {c[0]: c for c in WEAPON_CLASSES}
    for key, name, cls, power, aff, effect, boss in LEGENDARY_WEAPONS:
        c = by_class[cls]
        w = dict(displayName=name, power=power, baseCost=0, tier=13, level=0, affinity=aff, legendary=True, dropFrom=boss,
                 scaling='/'.join(f'{a} S' if g in 'AB' else f'{a} {g}' for a, g in c[9].items()), subclass=c[1],
                 weaponType=c[2], damageType=c[3], speed=c[6], critRate=c[7] + 5, attributeScaling=c[9],
                 mods={'crit': 5, 'dmg': 15, 'critdmg': 25})
        w['class'] = cls
        if effect:
            w['effect'] = effect
            w['effectChance'] = 0.35
        weapons[key] = w
    # armour classes: every tier has a cloth, leather, chain and plate version of each piece
    ARMOR_CLASSES = [
        # class, defence mult, cost mult, class bonus per tier (stat, amount per tier), names per piece
        ('Cloth', 0.55, 0.8, ('mp', 3), dict(armor='Robe', helms='Cowl', gauntlets='Wraps', greaves='Slippers')),
        ('Leather', 0.75, 0.9, ('dodge', 0.6), dict(armor='Jerkin', helms='Cap', gauntlets='Gloves', greaves='Boots')),
        ('Chain', 0.95, 1.0, ('resist', 0.7), dict(armor='Hauberk', helms='Coif', gauntlets='Mitts', greaves='Chausses')),
        ('Plate', 1.2, 1.25, ('acb', 0.35), dict(armor='Cuirass', helms='Helm', gauntlets='Gauntlets', greaves='Greaves')),
    ]
    PIECE_DEF = dict(armor=1.0, helms=0.3, gauntlets=0.22, greaves=0.26)
    tables = dict(armor=armor, helms=helms, gauntlets=gauntlets, greaves=greaves)
    for t, (prefixes, power, cost, lvl) in enumerate(TIERS):
        base = 4 + t * 4.2
        for cls, dm, cm, (stat, per), names in ARMOR_CLASSES:
            for piece, table in tables.items():
                name = f'{prefixes[3]} {cls} {names[piece]}' if cls != 'Chain' else f'{prefixes[3]} {names[piece]}'
                k = key_of(name)
                amount = max(1, round(per * (t + 2) * (1 if piece == 'armor' else 0.5)))
                table[k] = dict(displayName=name, defense=max(1, round(base * dm * PIECE_DEF[piece])),
                                baseCost=round(cost * cm * (1.1 if piece == 'armor' else 0.5)), tier=t + 1, level=lvl,
                                armorClass=cls.lower(), mods={stat: amount})
    # sets belong to a class too
    SET_CLASS = dict(lanternbearer='leather', fenwalker='leather', briarknight='chain', stonekin='plate', nomad='cloth',
                     corsair='leather', emberlord='plate', rimeguard='plate', idolwarden='leather', barrowking='chain',
                     silverwarden='chain', longnight='plate', dawnward='cloth', gatewarden='chain', towerclimber='plate')
    for table in tables.values():
        for v in table.values():
            if v.get('set'):
                v['armorClass'] = SET_CLASS.get(v['set'], 'chain')

    # full armour taxonomy: class, subclass (weight), type (slot), subtype, stats, substats, attributes
    CLASS_INFO = dict(
        cloth=dict(subclass='Light', weight=1, attrs=('INT', 'FAI'), res=dict(physical=2, magic=8, fire=3, frost=3, holy=6)),
        leather=dict(subclass='Light', weight=2, attrs=('AGI',), res=dict(physical=4, magic=4, fire=4, frost=5, holy=3)),
        chain=dict(subclass='Medium', weight=3, attrs=('STR', 'AGI'), res=dict(physical=6, magic=4, fire=5, frost=4, holy=4)),
        plate=dict(subclass='Heavy', weight=5, attrs=('STR', 'VIT'), res=dict(physical=9, magic=2, fire=6, frost=6, holy=3)),
    )
    SLOT_TYPE = dict(armor='Chest', helms='Head', gauntlets='Arms', greaves='Legs')
    SUBS = ['hp', 'resist', 'dodge', 'acb', 'heal', 'thorns', 'block', 'saves']
    SUB_SCALE = dict(hp=4, resist=0.5, dodge=0.4, acb=0.3, heal=1.2, thorns=0.6, block=0.5, saves=0.6)
    for table_name, table in tables.items():
        for k, v in table.items():
            cls = v.get('armorClass') or 'chain'
            info = CLASS_INFO[cls]
            t = max(0, v.get('tier', 1) - 1)
            v['armorClass'] = cls
            v['subclass'] = info['subclass']
            v['armorType'] = SLOT_TYPE[table_name]
            v['subtype'] = v['displayName'].split()[-1]
            v['weight'] = round(info['weight'] * (1.0 if table_name == 'armor' else 0.4), 1)
            v['resistances'] = {e: round(r * (1 + t * 0.35) * (1 if table_name == 'armor' else 0.4)) for e, r in info['res'].items()}
            v['requirements'] = {a: max(1, round(3 + t * 3)) for a in info['attrs']}
            v['attributeScaling'] = {a: ('A' if i == 0 else 'C') for i, a in enumerate(info['attrs'])}
            rnd3 = random.Random('armor:' + k)
            mods = dict(v.get('mods') or {})
            for _ in range(1 + (t >= 5)):
                stat = rnd3.choice(SUBS)
                mods[stat] = mods.get(stat, 0) + max(1, round(SUB_SCALE[stat] * (t + 2) * (1 if table_name == 'armor' else 0.5)))
            v['mods'] = mods
    for k, v in shields.items():
        t = max(0, v.get('tier', 1) - 1)
        v.update(subclass='Shield', armorType='Off-Hand', subtype=v['displayName'].split()[-2] if len(v['displayName'].split()) > 2 else 'Shield',
                 weight=2, resistances=dict(physical=round(5 * (1 + t * 0.35)), magic=round(2 * (1 + t * 0.35))),
                 requirements={'STR': max(1, round(3 + t * 3))}, attributeScaling={'STR': 'B'},
                 mods={'block': max(1, round(1 + t * 0.8))})

    # accessories: cloak, belt, amulet, ring (stat bonuses rather than raw defence)
    cloaks, belts, amulets, rings = {}, {}, {}, {}
    ACC = [
        ('Cloak', cloaks, ['acb', 'dodge'], ['Cloak', 'Mantle', 'Shroud']),
        ('Belt', belts, ['hp', 'hit'], ['Belt', 'Girdle', 'Sash']),
        ('Amulet', amulets, ['mp', 'resist', 'heal'], ['Amulet', 'Talisman', 'Pendant']),
        ('Ring', rings, ['crit', 'dmg', 'leech', 'haste'], ['Ring', 'Band', 'Signet']),
    ]
    SCALE = dict(acb=0.6, dodge=0.5, hp=6, hit=0.8, mp=4, resist=0.8, heal=2, crit=0.5, dmg=1.5, leech=0.3, haste=0.6)
    for t, (prefixes, power, cost, lvl) in enumerate(TIERS):
        for kind, table, stats, nouns in ACC:
            for v in range(2):
                stat = stats[(t + v) % len(stats)]
                name = f'{prefixes[(v + 2) % len(prefixes)]} {nouns[(t + v) % len(nouns)]}'
                k = key_of(name + ' ' + kind) if key_of(name) in table else key_of(name)
                amount = max(1, round(SCALE[stat] * (t + 2)))
                table[k] = dict(displayName=name, defense=1 if kind == 'Cloak' else 0, baseCost=round(cost * 0.5), tier=t + 1,
                                level=lvl, mods={stat: amount})
    sets = {sid: dict(name=sname, two=b2, four=b4) for sid, sname, t, pieces, b2, b4 in ARMOR_SETS}
    out = dict(weapons=weapons, armor=armor, shields=shields, helms=helms, gauntlets=gauntlets, greaves=greaves,
               cloaks=cloaks, belts=belts, amulets=amulets, rings=rings, sets=sets)
    json.dump(out, open(os.path.join(RES, 'equipment.json'), 'w'), indent=1)
    print('gear: weapons', len(weapons), 'armor', len(armor), 'shields', len(shields), 'helms', len(helms),
          'gauntlets', len(gauntlets), 'greaves', len(greaves), 'sets', len(sets),
          'accessories', len(cloaks) + len(belts) + len(amulets) + len(rings))


if __name__ == '__main__':
    build_monsters()
    build_equipment()
