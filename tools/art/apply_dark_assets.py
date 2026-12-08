"""
Puts the dark-fantasy painted art (art_source/dark/*.jpg) into the game.

    python3 tools/art/apply_art_pack.py && python3 tools/art/apply_dark_assets.py

Run it after apply_art_pack.py: the painted bag pictures replace some of the pack's.

Foes:  public/res/foes_hd.webp + foes_hd.json - every enemy and boss as painted art, from the 23
       creatures of art_source/dark/monsters.jpg, recoloured into families. Loaded at full
       resolution (src/app/dw/hdFoes.ts); hit flashes are made in the browser.

Icons: public/res/items/<icon>.png - bag pictures for weapon classes and trinkets, from items.jpg
       and weapons.jpg (helms, gauntlets, greaves, body armour, shields and cloaks keep theirs).

Scenes: public/res/aelmoor/scenes/<name>.jpg - 16:9 illustrations for the prologue and cutscenes;
        public/res/aelmoor/loading_bg.jpg - the loading screen.
Window: public/res/aelmoor/ui/window_frame.png + window_crest.png - the ornate frame of menus.
Frames: public/res/aelmoor/ui/rarity_<tier>.png - the painted rarity borders around bag items.

Needs Pillow (with WebP), numpy and scipy. Deterministic.
"""
import json
import os
import sys

from PIL import Image

sys.path.insert(0, os.path.dirname(__file__))
from apply_art_pack import pack, recolor  # noqa: E402
from cutout import cutout  # noqa: E402

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
DARK = os.path.join(ROOT, 'art_source', 'dark')
RES = os.path.join(ROOT, 'public', 'res')

# ------------------------------------------------------------------ the creatures on the sheet

# name: (box on monsters.jpg, height on screen in pixels)
CREATURES = {
    'wolf': ((36, 232, 182, 304), 120), 'skeleton': ((206, 174, 284, 251), 150), 'goblin': ((462, 174, 548, 254), 150),
    'orc': ((375, 247, 473, 321), 150), 'spider': ((578, 174, 723, 257), 130), 'imp': ((754, 166, 913, 248), 140),
    'ghost': ((938, 168, 1029, 243), 150), 'knight': ((1114, 176, 1204, 307), 190), 'knight_shield': ((1203, 176, 1274, 307), 190),
    'demon': ((1299, 170, 1460, 259), 160),
    'death_knight': ((88, 472, 172, 618), 200), 'void_beast': ((230, 457, 404, 613), 190), 'blood_fiend': ((425, 468, 587, 613), 190),
    'construct': ((597, 466, 704, 621), 210), 'shadow_dragon': ((947, 468, 1042, 618), 200), 'abyssal_hound': ((1050, 468, 1166, 618), 190),
    'cursed_golem': ((1273, 460, 1474, 618), 210),
    'voralthax': ((26, 660, 284, 903), 260), 'zalthoris': ((278, 655, 496, 903), 260), 'malthazor': ((498, 664, 768, 903), 260),
    'seraphon': ((766, 664, 975, 903), 260), 'lilithrax': ((985, 655, 1230, 903), 260), 'gorgonax': ((1224, 660, 1474, 903), 260),
}

