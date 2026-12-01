#!/usr/bin/env python3
"""Build the crop photo sheet: every photo in public/crop-icons/v1 as a small tile in ONE image.

The app paints a crop's tile from this sheet at once (one download, one decode for all crops) and then
swaps in the full 256 px photo where a large tile needs it. Run again whenever photos are added or changed:

    python3 scripts/build-crop-photo-sheet.py
"""
import glob, json, os
from PIL import Image

TILE, COLS, QUALITY = 96, 12, 65
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
files = sorted(glob.glob(os.path.join(ROOT, 'public/crop-icons/v1/*.webp')))
rows = (len(files) + COLS - 1) // COLS
sheet = Image.new('RGB', (COLS * TILE, rows * TILE), 'white')
ids = []
for i, path in enumerate(files):
    tile = Image.open(path).convert('RGB').resize((TILE, TILE), Image.LANCZOS)
    sheet.paste(tile, ((i % COLS) * TILE, (i // COLS) * TILE))
    ids.append(os.path.basename(path)[:-5])
sheet.save(os.path.join(ROOT, 'public/crop-icons/v1-sheet.webp'), 'WEBP', quality=QUALITY, method=6)
with open(os.path.join(ROOT, 'src/components/crops/cropPhotoSheet.json'), 'w') as f:
    json.dump({'cols': COLS, 'rows': rows, 'ids': ids}, f)
    f.write('\n')
print(f'{len(ids)} tiles, {COLS}x{rows}, {os.path.getsize(os.path.join(ROOT, "public/crop-icons/v1-sheet.webp")) // 1024} KB')
