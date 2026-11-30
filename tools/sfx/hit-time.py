"""Where a clip's big hit lands: the sharpest rise in loudness, so a build-up-and-burst take can be lined up with a moment in the game.

usage: python tools/sfx/hit-time.py <clip.wav> [...]   prints each clip's hit time (s), its peak time and its length.
The infusion's core takes (tools/sfx/infusion-2.json) are placed by this: their hit on the release (audio/recipes.ts INFUSION_HITS).
"""
import sys
import wave

import numpy as np


def hit_time(path: str) -> tuple[float, float, float]:
    with wave.open(path) as w:
        rate, n, ch, width = w.getframerate(), w.getnframes(), w.getnchannels(), w.getsampwidth()
        raw = np.frombuffer(w.readframes(n), dtype={2: np.int16, 4: np.int32}[width]).astype(np.float64)
    x = raw.reshape(-1, ch).mean(axis=1) / (2 ** (8 * width - 1))
    hop = rate // 100   # 10 ms
    env = np.array([np.sqrt(np.mean(x[i:i + hop] ** 2)) for i in range(0, len(x) - hop, hop)])
    db = 20 * np.log10(env + 1e-6)
    smooth = np.convolve(db, np.ones(3) / 3, mode='same')
    # the rise over 50 ms, weighted by how loud it gets: a hit is a big jump to a loud level
    rise = np.zeros_like(smooth)
    rise[5:] = smooth[5:] - smooth[:-5]
    score = rise * (env / env.max())
    lo = int(0.3 / 0.01)
    k = lo + int(np.argmax(score[lo:]))
    return k * 0.01, float(np.argmax(env)) * 0.01, len(x) / rate


if __name__ == '__main__':
    for p in sys.argv[1:]:
        h, peak, length = hit_time(p)
        print(f'{p.replace(chr(92), "/").split("/")[-1]}: hit {h:.2f} s, peak {peak:.2f} s, length {length:.2f} s')
