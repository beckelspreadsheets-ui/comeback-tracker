#!/usr/bin/env python3
"""Comeback City street atlas (signs, shopfronts, paving) for createMidGroundBelt.js.

Draws src/assets/game/generated/street/cc-street.webp, 1024x1024, on a grid of
64 px units. The cell layout must match `atlasRect` in createMidGroundBelt.js:

  0-7    billboards   4x2 units  rows 0-3
  8-23   shop signs   4x1 units  rows 4-7
  24-25  gantry       8x2 units  rows 8-9
  26-29  big          4x4 units  rows 10-13  paving, wall, shop glass A, B
  30-37  small        2x2 units  rows 14-15  door, awning top, awning front,
                                             leaf, wood, kerb, contact, white

All names and marks are our own. Needs Pillow; uses the repo's Inter font.
    python3 scripts/make-cc-street-atlas.py
"""
import math
import os
import random

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FONT = os.path.join(ROOT, 'public-kart', 'fonts', 'inter-var-latin.woff2')
OUT = os.path.join(ROOT, 'src', 'assets', 'game', 'generated', 'street', 'cc-street.webp')
S = 2  # supersample
U = 64 * S

NAVY, INK, PINK, CYAN, YEL, ORG = '#1b1230', '#120b24', '#ff4f9d', '#36e2ff', '#ffd34f', '#ff7a2f'
CREAM, TEAL, PURP, RED, WHITE, BLUE = '#fff3d6', '#178f96', '#6a2f9a', '#e8352e', '#ffffff', '#2c52d8'

rng = random.Random(7)
atlas = Image.new('RGB', (16 * U, 16 * U), WHITE)


def font(size, weight='Black'):
    f = ImageFont.truetype(FONT, int(size))
    f.set_variation_by_name(weight)
    return f


def fit(draw, text, w, h, weight='Black'):
    size = h
    while size > 6:
        f = font(size, weight)
        box = draw.textbbox((0, 0), text, font=f)
        if box[2] - box[0] <= w and box[3] - box[1] <= h:
            return f, box
        size -= 2
    return font(6, weight), draw.textbbox((0, 0), text, font=font(6, weight))


def text(draw, rect, label, fill, weight='Black', shadow=None, align='c'):
    x, y, w, h = rect
    f, box = fit(draw, label, w, h, weight)
    tw, th = box[2] - box[0], box[3] - box[1]
    tx = x + (w - tw) / 2 if align == 'c' else x
    ty = y + (h - th) / 2
    if shadow:
        draw.text((tx - box[0] + 2 * S, ty - box[1] + 2 * S), label, font=f, fill=shadow)
    draw.text((tx - box[0], ty - box[1]), label, font=f, fill=fill)


# --- icons, drawn in a square of side s at (x, y) ---------------------------
def i_penguin(d, x, y, s):
    d.ellipse([x + s * .2, y + s * .08, x + s * .8, y + s * .98], fill=INK)
    d.ellipse([x + s * .32, y + s * .36, x + s * .68, y + s * .95], fill=WHITE)
    d.ellipse([x + s * .34, y + s * .2, x + s * .46, y + s * .32], fill=WHITE)
    d.ellipse([x + s * .54, y + s * .2, x + s * .66, y + s * .32], fill=WHITE)
    d.polygon([(x + s * .42, y + s * .34), (x + s * .58, y + s * .34), (x + s * .5, y + s * .46)], fill=ORG)


def i_fish(d, x, y, s, c=CYAN):
    d.ellipse([x + s * .08, y + s * .28, x + s * .72, y + s * .72], fill=c)
    d.polygon([(x + s * .62, y + s * .5), (x + s * .95, y + s * .24), (x + s * .95, y + s * .76)], fill=c)
    d.ellipse([x + s * .2, y + s * .4, x + s * .3, y + s * .5], fill=INK)


