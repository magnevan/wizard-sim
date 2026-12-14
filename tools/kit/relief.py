"""Derives a height map and a normal map from the kit's painted tiling textures, so a surface has relief that matches its paint.

  python tools/kit/relief.py [<name> ...]          (no names: every texture in RELIEF below)
  python tools/kit/relief.py --height <height picture> <out name> [strength]
      a trial set from a height map made elsewhere (a Codex painting): writes relief/<out name>-height.png (grey,
      stretched to the full range) and -normal.png from it, to compare with the derived maps. A painted ornament's
      relief is made this way too, named decor-<picture>: the building's picture materials wear
      relief/decor-<picture>-normal.png when it is there
  python tools/kit/relief.py --derived <name> <out name>
      the maps derived from <name>'s paint, written under another name (to compare with a painted height)
  python tools/kit/relief.py --packed [<name>]       (default rock)
      the packed relief map for a triplanar shader: relief/<name>-relief.png, half the paint's size, height in R
      and its slopes in G and B (see packed() below). The cast Stone walls read relief/rock-relief.png
      (game/packages/client/src/view3d/fx/standins-batch.ts); why: code/2026-12-14-rock-relief-packed

A texture with a painted height map (textures/src/relief-<name>-height.png, a Codex painting of the paint's own
layout, listed in PAINTED with how steep its normals are) takes its height from that picture, since a painter knows
what the paint cannot say: that a slate is a tilted plane lapping the course below. Its normals come from the height.

Reads game/content/generated/textures/<name>.png (made by textures.py) and writes, in textures/relief/ (a folder of
its own: the kit's renderer loads every picture in textures/ as a colour tile),
  <name>-height.png  8-bit grey: white is the surface's face, black its deepest joint
  <name>-normal.png  tangent-space normals (red +u, green +v up the picture, blue out), from that height

The height is read from the paint: the joints between stones (or slates, or boards) are thin dark lines, so what is
darker than its surroundings is low. The picture's slow changes of tone (one block paler than the next, painted light)
are taken out first so they do not become hills, and a little of the fine grain is kept as roughness on the faces.
Everything wraps round the picture's edges, so the maps tile as the paint does.

RELIEF holds each texture's settings: `joint` how deep the joints read (0 to 1), `width` how wide a dark line counts
as a joint (px at 1024), `grain` how much fine grain is kept, `strength` how steep the normals are.
"""
import os, sys
import numpy as np
from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
OUT = os.path.join(ROOT, 'game', 'content', 'generated', 'textures')
RELIEF = {
    'ashlar': dict(joint=1.0, width=5, grain=0.22, strength=5.0),
    'smooth-stone': dict(joint=0.3, width=4, grain=0.12, strength=1.1),
    'limestone': dict(joint=1.0, width=5, grain=0.2, strength=3.0),
    'sandstone': dict(joint=0.8, width=6, grain=0.2, strength=2.2),
    'sandstone-plain': dict(joint=0.1, width=4, grain=0.1, strength=0.35),
    'sandstone-trim': dict(joint=0.5, width=4, grain=0.1, strength=0.8),
    'dressed-stone': dict(joint=0.3, width=4, grain=0.08, strength=0.25),
    'slate': dict(joint=1.0, width=4, grain=0.18, strength=5.0),
    'deck': dict(joint=0.9, width=4, grain=0.30, strength=4.0),
}

# textures whose height is a painting (textures/src/relief-<name>-height.png), and how steep its normals are
PAINTED = {'slate': 5.0}


def blur(a, sigma):
    """A Gaussian blur that wraps round the edges (in the frequency domain)."""
    fy = np.fft.fftfreq(a.shape[0])[:, None]; fx = np.fft.fftfreq(a.shape[1])[None, :]
    return np.real(np.fft.ifft2(np.fft.fft2(a) * np.exp(-2 * (np.pi * sigma) ** 2 * (fx * fx + fy * fy))))


def relief(img, joint=1.0, width=5, grain=0.2, strength=4.0):
    a = np.asarray(img.convert('RGB'), dtype=np.float64) / 255
    lum = a @ np.array([0.299, 0.587, 0.114])
    k = lum.shape[0] / 1024
    # what is darker than its neighbourhood, at the scale of a joint: the slow tone of the paint taken out
    local = lum - blur(lum, 14 * k)
    dark = np.clip(-local, 0, None)
    # a joint is a dark line as wide as `width`: scaled by how dark the darkest tenth of a percent is, and softened
    top = np.percentile(dark, 99.5) or 1.0
    j = blur(np.clip(dark / top, 0, 1) ** 1.3, width * k * 0.35)
    j = np.clip(j / (np.percentile(j, 99.5) or 1.0), 0, 1)
    # fine grain on the faces, faded out in the joints
    fine = lum - blur(lum, 2.5 * k)
    fine = fine / (np.percentile(np.abs(fine), 99) or 1.0)
    h = 1 - joint * j + grain * 0.12 * np.clip(fine, -1, 1) * (1 - j)
    h = np.clip((h - h.min()) / (h.max() - h.min() or 1.0), 0, 1)
    # the normals, from a slightly softened height so single pixels do not sparkle; row 0 is the picture's top (v = 1)
    s = blur(h, 0.8 * k)
    du = (np.roll(s, -1, 1) - np.roll(s, 1, 1)) / 2
    dv = (np.roll(s, 1, 0) - np.roll(s, -1, 0)) / 2
    n = np.dstack([-du * strength * 4, -dv * strength * 4, np.ones_like(s)])
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    return (Image.fromarray((h * 255).round().astype(np.uint8), 'L'),
            Image.fromarray(((n * 0.5 + 0.5) * 255).round().astype(np.uint8), 'RGB'))


