#!/usr/bin/env python3
"""Web versions of the brand photos.

    python tools/photo-build.py [name ...]     only these photos; without names all of them

Sources live in design/photos/ (kept in the repository, never published). For every photo listed in JOBS this
writes src/assets/img/photo/<name>-<width>.{avif,webp,jpg} and records sizes plus a tiny blurred placeholder in
src/data/photos.json, which the page templates read. Needs Pillow with AVIF and WebP (pip install pillow).
"""
import base64
import io
import json
import os
import sys
from concurrent.futures import ThreadPoolExecutor

from PIL import Image, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'design', 'photos')
OUT = os.path.join(ROOT, 'src', 'assets', 'img', 'photo')
DATA = os.path.join(ROOT, 'src', 'data', 'photos.json')

# name -> (source file, output widths[, the part to keep: left, top, right, bottom in pixels])
JOBS = {
    'hero-trays': ('hero-trays.jpg', [640, 960, 1280, 1536]),
    'cold-room': ('cold-room.jpg', [480, 768, 1152]),
    'cold-room-rows': ('cold-room-rows.jpg', [480, 768, 1152]),
    'cold-room-close': ('cold-room-close.jpg', [480, 768, 1152]),
    'cold-room-aisle': ('cold-room-aisle.jpg', [480, 768]),
    'cold-room-aisle-low': ('cold-room-aisle.jpg', [768], (0, 300, 768, 1024)),  # without the ceiling: the tall lamb card on computers
    'slaughterhouse-outside': ('slaughterhouse-outside.jpg', [480, 668]),
    'slaughterhouse-yard': ('slaughterhouse-yard.jpg', [480, 768, 1167]),
    'wrapped-cold-room': ('wrapped-cold-room.jpg', [480, 768, 1152, 1488]),
    'wrapped-labelled': ('wrapped-labelled.jpg', [480, 768, 986]),
    'wrapped-cooling': ('wrapped-cooling.jpg', [480, 768, 948]),
    'wrapped-row': ('wrapped-row.jpg', [480, 768, 951]),
    'wrapped-side': ('wrapped-side.jpg', [480, 768, 969]),
    'wrapped-rails': ('wrapped-rails.jpg', [480, 768, 960]),
    'wrapped-close': ('wrapped-close.jpg', [480, 768, 983]),
    'fresh-row': ('fresh-row.jpg', [480, 768, 960]),
    'fresh-close': ('fresh-close.jpg', [480, 768, 960]),
    'slaughterhouse-hall': ('slaughterhouse-hall.jpg', [480, 768, 1200]),
    'slaughterhouse-dock': ('slaughterhouse-dock.jpg', [480, 768, 1075]),
    'slaughterhouse-building': ('slaughterhouse-building.jpg', [480, 768, 1152]),
    'slaughterhouse-drive': ('slaughterhouse-drive.jpg', [480, 768, 1152, 1376]),
}


def build(name):
    src, widths, *part = JOBS[name]
    im = Image.open(os.path.join(SRC, src)).convert('RGB')
    if part:
        im = im.crop(part[0])
    widths = [w for w in widths if w <= im.width]
    for w in widths:
        h = round(im.height * w / im.width)
        r = im if w == im.width else im.resize((w, h), Image.LANCZOS)
        r = r.filter(ImageFilter.UnsharpMask(radius=1.0, percent=35, threshold=2))  # restore crispness after scaling
        base = os.path.join(OUT, f'{name}-{w}')
        r.save(base + '.avif', quality=55, speed=4)
        r.save(base + '.webp', quality=78, method=6)
        r.save(base + '.jpg', quality=80, optimize=True, progressive=True)
        sizes = {ext: os.path.getsize(base + '.' + ext) // 1024 for ext in ('avif', 'webp', 'jpg')}
        print(f'{name}-{w}: {sizes} KB')
    tiny = im.resize((32, round(32 * im.height / im.width)), Image.LANCZOS).filter(ImageFilter.GaussianBlur(1.2))
    buf = io.BytesIO()
    tiny.save(buf, 'WEBP', quality=40)
    return {'w': im.width, 'h': im.height, 'widths': widths, 'lqip': 'data:image/webp;base64,' + base64.b64encode(buf.getvalue()).decode()}


def main():
    os.makedirs(OUT, exist_ok=True)
    names = sys.argv[1:] or list(JOBS)
    for n in names:
        if n not in JOBS:
            raise SystemExit(f'{n}: not in JOBS')
    meta = json.load(open(DATA, encoding='utf-8')) if os.path.exists(DATA) else {}
    with ThreadPoolExecutor(4) as pool:
        meta.update(zip(names, pool.map(build, names)))
    with open(DATA, 'w', encoding='utf-8', newline='\n') as f:
        json.dump({n: meta[n] for n in JOBS if n in meta}, f, indent=1)
        f.write('\n')
    print('wrote', os.path.relpath(DATA, ROOT))


if __name__ == '__main__':
    main()
