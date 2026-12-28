"""The lie of a generated land over its shelves (a scene's `slopes`, written by tools/wilds/region-scene.mjs): the ground's true height at
every corner. Where two shelves meet no steeper than `steep`, no edge parts them: people walk up and down and the game draws one slope
(client world/slopes.ts, by the same rule). why: code/2026-12-28-slopes-between-shelves"""
import base64
import numpy as np


class Slopes:
    def __init__(self, doc, nx, ny):
        """nx, ny: corners across and down."""
        self.h = np.frombuffer(base64.b64decode(doc['h']), '<i2').reshape(ny, nx) / 100
        self.water = np.unpackbits(np.frombuffer(base64.b64decode(doc['water']), 'u1'), bitorder='little')[:nx * ny].reshape(ny, nx).astype(bool)
        self.steep, self.step, self.nx, self.ny = doc['steep'], doc['step'], nx, ny

    def joined(self, x, y, a, b):
        """At (x, y), in corners: does the ground run from shelf a to shelf b (m) without a cliff?"""
        i, j = min(max(int(x), 0), self.nx - 2), min(max(int(y), 0), self.ny - 2)
        ring = [(j, i), (j, i + 1), (j + 1, i + 1), (j + 1, i)]
        h = [float(self.h[q]) for q in ring]; dry = [not self.water[q] for q in ring]
        shelf = [float(np.floor(v / self.step + 0.5)) * self.step for v in h]
        part = [0, 1, 2, 3]
        for _ in range(3):
            for k in range(4):
                n = (k + 1) % 4
                if dry[k] and dry[n] and (shelf[k] == shelf[n] or abs(h[k] - h[n]) <= self.steep + 0.006): part[k] = part[n] = min(part[k], part[n])
        if part == [0, 0, 0, 0]: return True   # (all of it one slope: the shelves' line is rounded off, and can run a little past the corners it parts)
        on = lambda s: {part[k] for k in range(4) if dry[k] and abs(shelf[k] - s) < 0.01}
        return bool(on(a) & on(b))

    def whole(self, x0, y0, x1, y1):
        """Is the ground from (x0, y0) to (x1, y1), in corners, dry and without a cliff?"""
        i0, j0 = max(int(np.floor(x0)), 0), max(int(np.floor(y0)), 0)
        h, wet = (a[j0:int(np.ceil(y1)) + 1, i0:int(np.ceil(x1)) + 1] for a in (self.h, self.water))
        return not wet.any() and all(np.abs(np.diff(h, axis=a)).max(initial=0) <= self.steep + 0.006 for a in (0, 1))
