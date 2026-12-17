"""
Checks a tiling texture before it goes into content/generated/textures (painted tiles from Astra or anywhere else):

  python tools/kit/tile_check.py <tile.png> [--tile 8] [--px-per-u 27] [--sheet out.jpg]

1. Seam: the tile is shifted by half both ways, so its own edges meet in the middle; the colour step across those
   middle lines must stay within SEAM times the step between neighbouring pixels anywhere else.
2. Repeat: what shows at game camera (the tile scaled to --tile u at --px-per-u px per u, 27 at cam 34 at 1080p): the
   tile's broad blotches (its light, blurred to a fifth of a tile) must not vary more than REPEAT of its mean, since
   broad blotches are what makes a grid of repeats read from afar.
Writes a sheet (the half-shifted tile, and 4x4 repeats at game camera scale) to look at, and exits 1 on a failure.
--heal out.png writes the tile with its wrap softened first (a painted tile's edges often meet in a faint line: the
pixels within HEAL px of the wrap are blended toward a blur of themselves) and checks that instead.
--height-alpha out.png then writes the game's texture: the (healed) colour with a height in its alpha (the painting's
own light, softened and stretched to 0.35..1, never near 0 so no browser drops the colour under it), which the side
shader bends its shading by (kit-render.ts cliffBump).
why: code/2026-12-17-cliff-side-relief
"""
import argparse
import sys

import numpy as np
from PIL import Image, ImageFilter

SEAM = 1.6     # the half-shift's middle step, at most this times the median neighbour step
REPEAT = 0.12  # the broad blotches' spread, at most this share of the mean light
HEAL = 6       # px either side of the wrap that --heal softens


def heal(im):
    """The tile with its wrap softened: shifted by half, the middle lines blended toward a blur, shifted back."""
    a = np.asarray(im).astype(np.float32)
    h, w = a.shape[:2]
    s = np.roll(np.roll(a, h // 2, 0), w // 2, 1)
    b = np.asarray(Image.fromarray(s.astype(np.uint8)).filter(ImageFilter.GaussianBlur(2.0))).astype(np.float32)
    wy = np.clip(1 - np.abs(np.arange(h) - (h // 2 - 0.5)) / HEAL, 0, 1)[:, None]
    wx = np.clip(1 - np.abs(np.arange(w) - (w // 2 - 0.5)) / HEAL, 0, 1)[None, :]
    wt = np.maximum(wy, wx)[..., None]
    s = s * (1 - wt) + b * wt
    return Image.fromarray(np.roll(np.roll(s, -(h // 2), 0), -(w // 2), 1).round().clip(0, 255).astype(np.uint8))


def check(path, tile=8.0, ppu=27.0, sheet=None, healed=None):
    im = Image.open(path).convert('RGB')
    if healed:
        im = heal(im)
        im.save(healed)
        path = healed
    a = np.asarray(im).astype(np.float32)
    h, w = a.shape[:2]
    s = np.roll(np.roll(a, h // 2, 0), w // 2, 1)
    # the step across a line of pixels: between row/col i-1 and i
    def step(x, axis):
        return np.abs(np.diff(x, axis=axis)).sum(-1)
    dy, dx = step(s, 0), step(s, 1)
    seam = max(dy[h // 2 - 1].mean(), dx[:, w // 2 - 1].mean())
    usual = np.median(np.concatenate([dy.mean(1), dx.mean(0)]))
    lum = np.asarray(im.convert('L')).astype(np.float32)
    size = max(8, int(round(tile * ppu)))
    small = Image.fromarray(lum.astype(np.uint8)).resize((size, size), Image.LANCZOS)
    pad = np.pad(np.asarray(small).astype(np.float32), size // 2, mode='wrap')
    broad = np.asarray(Image.fromarray(pad.astype(np.uint8)).filter(ImageFilter.GaussianBlur(size / 5)))[size // 2:-(size // 2) or None, size // 2:-(size // 2) or None].astype(np.float32)
    spread = broad.std() / max(broad.mean(), 1.0)
    ok_seam, ok_rep = seam <= SEAM * usual, spread <= REPEAT
    print(f'{path}: seam {seam:.1f} vs usual {usual:.1f} ({seam / max(usual, 1e-6):.2f}x, max {SEAM}) {"ok" if ok_seam else "FAIL"}; '
          f'broad blotches {spread:.3f} of mean (max {REPEAT}) at {size} px a tile {"ok" if ok_rep else "FAIL"}')
    if sheet:
        rep = im.resize((size, size), Image.LANCZOS)
        S = Image.new('RGB', (w + 20 + size * 4, max(h, size * 4)))
        S.paste(Image.fromarray(s.astype(np.uint8)), (0, 0))
        for i in range(4):
            for j in range(4):
                S.paste(rep, (w + 20 + i * size, j * size))
        S.save(sheet, quality=88)
    return ok_seam and ok_rep


def height_alpha(im, out):
    a = np.asarray(im.convert('RGB'))
    L = np.asarray(im.convert('L')).astype(np.float32)
    pad = np.pad(L, 16, mode='wrap')
    H = np.asarray(Image.fromarray(pad.astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.5))).astype(np.float32)[16:-16, 16:-16]
    lo, hi = np.percentile(H, 2), np.percentile(H, 98)
    H = np.clip((H - lo) / max(hi - lo, 1e-3), 0, 1)
    Image.fromarray(np.dstack([a, ((0.35 + 0.65 * H) * 255).astype(np.uint8)]), 'RGBA').save(out, optimize=True)


if __name__ == '__main__':
    p = argparse.ArgumentParser()
    p.add_argument('png')
    p.add_argument('--tile', type=float, default=8.0)
    p.add_argument('--px-per-u', type=float, default=27.0)
    p.add_argument('--sheet')
    p.add_argument('--heal')
    p.add_argument('--height-alpha')
    o = p.parse_args()
    ok = check(o.png, o.tile, o.px_per_u, o.sheet, o.heal)
    if ok and o.height_alpha:
        height_alpha(Image.open(o.heal or o.png), o.height_alpha)
    sys.exit(0 if ok else 1)
