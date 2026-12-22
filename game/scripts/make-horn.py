# The academy's horn, two blasts, for the battery's well running dry (Astra's synthesis; the person picked this take, the bugle).
#   python scripts/make-horn.py content/audio/sources/made/horn.wav
import sys

import numpy as np
from scipy import signal
from scipy.io.wavfile import write

S = 44100
rng = np.random.default_rng(42)


def drift(t, h):
    at = np.arange(0, 4, 1 / h)
    return np.interp(t, at, rng.normal(size=len(at)))


def note(f, d, bell=1150, power=.49, scoop=82):
    t = np.arange(int((d + .29) * S)) / S
    a = (1 - np.exp(-t / .028)) ** 1.6 * (.89 + .14 * np.exp(-((t - .105) / .08) ** 2) - .12 * t + .085 * np.sin(6 * t / d + 2.6) * t / d + .021 * drift(t, 24))
    a *= np.exp(-np.maximum(t - d, 0) ** 1.45 / .05 ** 1.45)
    cents = -scoop * np.exp(-t / .035) + 6 * np.exp(-((t - .09) / .05) ** 2) + 2 * drift(t, 19) + 6 * np.sin(31 * t) * t - 180 * np.maximum(t - d, 0)
    phase = np.cumsum(f * 2 ** (cents / 1200)) * 2 * np.pi / S
    y = 0
    for k in range(1, int(7600 / f)):
        hz = k * f
        gain = k ** (-power) * (.43 + .94 * np.exp(-.5 * (np.log(hz / bell) / .54) ** 2) + .31 * np.exp(-.5 * ((hz - 2350) / 510) ** 2))
        y += gain * a ** (1 + hz / 1600) * np.exp(-hz / (bell * 2.8)) * np.sin(k * phase + .48 * k ** .65 + .24 * k ** .77 * np.sin(hz / bell * 2) + .02 * drift(t, 40))
    breath = signal.sosfilt(signal.butter(2, [550, 3100], fs=S, btype='bandpass', output='sos'), rng.normal(size=len(t)))
    return y + .046 * breath * a * (.3 + 2 * np.exp(-t / .06))


d, e = .60, .97
x = np.zeros(int(S * (d + e + 1.04)))
for start, n in [(.04, note(349, d)), (d + .39, note(523, e, scoop=82 * .9))]:
    i = int(start * S)
    x[i:i + len(n)] += n
# a short outdoor tail
t = np.arange(int(S * .63)) / S
ir = rng.normal(size=len(t)) * np.exp(-t / .122) * (t > .045)
ir *= .14 / np.linalg.norm(ir)
for delay, amp in [(.031, .099), (.079, -.075), (.151, .056)]:
    ir[int(delay * S)] += amp
x += signal.fftconvolve(x, ir)[:len(x)]
x *= .8414 / max(abs(x))
write(sys.argv[1], S, np.int16(x * 32767))
