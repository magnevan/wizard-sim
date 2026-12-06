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
# name -> (picture, px high, see-through); a picture not made yet is skipped
CARDS = {'plain': ('plain', 1024, False), 'window': ('window', 1024, 'pane'), 'door': ('door', 1024, False),
         'gate': ('gate', 1024, False), 'arcade': ('arcade', 1024, True), 'tall': ('tall2', 2048, 'pane'), 'lancet': ('lancet', 1024, 'pane'),
         'gallery': ('gallery', 1024, 'glass'),
         'dormer': ('dormerfront', 512, True),
         'belfry': ('belfry', 1024, False),
         'loft': ('loftdoor', 1024, False),
         'pediment': ('pediment', 512, True),
         'telescope': ('telescope', 512, True)}     # a portico's gable front, the grey beside it cut away    # a dormer's stone front, the grey beside its gable cut away   # 'glass': its panes are cut out, to show a lit room set back behind them
GLOW = {'dormer'}      # cards whose dark glass is lit from inside: bay-<name>-glow.png, the renderer's emissive map
AMBER = np.array([255, 170, 70], float)


def stone(c):
    """the mean colour of a card's stone: its bright, warm pixels (not glass, oak or iron)"""
    px = c[..., :3].reshape(-1, 3)
    return px[(px.max(1) > 150) & (px[:, 0] > px[:, 2] + 30)].mean(0)


def rich(card):
    """deeper joints and shade: the paintings' stone has a wider range than the piece pictures' even cream"""
    c = np.asarray(card, float); c[..., :3] = 255 * (c[..., :3] / 255) ** 1.3 * 1.06
    grey = c[..., :3].mean(2, keepdims=True); c[..., :3] = (grey + (c[..., :3] - grey) * 0.7) * np.array([1.03, 0.98, 1.05])   # the curve also deepens the colour: back to pink-tan
    return Image.fromarray(c.clip(0, 255).astype('uint8'), card.mode)


TONE = None                                                # the plain card's stone: every card is toned to it, so pieces painted on different days join

