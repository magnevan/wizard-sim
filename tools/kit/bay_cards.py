"""Bay cards: a building's flat wall pieces as textures, cut straight from their piece pictures.

  python tools/kit/bay_cards.py

Each picture in .reference/buildings-2026-12-05/pieces/ is a front-on painting of one bay on plain light grey. This crops
the bay out of the grey and writes it to game/content/generated/textures/bay-<name>.png, which the renderer lays on a
flat wall section (kit-render.ts, madeStorey). A piece with an opening right through it (an arcade) gets the grey inside
its outline made transparent. The pictures stay as they are; run again after replacing one.
"""
import os
import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
SRC = os.path.join(ROOT, '.reference', 'buildings-2026-12-05', 'pieces')
OUT = os.path.join(ROOT, 'game', 'content', 'generated', 'textures')
# name -> (picture, px high, see-through)
CARDS = {'window': ('window', 1024, False), 'plain': ('plain', 1024, False), 'door': ('door', 1024, False),
         'gate': ('gate', 1024, False), 'arcade': ('arcade', 1024, True), 'tall': ('tall', 2048, False)}

for name, (pic, high, hole) in CARDS.items():
    im = Image.open(os.path.join(SRC, f'{pic}.png')).convert('RGB')
    a = np.asarray(im, float)
    bg = np.median(np.concatenate([a[:8].reshape(-1, 3), a[-8:].reshape(-1, 3)]), 0)
    grey = (np.abs(a - bg).max(2) < 26) & ((a.max(2) - a.min(2)) < 22)        # the backdrop: its colour, and no hue
    solid = ndimage.binary_opening(~grey, iterations=3)
    rows, cols = np.where(solid.sum(1) > solid.shape[1] * 0.2)[0], np.where(solid.sum(0) > solid.shape[0] * 0.2)[0]
    y0, y1, x0, x1 = rows[0], rows[-1] + 1, cols[0], cols[-1] + 1
    inset = 3                                              # past the soft edge where the piece meets the grey
    box = (x0 + inset, y0 + inset, x1 - inset, y1 - inset)
    card = im.crop(box)
    if hole:
        g = ndimage.binary_opening(grey[box[1]:box[3], box[0]:box[2]], iterations=2)
        lab, n = ndimage.label(g)
        keep = np.zeros_like(g)
        for k in range(1, n + 1):                          # only a big patch of backdrop is an opening
            if (lab == k).sum() > g.size * 0.03: keep |= lab == k
        alpha = Image.fromarray((~ndimage.binary_dilation(keep, iterations=2) * 255).astype('uint8'))
        card = card.convert('RGBA'); card.putalpha(alpha)
    w = round(card.width * high / card.height)
    card = card.resize((w, high), Image.LANCZOS)
    card.save(os.path.join(OUT, f'bay-{name}.png'))
    print(f'bay-{name}: {card.size}, {card.width / card.height:.3f} wide per high' + (', see-through' if hole else ''))
