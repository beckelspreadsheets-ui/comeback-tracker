#!/usr/bin/env python3
"""Crop a region and enlarge it so details can be inspected.

usage: crop.py <image> <x0> <y0> <x1> <y1> <out.png> [scale=2]
Coordinates are pixels in the source image.
"""
import sys

from PIL import Image

src, x0, y0, x1, y1, out = sys.argv[1:7]
scale = float(sys.argv[7]) if len(sys.argv) > 7 else 2.0
img = Image.open(src).convert("RGB").crop((int(x0), int(y0), int(x1), int(y1)))
img = img.resize((round(img.width * scale), round(img.height * scale)), Image.LANCZOS)
img.save(out)
print(out, img.size)
