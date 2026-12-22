"""The walk from the start to the gate guards' yard goes out of the main gate: on the opening's compiled room the shortest
way from the spawn to the yard's steps passes between the main gate's leaves, and with the gate walled up the way left is
the longer one, by the gorge path's gate and round the yard. It reads the committed room, as test_planting.py reads the committed kit scene.
why: code/2026-12-22-guards-yard-on-the-map

  python tools/kit/test_guards_yard.py
"""
import math, os, sys, unittest

import numpy as np
from scipy.sparse.csgraph import dijkstra

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'opening-paper-map'))
import walk_check as W  # noqa: E402

SPAWN, STEPS = (32, -132), (116, -56)        # sheet points
GATE = (104, -53, 108, -40)          # the main gate's way through (x0, y0, x1, y1), sheet
ROUND = 1.2                          # with the gate shut, any other way is at least this many times as long


class Walks:
    def __init__(self, shut=False):
        old, W.ROOM = W.ROOM, os.path.join(HERE, '..', '..', 'game', 'content', 'generated', 'rooms', 'opening.room.json')
        try: b, self.hw, self.hh = W.load_grid()
        finally: W.ROOM = old
        if shut:
            (x0, y0), (x1, y1) = self.cell(GATE[:2]), self.cell(GATE[2:])
            b = b.copy(); b[y0:y1 + 1, x0:x1 + 1] = True
        self.g, self.idx = W.build_graph(b)
        self.cells = np.argwhere(self.idx >= 0)

    def cell(self, p):
        return round((p[0] - 63 + self.hw) / 0.5), round((p[1] + 67 + self.hh) / 0.5)

    def node(self, p):
        i, j = self.cell(p)
        d = np.hypot(self.cells[:, 1] - i, self.cells[:, 0] - j)
        k = int(d.argmin())
        assert d[k] <= 12, f'no walkable ground by {p}'
        return self.idx[tuple(self.cells[k])]

    def way(self, a, c):
        """The shortest way's length in u and its points on the sheet (inf and none where there is no way)."""
        d, prev = dijkstra(self.g, indices=self.node(a), return_predecessors=True)
        n, out = self.node(c), []
        if not math.isfinite(d[n]): return math.inf, []
        L = d[n]
        while n >= 0:
            j, i = self.cells[n]; out.append((i * 0.5 - self.hw + 63, j * 0.5 - self.hh - 67)); n = prev[n]
        return L, out[::-1]


class GuardsYard(unittest.TestCase):
    def test_the_way_from_the_spawn_goes_out_of_the_main_gate(self):
        L, pts = Walks().way(SPAWN, STEPS)
        self.assertTrue(any(GATE[0] <= x <= GATE[2] and GATE[1] <= y <= GATE[3] for x, y in pts), 'the shortest way to the yard misses the main gate')
        round_, _ = Walks(shut=True).way(SPAWN, STEPS)
        self.assertGreater(round_, ROUND * L, f'with the main gate shut the yard is {round_:.0f} u away, by the gate {L:.0f}')


if __name__ == '__main__':
    unittest.main()