# enemy atlas id -> (creature, target hue or None, saturation, brightness, height scale)
FOES = {
    # oozes: the void beast's writhing mass
    'Slime': ('void_beast', 180, 1, 1.15, 0.6), 'RedSlime': ('void_beast', 5, 1, 1.1, 0.6), 'MetalSlime': ('void_beast', None, 0.1, 1.4, 0.6),
    'BogOoze': ('void_beast', 85, 0.8, 0.9, 0.7), 'TideOoze': ('void_beast', 175, 1, 1.05, 0.7), 'MagmaOoze': ('void_beast', 20, 1.2, 1.2, 0.7),
    'RimeOoze': ('void_beast', 200, 0.4, 1.4, 0.7), 'JungleOoze': ('void_beast', 120, 1, 1, 0.7), 'CrystalOoze': ('void_beast', 300, 1, 1.15, 0.75),
    'DuskOoze': ('void_beast', None, 1, 0.9, 0.8),
    # wisps and shades: the spectral ghost
    'Drakee': ('ghost', 40, 1, 1.15, 0.8), 'Magidrakee': ('ghost', 195, 1, 1.1, 0.85), 'Drakeema': ('ghost', 110, 0.9, 1, 0.85),
    'MireWisp': ('ghost', 95, 0.7, 0.85, 0.85), 'StormWisp': ('ghost', 215, 1.2, 1.2, 0.9), 'Droll': ('ghost', None, 1, 1, 1),
    'Drollmagi': ('ghost', 320, 1, 1, 1.05), 'SaltShade': ('ghost', None, 0.2, 1.3, 1), 'Mourner': ('ghost', 220, 0.9, 1, 1),
    'SnowWraith': ('ghost', 200, 0.4, 1.3, 1.05),
    # goblins and orcs
    'Ghost': ('goblin', None, 1, 1, 1), 'Poltergeist': ('goblin', 280, 0.7, 1, 1), 'CragGoblin': ('goblin', None, 0.3, 1, 1),
    'Specter': ('orc', None, 1, 1, 1.05), 'Wrecker': ('orc', 210, 0.8, 1, 1.05), 'KingGruk': ('orc', 45, 1.3, 1.1, 1.25),
    'CaptainVerra': ('orc', 175, 0.9, 1.05, 1.25),
    # skeletons and the dead
    'Magician': ('skeleton', None, 1, 1, 1), 'Skeleton': ('skeleton', None, 0.7, 1.1, 1), 'Warlock': ('skeleton', 270, 0.6, 1, 1.05),
    'Wraith': ('skeleton', None, 0.3, 1.25, 1.05), 'Mummy': ('skeleton', 40, 0.4, 1.2, 1.05), 'Deckhand': ('skeleton', 175, 0.6, 0.95, 1),
    # stingers: the venomous spider
    'Scorpion': ('spider', 0, 1, 1, 1), 'MetalScorpion': ('spider', None, 0.1, 1.3, 1), 'RogueScorpion': ('spider', 175, 0.9, 1, 1),
    'DuneStinger': ('spider', 38, 0.8, 1.15, 1), 'FlameStinger': ('spider', 22, 1.2, 1.15, 1), 'TempleStinger': ('spider', 48, 1.1, 1.2, 1.1),
    # imps and sprites
    'Druin': ('imp', 105, 0.9, 1, 1), 'ThornSprite': ('imp', 110, 1, 1.1, 1), 'Salamander': ('imp', 25, 1.2, 1.1, 1.05),
    'Druinlord': ('demon', 100, 0.9, 1, 1.05), 'VineHorror': ('void_beast', 105, 1, 0.95, 0.9),
    # wolves and hounds
    'Wolf': ('wolf', None, 1, 1.3, 1), 'Wolflord': ('wolf', 20, 0.6, 1.2, 1.1), 'Werewolf': ('wolf', 200, 0.5, 1.4, 1.15),
    'BriarHound': ('wolf', 80, 0.5, 1.2, 1), 'AshHound': ('wolf', 15, 0.6, 1.0, 1.05), 'FrostWolf': ('wolf', 205, 0.7, 1.5, 1.05),
    'GraveHound': ('abyssal_hound', 280, 0.5, 0.9, 0.85), 'DuskHound': ('abyssal_hound', None, 1, 1, 0.9),
    'Glassfang': ('abyssal_hound', 185, 1, 1.25, 0.9), 'Raptor': ('abyssal_hound', 100, 1, 1.05, 0.85),
    # knights
    'Knight': ('knight_shield', None, 1, 1.2, 0.95), 'AxeKnight': ('knight', None, 1, 1.2, 0.95), 'ArmoredKnight': ('knight_shield', 42, 0.9, 1.3, 1),
    'MirrorKnight': ('knight', None, 0.2, 1.6, 1), 'Courtier': ('knight', 320, 0.8, 1.1, 0.95),
    'WraithKnight': ('death_knight', 130, 0.6, 1, 1), 'CryptKnight': ('death_knight', 35, 0.5, 1.05, 1), 'BarrowWight': ('death_knight', 150, 0.4, 1, 1),
    'DemonKnight': ('death_knight', None, 1.1, 1, 1), 'ShadeKnight': ('death_knight', None, 1.1, 1, 1), 'NightKnight': ('death_knight', 225, 1, 1.05, 1.05),
    'IceWarden': ('death_knight', 195, 1, 1.3, 1.05),
    # wyrms and drakes
    'Wyvern': ('shadow_dragon', 40, 0.7, 1.2, 0.95), 'Magiwyvern': ('shadow_dragon', 28, 1, 1.2, 1), 'Starwyvern': ('shadow_dragon', 48, 1.2, 1.3, 1.05),
    'SnowSerpent': ('shadow_dragon', 205, 0.4, 1.4, 1), 'CoralSerpent': ('shadow_dragon', 350, 0.8, 1.25, 1), 'WinterWyrm': ('shadow_dragon', 200, 0.5, 1.4, 1.1),
    'PrismWyrm': ('shadow_dragon', 300, 1, 1.25, 1.1), 'Shadowwyrm': ('shadow_dragon', None, 1, 1, 1.15),
    'GreenDragon': ('blood_fiend', 110, 0.9, 1, 1.05), 'BlueDragon': ('blood_fiend', 215, 1, 1.05, 1.1), 'RedDragon': ('blood_fiend', None, 1, 1, 1.15),
    # golems and colossi
    'Golem': ('construct', 15, 0.8, 1.1, 0.9), 'Goldman': ('construct', 45, 1.3, 1.25, 0.95), 'Stoneman': ('construct', None, 0.15, 1.2, 1),
    'ForgeGolem': ('cursed_golem', 15, 1.1, 1, 0.9), 'IdolGuard': ('construct', 40, 1, 1.15, 0.95), 'Sentinel': ('cursed_golem', 190, 1, 1.15, 0.95),
    'FrostTroll': ('construct', 200, 0.6, 1.3, 0.95), 'Eclipse': ('cursed_golem', None, 1, 0.9, 1.05),
    # casters: the archlich
    'Wizard': ('zalthoris', None, 1, 1, 0.75), 'LichAcolyte': ('zalthoris', 150, 0.8, 1, 0.72), 'FenHag': ('zalthoris', 100, 0.8, 1, 0.72),
    'Shaman': ('zalthoris', 270, 0.9, 0.95, 0.72), 'EmberSmith': ('zalthoris', 15, 1.1, 1.05, 0.72), 'GrandmaSilt': ('zalthoris', 35, 0.5, 1.05, 0.85),
    'Isvara': ('zalthoris', 195, 1, 1.2, 0.95), 'VaelMorrow': ('zalthoris', None, 1.1, 1, 1),
    # bosses and great foes
    'BoneColossus': ('gorgonax', 40, 0.3, 1.3, 0.95), 'OldIdol': ('gorgonax', 45, 1.2, 1.2, 0.95), 'Gloomlord': ('malthazor', 275, 1, 0.95, 0.95),
    'Pyrrhax': ('malthazor', None, 1.1, 1.1, 1), 'Khalvorn': ('voralthax', 10, 1, 1, 0.95), 'DuneDevourer': ('voralthax', 35, 0.7, 1.2, 0.95),
    'Briarqueen': ('lilithrax', 110, 0.8, 1, 0.95), 'Serrin': ('lilithrax', None, 1, 1.05, 1),
    'Dragonlord': ('seraphon', None, 1, 1, 1), 'DuskKing': ('seraphon', None, 1, 1.05, 1),
    'DragonlordForm2': ('voralthax', None, 1.1, 1.05, 1.05), 'DuskKingUnbound': ('voralthax', None, 1.15, 1.1, 1.05),
}