def i_coin(d, x, y, s):
    d.ellipse([x + s * .08, y + s * .08, x + s * .92, y + s * .92], fill=YEL)
    d.ellipse([x + s * .2, y + s * .2, x + s * .8, y + s * .8], outline='#c8860f', width=max(2, int(s * .07)))
    i_star(d, x + s * .28, y + s * .28, s * .44, '#c8860f')


def i_star(d, x, y, s, c=YEL):
    pts = []
    for k in range(10):
        r = s * (.5 if k % 2 == 0 else .21)
        a = -math.pi / 2 + k * math.pi / 5
        pts.append((x + s * .5 + r * math.cos(a), y + s * .5 + r * math.sin(a)))
    d.polygon(pts, fill=c)


def i_tyre(d, x, y, s):
    d.ellipse([x + s * .06, y + s * .06, x + s * .94, y + s * .94], fill=INK)
    d.ellipse([x + s * .3, y + s * .3, x + s * .7, y + s * .7], fill=YEL)
    d.ellipse([x + s * .42, y + s * .42, x + s * .58, y + s * .58], fill=INK)


def i_cone(d, x, y, s):
    d.polygon([(x + s * .3, y + s * .5), (x + s * .7, y + s * .5), (x + s * .5, y + s * .98)], fill='#e2a45a')
    d.ellipse([x + s * .24, y + s * .2, x + s * .76, y + s * .6], fill=PINK)
    d.ellipse([x + s * .34, y + s * .04, x + s * .66, y + s * .34], fill=CREAM)


def i_cup(d, x, y, s):
    d.polygon([(x + s * .2, y + s * .4), (x + s * .8, y + s * .4), (x + s * .7, y + s * .95), (x + s * .3, y + s * .95)], fill=CREAM)
    d.rectangle([x + s * .16, y + s * .32, x + s * .84, y + s * .44], fill=ORG)
    for k in (.36, .56):
        d.line([(x + s * k, y + s * .26), (x + s * (k + .08), y + s * .05)], fill=CREAM, width=max(2, int(s * .06)))


def i_bolt(d, x, y, s, c=YEL):
    d.polygon([(x + s * .58, y + s * .02), (x + s * .2, y + s * .56), (x + s * .46, y + s * .56), (x + s * .36, y + s * .98),
               (x + s * .8, y + s * .4), (x + s * .54, y + s * .4)], fill=c)


def i_sun(d, x, y, s):
    d.pieslice([x + s * .05, y + s * .1, x + s * .95, y + s * 1.0], 180, 360, fill=YEL)
    for k in range(3):
        yy = y + s * (.36 + k * .07)
        d.rectangle([x, yy, x + s, yy + s * .025], fill=ORG)


def i_note(d, x, y, s):
    d.ellipse([x + s * .14, y + s * .62, x + s * .46, y + s * .9], fill=CYAN)
    d.rectangle([x + s * .4, y + s * .12, x + s * .47, y + s * .78], fill=CYAN)
    d.polygon([(x + s * .4, y + s * .12), (x + s * .84, y + s * .26), (x + s * .84, y + s * .44), (x + s * .4, y + s * .3)], fill=CYAN)


def i_bowl(d, x, y, s):
    d.pieslice([x + s * .08, y + s * .1, x + s * .92, y + s * .94], 0, 180, fill=CREAM)
    d.line([(x + s * .3, y + s * .5), (x + s * .62, y + s * .06)], fill=YEL, width=max(2, int(s * .06)))
    d.line([(x + s * .44, y + s * .5), (x + s * .8, y + s * .1)], fill=YEL, width=max(2, int(s * .06)))


def cell(ux, uy, uw, uh):
    return ux * U, uy * U, uw * U, uh * U


def frame(d, r, bg, edge, inset=3):
    x, y, w, h = r
    d.rectangle([x, y, x + w - 1, y + h - 1], fill=INK)
    d.rectangle([x + inset * S, y + inset * S, x + w - 1 - inset * S, y + h - 1 - inset * S], fill=edge)
    d.rectangle([x + (inset + 3) * S, y + (inset + 3) * S, x + w - 1 - (inset + 3) * S, y + h - 1 - (inset + 3) * S], fill=bg)


