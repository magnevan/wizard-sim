#!/usr/bin/env python3
"""Cuts Astra's HUD kit sheets into the transparent WebP pieces the painted HUD loads.

Usage: python3 tools/hud-kit/cut.py [SHEET_DIR] [OUT_DIR]
  SHEET_DIR  holds kit.png, extra-life.png (a rim over a fill), icons.png (4x3, #ff00ff) and bindings2.png (4x2, #00ff00);
             default /mnt/project-files/astra/2026-12-21-spell-hud/kit
  OUT_DIR    default game/packages/client/public/hud

The sheets stay out of git; only what this writes is committed. Sizes are 1.5x the CSS size the HUD
draws them at (packages/client/src/painted-hud.ts, PIECES), so they stay sharp on a 2x screen at 0.75 scale.
Magenta pieces are keyed by flood fill from the sheet's border (so purples inside a piece survive), with a soft
edge and the key colour despilled out. The green binding icons are glows, so their alpha is read from how
much purple they carry. why: code/2026-12-21-painted-hud-dom
"""
import json, os, sys
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

SHEETS = sys.argv[1] if len(sys.argv) > 1 else '/mnt/project-files/astra/2026-12-21-spell-hud/kit'
OUT = sys.argv[2] if len(sys.argv) > 2 else os.path.join(os.path.dirname(__file__), '../../game/packages/client/public/hud')
os.makedirs(OUT, exist_ok=True)


def load(name):
    return np.asarray(Image.open(os.path.join(SHEETS, name)).convert('RGB')).astype(np.float32)


def key_magenta(rgb, flood=True):
    """RGB (h,w,3) on #ff00ff -> RGBA uint8. Background = pixels near the key colour reachable from the border."""
    R, G, B = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    spill = np.clip(np.minimum(R, B) - G, 0, 255)  # 255 on the key, ~0 on neutral and warm colours
    hard = spill > 170
    lab, _ = ndi.label(hard)
    border = np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))
    bg = np.isin(lab, border[border > 0]) if flood else hard  # icons have holes (a ring's inside) the flood cannot reach
    near = ndi.binary_dilation(bg, iterations=3)
    soft = np.clip((spill - 60) / 150.0, 0, 1)  # 0 = piece, 1 = key
    a = np.where(bg, 0.0, np.where(near, 1 - soft, 1.0))
    a = np.where(bg, 0.0, a)
    a = ndi.gaussian_filter(a, 0.5) * (~bg) + 0 * bg
    out = np.empty(rgb.shape, np.float32)
    key = np.array([255, 0, 255], np.float32)
    safe = np.maximum(a, 0.08)[..., None]
    out[:] = np.where((near & ~bg)[..., None], (rgb - (1 - a)[..., None] * key) / safe, rgb)
    out = np.clip(out, 0, 255)
    # whatever pink fringe is left: pull R and B down to G plus what the piece's own colour allows
    fr = (near & ~bg)
    cap = np.maximum(G, 0) + 40
    out[..., 0] = np.where(fr & (out[..., 0] > out[..., 1] + 60) & (out[..., 2] > out[..., 1] + 60), np.minimum(out[..., 0], np.maximum(cap, out[..., 2] * 0.0 + cap)), out[..., 0])
    rgba = np.dstack([out, np.clip(a, 0, 1) * 255]).astype(np.uint8)
    rgba[bg] = 0
    return rgba


def key_green_glow(rgb):
    """Purple glows on #00ff00: alpha is how much red/blue there is (the key has none)."""
    R, G, B = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    a = np.clip(np.maximum(R / 200.0, B / 235.0), 0, 1)
    a = np.where(a < 0.05, 0, a)
    key = np.array([0, 255, 0], np.float32)
    safe = np.maximum(a, 0.05)[..., None]
    fg = np.clip((rgb - (1 - a)[..., None] * key) / safe, 0, 255)
    fg[..., 1] = np.minimum(fg[..., 1], np.maximum(fg[..., 0], fg[..., 2]) * 0.8)  # no green left in a purple
    return np.dstack([fg, a * 255]).astype(np.uint8)


def trim(rgba):
    ys, xs = np.where(rgba[..., 3] > 12)
    return rgba[ys.min():ys.max() + 1, xs.min():xs.max() + 1]


def save(rgba, name, size=None, q=88):
    im = Image.fromarray(rgba, 'RGBA')
    if size:
        # resize premultiplied, so a soft edge does not pick up the colour of what was transparent
        arr = np.asarray(im).astype(np.float32)
        arr[..., :3] *= arr[..., 3:4] / 255
        im = Image.fromarray(arr.astype(np.uint8), 'RGBA').resize(size, Image.LANCZOS)
        a = np.asarray(im).astype(np.float32)
        a[..., :3] = np.where(a[..., 3:4] > 0, a[..., :3] * 255 / np.maximum(a[..., 3:4], 1), 0)
        im = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8), 'RGBA')
    path = os.path.join(OUT, name + '.webp')
    im.save(path, 'WEBP', quality=q, alpha_quality=100, method=6)
    print(f'{name:16s} {im.size[0]}x{im.size[1]}  {os.path.getsize(path) // 1024} KB')
    return im.size


