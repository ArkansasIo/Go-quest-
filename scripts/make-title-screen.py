#!/usr/bin/env python3
"""
Builds the title screen and menu backdrop from the painted key art.

    python3 scripts/make-title-screen.py

Reads  art_source/aelmoor/title_screen_source.png (16:9 key art, any size)
Writes public/res/aelmoor/title_screen.png  1200x800, the painted menu buttons softened so the
                                             game can draw live, selectable ones in their place
       public/res/aelmoor/menu_bg.png       1200x800, the logo and buttons frosted over, behind
                                             the account, realm, start-menu and hero-creation panels
Needs Pillow.
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'art_source/aelmoor/title_screen_source.png'
OUT = ROOT / 'public/res/aelmoor'
W, H = 1200, 800
# how far in from the left to start the 3:2 crop, as a fraction of the source width; keeps the
# knight's cloak on the left and the eclipse on the right
CROP_LEFT = 170 / 1672


def cover(img: Image.Image) -> Image.Image:
    sw, sh = img.size
    cw = round(W * sh / H)
    left = min(round(CROP_LEFT * sw), sw - cw)
    return img.crop((left, 0, left + cw, sh)).resize((W, H), Image.LANCZOS)


def soften(img: Image.Image, box: tuple[int, int, int, int], feather: int, blur: int, dim: float) -> Image.Image:
    """Blurs and darkens a rectangle of the picture, fading out over `feather` pixels."""
    mask = Image.new('L', img.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle(box, radius=feather, fill=255)
    mask = mask.filter(ImageFilter.GaussianBlur(feather / 2))
    soft = ImageEnhance.Brightness(img.filter(ImageFilter.GaussianBlur(blur))).enhance(dim)
    return Image.composite(soft, img, mask)


def main() -> None:
    art = cover(Image.open(SRC).convert('RGB'))
    # the four painted buttons and the arrow beside NEW GAME (canvas pixels, see TitleScreenState)
    title = soften(art, (724, 494, 1050, 700), feather=18, blur=9, dim=0.78)
    title.save(OUT / 'title_screen.png', optimize=True)
    # logo and buttons frosted: the right-hand side where the menu panels sit
    menu = soften(art, (560, 190, 1240, 770), feather=70, blur=16, dim=0.5)
    menu.save(OUT / 'menu_bg.png', optimize=True)
    print('wrote', OUT / 'title_screen.png', 'and', OUT / 'menu_bg.png')


if __name__ == '__main__':
    main()
