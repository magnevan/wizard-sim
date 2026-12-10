# usage: python tools/map-editor/cut_icons.py <sheet.png> <out-dir> <cols> <rows> name1 name2 ...
# Cuts a sheet of icons on a flat magenta ground (tools/concept-gen, an "icons in rows" prompt) into one square
# 96 px PNG per cell, in reading order, with the magenta made clear. A name of "-" skips its cell.
import sys
from pathlib import Path
from PIL import Image
import numpy as np

sheet, out, cols, rows, names = sys.argv[1], Path(sys.argv[2]), int(sys.argv[3]), int(sys.argv[4]), sys.argv[5:]
im = np.asarray(Image.open(sheet).convert('RGB')).astype(np.int16)
r, g, b = im[..., 0], im[..., 1], im[..., 2]
# how magenta a pixel is: 1 on the ground, 0 on anything that isn't pink; the edge between is partly clear
key = np.clip((np.minimum(r, b) - g - 40) / 120.0, 0, 1)
alpha = ((1 - key) * 255).astype(np.uint8)
# take the pink spill out of the half-clear edge pixels
rgb = im.copy()
spill = key > 0.02
rgb[..., 0][spill] = np.minimum(r, g + 60)[spill]
rgb[..., 2][spill] = np.minimum(b, g + 30)[spill]
rgba = np.dstack([rgb.astype(np.uint8), alpha])
H, W = alpha.shape
out.mkdir(parents=True, exist_ok=True)
for i, name in enumerate(names):
    if name == '-':
        continue
    cx, cy = i % cols, i // cols
    cell = rgba[cy * H // rows:(cy + 1) * H // rows, cx * W // cols:(cx + 1) * W // cols]
    ys, xs = np.where(cell[..., 3] > 40)
    cut = Image.fromarray(cell[ys.min():ys.max() + 1, xs.min():xs.max() + 1], 'RGBA')
    side = int(max(cut.size) * 1.06)
    sq = Image.new('RGBA', (side, side), (0, 0, 0, 0))
    sq.paste(cut, ((side - cut.width) // 2, (side - cut.height) // 2))
    sq.resize((96, 96), Image.LANCZOS).save(out / f'{name}.png')
    print(name, cut.size)