d = ImageDraw.Draw(atlas)

# --- billboards (256x128) ----------------------------------------------------
BILL = [
    ('PENGUIN KART', 'GRAND PRIX TONIGHT', NAVY, YEL, PINK, i_penguin),
    ('COMEBACK CITY', 'SUNSET STRIP', PURP, CREAM, ORG, i_sun),
    ('KRILL COLA', 'ICE COLD', RED, WHITE, YEL, i_cup),
    ('HODL HOTEL', 'ROOMS WITH A VIEW', TEAL, CREAM, YEL, i_coin),
    ('TURBO TUNA', 'FAST FOOD. FASTER FISH.', YEL, NAVY, RED, i_fish),
    ('FLIPPER TYRES', 'GRIP THE ICE', INK, YEL, CYAN, i_tyre),
    ('STACK SATS', 'SAVE EVERY LAP', ORG, NAVY, CREAM, i_coin),
    ('FROST BITE', 'ICE CREAM PARLOUR', PINK, WHITE, NAVY, i_cone),
]
for k, (head, sub, bg, fg, accent, icon) in enumerate(BILL):
    r = cell((k & 3) * 4, (k >> 2) * 2, 4, 2)
    x, y, w, h = r
    frame(d, r, bg, accent, 4)
    m = 14 * S
    d.rectangle([x + m, y + h - m - 26 * S, x + w - m, y + h - m], fill=accent)
    isz = h - 2 * m - 34 * S
    d.ellipse([x + m, y + m, x + m + isz, y + m + isz], fill=INK if bg != INK else PURP)
    icon(d, x + m + isz * .12, y + m + isz * .12, isz * .76)
    words = head.split(' ')
    tx = x + m + isz + 8 * S
    tw = w - m - (tx - x)
    text(d, (tx, y + m, tw, isz * .46), words[0], fg, shadow=INK, align='l')
    text(d, (tx, y + m + isz * .52, tw, isz * .46), ' '.join(words[1:]), accent if accent != bg else fg, shadow=INK, align='l')
    text(d, (x + m + 6 * S, y + h - m - 22 * S, w - 2 * m - 12 * S, 18 * S), sub, INK if accent not in (NAVY, INK) else WHITE, 'Bold')

# --- shop signs (256x64) -----------------------------------------------------
SHOPS = [
    ('FISH & CHIPS', NAVY, YEL, i_fish), ('ICE POPS', CYAN, NAVY, i_cone), ('SATS DINER', RED, CREAM, i_coin),
    ('IGLOO MART', CREAM, TEAL, i_star), ('WADDLE INN', PURP, YEL, i_penguin), ('KRILL GRILL', ORG, NAVY, i_fish),
    ('NEON NOODLES', INK, PINK, i_bowl), ('PIT STOP', YEL, INK, i_tyre), ('SNOW CONES', PINK, WHITE, i_cone),
    ('KART PARTS', BLUE, WHITE, i_bolt), ('ARCADE', INK, CYAN, i_star), ('CAFE POLAR', TEAL, CREAM, i_cup),
    ('SURF SHOP', CREAM, RED, i_sun), ('B-SIDE RECORDS', NAVY, CYAN, i_note), ('LAUNDRY 24H', WHITE, BLUE, i_bolt),
    ('COIN-OP', PURP, YEL, i_coin),
]
for k, (name, bg, fg, icon) in enumerate(SHOPS):
    r = cell((k & 3) * 4, 4 + (k >> 2), 4, 1)
    x, y, w, h = r
    frame(d, r, bg, fg, 2)
    m = 9 * S
    isz = h - 2 * m
    d.ellipse([x + m, y + m, x + m + isz, y + m + isz], fill=INK if bg not in (INK, NAVY) else PURP)
    icon(d, x + m + isz * .14, y + m + isz * .14, isz * .72)
    text(d, (x + m + isz + 7 * S, y + m + 2 * S, w - 2 * m - isz - 9 * S, isz - 4 * S), name, fg)

