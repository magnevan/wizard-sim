"""Derives a height map and a normal map from the kit's painted tiling textures, so a surface has relief that matches its paint.

  python tools/kit/relief.py [<name> ...]          (no names: every texture in RELIEF below)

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
    'sandstone-trim': dict(joint=0.5, width=4, grain=0.1, strength=0.8),
    'dressed-stone': dict(joint=0.3, width=4, grain=0.08, strength=0.25),
    'slate': dict(joint=1.0, width=4, grain=0.18, strength=5.0),
    'deck': dict(joint=0.9, width=4, grain=0.30, strength=4.0),
}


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


if __name__ == '__main__':
    names = sys.argv[1:] or sorted(RELIEF)
    for name in names:
        src = os.path.join(OUT, name + '.png')
        if not os.path.exists(src): print(f'{name}: no {src}, skipped'); continue
        height, normal = relief(Image.open(src), **RELIEF.get(name, {}))
        os.makedirs(os.path.join(OUT, 'relief'), exist_ok=True)
        height.save(os.path.join(OUT, 'relief', name + '-height.png')); normal.save(os.path.join(OUT, 'relief', name + '-normal.png'))
        print(f'{name}: height and normal, {height.size[0]} px')
