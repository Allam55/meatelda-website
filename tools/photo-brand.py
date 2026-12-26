#!/usr/bin/env python3
"""Prepare a photo for the website: crop it, give it more light, put the MEATELDA logo on it, drop all metadata.

    python tools/photo-brand.py <photo> <name> [--box x0,y0,x1,y1] [--light 0.86]

box   = the part to keep, as fractions of the picture (0,0,1,1 = all of it)
light = below 1 is brighter, above 1 is darker
Writes design/photos/<name>.jpg. Then add <name> to JOBS in tools/photo-build.py and run that script.
Only crop and light change; nothing is painted over. Needs Pillow (pip install pillow).
"""
import argparse
import os

from PIL import Image, ImageDraw, ImageEnhance, ImageOps

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LOGO = os.path.join(ROOT, 'src', 'assets', 'img', 'brand', 'logo-horizontal-on-dark.png')


def plate(width):
    """The gold logo on a small dark plate, `width` pixels wide."""
    logo = Image.open(LOGO).convert('RGBA')
    logo = logo.crop(logo.getbbox())
    pad = round(width * 0.07)
    logo = logo.resize((width - 2 * pad, round((width - 2 * pad) * logo.height / logo.width)), Image.LANCZOS)
    size = (width, logo.height + 2 * round(pad * 0.85))
    big = Image.new('RGBA', (size[0] * 4, size[1] * 4))
    ImageDraw.Draw(big).rounded_rectangle((0, 0, size[0] * 4 - 1, size[1] * 4 - 1), radius=16, fill=(17, 14, 12, 214))
    out = big.resize(size, Image.LANCZOS)
    out.alpha_composite(logo, (pad, round(pad * 0.85)))
    return out


def main():
    a = argparse.ArgumentParser()
    a.add_argument('photo')
    a.add_argument('name')
    a.add_argument('--box', default='0,0,1,1')
    a.add_argument('--light', type=float, default=0.86)
    a = a.parse_args()
    im = ImageOps.exif_transpose(Image.open(a.photo)).convert('RGB')
    b = [float(v) for v in a.box.split(',')]
    im = im.crop(tuple(round(v * im.size[i % 2]) for i, v in enumerate(b)))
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
