"""Builds the ambience layers from recordings and synthesis, as seamless stereo loops.

  python scripts/make-ambience.py --src <raw dir> --out <dir> [--mixes <dir>]

Each layer comes out at the same loudness (LAYER_RMS_DB), so a mix is just a gain per layer. --mixes also renders the
game's mixes as mp3s, in a folder per set. Needs numpy, scipy and ffmpeg.
"""
import argparse, json, os, subprocess
import numpy as np
from scipy.signal import butter, sosfilt, sosfiltfilt

SR = 44100
LAYER_RMS_DB = -26.0
rng = np.random.default_rng(38)


def load(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, 2).astype(np.float64)


def band(x, lo=None, hi=None, order=2):
    if lo: x = sosfiltfilt(butter(order, lo, 'highpass', fs=SR, output='sos'), x, axis=0)
    if hi: x = sosfiltfilt(butter(order, hi, 'lowpass', fs=SR, output='sos'), x, axis=0)
    return x


def loop(x, fade_s):
    """The tail crossfaded (equal power) into the head, so the end runs straight into the start."""
    f = int(fade_s * SR)
    n = len(x) - f
    t = (np.arange(f) + 0.5) / f * np.pi / 2
    o = x[:n].copy()
    o[:f] = x[:f] * np.sin(t)[:, None] + x[n:] * np.cos(t)[:, None]
    return o