def build_foes():
    atlas = json.load(open(os.path.join(RES, 'enemyAtlas.json')))
    ids = [i['id'] for i in atlas['images'] if not i['id'].endswith('_damaged')]
    missing = [i for i in ids if i not in FOES]
    if missing:
        raise SystemExit(f'no painted art for: {missing}')
    src = os.path.join(DARK, 'monsters.jpg')
    bases = {name: cutout(src, box) for name, (box, _) in CREATURES.items()}
    images = {}
    for eid in ids:
        name, hue, sat, val, size = FOES[eid]
        im = recolor(bases[name], hue, sat, val)
        h = round(CREATURES[name][1] * size)
        images[eid] = im.resize((max(1, round(im.width * h / im.height)), h), Image.LANCZOS)
    sheet, pos = pack(images, width=2048)
    sheet.save(os.path.join(RES, 'foes_hd.webp'), quality=86, method=6)
    with open(os.path.join(RES, 'foes_hd.json'), 'w') as f:
        json.dump({k: list(pos[k]) for k in ids}, f, indent=0)
        f.write('\n')
    return len(ids), sheet.size


# ------------------------------------------------------------------ bag pictures

# icon id -> (sheet, box, turn upright)
ICONS = {
    'supply': ('items', (178, 21, 232, 96), False), 'gem': ('items', (476, 728, 528, 784), False),
    'material': ('items', (282, 398, 350, 442), False), 'boonstone': ('items', (285, 441, 343, 495), False),
    'rune': ('items', (180, 623, 238, 677), False),
    'ring': ('weapons', (23, 868, 65, 917), False), 'amulet': ('weapons', (229, 868, 265, 970), False),
    'belt': ('weapons', (473, 865, 602, 914), False),
    'weapon_straight_sword': ('weapons', (468, 183, 532, 252), True), 'weapon_greatsword': ('weapons', (1068, 53, 1142, 207), False),
    'weapon_colossal_sword': ('weapons', (1293, 53, 1372, 207), False), 'weapon_katana': ('weapons', (908, 178, 962, 252), True),
    'weapon_curved_sword': ('weapons', (1018, 178, 1092, 252), True), 'weapon_thrusting_sword': ('weapons', (783, 258, 877, 332), True),
    'weapon_twinblade': ('weapons', (1258, 178, 1322, 252), True), 'weapon_dagger': ('weapons', (248, 258, 317, 332), True),
    'weapon_axe': ('weapons', (153, 338, 222, 452), False), 'weapon_greataxe': ('weapons', (318, 338, 387, 452), False),
    'weapon_hammer': ('weapons', (403, 338, 472, 452), False), 'weapon_great_hammer': ('weapons', (478, 338, 552, 452), False),
    'weapon_flail': ('weapons', (153, 473, 212, 537), False), 'weapon_spear': ('weapons', (598, 253, 672, 332), True),
    'weapon_staff': ('weapons', (1093, 338, 1142, 452), False), 'weapon_sacred_seal': ('weapons', (1023, 473, 1087, 537), False),
    'weapon_bow': ('weapons', (718, 338, 792, 452), False), 'weapon_crossbow': ('weapons', (568, 473, 652, 542), True),
    'weapon_halberd': ('weapons', (943, 338, 987, 452), False),
}
ICON_PX = 6  # canvas pixels per pixel of the item's 16-pixel squares


