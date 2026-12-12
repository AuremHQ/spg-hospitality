#!/usr/bin/env python3
"""Generate SPG logo assets from the official logo JPEG.

- assets/spg-logo.png      : full lockup (emblem + SPG HOSPITALITY), transparent bg
- assets/spg-logo-mark.png : peacock emblem only, transparent bg
- web/icons/icon-192.png, icon-512.png, icon-512-maskable.png,
  apple-touch-icon.png (180), favicon.png (48): navy bg + emblem
Background cream (248,247,243) -> transparent via colour distance.
"""
import numpy as np
from PIL import Image

SRC = '/home/hatch/workspace/tmp/spg-hospitality/spg-hospitality-logo-official.jpg'
OUT = '/home/hatch/workspace/tmp/spg-hospitality/build/pwa-lane-a'
NAVY = (0, 46, 80)
BG = np.array([248.0, 247.0, 243.0])

im = Image.open(SRC).convert('RGB')
print('source', im.size)


def to_transparent(img, thresh=42.0):
    # Kill JPEG speckle first, then cream -> transparent with a clean cut.
    from PIL import ImageFilter
    img = img.filter(ImageFilter.MedianFilter(3))
    """Cream background -> transparent; anti-aliased edges get partial alpha."""
    a = np.asarray(img).astype(np.float32)
    dist = np.sqrt(((a - BG) ** 2).sum(axis=2))
    alpha = np.clip((dist / thresh) * 255.0, 0, 255)
    alpha = np.where(alpha < 14, 0, alpha).astype(np.uint8)
    from PIL import ImageFilter
    alpha = np.asarray(Image.fromarray(alpha, 'L').filter(ImageFilter.GaussianBlur(0.6)))
    out = np.dstack([a.astype(np.uint8), alpha])
    return Image.fromarray(out, 'RGBA')


def trim(img):
    """Crop to the non-transparent bounding box + small padding."""
    bbox = img.getbbox()
    assert bbox, 'empty image'
    pad = 6
    x0 = max(0, bbox[0] - pad)
    y0 = max(0, bbox[1] - pad)
    x1 = min(img.width, bbox[2] + pad)
    y1 = min(img.height, bbox[3] + pad)
    return img.crop((x0, y0, x1, y1))


# --- full lockup, transparent -------------------------------------------
full = trim(to_transparent(im))
full.thumbnail((720, 720), Image.LANCZOS)
full.save(f'{OUT}/assets/spg-logo.png', optimize=True)
print('spg-logo.png', full.size)

# --- emblem only: crop the peacock (visually y ~55..500, x ~470..940) -----
mark = to_transparent(im.crop((450, 40, 960, 452)))
mark = trim(mark)
mark_sq = Image.new('RGBA', (mark.width, mark.width), (0, 0, 0, 0))
mark_sq.paste(mark, (0, (mark.width - mark.height) // 2), mark)
mark_sq.thumbnail((512, 512), Image.LANCZOS)
mark_sq.save(f'{OUT}/assets/spg-logo-mark.png', optimize=True)
print('spg-logo-mark.png', mark_sq.size)


def icon(size, emblem_frac, fname, maskable=False):
    """Navy square + emblem centred. Maskable: emblem smaller (safe zone)."""
    canvas = Image.new('RGBA', (size, size), NAVY + (255,))
    e = mark_sq.copy()
    es = int(size * emblem_frac)
    e.thumbnail((es, es), Image.LANCZOS)
    canvas.paste(e, ((size - e.width) // 2, (size - e.height) // 2), e)
    canvas.convert('RGB').save(f'{OUT}/web/icons/{fname}', optimize=True)
    print(fname, canvas.size)


icon(192, 0.80, 'icon-192.png')
icon(512, 0.80, 'icon-512.png')
icon(512, 0.62, 'icon-512-maskable.png', maskable=True)
icon(180, 0.80, 'apple-touch-icon.png')
icon(48, 0.80, 'favicon.png')
print('done')
