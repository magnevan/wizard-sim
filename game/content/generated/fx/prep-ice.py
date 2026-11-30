"""Makes Ice's sprite atlases for the game from the Codex originals in raw/ (prompts in
tools/concept-gen/prompts/2026-11-30-ice/ice-*-sprites-*.txt).

    python game/content/generated/fx/prep-ice.py [shards-take] [glitter-take]

- ice-shards.png: 4 x 4 ice shards in flight (raw/ice-shards-<take>.png, drawn on flat magenta, each pointing right),
  keyed to alpha (distance from magenta, with the magenta spill pulled out of the edges), 1024 px, cells of 256.
  The Shard stream's sprites (view3d/fx/ice-stream.ts), one cell per shard by its seed.
- ice-glitter.png: 4 x 4 small ice bursts on black (raw/ice-glitter-<take>.png), 1024 px, added as light (no alpha).
"""
import sys
from pathlib import Path
from PIL import Image
import numpy as np

HERE = Path(__file__).parent
RAW = HERE / 'raw'


def shards(take):
    img = np.asarray(Image.open(RAW / f'ice-shards-{take}.png').convert('RGB').resize((1024, 1024), Image.LANCZOS), dtype=np.float32) / 255.0
    r, g, b = img[..., 0], img[..., 1], img[..., 2]
    # magenta is high red and blue with low green: how far each pixel is from it decides the alpha
    d = np.sqrt((r - 1.0) ** 2 + (g - 0.0) ** 2 + (b - 1.0) ** 2)
    a = np.clip((d - 0.25) / 0.35, 0.0, 1.0)
    # despill: ice is cyan to white, so red never exceeds green there; pull the magenta's red out of the edges
    r2 = np.minimum(r, g + 0.04)
    b2 = np.where(a < 1.0, np.minimum(b, np.maximum(g, r2) + 0.25), b)
    out = np.dstack([r2, g, b2, a])
    Image.fromarray((out * 255 + 0.5).astype(np.uint8), 'RGBA').save(HERE / 'ice-shards.png', optimize=True)


def glitter(take):
    Image.open(RAW / f'ice-glitter-{take}.png').convert('RGB').resize((1024, 1024), Image.LANCZOS).save(HERE / 'ice-glitter.png', optimize=True)


if __name__ == '__main__':
    shards(sys.argv[1] if len(sys.argv) > 1 else '1')
    glitter(sys.argv[2] if len(sys.argv) > 2 else '1')