# --- gantry banners (512x128) ------------------------------------------------
for k, (head, sub, bg, fg, accent) in enumerate([
    ('COMEBACK CITY', 'GRAND PRIX', NAVY, YEL, PINK),
    ('PENGUIN KART', 'SUNSET STRIP CIRCUIT', PURP, WHITE, CYAN),
]):
    r = cell(k * 8, 8, 8, 2)
    x, y, w, h = r
    frame(d, r, bg, accent, 4)
    c = 16 * S
    for side in (0, 1):  # chequered ends
        ox = x + 12 * S + side * (w - 24 * S - 4 * c)
        for cy in range(6):
            for cx in range(4):
                d.rectangle([ox + cx * c, y + 16 * S + cy * c, ox + (cx + 1) * c - 1, y + 16 * S + (cy + 1) * c - 1],
                            fill=WHITE if (cx + cy) % 2 else INK)
    inner = (x + 12 * S + 4 * c + 12 * S, y + 14 * S, w - 2 * (12 * S + 4 * c + 12 * S), h - 28 * S)
    text(d, (inner[0], inner[1], inner[2], inner[3] * .62), head, fg, shadow=INK)
    d.rectangle([inner[0], inner[1] + inner[3] * .68, inner[0] + inner[2], inner[1] + inner[3]], fill=accent)
    text(d, (inner[0] + 8 * S, inner[1] + inner[3] * .72, inner[2] - 16 * S, inner[3] * .24), sub, INK, 'ExtraBold')

# --- paving (256): large flags with expansion joints, wear and stains -------
x, y, w, h = cell(0, 10, 4, 4)
pave = Image.new('RGB', (w, h), '#d8d8d8')
pd = ImageDraw.Draw(pave)
n = 4
t = w // n
for py in range(n):
    for px in range(n):
        v = rng.randint(176, 240)
        pd.rectangle([px * t, py * t, (px + 1) * t, (py + 1) * t], fill=(v, v - rng.randint(0, 6), v + rng.randint(0, 8)))
stain = Image.new('L', (w, h), 0)
sd = ImageDraw.Draw(stain)
for _ in range(9):
    cx, cy, rr = rng.randint(0, w), rng.randint(0, h), rng.randint(14, 44) * S
    sd.ellipse([cx - rr, cy - rr * .6, cx + rr, cy + rr * .6], fill=rng.randint(30, 70))
for _ in range(260):
    cx, cy = rng.randint(0, w), rng.randint(0, h)
    sd.ellipse([cx, cy, cx + 2 * S, cy + 2 * S], fill=rng.randint(40, 110))
stain = stain.filter(ImageFilter.GaussianBlur(3 * S))
pave = Image.composite(Image.new('RGB', (w, h), '#8c8794'), pave, stain)
pd = ImageDraw.Draw(pave)
for k in range(n + 1):
    p = k * t
    j = (5 if k in (0, n) else 2) * S  # border joints survive the 2 px cell inset
    pd.rectangle([p - j, 0, p + j, h], fill='#5f5a6e')
    pd.rectangle([0, p - j, w, p + j], fill='#5f5a6e')
    pd.rectangle([p + j, 0, p + j + S, h], fill='#f4f4f4')
    pd.rectangle([0, p + j, w, p + j + S], fill='#f4f4f4')
for _ in range(3):  # cracks
    cx, cy = rng.randint(20, w - 20), rng.randint(20, h - 20)
    pts = [(cx, cy)]
    for _ in range(5):
        cx += rng.randint(-26, 26) * S // 2
        cy += rng.randint(8, 22) * S // 2
        pts.append((cx, cy))
    pd.line(pts, fill='#7b7686', width=S)
atlas.paste(pave, (x, y))

# --- wall (256): cornice, string course, end shading, plinth ----------------
x, y, w, h = cell(4, 10, 4, 4)
d.rectangle([x, y, x + w, y + h], fill='#e6e6e6')
for k in range(h):
    v = int(236 - 34 * (k / h) ** 1.5)
    d.line([(x, y + k), (x + w, y + k)], fill=(v, v, v))