for name, (pic, high, hole) in CARDS.items():
    if not os.path.exists(os.path.join(SRC, f'{pic}.png')): print(f'bay-{name}: no picture {pic}.png yet'); continue
    im = Image.open(os.path.join(SRC, f'{pic}.png')).convert('RGB')
    a = np.asarray(im, float)
    bg = np.median(np.concatenate([a[:8].reshape(-1, 3), a[-8:].reshape(-1, 3)]), 0)
    grey = (np.abs(a - bg).max(2) < 26) & ((a.max(2) - a.min(2)) < 22)        # the backdrop: its colour, and no hue
    solid = ndimage.binary_opening(~grey, iterations=3)
    least = 0.02 if name in ('dormer', 'pediment', 'telescope') else 0.2              # a gable runs to a point: keep its thin top rows
    rows, cols = np.where(solid.sum(1) > solid.shape[1] * least)[0], np.where(solid.sum(0) > solid.shape[0] * least)[0]
    y0, y1, x0, x1 = rows[0], rows[-1] + 1, cols[0], cols[-1] + 1
    inset = 3                                              # past the soft edge where the piece meets the grey
    box = (x0 + inset, y0 + inset, x1 - inset, y1 - inset)
    card = im.crop(box)
    if hole == 'glass':
        c = np.asarray(card, float)
        glass = ndimage.binary_opening((c.max(2) < 110) & ((c.max(2) - c.min(2)) < 50), iterations=1)
        lab, n = ndimage.label(glass)
        keep = np.zeros_like(glass)
        for k in range(1, n + 1):                          # panes, not specks of shadow
            if (lab == k).sum() > 60: keep |= lab == k
        keep = ndimage.binary_erosion(keep, iterations=2)   # fatter lead between the panes, so it survives at a distance
        c[ndimage.binary_dilation(keep, iterations=4)] = (58, 38, 26)     # oak under the cut, so no pale glass bleeds into the cut's edge
        card = Image.fromarray(c.astype('uint8'), 'RGB')
        card = card.convert('RGBA'); card.putalpha(Image.fromarray((~keep * 255).astype('uint8')))
    elif hole == 'pane':                                   # a window: its glass cut out, for lit glass set back in a recess behind the frame
        c = np.asarray(card, float)
        glass = (c.max(2) < 100) & ((c.max(2) - c.min(2)) < 45)
        lab, n = ndimage.label(glass)
        keep = np.zeros_like(glass)
        for k in range(1, n + 1):
            if (lab == k).sum() > 40: keep |= lab == k
        soft = ndimage.gaussian_filter(keep.astype(float), 0.8)                 # a soft edge: the thin lead between panes stays a smooth line under alpha blending
        card = card.convert('RGBA'); card.putalpha(Image.fromarray(((1 - soft) * 255).clip(0, 255).astype('uint8')))
    elif hole:
        g = ndimage.binary_opening(grey[box[1]:box[3], box[0]:box[2]], iterations=2)
        lab, n = ndimage.label(g)
        keep = np.zeros_like(g)
        for k in range(1, n + 1):                          # only a big patch of backdrop is an opening
            if (lab == k).sum() > g.size * 0.03: keep |= lab == k
        alpha = Image.fromarray((~ndimage.binary_dilation(keep, iterations=2) * 255).astype('uint8'))
        card = card.convert('RGBA'); card.putalpha(alpha)
    w = round(card.width * high / card.height)
    card = card.resize((w, high), Image.LANCZOS)
    c = np.asarray(card, float)
    if TONE is None: TONE = stone(c)
    elif name == 'telescope': pass                         # brass, not stone: kept as painted
    else:
        c[..., :3] = (c[..., :3] * (TONE / stone(c))).clip(0, 255)
        # even out the stone's broad blotches (a window picture is painted more weathered than the plain wall), keeping its joints and mouldings
        rgb = c[..., :3]; m = ((rgb.max(2) > 150) & (rgb[..., 0] > rgb[..., 2] + 30)).astype(float); lum = rgb.mean(2)
        broad = ndimage.gaussian_filter(lum * m, 45) / np.maximum(ndimage.gaussian_filter(m, 45), 1e-3)
        gain = np.where(ndimage.gaussian_filter(m, 45) > 0.25, (TONE.mean() / np.maximum(broad, 1)).clip(0.85, 1.2), 1.0)
        c[..., :3] = (rgb * (1 + (gain - 1)[..., None] * m[..., None])).clip(0, 255)
        card = Image.fromarray(c.astype('uint8'), card.mode)
    if name != 'telescope': card = rich(card)
    card.save(os.path.join(OUT, f'bay-{name}.png'))
    if name != 'telescope':                                # a normal map from the painting's own shading: joints and reveals are dark, so they sink; mouldings' lit edges stand
        c = np.asarray(card.convert('RGB'), float).mean(2) / 255
        h = ndimage.gaussian_filter(c, 1.0) - ndimage.gaussian_filter(c, 14)        # the broad tone taken out: only joints, edges and mouldings
        dx, dy = ndimage.sobel(h, axis=1), ndimage.sobel(h, axis=0)
        k = 3.5
        n = np.dstack([-k * dx, k * dy, np.ones_like(h)]); n /= np.linalg.norm(n, axis=2, keepdims=True)
        Image.fromarray(((n * 0.5 + 0.5) * 255).clip(0, 255).astype('uint8')).save(os.path.join(OUT, f'bay-{name}-n.png'))
    if name in GLOW:                                       # the glass: dark and nearly hueless; the lead between the panes stays unlit
        c = np.asarray(card.convert('RGB'), float)
        glass = ndimage.binary_erosion(ndimage.binary_opening((c.max(2) < 100) & ((c.max(2) - c.min(2)) < 45), iterations=1), iterations=1)   # in from the frame's shaded reveal
        lum = ndimage.gaussian_filter(glass.astype(float), 1.2)[..., None]
        yy = np.linspace(1.0, 0.55, c.shape[0])[:, None, None]      # brighter towards the top, as lamplight on a ceiling
        Image.fromarray((AMBER * lum * yy).clip(0, 255).astype('uint8')).resize((card.width // 2, card.height // 2), Image.LANCZOS).save(os.path.join(OUT, f'bay-{name}-glow.png'))
    print(f'bay-{name}: {card.size}, {card.width / card.height:.3f} wide per high' + (', see-through' if hole else ''))