def fill_rect(rgb, x0, x1, y0, y1):
    """Paints a rectangle over with the panel's plum (its inside is flat, 40 20 38, with a little grain)."""
    rng = np.random.default_rng(3)
    patch = np.array([40, 20, 37], np.float32) + rng.normal(0, 2.2, (y1 - y0, x1 - x0, 1))
    rgb[y0:y1, x0:x1] = ndi.gaussian_filter(patch, (0.9, 0.9, 0))


def main():
    kit = load('kit.png')
    # the sheet's pieces, by their boxes in kit.png (x0, x1, y0, y1)
    box = {
        'frame': (44, 976, 19, 333), 'panel-left': (23, 481, 362, 612), 'panel-right': (537, 1047, 362, 612), 'banner': (1073, 1654, 435, 534),
        'cap': (59, 259, 633, 822), 'cap-down': (320, 521, 632, 822), 'cap-lit': (582, 784, 633, 822),
        'ring': (854, 1060, 622, 831), 'ring-lit': (1122, 1330, 622, 831),
        'trough': (59, 525, 856, 919), 'fill-red': (581, 955, 858, 917), 'fill-gold': (1004, 1366, 858, 917),
        'pip-lit': (1427, 1489, 842, 930), 'pip-off': (1532, 1593, 842, 930),
    }
    pad = 8
    # the side panels carry three baked troughs / rings: paint those over, the HUD lays out its own
    k2 = kit.copy()
    fill_rect(k2, 60, 452, 408, 574)      # left panel: three bars
    fill_rect(k2, 566, 1018, 410, 574)    # right panel: three rings
    cut = {}
    for name, (x0, x1, y0, y1) in box.items():
        src = k2 if name.startswith('panel') else kit
        cut[name] = trim(key_magenta(src[max(0, y0 - pad):y1 + pad, max(0, x0 - pad):x1 + pad]))
    # a lit ring without its sword: the empty ring's inside under the lit ring's rim
    e, l = cut['ring'], cut['ring-lit']
    h, w = min(e.shape[0], l.shape[0]), min(e.shape[1], l.shape[1])
    yy, xx = np.mgrid[:h, :w]
    inner = ((xx - w / 2) ** 2 + (yy - h / 2) ** 2) < (w * 0.36) ** 2
    lit = l[:h, :w].copy()
    lit[inner] = e[:h, :w][inner]
    cut['ring-lit'] = lit
    sizes = {  # file: output px (1.5x the CSS px of PIECES in painted-hud.ts)
        'frame': (870, 288), 'panel-left': (465, 248), 'panel-right': (480, 232), 'banner': (570, 90),
        'cap': (120, 113), 'cap-down': (120, 113), 'cap-lit': (120, 113), 'ring': (96, 96), 'ring-lit': (96, 96),
        'trough': (330, 40), 'fill-red': (300, 38), 'fill-gold': (300, 38), 'pip-lit': (20, 28), 'pip-off': (20, 28),
    }
    for name, size in sizes.items():
        save(cut[name], name, size)
    # a Life ward's rim, hollow, and the fill for the extra health, one above the other
    life = load('extra-life.png')
    half = 330  # the row between them
    save(trim(key_magenta(life[:half], False)), 'rim-life', (456, 68))
    save(trim(key_magenta(life[half:], False)), 'fill-life', (300, 38))
    # icons: every one centred in a square as big as the biggest, so their relative sizes are Astra's
    for sheet, cols, rows, names, keyer in (
        ('icons.png', 4, 3, ['water', 'life', 'shield', 'cold', 'lightning', 'arcane', 'sigil', 'fire', 'earth', 'ice', 'steam', 'health'], lambda a: key_magenta(a, False)),
        ('bindings2.png', 4, 2, ['b-weapon', 'b-turret', 'b-glyph', 'b-orbital', 'b-aura', 'b-haste', 'b-rockwall', 'b-icewall'], key_green_glow),
    ):
        rgb = load(sheet)
        ch, cw = rgb.shape[0] // rows, rgb.shape[1] // cols
        cells = [keyer(rgb[r * ch:(r + 1) * ch, c * cw:(c + 1) * cw]) for r in range(rows) for c in range(cols)]
        side = max(max(trim(c).shape[:2]) for c in cells) + 6
        for name, c in zip(names, cells):
            t = trim(c)
            sq = np.zeros((side, side, 4), np.uint8)
            y, x = (side - t.shape[0]) // 2, (side - t.shape[1]) // 2
            sq[y:y + t.shape[0], x:x + t.shape[1]] = t
            save(sq, name, (96, 96))


main()
