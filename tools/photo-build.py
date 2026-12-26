#!/usr/bin/env python3
"""Web versions of the brand photos.

    python tools/photo-build.py

Sources live in design/photos/ (kept in the repository, never published). For every photo listed in JOBS this
writes src/assets/img/photo/<name>-<width>.{avif,webp,jpg} and records sizes plus a tiny blurred placeholder in
src/data/photos.json, which the page templates read. Needs Pillow with AVIF and WebP (pip install pillow).
"""
import base64
import io
import json
import os

from PIL import Image, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'design', 'photos')
OUT = os.path.join(ROOT, 'src', 'assets', 'img', 'photo')
DATA = os.path.join(ROOT, 'src', 'data', 'photos.json')

# name -> (source file, output widths)
JOBS = {
    'hero-trays': ('hero-trays.jpg', [640, 960, 1280, 1536]),
    'cold-room': ('cold-room.jpg', [480, 768, 1152]),
    'cold-room-rows': ('cold-room-rows.jpg', [480, 768, 1152]),
    'cold-room-close': ('cold-room-close.jpg', [480, 768, 1152]),
    'cold-room-aisle': ('cold-room-aisle.jpg', [480, 768]),
    'partner-outside': ('partner-outside.jpg', [480, 668]),
    'partner-yard': ('partner-yard.jpg', [480, 768, 1167]),
}


def main():
    os.makedirs(OUT, exist_ok=True)
    meta = {}
    for name, (src, widths) in JOBS.items():
        im = Image.open(os.path.join(SRC, src)).convert('RGB')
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
        meta[name] = {'w': im.width, 'h': im.height, 'widths': widths,
                      'lqip': 'data:image/webp;base64,' + base64.b64encode(buf.getvalue()).decode()}
    with open(DATA, 'w', encoding='utf-8', newline='\n') as f:
        json.dump(meta, f, indent=1)
        f.write('\n')
    print('wrote', os.path.relpath(DATA, ROOT))


if __name__ == '__main__':
    main()