def build_icons():
    from cutout import cutout as cut
    done = []
    for icon, (sheet, box, turn) in ICONS.items():
        im = cut(os.path.join(DARK, sheet + '.jpg'), box, thresh=34, aura=0.0, fill=False)
        if turn:
            im = im.rotate(45, resample=Image.BICUBIC, expand=True)
            im = im.crop(im.getbbox())
        w, h = (16, 48) if icon.startswith('weapon_') else (32, 16) if icon == 'belt' else (16, 16)
        cw, ch = w * ICON_PX, h * ICON_PX
        s = min(cw * 0.92 / im.width, ch * 0.92 / im.height)
        im = im.resize((max(1, round(im.width * s)), max(1, round(im.height * s))), Image.LANCZOS)
        out = Image.new('RGBA', (cw, ch), (0, 0, 0, 0))
        out.alpha_composite(im, ((cw - im.width) // 2, (ch - im.height) // 2))
        out.save(os.path.join(RES, 'items', icon + '.png'), optimize=True)
        done.append(icon)
    return done


# ------------------------------------------------------------------ rarity frames

# frame name -> (box on items.jpg, recolour hue or None)
FRAMES = {
    'common': ((29, 885, 111, 967), None), 'uncommon': ((126, 885, 208, 967), None), 'rare': ((225, 885, 306, 967), None),
    'epic': ((322, 885, 404, 967), None), 'legendary': ((420, 885, 502, 967), None), 'mythic': ((420, 885, 502, 967), 358),
}


def build_frames():
    out = os.path.join(RES, 'aelmoor', 'ui')
    os.makedirs(out, exist_ok=True)
    sheet = Image.open(os.path.join(DARK, 'items.jpg')).convert('RGBA')
    for name, (box, hue) in FRAMES.items():
        im = sheet.crop(box).resize((84, 84), Image.LANCZOS)
        if hue is not None:
            im = recolor(im, hue, 1.3, 1.0)
        im.save(os.path.join(out, f'rarity_{name}.png'), optimize=True)
    return len(FRAMES)


# ------------------------------------------------------------------ window frame

def build_window_frame():
    """A stretchable frame (136 px: 48 px corners, 40 px edges) from the style sheet's window frame,
    built from its bottom-left corner so no corner carries a close button; and its crest."""
    from cutout import cutout as cut
    st = Image.open(os.path.join(DARK, 'style.jpg')).convert('RGBA')
    corner = st.crop((24, 604, 72, 652))
    left = st.crop((24, 540, 72, 580))
    bottom = st.crop((100, 604, 140, 652))
    centre = st.crop((90, 540, 130, 580))
    T = Image.Transpose
    f = Image.new('RGBA', (136, 136))
    f.paste(corner, (0, 88))
    f.paste(corner.transpose(T.FLIP_LEFT_RIGHT), (88, 88))
    f.paste(corner.transpose(T.FLIP_TOP_BOTTOM), (0, 0))
    f.paste(corner.transpose(T.ROTATE_180), (88, 0))
    f.paste(left, (0, 48))
    f.paste(left.transpose(T.FLIP_LEFT_RIGHT), (88, 48))
    f.paste(bottom, (48, 88))
    f.paste(bottom.transpose(T.FLIP_TOP_BOTTOM), (48, 0))
    f.paste(centre, (48, 48))
    out = os.path.join(RES, 'aelmoor', 'ui')
    os.makedirs(out, exist_ok=True)
    f.save(os.path.join(out, 'window_frame.png'), optimize=True)
    cut(os.path.join(DARK, 'style.jpg'), (137, 466, 210, 524), thresh=40, aura=0.0, fill=False).save(
        os.path.join(out, 'window_crest.png'), optimize=True)
    return 2


# ------------------------------------------------------------------ cutscene and loading art

SCENE_W, SCENE_H = 1280, 720


def compose_figure(fig: Image.Image) -> Image.Image:
    """A figure (or group) on a 16:9 stage: its own picture, enlarged, blurred and darkened behind it."""
    from PIL import ImageEnhance, ImageFilter
    fig = fig.convert('RGB')
    s = max(SCENE_W / fig.width, SCENE_H / fig.height)
    bg = fig.resize((round(fig.width * s), round(fig.height * s)), Image.LANCZOS)
    bg = bg.crop(((bg.width - SCENE_W) // 2, (bg.height - SCENE_H) // 2, (bg.width + SCENE_W) // 2, (bg.height + SCENE_H) // 2))
    bg = ImageEnhance.Brightness(bg.filter(ImageFilter.GaussianBlur(26))).enhance(0.45)
    s = min(SCENE_W * 0.96 / fig.width, SCENE_H * 0.94 / fig.height)
    fg = fig.resize((round(fig.width * s), round(fig.height * s)), Image.LANCZOS)
    # feather the figure's edges into the backdrop
    mask = Image.new('L', fg.size, 0)
    from PIL import ImageDraw
    ImageDraw.Draw(mask).rectangle((18, 18, fg.width - 18, fg.height - 18), fill=255)
    mask = mask.filter(ImageFilter.GaussianBlur(14))
    bg.paste(fg, ((SCENE_W - fg.width) // 2, (SCENE_H - fg.height) // 2), mask)
    return bg


def cover(img: Image.Image, box=None) -> Image.Image:
    img = img.convert('RGB')
    if box:
        img = img.crop(box)
    s = max(SCENE_W / img.width, SCENE_H / img.height)
    img = img.resize((round(img.width * s), round(img.height * s)), Image.LANCZOS)
    return img.crop(((img.width - SCENE_W) // 2, (img.height - SCENE_H) // 2, (img.width + SCENE_W) // 2, (img.height + SCENE_H) // 2))


def build_scenes():
    key = Image.open(os.path.join(ROOT, 'art_source', 'aelmoor', 'title_screen_source.png'))
    classes = Image.open(os.path.join(DARK, 'classes.jpg'))
    monsters = Image.open(os.path.join(DARK, 'monsters.jpg'))
    scenes = {
        'world': cover(key, (0, 0, 930, 523)),            # ruins, the burning tree and the citadel (clear of the logo)
        'citadel': cover(key, (380, 0, 1020, 360)),
        'lantern': cover(key, (20, 250, 900, 745)),       # the knight and the last lantern
        'wardens': compose_figure(classes.crop((20, 150, 1480, 705))),
        'dusk_king': compose_figure(monsters.crop((766, 664, 975, 903))),
        'tyrants': compose_figure(monsters.crop((14, 664, 771, 903))),
        'tower': compose_figure(monsters.crop((278, 655, 496, 903))),
        'army': compose_figure(monsters.crop((20, 470, 590, 618))),
    }
    out = os.path.join(RES, 'aelmoor', 'scenes')
    os.makedirs(out, exist_ok=True)
    for name, im in scenes.items():
        im.save(os.path.join(out, name + '.jpg'), quality=84, optimize=True, progressive=True)
    # the loading screen: the six heroes, darkened, small enough to arrive first
    from PIL import ImageEnhance
    load = ImageEnhance.Brightness(cover(classes, (20, 185, 1480, 705)).resize((960, 540), Image.LANCZOS)).enhance(0.7)
    load.save(os.path.join(RES, 'aelmoor', 'loading_bg.jpg'), quality=78, optimize=True, progressive=True)
    return sorted(scenes)


def main():
    n, size = build_foes()
    print(f'foes: {n} painted, foes_hd.webp {size[0]}x{size[1]}')
    print('icons:', len(build_icons()))
    print('rarity frames:', build_frames())
    print('window frame:', build_window_frame())
    print('scenes:', build_scenes())


if __name__ == '__main__':
    main()
