"""Checks for compile.py's buildings across terraces (every volume over lower ground, an arcade included, gets a
footing) and turned to a bearing (`turn`).

  python tools/kit/test_building_terraces.py      (or python -m pytest tools/kit/test_building_terraces.py)
"""
import os, sys, unittest

from shapely.geometry import box

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import compile as C  # noqa: E402

ROOF = {'kind': 'shed', 'pitch': 22, 'edge': 0, 'eave': 0.4, 'verge': 0.3, 'thick': 0.2}


def place(vol):
    """One building of this one volume across a step: terrace a (1 m) west of x 11, terrace b (0 m) east of it."""
    doc = {'schema': 1, 'name': 't', 'cell': 1.0, 'volumes': [vol]}
    keep, C.load_building = C.load_building, lambda name: doc
    errs = []
    try:
        inst, _ = C.buildings([{'id': 'b1', 'kind': 'building', 'building': 't', 'at': [10, 10], 'front': 'S'}],
                              {'a': box(0, 0, 11, 20), 'b': box(11, 0, 30, 20)}, {'a': {'h': 1.0}, 'b': {'h': 0.0}}, 2, lambda *a: errs.append(a), lambda o: o['id'])
    finally:
        C.load_building = keep
    return inst, errs


class Footings(unittest.TestCase):
    def test_block(self):
        inst, errs = place({'id': 'v1', 'name': 'range', 'poly': [[0, 0], [6, 0], [6, 3], [0, 3]], 'base': 0, 'top': 4, 'roof': ROOF})
        self.assertEqual(errs, [])
        self.assertEqual(inst[0]['h'], 1.0)
        self.assertEqual(inst[0]['footings'], {'v1': 1.0})

    def test_arcade(self):
        # an open volume's piers stand over the lower terrace too, so it gets the same footing
        arc = {'walls': [0, 2], 'bay': 2.0, 'pier': 0.6, 'thick': 0.6, 'spring': 2.0, 'head': 'round'}
        inst, errs = place({'id': 'v1', 'name': 'walk', 'poly': [[0, 0], [6, 0], [6, 3], [0, 3]], 'base': 0, 'top': 4, 'roof': ROOF, 'arcade': arc})
        self.assertEqual(errs, [])
        self.assertEqual(inst[0]['footings'], {'v1': 1.0})


class Turn(unittest.TestCase):
    def test_bearings(self):
        # a compass bearing gives the cardinal fronts at 0, 90, 180, 270, and turns between them; no turn: the front
        for t, f in ((0, 'N'), (90, 'E'), (180, 'S'), (270, 'W')):
            got, want = C.front_of({'turn': t, 'front': 'S' if f != 'S' else 'N'}), C.OUT[f]
            self.assertAlmostEqual(got[0], want[0]); self.assertAlmostEqual(got[1], want[1])
        self.assertEqual(C.front_of({'front': 'W'}), C.OUT['W'])
        dx, dy = C.front_of({'turn': 135})
        self.assertAlmostEqual(dx, 0.5 ** 0.5); self.assertAlmostEqual(dy, 0.5 ** 0.5)

    def test_turned_outline(self):
        # a 6 x 2 m volume turned to face south-east: its long side runs south-west to north-east, centred on at
        doc = {'schema': 1, 'name': 't', 'cell': 1.0, 'volumes': [{'id': 'v1', 'name': 'r', 'poly': [[0, 0], [6, 0], [6, 2], [0, 2]], 'base': 0, 'top': 4, 'roof': ROOF}]}
        keep, C.load_building = C.load_building, lambda name: doc
        errs = []
        try:
            inst, geo = C.buildings([{'id': 'b1', 'kind': 'building', 'building': 't', 'at': [10, 10], 'turn': 135}],
                                    {'a': box(0, 0, 30, 20)}, {'a': {'h': 0.0}}, 2, lambda *a: errs.append(a), lambda o: o['id'])
        finally:
            C.load_building = keep
        self.assertEqual(errs, [])
        import math
        self.assertAlmostEqual(inst[0]['rot'], math.atan2(1, 1))
        pts = geo[0]['volumes'][0]['poly']
        cx, cy = sum(p[0] for p in pts) / 4, sum(p[1] for p in pts) / 4
        self.assertAlmostEqual(cx, 20, places=3); self.assertAlmostEqual(cy, 20, places=3)
        sides = sorted(math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]) for i in range(4))
        self.assertAlmostEqual(sides[0], 2 / 0.6, places=3); self.assertAlmostEqual(sides[3], 6 / 0.6, places=3)
        # the long side runs along (dy, -dx) of the front: (0.71, -0.71), toward the north-east
        long_ = max(range(4), key=lambda i: math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]))
        ex, ey = pts[long_][0] - pts[long_ - 1][0], pts[long_][1] - pts[long_ - 1][1]
        self.assertAlmostEqual(abs(ex * 0.5 ** 0.5 + ey * 0.5 ** 0.5), 0, places=3)


if __name__ == '__main__':
    unittest.main()
