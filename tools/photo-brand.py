#!/usr/bin/env python3
"""Prepare a photo for the website: straighten and crop it, give it more light, put the MEATELDA logo on it, drop all metadata.

    python tools/photo-brand.py <photo> <name> [--turn -21] [--box x0,y0,x1,y1] [--light 0.86] [--neutral 0.7] [--labels 11] [--width 960]

turn    = straighten a photo taken with a tilted phone, in degrees (+ turns it to the left, - to the right)
box     = the part to keep, as fractions of the (turned) picture (0,0,1,1 = all of it)
light   = below 1 is brighter, above 1 is darker
neutral = take out a green or yellow tint, 0 (not at all) to 1 (completely)
labels  = make the writing on yellow labels unreadable: they name other companies and codes. The number is the height of the largest
          letters plus the gap between two lines, in pixels
width   = enlarge a small photo to this width, so that it fills the screen when it is opened (the logo stays sharp)
Writes design/photos/<name>.jpg. Then add <name> to JOBS in tools/photo-build.py and run that script.
Apart from the writing on labels nothing is painted over: meat and rooms stay as they are. Needs Pillow (pip install pillow).
"""
import argparse
import os

from PIL import Image, ImageChops, ImageDraw, ImageEnhance, ImageFilter, ImageOps

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LOGO = os.path.join(ROOT, 'src', 'assets', 'img', 'brand', 'logo-horizontal-on-dark.png')


def plate(width):
    """The gold logo on a small dark red plate, `width` pixels wide."""
    logo = Image.open(LOGO).convert('RGBA')
    logo = logo.crop(logo.getbbox())
    pad = round(width * 0.07)
    logo = logo.resize((width - 2 * pad, round((width - 2 * pad) * logo.height / logo.width)), Image.LANCZOS)
    size = (width, logo.height + 2 * round(pad * 0.85))
    big = Image.new('RGBA', (size[0] * 4, size[1] * 4))
    ImageDraw.Draw(big).rounded_rectangle((0, 0, size[0] * 4 - 1, size[1] * 4 - 1), radius=16, fill=(46, 1, 14, 244))
    out = big.resize(size, Image.LANCZOS)
    out.alpha_composite(logo, (pad, round(pad * 0.85)))
    return out


def odd(n):
    return max(3, int(n) | 1)


def plain_labels(im, size):
    """Yellow labels without their writing: only what is printed on the yellow goes. The label keeps its colour, folds and shadows,
    strings and cloth in front of it stay, and two labels side by side stay two."""
    def where(band, test):
        return band.point([255 if test(i) else 0 for i in range(256)])
    hue, sat, val = im.convert('HSV').split()
    yellow = ImageChops.multiply(ImageChops.multiply(where(hue, lambda i: 33 <= i <= 54), where(sat, lambda i: i > 115)), where(val, lambda i: i > 70))
    yellow = yellow.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.MaxFilter(3))  # no single points
    area = yellow.filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.MinFilter(5))  # with the thin strokes inside ...
    around = ImageOps.expand(area, 1, 0)
    ImageDraw.floodfill(around, (0, 0), 128)
    area = ImageChops.lighter(area, where(around.crop((1, 1, im.width + 1, im.height + 1)), lambda i: i == 0))  # ... and the larger letters
    # the colour of the label, taken from its yellow only: red and green as bright as between the letters, blue on average
    only = Image.composite(im, Image.new('RGB', im.size), yellow)
    red, green, _ = (only.filter(ImageFilter.MaxFilter(odd(size))).filter(ImageFilter.MinFilter(odd(size)))
                     .filter(ImageFilter.MaxFilter(7)).filter(ImageFilter.GaussianBlur(size / 5)).split())
    mean = im.copy()
    mean.putalpha(yellow)
    blue = mean.convert('RGBa').filter(ImageFilter.GaussianBlur(size / 3)).convert('RGBA').getchannel('B')
    # strings and cloth in front of the label are white, so they have far more blue than the yellow
    more = ImageChops.subtract(im.getchannel('B'), blue)
    # in the shade a string has less blue, but unlike the letters it is not darker than the label
    light = where(ImageChops.subtract(green, im.getchannel('G')), lambda i: i < 12)
    sure = ImageChops.lighter(where(more, lambda i: i > 80), ImageChops.multiply(where(more, lambda i: i > 45), light))
    sure = ImageChops.multiply(sure, where(sure.filter(ImageFilter.BoxBlur(3)), lambda i: i > 32))  # no single points
    white = ImageChops.multiply(where(more, lambda i: i > 25), sure.filter(ImageFilter.MaxFilter(5)))
    area = ImageChops.multiply(area, ImageOps.invert(white))
    return Image.composite(Image.merge('RGB', (red, green, blue)), im, area.filter(ImageFilter.GaussianBlur(0.8)))


def neutral(im, amount):
    """The bright, nearly grey points (walls, cloth, lamps) become really grey."""
    pts = [p for _, p in im.resize((160, 120), Image.BOX).getcolors(20000) if sum(p) > 400 and max(p) - min(p) < 52]
    if len(pts) < 200:
        return im
    mean = [sum(p[i] for p in pts) / len(pts) for i in range(3)]
    grey = sum(mean) / 3
    gain = [1 + (grey / m - 1) * amount for m in mean]
    return im.point([min(255, round(i * g)) for g in gain for i in range(256)])


def main():
    a = argparse.ArgumentParser()
    a.add_argument('photo')
    a.add_argument('name')
    a.add_argument('--turn', type=float, default=0)
    a.add_argument('--box', default='0,0,1,1')
    a.add_argument('--light', type=float, default=0.86)
    a.add_argument('--neutral', type=float, default=0)
    a.add_argument('--labels', type=int, default=0)
    a.add_argument('--width', type=int, default=0)
    a = a.parse_args()
    im = ImageOps.exif_transpose(Image.open(a.photo)).convert('RGB')
    if a.labels:
        im = plain_labels(im, a.labels)
    full = Image.new('L', im.size, 255)
    if a.turn:
        im = im.rotate(a.turn, resample=Image.BICUBIC, expand=True)
        full = full.rotate(a.turn, resample=Image.BICUBIC, expand=True)
    b = [float(v) for v in a.box.split(',')]
    box = tuple(round(v * im.size[i % 2]) for i, v in enumerate(b))
    im = im.crop(box)
    if full.crop(box).getextrema()[0] < 250:
        raise SystemExit(f'{a.name}: the box reaches beyond the turned picture (empty corner)')
    if im.width < a.width:
        im = im.resize((a.width, round(im.height * a.width / im.width)), Image.LANCZOS)
    if a.neutral:
        im = neutral(im, a.neutral)
    im = im.point([min(255, round(255 * (i / 255) ** a.light)) for i in range(256)] * 3)
    im = ImageEnhance.Color(ImageEnhance.Contrast(im).enhance(1.05)).enhance(1.02)
    w = round(max(150, min(im.width * 0.23, 270)))
    m = round(im.width * 0.022)
    p = plate(w)
    im.paste(p, (m, im.height - p.height - m), p)
    clean = Image.new('RGB', im.size)  # a new picture: no camera data, no place, no original name
    clean.paste(im)
    out = os.path.join(ROOT, 'design', 'photos', a.name + '.jpg')
    clean.save(out, quality=94, subsampling=0, optimize=True)
    print(os.path.relpath(out, ROOT), clean.size)


if __name__ == '__main__':
    main()
