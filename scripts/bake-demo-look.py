#!/usr/bin/env python3
"""Bake the demo look into the desktop demo scene's files.

Reproduces the CSS filter on `.hero-set.edited img`
  sepia(.42) grayscale(0) saturate(1.18) contrast(1.04) brightness(1.01) hue-rotate(-4deg)
with the Filter Effects Level 1 matrices, applied in sRGB in that order, clamped after each step
(as browsers do), and writes:
  assets/img/demo/demo-{n}-orig.webp  byte copies of the originals
  assets/img/demo/demo-{n}-look.webp  the look, same pixel size
The file names are a contract: real app exports of the same names can replace them later.

Needs Python 3 with Pillow (WebP) and NumPy.  Run from the repo root:
  python3 scripts/bake-demo-look.py
"""
import math
import shutil
from pathlib import Path

import numpy as np
from PIL import Image

SOURCES = ['397-m.webp', '376-m.webp', '503-m.webp']  # coastal town, taxis, bridge
QUALITY = 80        # WebP quality; keeps each file well under 120 kB
ROOT = Path(__file__).resolve().parent.parent
STOCK = ROOT / 'assets/img/stock'
OUT = ROOT / 'assets/img/demo'


def sepia(a):
    a = 1 - a
    return np.array([[0.393 + 0.607 * a, 0.769 - 0.769 * a, 0.189 - 0.189 * a],
                     [0.349 - 0.349 * a, 0.686 + 0.314 * a, 0.168 - 0.168 * a],
                     [0.272 - 0.272 * a, 0.534 - 0.534 * a, 0.131 + 0.869 * a]])


def saturate(s):
    return np.array([[0.213 + 0.787 * s, 0.715 - 0.715 * s, 0.072 - 0.072 * s],
                     [0.213 - 0.213 * s, 0.715 + 0.285 * s, 0.072 - 0.072 * s],
                     [0.213 - 0.213 * s, 0.715 - 0.715 * s, 0.072 + 0.928 * s]])


def hue_rotate(deg):
    c, s = math.cos(math.radians(deg)), math.sin(math.radians(deg))
    return np.array([[0.213 + c * 0.787 - s * 0.213, 0.715 - c * 0.715 - s * 0.715, 0.072 - c * 0.072 + s * 0.928],
                     [0.213 - c * 0.213 + s * 0.143, 0.715 + c * 0.285 + s * 0.140, 0.072 - c * 0.072 - s * 0.283],
                     [0.213 - c * 0.213 - s * 0.787, 0.715 - c * 0.715 + s * 0.715, 0.072 + c * 0.928 + s * 0.072]])


def look(rgb):
    """rgb: float array (h, w, 3) in 0..1. grayscale(0) is the identity and is skipped."""
    steps = [
        lambda x: x @ sepia(0.42).T,
        lambda x: x @ saturate(1.18).T,
        lambda x: x * 1.04 + (0.5 - 0.5 * 1.04),  # contrast(1.04)
        lambda x: x * 1.01,                        # brightness(1.01)
        lambda x: x @ hue_rotate(-4).T,
    ]
    for step in steps:
        rgb = np.clip(step(rgb), 0, 1)
    return rgb


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for n, name in enumerate(SOURCES, 1):
        src = STOCK / name
        shutil.copyfile(src, OUT / f'demo-{n}-orig.webp')
        im = Image.open(src).convert('RGB')
        rgb = np.asarray(im, dtype=np.float64) / 255
        out = Image.fromarray(np.round(look(rgb) * 255).astype(np.uint8), 'RGB')
        dst = OUT / f'demo-{n}-look.webp'
        out.save(dst, 'WEBP', quality=QUALITY, method=6)
        print(f'{dst.relative_to(ROOT)}  {out.size[0]}x{out.size[1]}  {dst.stat().st_size} bytes')


if __name__ == '__main__':
    main()
