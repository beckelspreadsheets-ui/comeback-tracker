#!/usr/bin/env python3
"""Make a blind A/B pair for a critic.

usage: blind_pair.py <ours.png> <other.png> <out_dir> <key_file>

Copies the two images to <out_dir>/A.png and <out_dir>/B.png in random order
(resized to 1600 px wide max) and writes which is which to <key_file>, which
must live outside anything the critic is shown.
"""
import json
import random
import sys
from pathlib import Path

from PIL import Image

ours, other, out_dir, key_file = sys.argv[1:5]
out = Path(out_dir)
out.mkdir(parents=True, exist_ok=True)
pair = [("ours", ours), ("other", other)]
random.shuffle(pair)
key = {}
for label, (name, src) in zip("AB", pair):
    img = Image.open(src).convert("RGB")
    if img.width > 1600:
        img = img.resize((1600, round(img.height * 1600 / img.width)), Image.LANCZOS)
    img.save(out / f"{label}.png")
    key[label] = {"is": name, "src": src}
Path(key_file).parent.mkdir(parents=True, exist_ok=True)
Path(key_file).write_text(json.dumps(key, indent=2))
print(f"wrote {out}/A.png and {out}/B.png")
