"""The thorns across the way to the infirmary can be walked round: on the opening's compiled room, with every knot walled up
(its own radius and a wizard's), the way from the main gate to the infirmary is still open and hardly longer. It reads the
committed room, as test_guards_yard.py does. why: code/2026-12-22-road-dressing

  python tools/kit/test_road.py
"""
import json, os, sys, unittest

import numpy as np
from scipy.sparse.csgraph import dijkstra

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'opening-paper-map'))
import walk_check as W  # noqa: E402

ROOM = os.path.join(HERE, '..', '..', 'game', 'content', 'generated', 'rooms', 'opening.room.json')
KNOT, WIZARD = 0.35, 0.4     # radii, u (sim archetypes.ts thorns; the wizard's body)
LONGER = 1.05                # the way round a clump may be this many times the clear way


class Road(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        room = json.load(open(ROOM, encoding='utf-8'))
        cls.marks = {m['id']: (m['x'], m['y']) for m in room['room']['markers']}
        cls.knots = [p for k, p in cls.marks.items() if k.startswith('road-thorns-')]
        old, W.ROOM = W.ROOM, ROOM
        try: cls.grid, cls.hw, cls.hh = W.load_grid()
        finally: W.ROOM = old

    def cell(self, p):
        return int((p[1] + self.hh) * 2), int((p[0] + self.hw) * 2)

    def length(self, grid):
        g, idx = W.build_graph(grid)
        a, b = idx[self.cell(self.marks['court--gate-battery'])], idx[self.cell(self.marks['infirmary--gate-court'])]
        return dijkstra(g, indices=a)[b]

    def test_walk_round(self):
        walled = self.grid.copy()
        r = KNOT + WIZARD
        ys, xs = np.mgrid[0:walled.shape[0], 0:walled.shape[1]]
        for x, y in self.knots:
            walled |= (xs * 0.5 + 0.25 - self.hw - x) ** 2 + (ys * 0.5 + 0.25 - self.hh - y) ** 2 < r * r
        clear, round_ = self.length(self.grid), self.length(walled)
        self.assertTrue(np.isfinite(round_), 'the thorns shut the road')
        self.assertLess(round_, clear * LONGER)

    def test_there(self):
        self.assertEqual(len(self.knots), 22)
        self.assertEqual(sum(k.startswith('road-straw-') for k in self.marks), 6)


if __name__ == '__main__':
    unittest.main()