d.rectangle([x, y, x + w, y + 14 * S], fill='#ffffff')
d.rectangle([x, y + 14 * S, x + w, y + 20 * S], fill='#8d8d8d')
d.rectangle([x, y + 20 * S, x + w, y + 23 * S], fill='#c4c4c4')
for ex in (x, x + w - 12 * S):
    d.rectangle([ex, y + 23 * S, ex + 12 * S, y + h], fill='#bdbdbd')
d.rectangle([x, y + h - 26 * S, x + w, y + h], fill='#9a9a9a')
d.rectangle([x, y + h - 29 * S, x + w, y + h - 26 * S], fill='#f2f2f2')

# --- shop glass A / B (256): frame, transom, mullions, display, glare -------
for k in (0, 1):
    x, y, w, h = cell(8 + k * 4, 10, 4, 4)
    g = Image.new('RGB', (w, h), '#2a2440')
    gd = ImageDraw.Draw(g)
    f = 14 * S
    for row in range(f, h - f):
        v = int(150 + 105 * (row - f) / (h - 2 * f))
        gd.line([(f, row), (w - f, row)], fill=(v, v, v))
    base = h - f
    if k == 0:  # counter display: bottles and boxes
        px = f + 10 * S
        while px < w - f - 30 * S:
            bw, bh = rng.randint(14, 30) * S, rng.randint(26, 74) * S
            gd.rectangle([px, base - bh, px + bw, base], fill='#4a4266')
            if rng.random() < .5:
                gd.rectangle([px + bw * .3, base - bh - 12 * S, px + bw * .7, base - bh], fill='#4a4266')
            px += bw + rng.randint(6, 16) * S
    else:  # shelves and an OPEN lamp
        for sy in (.52, .76):
            gd.rectangle([f, h * sy, w - f, h * sy + 4 * S], fill='#4a4266')
            px = f + 8 * S
            while px < w - f - 22 * S:
                bw, bh = rng.randint(10, 20) * S, rng.randint(14, 30) * S
                gd.rectangle([px, h * sy - bh, px + bw, h * sy], fill='#5a5078')
                px += bw + rng.randint(5, 12) * S
        gd.rounded_rectangle([w * .3, h * .16, w * .7, h * .36], radius=8 * S, fill='#2a2440', outline='#ffffff', width=3 * S)
        text(gd, (w * .34, h * .2, w * .32, h * .12), 'OPEN', '#ffffff')
    glare = Image.new('L', (w, h), 0)
    ld = ImageDraw.Draw(glare)
    ld.polygon([(w * .12, h), (w * .42, 0), (w * .56, 0), (w * .26, h)], fill=46)
    ld.polygon([(w * .62, h), (w * .92, 0), (w * .98, 0), (w * .68, h)], fill=30)
    g = Image.composite(Image.new('RGB', (w, h), '#ffffff'), g, glare)
    gd = ImageDraw.Draw(g)
    gd.rectangle([0, 0, w, f], fill='#2a2440')
    gd.rectangle([0, h - f, w, h], fill='#2a2440')
    gd.rectangle([0, 0, f, h], fill='#2a2440')
    gd.rectangle([w - f, 0, w, h], fill='#2a2440')
    gd.rectangle([0, h * .3, w, h * .3 + 7 * S], fill='#2a2440')
    gd.rectangle([w * .5 - 4 * S, 0, w * .5 + 4 * S, h], fill='#2a2440')
    gd.rectangle([f, f, w - f, f + 3 * S], fill='#6c6488')
    atlas.paste(g, (x, y))

d = ImageDraw.Draw(atlas)


def small(k):
    return cell(k * 2, 14, 2, 2)


