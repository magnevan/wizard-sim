"""Makes the neutral wood grain the building looks wear (textures/looks/grain.png, and its height and normal maps in textures/relief/), and a small copy of the meadow for turf roofs.

  python tools/kit/grain.py

The kit's own timber (deck.png) is orange boards with joints: a log, a shingle or a grey weathered beam cut from it
shows the joints, and its paint has almost no blue to tint. This tile is grey, has no joints, and wraps both ways; its
grain runs along u. A look (tools/kit/looks/) gives every piece its colour through the mesh's vertex colours, so one
material draws all of a house's wood and thatch. why: code/2026-12-26-building-looks
"""
import os
import numpy as np
from PIL import Image
from relief import OUT, blur

N = 512
MEAN = 0.62   # the tile's mean, linear light: dress.ts divides by it, so a look's colours come out as written


def noise(rng, su, sv):
    """Noise that wraps, stretched su along the grain and sv across it (px), from -1 to 1."""
    fy = np.fft.fftfreq(N)[:, None]; fx = np.fft.fftfreq(N)[None, :]
    a = np.real(np.fft.ifft2(np.fft.fft2(rng.standard_normal((N, N))) * np.exp(-2 * np.pi ** 2 * ((su * fx) ** 2 + (sv * fy) ** 2))))
    return a / np.abs(a).max()


def main():
    rng = np.random.default_rng(11)
    y, x = np.mgrid[0:N, 0:N]
    # the grain's lines bend a little together, and round a few knots
    bend = noise(rng, 60, 26) * 16
    knots = np.zeros((N, N))
    for _ in range(5):
        cx, cy, r = rng.uniform(0, N), rng.uniform(0, N), rng.uniform(7, 12)
        dx = (x - cx + N / 2) % N - N / 2; dy = (y - cy + N / 2) % N - N / 2
        d2 = (dx / 2.2) ** 2 + dy ** 2
        bend += dy * 0.75 * np.exp(-d2 / (2 * (r * 1.8) ** 2))
        knots = np.maximum(knots, np.exp(-d2 / (r * r * 0.35)))
    row = (y + bend) % N
    def lines(s, seed):
        r = np.random.default_rng(seed).standard_normal((N, N))
        fy = np.fft.fftfreq(N)[:, None]; fx = np.fft.fftfreq(N)[None, :]
        a = np.real(np.fft.ifft2(np.fft.fft2(r) * np.exp(-2 * np.pi ** 2 * ((110 * fx) ** 2 + (s * fy) ** 2))))
        a /= a.std()
        lo = np.floor(row).astype(int) % N; t = row - np.floor(row)
        return a[lo, x] * (1 - t) + a[(lo + 1) % N, x] * t
    broad, fine = lines(7, 1), lines(1.6, 2)
    cracks = np.clip(-lines(1.1, 3) - 1.6, 0, 1.4) / 1.4
    h = 0.62 + 0.1 * broad + 0.06 * fine - 0.4 * cracks - 0.25 * knots
    h = np.clip(blur(h, 0.7), 0, 1)
    tone = 1 + 0.13 * broad + 0.07 * fine - 0.45 * cracks - 0.4 * knots + 0.1 * noise(rng, 50, 30)
    lin = np.clip(tone, 0.2, 1.55); lin *= MEAN / lin.mean(); lin = np.clip(lin, 0, 1)
    srgb = np.where(lin <= 0.0031308, lin * 12.92, 1.055 * lin ** (1 / 2.4) - 0.055)
    os.makedirs(os.path.join(OUT, 'looks'), exist_ok=True)
    Image.fromarray(np.uint8(srgb * 255 + 0.5)).save(os.path.join(OUT, 'looks', 'grain.png'))
    Image.fromarray(np.uint8(h * 255 + 0.5)).save(os.path.join(OUT, 'relief', 'grain-height.png'))
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 2.2; gy = (np.roll(h, 1, 0) - np.roll(h, -1, 0)) * 2.2
    n = np.dstack([-gx, -gy, np.ones_like(h)]); n /= np.linalg.norm(n, axis=2, keepdims=True)
    Image.fromarray(np.uint8((n * 0.5 + 0.5) * 255 + 0.5)).save(os.path.join(OUT, 'relief', 'grain-normal.png'))
    # turf: the meadow's own picture, small, since a roof is far off and only a scene with such a roof loads it
    Image.open(os.path.join(OUT, 'meadow.png')).convert('RGB').resize((N, N), Image.LANCZOS).save(os.path.join(OUT, 'looks', 'turf.png'))
    print('grain mean (linear)', round(float(lin.mean()), 3))


if __name__ == '__main__':
    main()
