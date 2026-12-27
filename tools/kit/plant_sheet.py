"""Makes the wild plants' sheet (game/packages/client/src/world/wild-plants.ts) from the painted ones.

  python tools/kit/plant_sheet.py <left.png> <right.png>      writes textures/wild-plants.png (8 x 4 cells of 128 px)

Each picture is a 4 x 4 grid of plants in colour on flat magenta. The magenta becomes alpha and is taken out of the edges
(PURPLE: down to where a plant's own purple flowers hang, only near-pure magenta counts as the key), and each plant is scaled to fill its cell, its foot at
the cell's lower edge. The sources go to game/content/generated/textures/src/.
"""
import os, shutil, sys
import numpy as np
from PIL import Image

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'game', 'content', 'generated', 'textures')
CELL, N, PAD = 128, 4, 4
PURPLE = {(0, 0, 0): 0.42, (0, 0, 1): 0.45, (0, 2, 2): 0.55, (0, 2, 3): 0.62, (1, 1, 0): 0.7, (1, 1, 1): 0.7, (1, 1, 2): 1, (1, 1, 3): 1}   # (picture, row, column): how far down its cell

sheet = Image.new('RGBA', (CELL * N * 2, CELL * N))
for side, src in enumerate(sys.argv[1:3]):
    a = np.asarray(Image.open(src).convert('RGB'), dtype=np.float32) / 255
    k = np.minimum(a[..., 0], a[..., 2]) - a[..., 1]
    H, W = k.shape; own = np.zeros((H, W), bool)
    for (p, r, c), down in PURPLE.items():
        if p == side: own[r * H // N:int((r + down) * H / N), c * W // N:(c + 1) * W // N] = True
    alpha = 1 - np.where(own, np.clip((k - 0.5) / 0.4, 0, 1), np.clip((k - 0.04) / 0.8, 0, 1))
    back = np.array([1, 0, 1], dtype=np.float32)
    rgb = np.clip((a - (1 - alpha[..., None]) * back) / np.maximum(alpha[..., None], 0.05), 0, 1)
    spill = np.minimum(rgb[..., 0], rgb[..., 2]) - rgb[..., 1]   # what magenta is left on a green or brown edge
    rgb -= np.where(own | (spill < 0), 0, spill)[..., None] * back
    im = Image.fromarray((np.dstack([rgb, alpha]) * 255).astype(np.uint8), 'RGBA')
    for cy in range(N):
        for cx in range(N):
            cell = im.crop((cx * W // N, cy * H // N, (cx + 1) * W // N, (cy + 1) * H // N))
            box = cell.getchannel('A').point(lambda v: 255 if v > 60 else 0).getbbox()
            cell = cell.crop(box); s = (CELL - 2 * PAD) / max(cell.size)
            cell = cell.convert('RGBa').resize((max(1, round(cell.width * s)), max(1, round(cell.height * s))), Image.LANCZOS).convert('RGBA')   # (premultiplied, so no edge takes the empty pixels' black)
            sheet.paste(cell, (CELL * (cx + N * side) + (CELL - cell.width) // 2, CELL * (cy + 1) - PAD - cell.height))
    shutil.copy(src, os.path.join(OUT, 'src', f'wild-plants-{side + 1}.png'))
# empty pixels take the mean colour of what is painted, so the smaller mip levels don't darken the edges
p = np.asarray(sheet).copy(); full = p[..., 3] > 200
p[p[..., 3] == 0, :3] = p[full][:, :3].mean(0).astype(np.uint8)
Image.fromarray(p, 'RGBA').save(os.path.join(OUT, 'wild-plants.png'))
print(sheet.size)
