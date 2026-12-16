#!/usr/bin/env python3
"""Draw the tiling road detail texture (512 square, lossless WebP, data not colour).

  R  aggregate grain: mid grey with light chips and dark pits. Sampled fine
     (16 world units per tile) and again coarse (96 units per tile).
  G  macro tone, 0.5 neutral: slow patches, repair patches, dark crack lines.
  B  tyre marks, 0 none: paired skid arcs running along +v (the road's length).

Read by src/game/race/render/roadDetail.js. Deterministic; rerun with
  python3 scripts/make-road-detail.py
"""
import math
import os
import random

from PIL import Image, ImageChops, ImageDraw, ImageFilter

N = 512
S = 2  # supersample for drawn lines
OUT = os.path.join(os.path.dirname(__file__), "..", "src", "assets", "game", "generated", "road", "road-detail.webp")
rnd = random.Random(20261215)


def wrap_blur(img, radius):
    pad = int(radius * 3) + 2
    w, h = img.size
    big = Image.new(img.mode, (w + pad * 2, h + pad * 2))
    for ox in (-w, 0, w):
        for oy in (-h, 0, h):
            big.paste(img, (pad + ox, pad + oy))
    return big.filter(ImageFilter.GaussianBlur(radius)).crop((pad, pad, pad + w, pad + h))


def tile_noise(cells, lo, hi):
    """Smooth tileable value noise: a cells x cells lattice, wrapped, bicubic up."""
    small = Image.new("L", (cells, cells))
    small.putdata([rnd.randint(lo, hi) for _ in range(cells * cells)])
    big = Image.new("L", (cells * 3, cells * 3))
    for ox in range(3):
        for oy in range(3):
            big.paste(small, (ox * cells, oy * cells))
    big = big.resize((N * 3, N * 3), Image.BICUBIC)
    return big.crop((N, N, N * 2, N * 2))


def wrapped(draw_fn, size):
    for ox in (-size, 0, size):
        for oy in (-size, 0, size):
            draw_fn(ox, oy)


# ---- R: grain -----------------------------------------------------------
grain = Image.effect_noise((N, N), 30).point(lambda v: max(0, min(255, v - 128 + 104)))
grain = wrap_blur(grain, 0.6)
# Second, clumpier octave so the coarse sample is not plain static.
clump = tile_noise(96, 70, 186)
grain = ImageChops.add(grain, clump, 2.0, 0)
gd = ImageDraw.Draw(grain)
for _ in range(5200):
    x, y = rnd.uniform(0, N), rnd.uniform(0, N)
    r = rnd.choice((0.7, 0.9, 1.1, 1.4, 1.9))
    light = rnd.random() < 0.72
    tone = rnd.randint(190, 255) if light else rnd.randint(18, 60)
    wrapped(lambda ox, oy: gd.ellipse((x + ox - r, y + oy - r * 0.8, x + ox + r, y + oy + r * 0.8), fill=tone), N)
grain = wrap_blur(grain, 0.45)

# ---- G: macro tone, repair patches, cracks -------------------------------
tone = ImageChops.add(tile_noise(7, 40, 216), tile_noise(19, 70, 186), 2.0, 0)
big = tone.resize((N * S, N * S), Image.BICUBIC)
td = ImageDraw.Draw(big)
for _ in range(5):
    x, y = rnd.uniform(0, N * S), rnd.uniform(0, N * S)
    w, h = rnd.uniform(60, 120) * S / 2, rnd.uniform(90, 220) * S / 2
    fill = rnd.choice((96, 104, 158, 166))
    wrapped(
        lambda ox, oy: td.rounded_rectangle((x + ox, y + oy, x + ox + w, y + oy + h), radius=5 * S, fill=fill, outline=70, width=S),
        N * S,
    )
for _ in range(11):
    x, y = rnd.uniform(0, N * S), rnd.uniform(0, N * S)
    heading = rnd.uniform(0, math.tau)
    points = [(x, y)]
    for _ in range(rnd.randint(14, 34)):
        heading += rnd.uniform(-0.7, 0.7)
        step = rnd.uniform(7, 15) * S
        x += math.cos(heading) * step
        y += math.sin(heading) * step
        points.append((x, y))
        if rnd.random() < 0.12:
            bx, by, bh = x, y, heading + rnd.choice((-1, 1)) * rnd.uniform(0.6, 1.2)
            branch = [(bx, by)]
            for _ in range(rnd.randint(3, 8)):
                bh += rnd.uniform(-0.6, 0.6)
                bx += math.cos(bh) * 9 * S
                by += math.sin(bh) * 9 * S
                branch.append((bx, by))
            wrapped(lambda ox, oy: td.line([(px + ox, py + oy) for px, py in branch], fill=14, width=S), N * S)
    wrapped(lambda ox, oy: td.line([(px + ox, py + oy) for px, py in points], fill=6, width=S + 1), N * S)
tone = big.resize((N, N), Image.LANCZOS)

# ---- B: tyre marks ---------------------------------------------------------
skid = Image.new("L", (N * S, N * S), 0)
for _ in range(9):
    x0, y0 = rnd.uniform(0, N * S), rnd.uniform(0, N * S)
    length = rnd.uniform(150, 380) * S
    drift = rnd.uniform(-70, 70) * S
    gap = rnd.uniform(17, 22) * S
    width = rnd.uniform(3.0, 4.6) * S
    peak = rnd.uniform(0.55, 1.0)
    layer = Image.new("L", (N * S, N * S), 0)
    ld = ImageDraw.Draw(layer)
    steps = 48
    for tyre in (-0.5, 0.5):
        if tyre > 0 and rnd.random() < 0.2:
            continue
        for i in range(steps):
            t0, t1 = i / steps, (i + 1) / steps
            fade = math.sin(math.pi * (t0 + t1) / 2) ** 0.6 * peak * (0.75 + 0.25 * rnd.random())
            ax = x0 + tyre * gap + drift * t0 * t0
            bx = x0 + tyre * gap + drift * t1 * t1
            ay, by = y0 + length * t0, y0 + length * t1
            wrapped(
                lambda ox, oy: ld.line((ax + ox, ay + oy, bx + ox, by + oy), fill=int(255 * fade), width=int(width)),
                N * S,
            )
    skid = ImageChops.lighter(skid, layer)
skid = wrap_blur(skid.resize((N, N), Image.LANCZOS), 0.7)

# Quantise so the lossless file stays small; 6 bits is finer than the shader's gain.
quant = lambda img, step: img.point(lambda v: min(255, (v // step) * step + step // 2))
out = Image.merge("RGB", (quant(grain, 8), quant(tone, 4), quant(skid, 8).point(lambda v: 0 if v < 8 else v)))
os.makedirs(os.path.dirname(OUT), exist_ok=True)
out.save(OUT, "WEBP", lossless=True, quality=100, method=6)
print(os.path.normpath(OUT), os.path.getsize(OUT), "bytes")