# door
x, y, w, h = small(0)
d.rectangle([x, y, x + w, y + h], fill='#3a3350')
d.rectangle([x + 10 * S, y + 8 * S, x + w - 10 * S, y + h], fill='#f4f4f4')
d.rectangle([x + 22 * S, y + 18 * S, x + w - 22 * S, y + 62 * S], fill='#39445e')
d.polygon([(x + 30 * S, y + 62 * S), (x + 52 * S, y + 18 * S), (x + 64 * S, y + 18 * S), (x + 42 * S, y + 62 * S)], fill='#5f6c8c')
d.rectangle([x + 22 * S, y + 74 * S, x + w - 22 * S, y + 116 * S], outline='#a9a9a9', width=3 * S)
d.ellipse([x + w - 24 * S, y + 64 * S, x + w - 14 * S, y + 74 * S], fill='#2a2440')
# awning top (stripes along v) and awning front (stripes along u, scalloped)
x, y, w, h = small(1)
for k in range(8):
    d.rectangle([x, y + k * h // 8, x + w, y + (k + 1) * h // 8], fill='#ffffff' if k % 2 else '#a8a8a8')
x, y, w, h = small(2)
for k in range(8):
    d.rectangle([x + k * w // 8, y, x + (k + 1) * w // 8, y + h], fill='#ffffff' if k % 2 else '#a8a8a8')
d.rectangle([x, y + h - 22 * S, x + w, y + h], fill='#6d6d6d')
# leaf: lit clumps over a shaded base
x, y, w, h = small(3)
leaf = Image.new('RGB', (w, h), '#8a8a8a')
ld = ImageDraw.Draw(leaf)
for row in range(h):
    v = int(214 - 120 * (row / h))
    ld.line([(0, row), (w, row)], fill=(v, v, v))
for _ in range(34):
    cx, cy = rng.randint(-10, w), rng.randint(-10, h)
    rr = rng.randint(9, 20) * S
    v = min(255, int(255 - 110 * (cy / h)) + rng.randint(-10, 20))
    ld.ellipse([cx, cy, cx + rr * 2, cy + rr * 1.5], fill=(v, v, v))
    ld.arc([cx, cy, cx + rr * 2, cy + rr * 1.5], 20, 160, fill=(int(v * .62),) * 3, width=3 * S)
atlas.paste(leaf, (x, y))
d = ImageDraw.Draw(atlas)
# wood slats
x, y, w, h = small(4)
for k in range(4):
    v = rng.randint(214, 250)
    d.rectangle([x + k * w // 4, y, x + (k + 1) * w // 4, y + h], fill=(v, v, v))
    d.rectangle([x + k * w // 4, y, x + k * w // 4 + 5 * S, y + h], fill='#5a5a5a')
# kerb: painted blocks along v with joints
x, y, w, h = small(5)
for k in range(4):
    d.rectangle([x, y + k * h // 4, x + w, y + (k + 1) * h // 4], fill='#ffffff' if k % 2 else '#39c4cf')
    d.rectangle([x, y + k * h // 4, x + w, y + k * h // 4 + 3 * S], fill='#77778a')
# contact shadow: dark core fading to the paving's mean value
x, y, w, h = small(6)
blob = Image.new('L', (w, h), 0)
ImageDraw.Draw(blob).rounded_rectangle([w * .2, h * .2, w * .8, h * .8], radius=w * .12, fill=255)
blob = blob.filter(ImageFilter.GaussianBlur(w * .085))
atlas.paste(Image.composite(Image.new('RGB', (w, h), '#3c3552'), Image.new('RGB', (w, h), '#dad8de'), blob), (x, y))
# white (plain paint)
x, y, w, h = small(7)
ImageDraw.Draw(atlas).rectangle([x, y, x + w, y + h], fill=WHITE)

os.makedirs(os.path.dirname(OUT), exist_ok=True)
final = atlas.resize((1024, 1024), Image.LANCZOS)
final.save(OUT, 'WEBP', quality=88, method=6)
final.save(os.path.join(os.environ.get('ATLAS_PREVIEW_DIR', os.path.dirname(OUT)), 'cc-street-preview.png')) if os.environ.get('ATLAS_PREVIEW_DIR') else None
print(OUT, os.path.getsize(OUT))
