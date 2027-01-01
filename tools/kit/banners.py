"""Cut the Codex banner sheet (seven element banners on magenta) into the dress.banner emblem textures.

usage: python tools/kit/banners.py [sheet.png]
       python tools/kit/banners.py --one <emblem> <picture.png>
  sheet: default game/content/generated/textures/src/banners.png (prompt: tools/concept-gen/prompts/2026-11-25-banners/)
  --one: one banner on magenta, cut to banner-<emblem>.png (the gates' blue star: prompts/2026-12-16-star-banner/)
  writes game/content/generated/textures/banner-<emblem>.png, magenta keyed to alpha, each cropped to its banner and
  scaled to 256 px wide (the renderer hangs it as a cut-out plane at its own aspect).
"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = Path(__file__).resolve().parents[2]
TEX = ROOT / 'game/content/generated/textures'
ORDER = ['fire', 'cold', 'water', 'life', 'shield', 'arcane', 'earth']   # left to right, as the prompt asks


def main():
    if len(sys.argv) == 4 and sys.argv[1] == '--one':
        names, src = [sys.argv[2]], Path(sys.argv[3])
    else:
        names, src = ORDER, Path(sys.argv[1]) if len(sys.argv) > 1 else TEX / 'src/banners.png'
    im = np.asarray(Image.open(src).convert('RGB')).astype(np.int16)
    r, g, b = im[..., 0], im[..., 1], im[..., 2]
    # magenta: red and blue high, green well under both (keeps gold, red, violet cloth)
    key = (r > 150) & (b > 150) & (g < np.minimum(r, b) - 90)
    # (violet cloth in the light is as near to magenta: what the sheet's own ground doesn't reach is cloth, but for the clear
    # magenta between a banner's loops)
    part, n = ndimage.label(key)
    edge = set(np.r_[part[0], part[-1], part[:, 0], part[:, -1]].tolist()) - {0}
    pure = ndimage.mean((r > 215) & (b > 215) & (g < 60), part, range(n + 1))
    key = np.isin(part, [k for k in range(1, n + 1) if k in edge or pure[k] > 0.5])
    alpha = np.where(key, 0, 255).astype(np.uint8)
    cols = (alpha > 0).sum(0) > 4
    runs, x = [], 0
    while x < len(cols):
        if cols[x]:
            x0 = x
            while x < len(cols) and cols[x]: x += 1
            if x - x0 > 40: runs.append((x0, x))
        x += 1
    if len(runs) != len(names): sys.exit(f'found {len(runs)} banners, expected {len(names)}')
    rgba = np.dstack([im.astype(np.uint8), alpha])
    for name, (x0, x1) in zip(names, runs):
        rows = np.where((alpha[:, x0:x1] > 0).sum(1) > 2)[0]
        cut = Image.fromarray(rgba[rows[0]:rows[-1] + 1, x0:x1], 'RGBA')
        w = 256; cut = cut.resize((w, round(cut.height * w / cut.width)), Image.LANCZOS)
        cut.save(TEX / f'banner-{name}.png')
        print(name, cut.size)


if __name__ == '__main__':
    main()
