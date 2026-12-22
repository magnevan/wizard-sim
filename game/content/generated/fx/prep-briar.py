"""Makes briar-bark.png and briar-sprigs.png (the living hedge) from the painted originals in raw/: python prep-briar.py"""
import numpy as np
from pathlib import Path
from PIL import Image
here = Path(__file__).parent
Image.open(here / 'raw/briar-bark.png').convert('RGB').resize((512, 512), Image.LANCZOS).save(here / 'briar-bark.png', optimize=True)
a = np.asarray(Image.open(here / 'raw/briar-sprigs.png').convert('RGB')).astype(float) / 255
# how magenta a pixel is: red and blue both over green
key = np.clip((np.minimum(a[..., 0], a[..., 2]) - a[..., 1]) / 0.75, 0, 1)
alpha = np.clip(1 - key * 1.15, 0, 1)
rgb = np.clip((a - (1 - alpha[..., None]) * np.array([1, 0, 1])) / np.maximum(alpha[..., None], 0.05), 0, 1)
rgb[..., 0] = np.minimum(rgb[..., 0], rgb[..., 1] * 1.6); rgb[..., 2] = np.minimum(rgb[..., 2], rgb[..., 1] * 1.05)
# leaf colour spread out under the clear edge, so no dark or pink rim is filtered in
known = alpha > 0.9; rgb[~known] = 0
for _ in range(24):
    n = np.zeros(known.shape); s = np.zeros(rgb.shape)
    for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        k = np.roll(known, (dy, dx), (0, 1)); n += k; s += np.roll(rgb, (dy, dx), (0, 1)) * k[..., None]
    new = ~known & (n > 0); rgb[new] = s[new] / n[new][:, None]; known |= new
rgb[~known] = [0.12, 0.25, 0.06]
half = lambda x: x.reshape(512, 2, 512, 2, -1).mean((1, 3))
out = np.concatenate([half(rgb), half(alpha[..., None])], -1)
Image.fromarray((out * 255).round().astype('uint8'), 'RGBA').save(here / 'briar-sprigs.png', optimize=True)
