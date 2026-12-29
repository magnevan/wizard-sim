"""Puts a generated land's painted ground together: its square tiles one under the other in one picture, because the ground's
shaders have no texture unit to spare for each (read by game/packages/client/src/world/land-look.ts LAND_TILES_GLSL).

  python3 tools/kit/land_tiles.py [chalk pass ...]

From game/content/generated/textures/src/land-<tile>.jpg (or .png, for loose stones with their height in alpha) to textures/land-<name>.png, 512 wide and 576 high for each: every tile 512 px, with 32 px of
itself above and below it so that a blurred read near its edge stays inside it. A new land needs its line in LANDS and its tiles
painted to repeat (the prompts are in textures/src/land-tiles.txt).
"""
import os, sys
from PIL import Image

TEX = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'game', 'content', 'generated', 'textures')
#: the tiles of each land, top to bottom (chalk: short turf, dry thin turf, the bare chalk, loose chalk and flints; the pass: bare earth, snow, winter turf, its roads' grit, loose slate)
LANDS = {'chalk': ['short', 'dry', 'chalk', 'flints'], 'pass': ['earth', 'snow', 'straw', 'road', 'slate']}
S, PAD = 512, 32


def stack(tiles):
    step = S + 2 * PAD
    out = Image.new('RGBA', (S, step * len(tiles)))
    for i, name in enumerate(tiles):
        src = os.path.join(TEX, 'src', f'land-{name}')
        t = Image.open(src + ('.png' if os.path.exists(src + '.png') else '.jpg')).convert('RGBA')
        if t.size != (S, S): t = t.resize((S, S), Image.LANCZOS)
        one = Image.new('RGBA', (S, step))
        for k in (-1, 0, 1): one.paste(t, (0, PAD + k * S))
        out.paste(one, (0, i * step))
    return out


if __name__ == '__main__':
    for name in sys.argv[1:] or LANDS:
        stack(LANDS[name]).save(os.path.join(TEX, f'land-{name}.png'), optimize=True)
        print(f'land-{name}.png: {", ".join(LANDS[name])}')