def level(x):
    """To the shared loudness, by the RMS of the busier half, so a sparse layer isn't blown up; stray peaks are rounded off."""
    w = SR // 2
    r = np.sort([np.sqrt((x[i:i + w] ** 2).mean()) for i in range(0, len(x) - w, w)])
    g = 10 ** (LAYER_RMS_DB / 20) / max(1e-9, np.sqrt((r[len(r) // 2:] ** 2).mean()))
    return np.tanh(x * g * 1.5) / 1.5


def scatter(x, secs, cut=2.6):
    """A long loop of short cuts of x at random times, pitches, distances and sides, so no call comes round often enough to know."""
    n, w = int(secs * SR), int(cut * SR)
    out, at = np.zeros((n, 2)), 0
    while at < n - 2 * w:
        i, rate, far, side = int(rng.integers(len(x) - w)), rng.uniform(0.69, 0.97), rng.uniform(0.25, 1), rng.uniform(0.25, 0.75)
        idx = i + np.arange(int(w / rate) - 2) * rate
        c = np.interp(idx, np.arange(len(x)), x.mean(1)) * np.hanning(len(idx)) ** 0.5 * far
        out[at:at + len(c)] += np.stack([c * np.cos(side * np.pi / 2), c * np.sin(side * np.pi / 2)], 1)
        at += len(c) + int(rng.uniform(1.5, 5.5) * SR)
    return out


def cyclic(secs, periods, lo, hi):
    """A slow wander between lo and hi made of whole cycles, so it loops exactly."""
    t = np.arange(int(secs * SR)) / (secs * SR)
    v = sum(np.sin(2 * np.pi * (p * t + rng.random())) / (i + 1) for i, p in enumerate(periods))
    v = (v - v.min()) / (v.max() - v.min())
    return (lo + (hi - lo) * v)[:, None]


def noise_loop(secs, shape):
    """Stereo noise shaped by shape(hz) in the frequency domain: periodic, so there is no seam at all."""
    n = int(secs * SR)
    f = np.fft.rfftfreq(n, 1 / SR)
    mid, l, r = (np.fft.irfft(np.fft.rfft(rng.standard_normal(n)) * shape(np.maximum(f, 1)), n) for _ in range(3))
    return np.stack([mid + 0.8 * l, mid + 0.8 * r], 1)


def stone(x):
    # A few early reflections, then a diffuse stereo tail wrapped across the seam.
    from scipy.signal import fftconvolve
    t = np.arange(SR) / SR
    for ch in range(2):
        ir = rng.normal(size=SR) * np.exp(-7*t) * .012
        ir[:900] = 0
        for delay, gain in [(0,1), (1300+ch*370,.38), (3450-ch*210,.24)]:
            ir[delay] = gain
        y = fftconvolve(x[:,ch], ir)
        y[:SR-1] += y[len(x):]
        x[:,ch] = y[:len(x)]
    return x


def shield():
    """The failing shield: two low tones that beat against each other, sagging now and then, under a thin fizz."""
    n = int(24 * SR); t = np.arange(n) / SR
    hz = lambda f: np.round(f * 24) / 24  # whole cycles in the loop
    tone = sum(a * np.sin(2 * np.pi * hz(f) * t + p) for f, a, p in ((73.4, 1, 0), (74.1, .8, 1), (110.2, .5, 2), (146.9, .25, .4), (220.6, .1, 1.3)))
    fizz = noise_loop(24, lambda f: np.exp(-(np.log2(f / 5200) / 0.5) ** 2))
    return np.stack([tone, np.roll(tone, 39)], 1) * cyclic(24, (2, 5, 9), 0.35, 1) * (1 - .98 * cyclic(24, (3,7,16), 0, 1)**4) + fizz / fizz.std() * 0.12 * cyclic(24, (3, 8, 13), 0, 1) ** 3


def cut(x, start, end):
    return x[round(start * SR):round(end * SR)]


def sequence(seconds, events):
    """Place selected phrases with tapered edges and room between them."""
    out = np.zeros((seconds * SR, 2))
    for at, x, gain, pan, fade in events:
        n = min(round(fade * SR), len(x)//2)
        edge = np.sin(np.linspace(0, np.pi/2, n)) ** 2
        y = x * (gain / x.std()) * np.sqrt([1-pan, 1+pan])
        y[:n] *= edge[:, None]
        y[-n:] *= edge[::-1, None]
        i = round(at * SR)
        out[i:i+len(y)] += y
    return out


def make(src):
    def s(name):
        return load(os.path.join(src, name + ('.ogg' if name.startswith(('out-', 'in-')) else '.mp3')))

    morning = s('out-birdswind')
    garden = s('birds')
    calls = band(morning, 1250, 7000, 4)
    birds = sequence(43, [
        (1, cut(calls, 22.5, 25.6), .7, -.35, .35),
        (7, cut(band(garden, 1300, 6700), 12, 14.7), .58, .45, .35),
        (14, cut(calls, 28, 32.6), .86, .25, .65),
        (24, cut(calls, 41.7, 45.6), .55, -.55, .6),
        (33, cut(calls, 34.1, 38.65), .72, -.15, .65)])
    # Air below the calls, plus short rises in the foliage between whistles.
    air = band(morning, 65, 340, 4)
    rustle = band(garden, 230, 2500, 4)
    leaves = loop(cut(air, 25, 52), 2)
    leaves = leaves / leaves.std() * .29 + sequence(25, [
        (1, cut(rustle, 6, 11), .75, -.45, 2),
        (10, cut(rustle, 15, 19), .42, .35, 1.8),
        (16, cut(rustle, 6.3, 12.5), 1, .25, 2.8)])
    wind = loop(cut(air, 26, 56), 2)
    whistle = band(s('out-wind'), 200, 760)
    wind = wind / wind.std() + sequence(28, [
        (2, cut(whistle, 18, 25), .52, -.2, 3),
        (14, cut(whistle, 29, 38), .78, .3, 4)])
    drops = band(s('in-stone'), 410, 6200, 5)
    # Expand the quiet room away between the attacks and their little echoes.
    from scipy.ndimage import uniform_filter1d
    power = uniform_filter1d((drops**2).mean(1), SR//30)
    drops *= np.minimum(1, power / (14 * np.median(power)))[:, None]
    shore = s('sea')
    basin = sequence(27, [
        (.9, cut(drops, 7, 8.4), .65, -.1, .12),
        (4, cut(band(shore, 300, 6200), 2.05, 2.39), .96, .2, .038),
        (8, cut(drops, 11.6, 12.95), .65, .12, .14),
        (10.5, cut(drops, 14, 15.2), .52, -.15, .12),
        (16, cut(drops, 30.95, 32.5), .79, -.2, .1),
        (21, cut(drops, 40.6, 41.95), .56, .18, .12),
        (23, cut(drops, 47.9, 49), .45, .08, .1)])
    return {
        'leaves': leaves, 'wind': wind, 'shield': shield(),
        'birds': birds, 'basin': basin,
        'sea': loop(band(cut(shore, 3.4, 19.8), 75, 3500), 1),
        'river': loop(band(s('river'), 70, 3300), 2.3),

        'armillary': np.roll(stone(loop(band(s('armillary'), 80, 1450), 2)), SR, axis=0),
        'vines': scatter(band(s('vines'), 180, 2200), 31, 1.8),
        'roots': loop(band(s('roots'), 65, 600), 2),
        'lamp': stone(scatter(band(s('lamp'), 450, 1900), 35, 2.9)),
    }


def mixes():
    """The game's own mixes (packages/client/src/audio/ambience.json), as <place>-a (calm) and -b (uneasy)."""
    d = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../packages/client/src/audio/ambience.json')))
    for name, group in d['sets'].items():
        yield name, 'between-a', group['between']
        for place, states in group['places'].items():
            for suffix, state in [('a', 'calm'), ('b', 'uneasy')]:
                yield name, place + '-' + suffix, states[state]
        yield name, 'bridge-a', {**{k: g * .55 for k, g in group['between'].items()},
                                  **group['lines']['gorge']}


def write(x, path, *codec):
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-i', '-', *codec, path], input=x.astype(np.float32).tobytes(), check=True)


if __name__ == '__main__':
    p = argparse.ArgumentParser(); p.add_argument('--src', required=True); p.add_argument('--out', required=True); p.add_argument('--mixes')
    a = p.parse_args()
    os.makedirs(a.out, exist_ok=True)
    layers = {k: level(v) for k, v in make(a.src).items()}
    for k, v in layers.items(): write(v, os.path.join(a.out, k + '.ogg'), '-c:a', 'libvorbis', '-ar', '44100', '-q:a', '5')
    if a.mixes:
        os.makedirs(a.mixes, exist_ok=True)
        layers = {k: load(os.path.join(a.out, k + ".ogg")) for k in layers}
        n = 40 * SR
        for group, name, mix in mixes():
            os.makedirs(os.path.join(a.mixes, group), exist_ok=True)
            out = np.zeros((n, 2))
            for k, g in mix.items():
                name_, _, rate = k.partition('@')
                x = layers[name_]
                at = (np.arange(n) * float(rate or 1)) % len(x)
                i = at.astype(int); t = (at - i)[:, None]
                out += (x[i] * (1 - t) + x[(i + 1) % len(x)] * t) * g
            f = SR
            out[:f] *= np.linspace(0, 1, f)[:, None]; out[-f:] *= np.linspace(1, 0, f)[:, None]
            write(out, os.path.join(a.mixes, group, name + '.mp3'), '-c:a', 'libmp3lame', '-b:a', '128k')