def from_height(src, name, strength=5.0, size=1024):
    """Height and normal maps from a painted height picture: grey, stretched to the full range, its normals as relief() makes them. `size` wide, in the picture's own proportions."""
    im = Image.open(src).convert('L')
    h = np.asarray(im.resize((size, max(1, round(size * im.size[1] / im.size[0]))), Image.LANCZOS), dtype=np.float64) / 255
    lo, hi = np.percentile(h, 0.5), np.percentile(h, 99.5)
    h = np.clip((h - lo) / ((hi - lo) or 1.0), 0, 1)
    s = blur(h, 0.8)
    du = (np.roll(s, -1, 1) - np.roll(s, 1, 1)) / 2
    dv = (np.roll(s, 1, 0) - np.roll(s, -1, 0)) / 2
    n = np.dstack([-du * strength * 4, -dv * strength * 4, np.ones_like(s)])
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    os.makedirs(os.path.join(OUT, 'relief'), exist_ok=True)
    Image.fromarray((h * 255).round().astype(np.uint8), 'L').save(os.path.join(OUT, 'relief', name + '-height.png'))
    Image.fromarray(((n * 0.5 + 0.5) * 255).round().astype(np.uint8), 'RGB').save(os.path.join(OUT, 'relief', name + '-normal.png'))
    print(f'{name}: height and normal from {src}, {size} px')


def packed(img):
    """The packed relief map, at half the paint's size (2x2 pixels averaged): R the height, G and B its slopes.

    The height is the paint's luminance with the broad light taken out (less a 15.5 px blur, at the half size), softened
    by 0.8 px, divided by its spread and pressed through a tanh so the deepest cracks and brightest knobs don't clip:
    0.5075 + 0.4469 tanh(0.4704 z + 0.0638), as 8-bit. The numbers are fitted to the committed map, which this
    reproduces to about 3 levels in 255, not byte for byte.
    G and B are the 8-bit height's central differences toward +u (right) and +v (up the picture, row 0 being v = 1):
    128 + 125 (h[+1] - h[-1]), h in 0..1, so 128 is flat and a slope of 0.51 a texel fills the range. The shader
    reads slope = channel - 128/255 per projection; the mip chain then averages slopes, not normals, so distant
    ridges fade instead of sparkling."""
    a = np.asarray(img.convert('RGB'), dtype=np.float64) / 255
    lum = a @ np.array([0.299, 0.587, 0.114])
    hh, ww = lum.shape[0] // 2, lum.shape[1] // 2
    lum = lum[:hh * 2, :ww * 2].reshape(hh, 2, ww, 2).mean((1, 3))
    x = blur(lum - blur(lum, 15.5), 0.8)
    h = np.clip(np.round(255 * (0.5075 + 0.4469 * np.tanh(0.4704 * x / (x.std() or 1.0) + 0.0638))), 0, 255)
    h01 = h / 255
    du = np.roll(h01, -1, 1) - np.roll(h01, 1, 1)
    dv = np.roll(h01, 1, 0) - np.roll(h01, -1, 0)
    slope = lambda d: np.clip(np.round(128 + 125 * d), 0, 255)
    return Image.fromarray(np.dstack([h, slope(du), slope(dv)]).astype(np.uint8), 'RGB')


if __name__ == '__main__':
    if sys.argv[1:2] == ['--packed']:
        name = sys.argv[2] if len(sys.argv) > 2 else 'rock'
        out = os.path.join(OUT, 'relief', name + '-relief.png')
        os.makedirs(os.path.dirname(out), exist_ok=True)
        packed(Image.open(os.path.join(OUT, name + '.png'))).save(out)
        print(f'{name}: packed relief (height R, slopes G B) -> {out}')
        sys.exit(0)
    if sys.argv[1:2] == ['--height']:
        from_height(sys.argv[2], sys.argv[3], float(sys.argv[4]) if len(sys.argv) > 4 else 5.0)
        sys.exit(0)
    derived = sys.argv[1:2] == ['--derived']
    names = [sys.argv[2]] if derived else sys.argv[1:] or sorted(RELIEF)
    for name in names:
        painted = os.path.join(OUT, 'src', f'relief-{name}-height.png')
        if name in PAINTED and os.path.exists(painted) and not derived:
            from_height(painted, name, PAINTED[name]); continue
        src = os.path.join(OUT, name + '.png')
        if not os.path.exists(src): print(f'{name}: no {src}, skipped'); continue
        height, normal = relief(Image.open(src), **RELIEF.get(name, {}))
        os.makedirs(os.path.join(OUT, 'relief'), exist_ok=True)
        out = sys.argv[3] if derived else name
        height.save(os.path.join(OUT, 'relief', out + '-height.png')); normal.save(os.path.join(OUT, 'relief', out + '-normal.png'))
        print(f'{name}: height and normal, {height.size[0]} px')
